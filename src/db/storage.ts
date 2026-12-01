import { inspectAssembly } from '../engine/assembly';
import { assertTextLimit, BACKUP_INPUT_LIMIT, META_INPUT_LIMIT } from './inputLimits';
import { LATEST_META_SNAPSHOT } from '../data/meta';
import { BIT_PARTS, BLADE_PARTS, RATCHET_PARTS, matchesPart, catalogueById, CX_LOCK_CHIPS, CX_ASSIST_BLADES, CX_OVER_BLADES } from '../data/parts';
import { SEED_COMBOS, SEED_DECKS, SEED_MATCHES } from '../data/seed';
import {
  FieldDraft,
  BeyArchetype,
  BeyCombo,
  BitPart,
  BladePart,
  Deck3on3,
  MatchRecord,
  MetaComboEntry,
  MetaSnapshot,
  MetaTier,
  RatchetPart,
  UserInventory,
} from '../types/beyblade';

const DB_NAME = 'beylab_x_db';
const DB_VERSION = 1;
const STORE_KV = 'kv_store';

export interface AppPersistedState {
  fieldDraft?: FieldDraft;
  combos: BeyCombo[];
  matches: MatchRecord[];
  decks: Deck3on3[];
  inventory: UserInventory;
  metaSnapshot: MetaSnapshot;
  customBlades: BladePart[];
  customRatchets: RatchetPart[];
  customBits: BitPart[];
  metaFeedUrl: string;
}

export const DEFAULT_INVENTORY: UserInventory = {
  ownedBladeIds: [
    'blade-wizard-rod',
    'blade-shark-scale',
    'blade-cobalt-dragoon',
    'blade-phoenix-wing',
    'blade-silver-wolf',
  ],
  ownedRatchetIds: ['ratchet-1-60', 'ratchet-3-60', 'ratchet-5-60', 'ratchet-9-60'],
  ownedBitIds: ['bit-hexa', 'bit-low-rush', 'bit-elevate', 'bit-free-ball', 'bit-rush'],
};

export function createDefaultState(): AppPersistedState {
  return mergeWithDefaults({});
}

function seedState(): AppPersistedState {
  return {
    combos: SEED_COMBOS,
    matches: SEED_MATCHES,
    decks: SEED_DECKS,
    inventory: DEFAULT_INVENTORY,
    metaSnapshot: LATEST_META_SNAPSHOT,
    customBlades: [],
    customRatchets: [],
    customBits: [],
    metaFeedUrl: '',
  };
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(new Error('IndexedDB is not supported'));
      return;
    }
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_KV)) {
        db.createObjectStore(STORE_KV);
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('Failed to open IndexedDB'));
  });
}

const STATE_KEY = 'beylab_x_state_v1';

const FALLBACK_KEY = STATE_KEY + '_pending';

export async function loadAppState(): Promise<AppPersistedState> {
  try {
    const pending = localStorage.getItem(FALLBACK_KEY);
    if (pending) return mergeWithDefaults(JSON.parse(pending));
  } catch {
    // IndexedDB may still contain a readable copy.
  }
  try {
    const db = await openDb();
    const result = await new Promise<AppPersistedState | undefined>((resolve, reject) => {
      const tx = db.transaction(STORE_KV, 'readonly');
      const store = tx.objectStore(STORE_KV);
      const req = store.get(STATE_KEY);
      req.onsuccess = () => resolve(req.result as AppPersistedState | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (result) {
      return mergeWithDefaults(result);
    }
  } catch {
    // The browser may restrict access to IndexedDB.
  }
  try {
    const raw = localStorage.getItem(STATE_KEY);
    if (raw) return mergeWithDefaults(JSON.parse(raw));
  } catch {
    // Start with the bundled data when no readable backup is available.
  }
  return createDefaultState();
}

let pendingSave = Promise.resolve();
export function saveAppState(state: AppPersistedState): Promise<void> {
  const next = pendingSave.then(() => persistState(state));
  pendingSave = next.catch(() => undefined);
  return next;
}

async function persistState(state: AppPersistedState) {
  try {
    const db = await openDb();
    try {
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction(STORE_KV, 'readwrite');
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error);
        tx.objectStore(STORE_KV).put(state, STATE_KEY);
      });
    } finally {
      db.close();
    }
  } catch {
    localStorage.setItem(FALLBACK_KEY, JSON.stringify(state));
    return;
  }
  try {
    localStorage.removeItem(FALLBACK_KEY);
  } catch {
    /* IndexedDB committed. */
  }
}

