import { readdirSync, readFileSync } from 'node:fs';
import sql from 'mssql';
import { createAccountState, parseImportJson } from '../src/db/storage.ts';

const migrationsDir = new URL('../migrations/', import.meta.url);
const poolDrivers = new WeakMap();
const driverOf = (db) => poolDrivers.get(db) ?? sql;

function parseServerTarget(rawServer, explicitInstance, explicitPort) {
  let server = (rawServer || 'localhost').trim();
  let instanceName = explicitInstance?.trim() || undefined;
  const slashIndex = server.indexOf('\\');
  if (slashIndex >= 0) {
    instanceName = instanceName || server.slice(slashIndex + 1).trim() || undefined;
    server = server.slice(0, slashIndex).trim() || 'localhost';
  }
  if (server === '.') server = 'localhost';

  const portText = explicitPort?.trim();
  let port;
  if (portText) {
    port = Number(portText);
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error('Invalid DB_PORT');
    }
    // tedious rejects configs that specify both port and instanceName.
    instanceName = undefined;
  } else if (!instanceName) {
    port = 1433;
  }
  return { server, port, instanceName };
}

export function buildSqlConfig(env = process.env) {
  const connectionString = env.MSSQL_CONNECTION_STRING?.trim();
  if (connectionString) {
    const trusted = /Trusted_Connection\s*=\s*(yes|true|1)/i.test(connectionString)
      || /Integrated\s+Security\s*=\s*(true|sspi)/i.test(connectionString);
    if (trusted) {
      return {
        connectionString,
        driver: 'msnodesqlv8',
        options: { trustedConnection: true, enableArithAbort: true },
      };
    }
    const parsed = sql.ConnectionPool.parseConnectionString(connectionString);
    parsed.options = { enableArithAbort: true, ...parsed.options };
    return parsed;
  }

  const { server, port, instanceName } = parseServerTarget(
    env.DB_SERVER,
    env.DB_INSTANCE,
    env.DB_PORT,
  );
  const database = env.DB_NAME?.trim() || 'BeyLabX';
  const trustedConnection = env.DB_TRUSTED_CONNECTION === 'true';

  if (trustedConnection) {
    const target = instanceName ? `${server}\\${instanceName}` : server;
    return {
      server: target,
      ...(port ? { port } : {}),
      database,
      driver: 'msnodesqlv8',
      pool: { max: 10, min: 0, idleTimeoutMillis: 30_000 },
      options: {
        trustedConnection: true,
        encrypt: env.DB_ENCRYPT !== 'false',
        trustServerCertificate: env.DB_TRUST_SERVER_CERTIFICATE === 'true',
        enableArithAbort: true,
      },
    };
  }

  const user = env.DB_USER?.trim();
  const password = env.DB_PASSWORD;
  if (!user || !password) {
    throw new Error(
      'Missing SQL Server credentials: set MSSQL_CONNECTION_STRING, DB_USER/DB_PASSWORD, or DB_TRUSTED_CONNECTION=true.',
    );
  }

  const authMode = env.DB_AUTH?.trim().toLowerCase();
  const auth = authMode === 'ntlm'
    ? {
        authentication: {
          type: 'ntlm',
          options: {
            userName: user,
            password,
            domain: env.DB_DOMAIN?.trim() || '',
          },
        },
      }
    : { user, password };

  return {
    server,
    ...(port ? { port } : {}),
    database,
    ...auth,
    pool: {
      max: 10,
      min: 0,
      idleTimeoutMillis: 30_000,
    },
    options: {
      ...(instanceName ? { instanceName } : {}),
      encrypt: env.DB_ENCRYPT !== 'false',
      trustServerCertificate: env.DB_TRUST_SERVER_CERTIFICATE === 'true',
      enableArithAbort: true,
    },
  };
}

async function resolveDriver(config) {
  if (config?.driver !== 'msnodesqlv8' && !config?.options?.trustedConnection) {
    return sql;
  }
  try {
    return (await import('mssql/msnodesqlv8')).default;
  } catch {
    throw new Error(
      'Windows Trusted Connection requires package "msnodesqlv8". Run `npm install msnodesqlv8` or configure a SQL login in DB_USER/DB_PASSWORD.',
    );
  }
}

