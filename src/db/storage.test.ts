import { describe, expect, it } from 'vitest';
import {
  createDefaultState,
  createExportJson,
  parseImportJson,
  parseQuickMetaText,
  validateMetaSnapshotJson,
} from './storage';

describe('Storage & JSON Sync', () => {
  it('preserves the standard match draft in a backup and rejects inconsistent scoring', () => {
    const state = createDefaultState();
    const draft = {
      format: 'FirstTo4', stadium: 'Hasbro Xtreme', tag: 'Giao hữu',
      opponentName: 'Đối thủ', matchNotes: 'Đang chơi', myComboId: state.combos[0].id,
      oppBladeName: 'Wizard Rod', oppComboCustom: 'Wizard Rod 1-60 Hexa',
      oppArchetype: 'Stamina', roundWinner: 'me', rounds: [state.matches[0].rounds[0]],
    } as const;
    const matchDraft = { ...draft, rounds: [...draft.rounds] };
    expect(parseImportJson(createExportJson({ ...state, matchDraft })).matchDraft).toEqual(matchDraft);
    const round = { ...matchDraft.rounds[0], pointsAwarded: 9 };
    expect(() => parseImportJson(createExportJson({
      ...state, matchDraft: { ...matchDraft, rounds: [round] },
    }))).toThrow();
    expect(() => parseImportJson(createExportJson({
      ...state, matches: [{ ...state.matches[0], myScore: 99 }],
    }))).toThrow();
  });

  it('compares numeric Meta versions and rejects feed decks with missing references', () => {
    const state = createDefaultState();
    const old = { ...state.metaSnapshot, version: '2026.9.1' };
    expect(parseImportJson(createExportJson({ ...state, metaSnapshot: old })).metaSnapshot.version)
      .toBe(state.metaSnapshot.version);
    const future = { ...state.metaSnapshot, version: '2026.12.10' };
    expect(parseImportJson(createExportJson({ ...state, metaSnapshot: future })).metaSnapshot.version)
      .toBe(future.version);
    expect(() => validateMetaSnapshotJson(JSON.stringify({
      ...old, decks: [{ ...old.decks[0], comboIds: ['missing', 'other', 'third'] }],
    }))).toThrow();
  });
  it('migrates a legacy CX backup once, including ownership, deck and round snapshots', () => {
    const state = createDefaultState();
    const legacy = { ...state.combos[0], line: 'CX' as const, bladeName: 'Emperor Blast',
      bladeId: 'blade-cx-emperor-blast', cxLockChip: 'Emperor', cxAssistBlade: 'Heavy' };
    const incomplete = { ...legacy, id: 'legacy-rage', name: 'RagnaRage', bladeName: 'RagnaRage',
      bladeId: 'blade-cx-ragnarage', cxLockChip: 'Ragna' };
    state.combos = [legacy, incomplete, ...state.combos.slice(1)];
    state.inventory.ownedBladeIds.push(legacy.bladeId, 'blade-cx-pegasus-blast');
    state.matches[0] = { ...state.matches[0], rounds: state.matches[0].rounds.map(r => ({
      ...r, comboSnapshot: incomplete,
    })) };
    state.fieldDraft = {id: 'old', deckName: 'CX', format: 'FirstTo4', stadium: 'Takara Tomy Xtreme',
      combos: state.combos.slice(0, 3), rounds: state.matches[0].rounds};
    const result = parseImportJson(createExportJson(state));
    expect(result.combos[0]).toMatchObject({id: legacy.id, name: legacy.name, bladeId: 'blade-cx-pegasus-blast', bladeName: 'Blast'});
    expect(result.combos[1].cxOverBlade).toBeUndefined();
    expect(result.combos[1].totalWeightGrams).toBeUndefined();
    expect(result.matches[0].rounds[0].comboSnapshot).toEqual(result.combos[1]);
    expect(result.fieldDraft?.combos[0]).toEqual(result.combos[0]);
    expect(result.inventory.ownedBladeIds.filter(id => id === 'blade-cx-pegasus-blast')).toHaveLength(1);
    expect(result.decks).toEqual(state.decks);
    expect(parseImportJson(createExportJson(result))).toEqual(result);
  });

  it('reads CX modules, integrated slots and regional aliases from Meta text', () => {
    const [cx, fusion, integrated, alias] = parseQuickMetaText(
      'RagnaRage FF9-60FB\nWizard Rod Turbo\nBullet Griffon B\nWand Wizard 9-80HN',
    ).combos;
    expect(cx).toMatchObject({bladeName: 'Rage', cxLockChip: 'Ragna', cxOverBlade: 'Flow', cxAssistBlade: 'Free', bitName: 'Free Ball'});
    expect(fusion).toMatchObject({ratchetName: 'Turbo', bitName: ''});
    expect(integrated).toMatchObject({ratchetName: '', bitName: 'Ball'});
    expect(alias).toMatchObject({bladeName: 'Wizard Rod', ratchetName: '9-80', bitName: 'High Needle'});
  });
  it('round-trips full app state via export and import JSON', () => {
    const original = createDefaultState();
    const json = createExportJson(original);
    const restored = parseImportJson(json);

    expect(restored.combos.length).toBe(original.combos.length);
    expect(restored.matches.length).toBe(original.matches.length);
    expect(restored.metaSnapshot.version).toBe(original.metaSnapshot.version);
  });

  it('validates custom Meta Snapshot JSON and rejects invalid payloads', () => {
    expect(() => validateMetaSnapshotJson('{"combos": []}')).toThrow();
    const valid = validateMetaSnapshotJson(
      JSON.stringify({
        version: '2026.12.2',
        combos: [
          {
            id: 'm-1',
            name: 'Wizard Rod 1-60 Hexa',
            tier: 'SS',
            line: 'UX',
            archetype: 'Stamina',
            spin: 'Right',
            bladeName: 'Wizard Rod',
            ratchetName: '1-60',
            bitName: 'Hexa',
            metaSharePercent: 25,
            winCondition: 'Spin',
            strengths: [],
            counters: [],
            recommendedLaunch: 'Flat',
            recommendedStadium: 'Takara Tomy Xtreme',
            difficulty: 'Dễ',
            updatedAt: '2026-12-01',
          },
        ],
      })
    );
    expect(valid.version).toBe('2026.12.2');
    expect(valid.combos.length).toBe(1);
  });

  it('parses quick-text combo lines into valid MetaSnapshot entries', () => {
    const snap = parseQuickMetaText(
      `Impact Drake 9-60 Low Rush | S | Attack | Đánh văng mạnh\nCobalt Dragoon 5-60 Elevate (SS)`
    );
    expect(snap.combos.length).toBe(2);
    expect(snap.combos[0].bladeName).toBe('Impact Drake');
    expect(snap.combos[0].ratchetName).toBe('9-60');
    expect(snap.combos[0].bitName).toBe('Low Rush');
    expect(snap.combos[0].tier).toBe('S');
    expect(snap.combos[1].tier).toBe('SS');
    expect(snap.combos[1].spin).toBe('Left');
  });
});