function mergeWithDefaults(partial: Partial<AppPersistedState>): AppPersistedState {
  const defaults = seedState();
  let metaSnapshot = partial.metaSnapshot ?? defaults.metaSnapshot;
  if (
    partial.metaSnapshot &&
    partial.metaSnapshot.sourceLabel === LATEST_META_SNAPSHOT.sourceLabel &&
    partial.metaSnapshot.version < LATEST_META_SNAPSHOT.version
  ) {
    metaSnapshot = LATEST_META_SNAPSHOT;
  }
  const restored: AppPersistedState = {
    combos: Array.isArray(partial.combos) ? partial.combos : defaults.combos,
    matches: Array.isArray(partial.matches) ? partial.matches : defaults.matches,
    decks: Array.isArray(partial.decks) ? partial.decks : defaults.decks,
    fieldDraft: partial.fieldDraft,
    inventory: { cxQuantities: {}, ...(partial.inventory ?? defaults.inventory) },
    metaSnapshot,
    customBlades: Array.isArray(partial.customBlades) ? partial.customBlades : [],
    customRatchets: Array.isArray(partial.customRatchets) ? partial.customRatchets : [],
    customBits: Array.isArray(partial.customBits) ? partial.customBits : [],
    metaFeedUrl: typeof partial.metaFeedUrl === 'string' ? partial.metaFeedUrl : '',
  };
  const parts = getAllParts(restored);
  const canonicalBladeId = (id: string) => id === 'blade-cx-emperor-blast' ? 'blade-cx-pegasus-blast' : id;
  restored.inventory = {...restored.inventory, ownedBladeIds: [...new Set(restored.inventory.ownedBladeIds.map(canonicalBladeId))]};
  function migrateCombo(combo: BeyCombo): BeyCombo {
    const bladeId = canonicalBladeId(combo.bladeId);
    const blade = parts.blades.find(p => p.id === bladeId);
    if (!blade || !catalogueById.has(bladeId)) return combo;
    const next = {...combo, bladeId, bladeName: blade.name};
    const modules = inspectAssembly(next, parts, restored.inventory);
    return {...next, totalWeightGrams: modules.weight};
  }
  const migrateRound = (round: MatchRecord['rounds'][number]) => round.comboSnapshot
    ? {...round, comboSnapshot: migrateCombo(round.comboSnapshot)} : round;
  restored.combos = restored.combos.map(migrateCombo);
  restored.matches = restored.matches.map(m => ({...m, rounds: m.rounds.map(migrateRound)}));
  if (restored.fieldDraft) restored.fieldDraft = {...restored.fieldDraft, combos: restored.fieldDraft.combos.map(migrateCombo), rounds: restored.fieldDraft.rounds.map(migrateRound)};
  return restored;
}

export interface BackupPayload {
  app: 'BeyLabX';
  schemaVersion: 1;
  exportedAt: string;
  data: AppPersistedState;
}

export function createExportJson(state: AppPersistedState): string {
  const payload: BackupPayload = {
    app: 'BeyLabX',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    data: state,
  };
  return JSON.stringify(payload, null, 2);
}

type JsonObject = Record<string, unknown>;
const object = (value: unknown): value is JsonObject =>
  !!value && typeof value === 'object' && !Array.isArray(value);
const strings = (value: unknown): value is string[] =>
  Array.isArray(value) && value.every((item) => typeof item === 'string');
const textFields = (v: JsonObject, keys: string[]) =>
  keys.every((key) => typeof v[key] === 'string');