export async function openDatabase(configInput) {
  const config = configInput && typeof configInput === 'object' ? configInput : buildSqlConfig();
  const driver = await resolveDriver(config);
  const pool = new driver.ConnectionPool(config);
  await pool.connect();
  poolDrivers.set(pool, driver);

  const transaction = new driver.Transaction(pool);
  let activeTx = false;
  try {
    await transaction.begin();
    activeTx = true;

    await new driver.Request(transaction).query(`
      IF OBJECT_ID(N'dbo.schema_migrations', N'U') IS NULL
      CREATE TABLE dbo.schema_migrations (
        name NVARCHAR(255) NOT NULL PRIMARY KEY
      );
    `);

    const files = readdirSync(migrationsDir)
      .filter((file) => /^\d+_.*\.sql$/.test(file))
      .sort();

    for (const name of files) {
      const existing = await new driver.Request(transaction)
        .input('name', driver.NVarChar(255), name)
        .query('SELECT 1 AS applied FROM dbo.schema_migrations WHERE name = @name');
      if (existing.recordset.length > 0) continue;

      const script = readFileSync(new URL(name, migrationsDir), 'utf8');
      const batches = script
        .split(/^\s*GO\s*$/gmi)
        .map((batch) => batch.trim())
        .filter(Boolean);

      for (const batch of batches) {
        await new driver.Request(transaction).query(batch);
      }

      await new driver.Request(transaction)
        .input('name', driver.NVarChar(255), name)
        .query('INSERT INTO dbo.schema_migrations (name) VALUES (@name)');
    }

    await transaction.commit();
    activeTx = false;
    await migrateLegacySnapshots(pool);
    return pool;
  } catch (error) {
    if (activeTx) {
      try { await transaction.rollback(); } catch { /* already rolled back */ }
    }
    await pool.close().catch(() => {});
    throw error;
  }
}

async function migrateLegacySnapshots(pool) {
  const tableCheck = await pool.request().query(
    "SELECT CASE WHEN OBJECT_ID(N'dbo.personal_data', N'U') IS NULL THEN 0 ELSE 1 END AS existsFlag",
  );
  if (tableCheck.recordset[0]?.existsFlag !== 1) return;

  const legacyRows = await pool.request().query(`
    SELECT pd.user_id AS userId, pd.revision, pd.backup, pd.updated_at AS updatedAt
    FROM dbo.personal_data pd
    LEFT JOIN dbo.users u ON u.user_id = pd.user_id
    WHERE pd.backup IS NOT NULL AND (u.user_id IS NULL OR u.revision = 0)
  `);

  for (const row of legacyRows.recordset) {
    const state = parseImportJson(row.backup);
    await writeSnapshot(pool, row.userId, 0, state, undefined, Number(row.revision), row.updatedAt);
  }
}

export async function pingDatabase(db) {
  await db.request().query('SELECT TOP 1 1 AS ok FROM dbo.users');
}

export async function createSession(db, { tokenHash, userId, email, expiresAt, nowSeconds }) {
  const timestamp = new Date().toISOString();
  await db.request()
    .input('userId', sql.NVarChar(255), userId)
    .input('email', sql.NVarChar(320), email)
    .input('nowIso', sql.NVarChar(64), timestamp)
    .query(`
      IF EXISTS (SELECT 1 FROM dbo.users WHERE user_id = @userId)
        UPDATE dbo.users SET email = @email WHERE user_id = @userId;
      ELSE
        INSERT INTO dbo.users (user_id, email, revision, created_at, updated_at)
        VALUES (@userId, @email, 0, @nowIso, @nowIso);
    `);

  await db.request()
    .input('now', sql.BigInt, nowSeconds)
    .query('DELETE FROM dbo.sessions WHERE expires_at <= @now');
  await db.request()
    .input('tokenHash', sql.NVarChar(64), tokenHash)
    .input('userId', sql.NVarChar(255), userId)
    .input('email', sql.NVarChar(320), email)
    .input('expiresAt', sql.BigInt, expiresAt)
    .query('INSERT INTO dbo.sessions (token_hash, user_id, email, expires_at) VALUES (@tokenHash, @userId, @email, @expiresAt)');
}

export async function deleteSession(db, tokenHash) {
  await db.request()
    .input('tokenHash', sql.NVarChar(64), tokenHash)
    .query('DELETE FROM dbo.sessions WHERE token_hash = @tokenHash');
}

export async function findSession(db, tokenHash, nowSeconds) {
  const result = await db.request()
    .input('tokenHash', sql.NVarChar(64), tokenHash)
    .input('now', sql.BigInt, nowSeconds)
    .query('SELECT user_id AS id, email FROM dbo.sessions WHERE token_hash = @tokenHash AND expires_at > @now');
  return result.recordset[0] ?? null;
}

function stripNullish(obj) {
  return Object.fromEntries(Object.entries(obj).filter(([, v]) => v !== undefined && v !== null));
}