const optionalText = (v: JsonObject, keys: string[]) =>
  keys.every((key) => v[key] === undefined || typeof v[key] === 'string');
const list = (value: unknown, valid: (item: unknown) => boolean) =>
  Array.isArray(value) && value.every(valid);
const buildKeys = [
  'id',
  'name',
  'line',
  'bladeName',
  'ratchetName',
  'bitName',
  'spin',
  'archetype',
];
const cxKeys = ['cxAssistBlade', 'cxLockChip', 'cxOverBlade'];
const combo = (v: unknown) =>
  object(v) &&
  textFields(v, [...buildKeys, 'bladeId', 'ratchetId', 'bitId']) &&
  optionalText(v, cxKeys) &&
  (v.totalWeightGrams === undefined || Number.isFinite(v.totalWeightGrams)) &&
  optionalText(v, ['notes', 'metaTier']);
const round = (v: unknown) =>
  object(v) &&
  textFields(v, ['id', 'myComboId', 'myComboName', 'opponentBladeName', 'opponentComboName']) &&
  ['me', 'opponent', 'draw'].includes(String(v.winner)) &&
  ['Xtreme', 'Burst', 'Over', 'Spin', 'Draw'].includes(String(v.finishType)) &&
  Number.isFinite(v.pointsAwarded) &&
  (!v.comboSnapshot || combo(v.comboSnapshot));
const deck = (v: unknown) =>
  object(v) && textFields(v, ['id', 'name']) && strings(v.comboIds) && v.comboIds.length === 3;
const match = (v: unknown) =>
  object(v) &&
  textFields(v, ['id', 'date', 'format', 'stadium', 'tag', 'winner']) &&
  optionalText(v, ['opponentName', 'notes']) &&
  Number.isFinite(v.myScore) &&
  Number.isFinite(v.opponentScore) &&
  list(v.rounds, round);
const metaCombo = (v: unknown) =>
  object(v) &&
  textFields(v, [
    ...buildKeys,
    'tier',
    'winCondition',
    'recommendedLaunch',
    'recommendedStadium',
    'difficulty',
    'updatedAt',
  ]) &&
  optionalText(v, cxKeys) &&
  strings(v.strengths) &&
  strings(v.counters) &&
  Number.isFinite(v.metaSharePercent);

export function parseImportJson(rawJson: string): AppPersistedState {
  assertTextLimit(rawJson, BACKUP_INPUT_LIMIT);
  const parsed: unknown = JSON.parse(rawJson);
  const invalid = () => new Error('Tệp sao lưu BeyLab X không hợp lệ.');
  if (!object(parsed)) throw invalid();
  if ('data' in parsed && (parsed.app !== 'BeyLabX' || parsed.schemaVersion !== 1)) throw invalid();
  const data = 'data' in parsed ? parsed.data : parsed;
  if (
    !object(data) ||
    !list(data.combos, combo) ||
    !list(data.matches, match) ||
    !list(data.decks, deck)
  )
    throw invalid();
  const inv = data.inventory;
  if (!object(inv) || ![inv.ownedBladeIds, inv.ownedRatchetIds, inv.ownedBitIds].every(strings))
    throw invalid();
  if (
    inv.cxQuantities !== undefined &&
    (!object(inv.cxQuantities) ||
      !Object.values(inv.cxQuantities).every(
        (n) => typeof n === 'number' && Number.isSafeInteger(n) && n >= 0,
      ))
  )
    throw invalid();
  const draft = data.fieldDraft;
  if (
    draft !== undefined &&
    (!object(draft) ||
      !textFields(draft, ['id', 'deckName', 'format', 'stadium']) ||
      !Array.isArray(draft.combos) ||
      draft.combos.length !== 3 ||
      !draft.combos.every(combo) ||
      !list(draft.rounds, round))
  )
    throw invalid();
  for (const key of ['customBlades','customRatchets','customBits']) {
    if (data[key] !== undefined && !list(data[key], v => object(v) && textFields(v,['id','name','notes']) &&
      (v.weightGrams === undefined || Number.isFinite(v.weightGrams)) &&
      (key !== 'customBlades' || textFields(v,['line','spin','archetype'])) &&
      (key !== 'customBits' || textFields(v,['shortCode','archetype'])))) throw invalid();
  }
  const metaSnapshot = validateMetaSnapshot(data.metaSnapshot);
  return mergeWithDefaults({ ...data, metaSnapshot });
}