export async function readSnapshot(db, userId) {
  const userResult = await db.request()
    .input('userId', sql.NVarChar(255), userId)
    .query('SELECT revision, updated_at AS updatedAt FROM dbo.users WHERE user_id = @userId');
  const userRow = userResult.recordset[0];
  const revision = userRow ? Number(userRow.revision) : 0;
  if (!userRow || revision === 0) {
    return { revision: 0, data: null, updatedAt: null };
  }

  const query = (statement) =>
    db.request().input('userId', sql.NVarChar(255), userId).query(statement);

  const [
    combosRes,
    decksRes,
    matchesRes,
    roundsRes,
    inventoryRes,
    customRes,
    metaSettingsRes,
    metaCombosRes,
    metaDecksRes,
    draftsRes,
  ] = await Promise.all([
    query('SELECT * FROM dbo.combos WHERE user_id = @userId ORDER BY sort_order ASC'),
    query('SELECT * FROM dbo.decks WHERE user_id = @userId ORDER BY sort_order ASC'),
    query('SELECT * FROM dbo.matches WHERE user_id = @userId ORDER BY sort_order ASC'),
    query('SELECT * FROM dbo.match_rounds WHERE user_id = @userId ORDER BY match_id ASC, round_order ASC'),
    query('SELECT item_type, part_id, quantity FROM dbo.inventory_items WHERE user_id = @userId'),
    query('SELECT * FROM dbo.custom_parts WHERE user_id = @userId ORDER BY part_type ASC, sort_order ASC'),
    query('SELECT * FROM dbo.meta_settings WHERE user_id = @userId'),
    query('SELECT * FROM dbo.meta_combos WHERE user_id = @userId ORDER BY sort_order ASC'),
    query('SELECT * FROM dbo.meta_decks WHERE user_id = @userId ORDER BY sort_order ASC'),
    query('SELECT draft_type, payload_json FROM dbo.user_drafts WHERE user_id = @userId'),
  ]);

  const roundsByMatch = new Map();
  for (const r of roundsRes.recordset) {
    const list = roundsByMatch.get(r.match_id) ?? [];
    list.push(stripNullish({
      id: r.id,
      myComboId: r.my_combo_id,
      myComboName: r.my_combo_name,
      opponentBladeName: r.opponent_blade_name,
      opponentComboName: r.opponent_combo_name,
      opponentArchetype: r.opponent_archetype ?? undefined,
      comboSnapshot: r.combo_snapshot_json ? JSON.parse(r.combo_snapshot_json) : undefined,
      winner: r.winner,
      finishType: r.finish_type,
      pointsAwarded: Number(r.points_awarded),
      notes: r.notes ?? undefined,
    }));
    roundsByMatch.set(r.match_id, list);
  }

  const combos = combosRes.recordset.map((c) => stripNullish({
    id: c.id,
    name: c.name,
    line: c.line,
    bladeId: c.blade_id,
    bladeName: c.blade_name,
    cxLockChip: c.cx_lock_chip ?? undefined,
    cxOverBlade: c.cx_over_blade ?? undefined,
    cxAssistBlade: c.cx_assist_blade ?? undefined,
    ratchetId: c.ratchet_id,
    ratchetName: c.ratchet_name,
    bitId: c.bit_id,
    bitName: c.bit_name,
    archetype: c.archetype,
    spin: c.spin,
    totalWeightGrams: c.total_weight_grams !== null && c.total_weight_grams !== undefined
      ? Number(c.total_weight_grams)
      : undefined,
    source: c.source,
    metaTier: c.meta_tier ?? undefined,
    notes: c.notes ?? undefined,
    createdAt: c.created_at,
  }));

  const decks = decksRes.recordset.map((d) => stripNullish({
    id: d.id,
    name: d.name,
    comboIds: [d.slot1_combo_id, d.slot2_combo_id, d.slot3_combo_id],
    notes: d.notes ?? undefined,
    createdAt: d.created_at,
  }));

  const matches = matchesRes.recordset.map((m) => stripNullish({
    id: m.id,
    date: m.match_date,
    format: m.format,
    stadium: m.stadium,
    tag: m.tag,
    myScore: Number(m.my_score),
    opponentScore: Number(m.opponent_score),
    winner: m.winner,
    opponentName: m.opponent_name ?? undefined,
    rounds: roundsByMatch.get(m.id) ?? [],
    notes: m.notes ?? undefined,
  }));

  const inventory = {
    ownedBladeIds: [],
    ownedRatchetIds: [],
    ownedBitIds: [],
    cxQuantities: {},
  };
  for (const item of inventoryRes.recordset) {
    if (item.item_type === 'blade') inventory.ownedBladeIds.push(item.part_id);
    else if (item.item_type === 'ratchet') inventory.ownedRatchetIds.push(item.part_id);
    else if (item.item_type === 'bit') inventory.ownedBitIds.push(item.part_id);
    else if (item.item_type === 'cx') inventory.cxQuantities[item.part_id] = Number(item.quantity);
  }

  const customBlades = [];
  const customRatchets = [];
  const customBits = [];
  for (const p of customRes.recordset) {
    const common = {
      id: p.id,
      name: p.name,
      weightGrams: p.weight_grams !== null && p.weight_grams !== undefined ? Number(p.weight_grams) : undefined,
      tier: p.tier ?? undefined,
      notes: p.notes,
    };
    if (p.part_type === 'blade') {
      customBlades.push(stripNullish({
        ...common,
        line: p.line,
        archetype: p.archetype,
        spin: p.spin,
        releaseCode: p.release_code ?? undefined,
        isCxMain: p.is_cx_main !== null && p.is_cx_main !== undefined ? Boolean(p.is_cx_main) : undefined,
      }));
    } else if (p.part_type === 'ratchet') {
      customRatchets.push(stripNullish({
        ...common,
        sides: p.sides !== null && p.sides !== undefined ? Number(p.sides) : undefined,
        heightMm: p.height_mm !== null && p.height_mm !== undefined ? Number(p.height_mm) : undefined,
        burstResistance: p.burst_resistance ?? undefined,
      }));
    } else if (p.part_type === 'bit') {
      customBits.push(stripNullish({
        ...common,
        shortCode: p.short_code,
        archetype: p.archetype,
        xDashSpeed: p.x_dash_speed !== null && p.x_dash_speed !== undefined ? Number(p.x_dash_speed) : undefined,
        staminaRating: p.stamina_rating !== null && p.stamina_rating !== undefined ? Number(p.stamina_rating) : undefined,
        burstResistance: p.burst_resistance ?? undefined,
      }));
    }
  }

  const metaSettings = metaSettingsRes.recordset[0];
  const defaultMeta = createAccountState().metaSnapshot;
  const metaCombos = metaCombosRes.recordset.map((mc) => stripNullish({
    id: mc.id,
    name: mc.name,
    tier: mc.tier,
    line: mc.line,
    archetype: mc.archetype,
    spin: mc.spin,
    bladeName: mc.blade_name,
    cxLockChip: mc.cx_lock_chip ?? undefined,
    cxOverBlade: mc.cx_over_blade ?? undefined,
    cxAssistBlade: mc.cx_assist_blade ?? undefined,
    ratchetName: mc.ratchet_name,
    bitName: mc.bit_name,
    metaSharePercent: Number(mc.meta_share_percent),
    winCondition: mc.win_condition,
    strengths: JSON.parse(mc.strengths_json),
    counters: JSON.parse(mc.counters_json),
    recommendedLaunch: mc.recommended_launch,
    recommendedStadium: mc.recommended_stadium,
    difficulty: mc.difficulty,
    updatedAt: mc.updated_at,
  }));
  const metaDecks = metaDecksRes.recordset.map((md) => ({
    id: md.id,
    title: md.title,
    description: md.description,
    tier: md.tier,
    comboIds: JSON.parse(md.combo_ids_json),
    strategyNotes: md.strategy_notes,
  }));

  const metaSnapshot = metaCombos.length > 0
    ? {
        version: metaSettings?.version ?? defaultMeta.version,
        lastUpdated: metaSettings?.last_updated ?? defaultMeta.lastUpdated,
        sourceLabel: metaSettings?.source_label ?? defaultMeta.sourceLabel,
        combos: metaCombos,
        decks: metaDecks,
      }
    : defaultMeta;

  let fieldDraft;
  let matchDraft;
  for (const d of draftsRes.recordset) {
    if (d.draft_type === 'field') fieldDraft = JSON.parse(d.payload_json);
    else if (d.draft_type === 'match') matchDraft = JSON.parse(d.payload_json);
  }

  const state = stripNullish({
    combos,
    matches,
    decks,
    inventory,
    metaSnapshot,
    customBlades,
    customRatchets,
    customBits,
    metaFeedUrl: metaSettings?.feed_url ?? '',
    fieldDraft,
    matchDraft,
  });

  return {
    revision,
    data: state,
    updatedAt: userRow.updatedAt,
  };
}