export function validateMetaSnapshotJson(rawJson: string): MetaSnapshot {
  assertTextLimit(rawJson, META_INPUT_LIMIT);
  return validateMetaSnapshot(JSON.parse(rawJson));
}

function validateMetaSnapshot(input: unknown): MetaSnapshot {
  const parsed = input as Partial<MetaSnapshot>;
  if (
    !object(parsed) ||
    !Array.isArray(parsed.combos) ||
    !parsed.combos.length ||
    !parsed.combos.every(metaCombo) ||
    !optionalText(parsed, ['version', 'lastUpdated', 'sourceLabel']) ||
    (parsed.decks !== undefined &&
      !list(
        parsed.decks,
        (v) =>
          object(v) &&
          textFields(v, ['id', 'title', 'description', 'tier', 'strategyNotes']) &&
          strings(v.comboIds),
      ))
  ) {
    throw new Error('Dữ liệu Meta thiếu trường hoặc sai định dạng.');
  }
  return {
    version: parsed.version || `Custom-${new Date().toISOString().slice(0, 10)}`,
    lastUpdated: parsed.lastUpdated || new Date().toISOString().slice(0, 10),
    sourceLabel: parsed.sourceLabel || 'Cập nhật thủ công / Custom Feed',
    combos: parsed.combos,
    decks: Array.isArray(parsed.decks) ? parsed.decks : LATEST_META_SNAPSHOT.decks,
  };
}