async function insertInChunks(driver, transaction, tableSql, columns, rows, bindRow) {
  if (rows.length === 0) return;
  const chunkSize = Math.max(1, Math.floor(1500 / columns.length));
  for (let offset = 0; offset < rows.length; offset += chunkSize) {
    const slice = rows.slice(offset, offset + chunkSize);
    const request = new driver.Request(transaction);
    const valuesSql = slice
      .map((row, index) => `(${bindRow(request, row, index).join(', ')})`)
      .join(', ');
    await request.query(`INSERT INTO ${tableSql} (${columns.join(', ')}) VALUES ${valuesSql}`);
  }
}

export async function writeSnapshot(db, userId, expected, state, email, targetRevision, customUpdatedAt) {
  const driver = driverOf(db);
  const updatedAt = customUpdatedAt || new Date().toISOString();
  const nextRevision = targetRevision ?? expected + 1;
  const transaction = new driver.Transaction(db);
  let activeTx = false;

  try {
    await transaction.begin();
    activeTx = true;

    if (expected === 0) {
      await new driver.Request(transaction)
        .input('userId', sql.NVarChar(255), userId)
        .input('email', sql.NVarChar(320), email ?? '')
        .input('nowIso', sql.NVarChar(64), updatedAt)
        .query(`
          IF NOT EXISTS (SELECT 1 FROM dbo.users WHERE user_id = @userId)
            INSERT INTO dbo.users (user_id, email, revision, created_at, updated_at)
            VALUES (@userId, @email, 0, @nowIso, @nowIso);
        `);
    }

    const lockResult = await new driver.Request(transaction)
      .input('next', sql.BigInt, nextRevision)
      .input('updatedAt', sql.NVarChar(64), updatedAt)
      .input('userId', sql.NVarChar(255), userId)
      .input('expected', sql.BigInt, expected)
      .input('email', sql.NVarChar(320), email ?? null)
      .query(`
        UPDATE dbo.users
        SET revision = @next,
            email = COALESCE(@email, email),
            updated_at = @updatedAt
        OUTPUT INSERTED.revision
        WHERE user_id = @userId AND revision = @expected
      `);

    if (lockResult.recordset.length === 0) {
      await transaction.rollback();
      activeTx = false;
      return null;
    }

    const deleteTables = [
      'dbo.match_rounds',
      'dbo.matches',
      'dbo.decks',
      'dbo.combos',
      'dbo.inventory_items',
      'dbo.custom_parts',
      'dbo.meta_decks',
      'dbo.meta_combos',
      'dbo.meta_settings',
      'dbo.user_drafts',
    ];
    for (const table of deleteTables) {
      await new driver.Request(transaction)
        .input('userId', sql.NVarChar(255), userId)
        .query(`DELETE FROM ${table} WHERE user_id = @userId`);
    }

    await insertInChunks(
      driver,
      transaction,
      'dbo.combos',
      [
        'user_id', 'id', 'sort_order', 'name', 'line', 'blade_id', 'blade_name',
        'cx_lock_chip', 'cx_over_blade', 'cx_assist_blade', 'ratchet_id', 'ratchet_name',
        'bit_id', 'bit_name', 'archetype', 'spin', 'total_weight_grams', 'source',
        'meta_tier', 'notes', 'created_at',
      ],
      state.combos.map((item, sortOrder) => ({ item, sortOrder })),
      (req, { item, sortOrder }, i) => {
        req.input(`u${i}`, sql.NVarChar(255), userId);
        req.input(`id${i}`, sql.NVarChar(128), item.id);
        req.input(`so${i}`, sql.Int, sortOrder);
        req.input(`nm${i}`, sql.NVarChar(200), item.name);
        req.input(`ln${i}`, sql.NVarChar(10), item.line);
        req.input(`bid${i}`, sql.NVarChar(128), item.bladeId);
        req.input(`bnm${i}`, sql.NVarChar(128), item.bladeName);
        req.input(`lc${i}`, sql.NVarChar(128), item.cxLockChip ?? null);
        req.input(`ob${i}`, sql.NVarChar(128), item.cxOverBlade ?? null);
        req.input(`ab${i}`, sql.NVarChar(128), item.cxAssistBlade ?? null);
        req.input(`rid${i}`, sql.NVarChar(128), item.ratchetId);
        req.input(`rnm${i}`, sql.NVarChar(128), item.ratchetName);
        req.input(`tid${i}`, sql.NVarChar(128), item.bitId);
        req.input(`tnm${i}`, sql.NVarChar(128), item.bitName);
        req.input(`ar${i}`, sql.NVarChar(32), item.archetype);
        req.input(`sp${i}`, sql.NVarChar(16), item.spin);
        req.input(`wt${i}`, sql.Float, item.totalWeightGrams ?? null);
        req.input(`sr${i}`, sql.NVarChar(16), item.source ?? 'personal');
        req.input(`mt${i}`, sql.NVarChar(16), item.metaTier ?? null);
        req.input(`nt${i}`, sql.NVarChar(sql.MAX), item.notes ?? null);
        req.input(`ca${i}`, sql.NVarChar(64), item.createdAt ?? updatedAt);
        return [
          `@u${i}`, `@id${i}`, `@so${i}`, `@nm${i}`, `@ln${i}`, `@bid${i}`, `@bnm${i}`,
          `@lc${i}`, `@ob${i}`, `@ab${i}`, `@rid${i}`, `@rnm${i}`, `@tid${i}`, `@tnm${i}`,
          `@ar${i}`, `@sp${i}`, `@wt${i}`, `@sr${i}`, `@mt${i}`, `@nt${i}`, `@ca${i}`,
        ];
      },
    );

    await insertInChunks(
      driver,
      transaction,
      'dbo.decks',
      ['user_id', 'id', 'sort_order', 'name', 'slot1_combo_id', 'slot2_combo_id', 'slot3_combo_id', 'notes', 'created_at'],
      state.decks.map((item, sortOrder) => ({ item, sortOrder })),
      (req, { item, sortOrder }, i) => {
        req.input(`u${i}`, sql.NVarChar(255), userId);
        req.input(`id${i}`, sql.NVarChar(128), item.id);
        req.input(`so${i}`, sql.Int, sortOrder);
        req.input(`nm${i}`, sql.NVarChar(200), item.name);
        req.input(`s1${i}`, sql.NVarChar(128), item.comboIds[0]);
        req.input(`s2${i}`, sql.NVarChar(128), item.comboIds[1]);
        req.input(`s3${i}`, sql.NVarChar(128), item.comboIds[2]);
        req.input(`nt${i}`, sql.NVarChar(sql.MAX), item.notes ?? null);
        req.input(`ca${i}`, sql.NVarChar(64), item.createdAt ?? updatedAt);
        return [`@u${i}`, `@id${i}`, `@so${i}`, `@nm${i}`, `@s1${i}`, `@s2${i}`, `@s3${i}`, `@nt${i}`, `@ca${i}`];
      },
    );

    await insertInChunks(
      driver,
      transaction,
      'dbo.matches',
      ['user_id', 'id', 'sort_order', 'match_date', 'format', 'stadium', 'tag', 'my_score', 'opponent_score', 'winner', 'opponent_name', 'notes'],
      state.matches.map((item, sortOrder) => ({ item, sortOrder })),
      (req, { item, sortOrder }, i) => {
        req.input(`u${i}`, sql.NVarChar(255), userId);
        req.input(`id${i}`, sql.NVarChar(128), item.id);
        req.input(`so${i}`, sql.Int, sortOrder);
        req.input(`dt${i}`, sql.NVarChar(64), item.date);
        req.input(`fm${i}`, sql.NVarChar(32), item.format);
        req.input(`st${i}`, sql.NVarChar(64), item.stadium);
        req.input(`tg${i}`, sql.NVarChar(32), item.tag);
        req.input(`ms${i}`, sql.Int, item.myScore);
        req.input(`os${i}`, sql.Int, item.opponentScore);
        req.input(`wn${i}`, sql.NVarChar(16), item.winner);
        req.input(`on${i}`, sql.NVarChar(200), item.opponentName ?? null);
        req.input(`nt${i}`, sql.NVarChar(sql.MAX), item.notes ?? null);
        return [`@u${i}`, `@id${i}`, `@so${i}`, `@dt${i}`, `@fm${i}`, `@st${i}`, `@tg${i}`, `@ms${i}`, `@os${i}`, `@wn${i}`, `@on${i}`, `@nt${i}`];
      },
    );

    const roundRows = [];
    for (const match of state.matches) {
      match.rounds.forEach((round, roundOrder) => {
        roundRows.push({ matchId: match.id, roundOrder, round });
      });
    }
    await insertInChunks(
      driver,
      transaction,
      'dbo.match_rounds',
      [
        'user_id', 'match_id', 'round_order', 'id', 'my_combo_id', 'my_combo_name',
        'opponent_blade_name', 'opponent_combo_name', 'opponent_archetype',
        'combo_snapshot_json', 'winner', 'finish_type', 'points_awarded', 'notes',
      ],
      roundRows,
      (req, { matchId, roundOrder, round }, i) => {
        req.input(`u${i}`, sql.NVarChar(255), userId);
        req.input(`mid${i}`, sql.NVarChar(128), matchId);
        req.input(`ro${i}`, sql.Int, roundOrder);
        req.input(`id${i}`, sql.NVarChar(128), round.id);
        req.input(`mc${i}`, sql.NVarChar(128), round.myComboId);
        req.input(`mn${i}`, sql.NVarChar(200), round.myComboName);
        req.input(`ob${i}`, sql.NVarChar(128), round.opponentBladeName);
        req.input(`oc${i}`, sql.NVarChar(200), round.opponentComboName);
        req.input(`oa${i}`, sql.NVarChar(32), round.opponentArchetype ?? null);
        req.input(`cs${i}`, sql.NVarChar(sql.MAX), round.comboSnapshot ? JSON.stringify(round.comboSnapshot) : null);
        req.input(`wn${i}`, sql.NVarChar(16), round.winner);
        req.input(`ft${i}`, sql.NVarChar(32), round.finishType);
        req.input(`pa${i}`, sql.Int, round.pointsAwarded);
        req.input(`nt${i}`, sql.NVarChar(sql.MAX), round.notes ?? null);
        return [
          `@u${i}`, `@mid${i}`, `@ro${i}`, `@id${i}`, `@mc${i}`, `@mn${i}`,
          `@ob${i}`, `@oc${i}`, `@oa${i}`, `@cs${i}`, `@wn${i}`, `@ft${i}`, `@pa${i}`, `@nt${i}`,
        ];
      },
    );

    const inventoryRows = [];
    for (const partId of new Set(state.inventory.ownedBladeIds)) {
      inventoryRows.push({ itemType: 'blade', partId, quantity: 1 });
    }
    for (const partId of new Set(state.inventory.ownedRatchetIds)) {
      inventoryRows.push({ itemType: 'ratchet', partId, quantity: 1 });
    }
    for (const partId of new Set(state.inventory.ownedBitIds)) {
      inventoryRows.push({ itemType: 'bit', partId, quantity: 1 });
    }
    for (const [partId, quantity] of Object.entries(state.inventory.cxQuantities ?? {})) {
      inventoryRows.push({ itemType: 'cx', partId, quantity });
    }
    await insertInChunks(
      driver,
      transaction,
      'dbo.inventory_items',
      ['user_id', 'item_type', 'part_id', 'quantity'],
      inventoryRows,
      (req, row, i) => {
        req.input(`u${i}`, sql.NVarChar(255), userId);
        req.input(`tp${i}`, sql.NVarChar(16), row.itemType);
        req.input(`pid${i}`, sql.NVarChar(128), row.partId);
        req.input(`qt${i}`, sql.Int, row.quantity);
        return [`@u${i}`, `@tp${i}`, `@pid${i}`, `@qt${i}`];
      },
    );

    const customRows = [
      ...state.customBlades.map((part, sortOrder) => ({ partType: 'blade', sortOrder, part })),
      ...state.customRatchets.map((part, sortOrder) => ({ partType: 'ratchet', sortOrder, part })),
      ...state.customBits.map((part, sortOrder) => ({ partType: 'bit', sortOrder, part })),
    ];
    await insertInChunks(
      driver,
      transaction,
      'dbo.custom_parts',
      [
        'user_id', 'part_type', 'id', 'sort_order', 'name', 'line', 'archetype', 'spin',
        'short_code', 'weight_grams', 'tier', 'release_code', 'is_cx_main', 'sides',
        'height_mm', 'burst_resistance', 'x_dash_speed', 'stamina_rating', 'notes',
      ],
      customRows,
      (req, { partType, sortOrder, part }, i) => {
        req.input(`u${i}`, sql.NVarChar(255), userId);
        req.input(`pt${i}`, sql.NVarChar(16), partType);
        req.input(`id${i}`, sql.NVarChar(128), part.id);
        req.input(`so${i}`, sql.Int, sortOrder);
        req.input(`nm${i}`, sql.NVarChar(200), part.name);
        req.input(`ln${i}`, sql.NVarChar(10), part.line ?? null);
        req.input(`ar${i}`, sql.NVarChar(32), part.archetype ?? null);
        req.input(`sp${i}`, sql.NVarChar(16), part.spin ?? null);
        req.input(`sc${i}`, sql.NVarChar(32), part.shortCode ?? null);
        req.input(`wt${i}`, sql.Float, part.weightGrams ?? null);
        req.input(`tr${i}`, sql.NVarChar(16), part.tier ?? null);
        req.input(`rc${i}`, sql.NVarChar(64), part.releaseCode ?? null);
        req.input(`cx${i}`, sql.Bit, part.isCxMain === undefined ? null : part.isCxMain ? 1 : 0);
        req.input(`sd${i}`, sql.Int, part.sides ?? null);
        req.input(`hm${i}`, sql.Float, part.heightMm ?? null);
        req.input(`br${i}`, sql.NVarChar(32), part.burstResistance ?? null);
        req.input(`xd${i}`, sql.Int, part.xDashSpeed ?? null);
        req.input(`sr${i}`, sql.Int, part.staminaRating ?? null);
        req.input(`nt${i}`, sql.NVarChar(sql.MAX), part.notes ?? '');
        return [
          `@u${i}`, `@pt${i}`, `@id${i}`, `@so${i}`, `@nm${i}`, `@ln${i}`, `@ar${i}`, `@sp${i}`,
          `@sc${i}`, `@wt${i}`, `@tr${i}`, `@rc${i}`, `@cx${i}`, `@sd${i}`, `@hm${i}`, `@br${i}`,
          `@xd${i}`, `@sr${i}`, `@nt${i}`,
        ];
      },
    );

    await new driver.Request(transaction)
      .input('userId', sql.NVarChar(255), userId)
      .input('version', sql.NVarChar(64), state.metaSnapshot.version)
      .input('lastUpdated', sql.NVarChar(64), state.metaSnapshot.lastUpdated)
      .input('sourceLabel', sql.NVarChar(255), state.metaSnapshot.sourceLabel)
      .input('feedUrl', sql.NVarChar(1000), state.metaFeedUrl ?? '')
      .query(`
        INSERT INTO dbo.meta_settings (user_id, version, last_updated, source_label, feed_url)
        VALUES (@userId, @version, @lastUpdated, @sourceLabel, @feedUrl)
      `);

    await insertInChunks(
      driver,
      transaction,
      'dbo.meta_combos',
      [
        'user_id', 'id', 'sort_order', 'name', 'tier', 'line', 'archetype', 'spin',
        'blade_name', 'cx_lock_chip', 'cx_over_blade', 'cx_assist_blade', 'ratchet_name',
        'bit_name', 'meta_share_percent', 'win_condition', 'strengths_json', 'counters_json',
        'recommended_launch', 'recommended_stadium', 'difficulty', 'updated_at',
      ],
      state.metaSnapshot.combos.map((item, sortOrder) => ({ item, sortOrder })),
      (req, { item, sortOrder }, i) => {
        req.input(`u${i}`, sql.NVarChar(255), userId);
        req.input(`id${i}`, sql.NVarChar(128), item.id);
        req.input(`so${i}`, sql.Int, sortOrder);
        req.input(`nm${i}`, sql.NVarChar(200), item.name);
        req.input(`tr${i}`, sql.NVarChar(16), item.tier);
        req.input(`ln${i}`, sql.NVarChar(10), item.line);
        req.input(`ar${i}`, sql.NVarChar(32), item.archetype);
        req.input(`sp${i}`, sql.NVarChar(16), item.spin);
        req.input(`bn${i}`, sql.NVarChar(128), item.bladeName);
        req.input(`lc${i}`, sql.NVarChar(128), item.cxLockChip ?? null);
        req.input(`ob${i}`, sql.NVarChar(128), item.cxOverBlade ?? null);
        req.input(`ab${i}`, sql.NVarChar(128), item.cxAssistBlade ?? null);
        req.input(`rn${i}`, sql.NVarChar(128), item.ratchetName);
        req.input(`tn${i}`, sql.NVarChar(128), item.bitName);
        req.input(`ms${i}`, sql.Float, item.metaSharePercent);
        req.input(`wc${i}`, sql.NVarChar(sql.MAX), item.winCondition);
        req.input(`sj${i}`, sql.NVarChar(sql.MAX), JSON.stringify(item.strengths));
        req.input(`cj${i}`, sql.NVarChar(sql.MAX), JSON.stringify(item.counters));
        req.input(`rl${i}`, sql.NVarChar(500), item.recommendedLaunch);
        req.input(`rs${i}`, sql.NVarChar(64), item.recommendedStadium);
        req.input(`df${i}`, sql.NVarChar(32), item.difficulty);
        req.input(`ua${i}`, sql.NVarChar(64), item.updatedAt);
        return [
          `@u${i}`, `@id${i}`, `@so${i}`, `@nm${i}`, `@tr${i}`, `@ln${i}`, `@ar${i}`, `@sp${i}`,
          `@bn${i}`, `@lc${i}`, `@ob${i}`, `@ab${i}`, `@rn${i}`, `@tn${i}`, `@ms${i}`, `@wc${i}`,
          `@sj${i}`, `@cj${i}`, `@rl${i}`, `@rs${i}`, `@df${i}`, `@ua${i}`,
        ];
      },
    );

    await insertInChunks(
      driver,
      transaction,
      'dbo.meta_decks',
      ['user_id', 'id', 'sort_order', 'title', 'description', 'tier', 'combo_ids_json', 'strategy_notes'],
      state.metaSnapshot.decks.map((item, sortOrder) => ({ item, sortOrder })),
      (req, { item, sortOrder }, i) => {
        req.input(`u${i}`, sql.NVarChar(255), userId);
        req.input(`id${i}`, sql.NVarChar(128), item.id);
        req.input(`so${i}`, sql.Int, sortOrder);
        req.input(`tt${i}`, sql.NVarChar(255), item.title);
        req.input(`ds${i}`, sql.NVarChar(sql.MAX), item.description);
        req.input(`tr${i}`, sql.NVarChar(16), item.tier);
        req.input(`cj${i}`, sql.NVarChar(sql.MAX), JSON.stringify(item.comboIds));
        req.input(`sn${i}`, sql.NVarChar(sql.MAX), item.strategyNotes);
        return [`@u${i}`, `@id${i}`, `@so${i}`, `@tt${i}`, `@ds${i}`, `@tr${i}`, `@cj${i}`, `@sn${i}`];
      },
    );

    const drafts = [];
    if (state.fieldDraft) drafts.push({ draftType: 'field', payload: JSON.stringify(state.fieldDraft) });
    if (state.matchDraft) drafts.push({ draftType: 'match', payload: JSON.stringify(state.matchDraft) });
    await insertInChunks(
      driver,
      transaction,
      'dbo.user_drafts',
      ['user_id', 'draft_type', 'payload_json', 'updated_at'],
      drafts,
      (req, row, i) => {
        req.input(`u${i}`, sql.NVarChar(255), userId);
        req.input(`dt${i}`, sql.NVarChar(16), row.draftType);
        req.input(`pj${i}`, sql.NVarChar(sql.MAX), row.payload);
        req.input(`ua${i}`, sql.NVarChar(64), updatedAt);
        return [`@u${i}`, `@dt${i}`, `@pj${i}`, `@ua${i}`];
      },
    );

    await transaction.commit();
    activeTx = false;
    return { revision: Number(lockResult.recordset[0].revision), updatedAt };
  } catch (error) {
    if (activeTx) {
      try { await transaction.rollback(); } catch { /* already rolled back */ }
    }
    throw error;
  }
}