export function parseQuickMetaText(rawText: string): MetaSnapshot {
  assertTextLimit(rawText, META_INPUT_LIMIT);
  const lines = rawText
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#') && !l.startsWith('//'));

  if (lines.length === 0) {
    throw new Error('Vui lòng nhập ít nhất 1 dòng combo.');
  }

  const validTiers = new Set<MetaTier>(['SS', 'S', 'A', 'B', 'Rogue']);
  const validArchs = new Set<BeyArchetype>(['Attack', 'Defense', 'Stamina', 'Balance']);
  const today = new Date().toISOString().slice(0, 10);

  const combos: MetaComboEntry[] = lines.map((line, idx) => {
    const segments = line.split('|').map((s) => s.trim());
    let comboTitle = segments[0];
    let tier: MetaTier = 'S';
    let archetype: BeyArchetype | undefined;
    let note = '';

    const tierMatch = comboTitle.match(/\((SS|S|A|B|Rogue)\)\s*$/i);
    if (tierMatch) {
      tier = tierMatch[1].toUpperCase() as MetaTier;
      comboTitle = comboTitle.replace(tierMatch[0], '').trim();
    }

    if (segments[1]) {
      const candidateTier = segments[1].toUpperCase() as MetaTier;
      if (validTiers.has(candidateTier)) tier = candidateTier;
    }
    if (segments[2]) {
      const normalized = segments[2].charAt(0).toUpperCase() + segments[2].slice(1).toLowerCase();
      if (validArchs.has(normalized as BeyArchetype)) {
        archetype = normalized as BeyArchetype;
      }
    }
    if (segments[3]) {
      note = segments[3];
    }

    const ratchetMatch = comboTitle.match(/([0-9M]-\d{2})/i);
    let bladeName = comboTitle, ratchetName = '', bitName = '';
    if (ratchetMatch && ratchetMatch.index !== undefined) {
      bladeName = comboTitle.slice(0,ratchetMatch.index).trim();
      ratchetName = ratchetMatch[1].toUpperCase();
      bitName = comboTitle.slice(ratchetMatch.index + ratchetName.length).trim();
    } else {
      const suffix = [...RATCHET_PARTS.filter(p => catalogueById.get(p.id)?.kind === 'fusion'), ...BIT_PARTS]
        .flatMap(p => [p.name,...(catalogueById.get(p.id)?.aliases ?? [])].map(alias => ({p,alias})))
        .sort((a,b) => b.alias.length-a.alias.length)
        .find(({alias}) => comboTitle.toLowerCase().endsWith(' '+alias.toLowerCase()));
      if (suffix) {
        bladeName = comboTitle.slice(0,-suffix.alias.length).trim();
        if (catalogueById.get(suffix.p.id)?.kind === 'fusion') ratchetName = suffix.p.name;
        else bitName = suffix.p.name;
      }
    }
    let knownBlade = BLADE_PARTS.find(p => matchesPart(p,bladeName));
    const compact = (s: string) => s.replace(/\s+/g,'').toLowerCase();
    let cxLockChip: string | undefined, cxAssistBlade: string | undefined, cxOverBlade: string | undefined;
    const raw = compact(bladeName);
    for (const chip of CX_LOCK_CHIPS) {
      if (!raw.startsWith(compact(chip.name))) continue;
      const remainder = raw.slice(compact(chip.name).length);
      const blade = BLADE_PARTS.find(p => p.line === 'CX' && remainder.startsWith(compact(p.name)));
      if (!blade) continue;
      let tail = remainder.slice(compact(blade.name).length);
      const over = catalogueById.get(blade.id)?.kind === 'metal' ? CX_OVER_BLADES.find(p => tail.startsWith(compact(p.name)) || (tail.length > p.shortCode.length && tail.startsWith(compact(p.shortCode)))) : undefined;
      if (over) tail = tail.slice(tail.startsWith(compact(over.name)) ? compact(over.name).length : over.shortCode.length);
      const assist = CX_ASSIST_BLADES.find(p => compact(p.name) === tail || compact(p.shortCode) === tail);
      if (tail && !assist) continue;
      knownBlade = blade; cxLockChip = chip.name; cxOverBlade = over?.name; cxAssistBlade = assist?.name;
      break;
    }
    const knownBit = BIT_PARTS.find(p => matchesPart(p,bitName));
    const resolvedArchetype: BeyArchetype =
      archetype ?? knownBlade?.archetype ?? knownBit?.archetype ?? 'Balance';

    return {
      id: `quick-meta-${Date.now()}-${idx}`,
      name: comboTitle,
      tier,
      line: knownBlade?.line ?? 'UX',
      archetype: resolvedArchetype,
      spin: knownBlade?.spin ?? 'Right',
      bladeName: knownBlade?.name ?? bladeName,
      cxLockChip, cxOverBlade, cxAssistBlade,
      ratchetName,
      bitName: knownBit?.name ?? bitName,
      metaSharePercent: tier === 'SS' ? 15 : tier === 'S' ? 8 : 4,
      winCondition: note || 'Combo được nhập nhanh từ danh sách Meta.',
      strengths: [note || `${bladeName} phối hợp ${ratchetName} ${knownBit?.name ?? bitName}`],
      counters: ['Theo dõi thêm thực chiến trong mục Benchmark'],
      recommendedLaunch: 'Điều chỉnh góc phóng theo đối thủ',
      recommendedStadium: 'Takara Tomy Xtreme',
      difficulty: 'Trung bình',
      updatedAt: today,
    };
  });

  return {
    version: `Custom-${today}`,
    lastUpdated: today,
    sourceLabel: 'Nhập nhanh từ danh sách cá nhân',
    combos,
    decks: LATEST_META_SNAPSHOT.decks,
  };
}

export function getAllParts(state: AppPersistedState) {
  return {
    blades: [...BLADE_PARTS, ...state.customBlades],
    ratchets: [...RATCHET_PARTS, ...state.customRatchets],
    bits: [...BIT_PARTS, ...state.customBits],
  };
}
