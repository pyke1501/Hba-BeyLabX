import { describe, expect, it } from 'vitest';
import {
  createDefaultState,
  createExportJson,
  getAllParts,
  parseImportJson,
  validateMetaSnapshotJson,
} from '../db/storage';
import {
  CX_ASSIST_BLADES,
  CX_OVER_BLADES,
  formatWeight,
  searchPart,
} from '../data/parts';
import { comparable, compareRounds, comparisonChoices, configKey } from './comparison';
import { describeComboAssembly, enoughModules, inspectAssembly, validateDeck } from './assembly';
import {
  computeComboBenchmarks,
  recommendBest3on3Deck,
  scoreRounds,
  scoreTarget,
} from './benchmark';
import { FieldDraft, MatchRound } from '../types/beyblade';

const state = createDefaultState();
const catalogue = getAllParts(state);
const [a] = state.combos;
const b = { ...a, id: 'variant', bitId: 'bit-needle', bitName: 'Needle' };
const filters = { stadium: '', opponent: '', shared: false, from: '', until: '' };

describe('Kho và deck theo sở hữu', () => {
  it('accepts a valid deck without owned parts and rejects a legacy combo missing a slot', () => {
    const members = state.decks[0].comboIds.map((id) => state.combos.find((combo) => combo.id === id)!);
    const empty = { ownedBladeIds: [], ownedRatchetIds: [], ownedBitIds: [] };
    expect(validateDeck(members, catalogue, empty).valid).toBe(true);
    const incomplete = { ...members[0], line: 'CX' as const, bladeId: 'blade-cx-ragnarage',
      bladeName: 'Rage', cxLockChip: 'Ragna', cxAssistBlade: 'Free' };
    expect(validateDeck([incomplete, ...members.slice(1)], catalogue, empty).valid).toBe(false);
  });

  it('finds a legal deck even when the first twenty ranked combos overlap', () => {
    const [first, second, third] = computeComboBenchmarks(
      state.combos, state.matches, state.metaSnapshot,
    ).filter((entry) => state.decks[0].comboIds.includes(entry.comboId));
    const candidates = Array.from({ length: 20 }, (_, index) => ({
      ...first, comboId: `candidate-${index}`, roundsPlayed: 10, wilsonScore: 90 - index,
    }));
    const deck = recommendBest3on3Deck([...candidates,
      { ...second, roundsPlayed: 5, wilsonScore: 40 },
      { ...third, roundsPlayed: 5, wilsonScore: 39 },
    ]);
    expect(deck?.combos.map((entry) => entry.comboId)).toEqual([
      'candidate-0', second.comboId, third.comboId,
    ]);
  });
  it('tính đủ trọng lượng CX và chỉ ra chính xác module thiếu', () => {
    const cx = state.metaSnapshot.combos.find((c) => c.cxLockChip === 'Emperor (Metal)')!;
    const item = inspectAssembly(cx, catalogue, state.inventory);
    expect(item.weight).toBe(54.46);
    expect(item.missing).toEqual(expect.arrayContaining(['Emperor', 'Heavy']));
    const inventory = {
      ownedBladeIds: [item.blade!.id],
      ownedRatchetIds: [item.ratchet!.id],
      ownedBitIds: [item.bit!.id],
      cxQuantities: Object.fromEntries(item.cxIds.map((id) => [id, 1])),
    };
    expect(inspectAssembly(cx, catalogue, inventory).available).toBe(true);
    expect(
      inspectAssembly({ ...cx, cxAssistBlade: undefined }, catalogue, inventory).unknown,
    ).toEqual(['Assist Blade']);
    expect(enoughModules([item.cxIds, item.cxIds], inventory)).toBe(false);
    expect(
      enoughModules([item.cxIds, item.cxIds], {
        ...inventory,
        cxQuantities: Object.fromEntries(item.cxIds.map((id) => [id, 2])),
      }),
    ).toBe(true);
  });
  it('lựa chọn bộ ba sau khi kiểm tra kho', () => {
    const stats = computeComboBenchmarks(state.combos, state.matches, state.metaSnapshot);
    expect(recommendBest3on3Deck(stats)).toBeTruthy();
    expect(recommendBest3on3Deck(stats, () => false)).toBeNull();
  });
});

describe('So sánh theo cấu hình từng ván', () => {
  it('cho phép chọn B trong bộ mẫu và ưu tiên biến thể chỉ thay một linh kiện', () => {
    const seed = comparisonChoices(a, state.combos);
    expect(seed.variants).toHaveLength(0);
    expect(seed.others).toHaveLength(4);
    const legacy = { ...a, bitId: '', bitName: ' H ' };
    expect(configKey(legacy)).toEqual(configKey(a));
    const choices = comparisonChoices(a, [a, state.combos[1], legacy, b]);
    expect(choices.variants).toEqual([b]);
    expect(choices.others).toEqual([state.combos[1]]);
    expect(comparisonChoices(a, [a])).toEqual({ variants: [], others: [] });
  });
  it('loại đối thủ chưa rõ khỏi bộ lọc đối thủ chung kể cả dữ liệu cũ', () => {
    const rounds = [a, b].map((c) => ({
      ...state.matches[0].rounds[0],
      myComboId: c.id,
      opponentComboName: 'Unknown',
      opponentBladeName: 'Unknown',
    }));
    const matches = [{ ...state.matches[0], rounds }];
    expect(compareRounds(a, b, [a, b], matches, filters).map((s) => s.unknown)).toEqual([1, 1]);
    expect(
      compareRounds(a, b, [a, b], matches, { ...filters, shared: true }).map(
        (s) => s.rounds.length,
      ),
    ).toEqual([0, 0]);
  });
  it('chỉ nhận đúng một part thay đổi và giữ nguyên module CX', () => {
    expect(comparable(a, b)).toBe(true);
    expect(comparable(a, { ...b, ratchetId: 'other' })).toBe(false);
    expect(comparable(a, { ...a, id: 'duplicate' })).toBe(false);
    expect(comparable({ ...a, line: 'CX' }, { ...b, line: 'CX' })).toBe(false);
  });
  it('gộp cấu hình trùng, dùng snapshot sau khi xóa combo và lọc đối thủ chung', () => {
    const r = state.matches[0].rounds[0];
    const make = (id: string, opponent: string, winner: MatchRound['winner']): MatchRound => ({
      ...r,
      myComboId: id,
      opponentComboName: opponent,
      opponentBladeName: opponent,
      winner,
      finishType: winner === 'draw' ? 'Draw' : 'Over',
    });
    const rounds = [
      make(a.id, 'Rod', 'me'),
      make('duplicate', '', 'draw'),
      { ...make(b.id, 'Rod', 'opponent'), comboSnapshot: b },
      make('deleted', 'Rod', 'me'),
    ];
    const data = [{ ...state.matches[0], rounds }];
    const saved = [a, { ...a, id: 'duplicate' }];
    const all = compareRounds(a, b, saved, data, filters);
    expect(all.map((s) => s.rounds.length)).toEqual([2, 1]);
    expect(all[0].unknown).toBe(1);
    expect(all[1].lost).toBe(1);
    expect(
      compareRounds(a, b, saved, data, { ...filters, shared: true }).map((s) => s.rounds.length),
    ).toEqual([1, 1]);
    expect(
      compareRounds(a, b, saved, data, { ...filters, from: '2100-01-01' })[0].rounds,
    ).toHaveLength(0);
  });
});

describe('Khôi phục dữ liệu và trận nháp', () => {
  it('đọc bản cũ thiếu kho CX và giữ các part đã đánh dấu', () => {
    const restored = parseImportJson(createExportJson(state));
    expect(restored.inventory.cxQuantities).toEqual({});
    expect(restored.inventory.ownedBladeIds).toEqual(state.inventory.ownedBladeIds);
  });
  it('hoàn tác và nhận diện mốc điểm theo thể thức', () => {
    const r = state.matches[0].rounds[0];
    const rounds: MatchRound[] = [
      { ...r, winner: 'opponent', finishType: 'Over', pointsAwarded: 2 },
      { ...r, winner: 'me', finishType: 'Xtreme', pointsAwarded: 3 },
      { ...r, winner: 'draw', finishType: 'Draw', pointsAwarded: 0 },
      { ...r, winner: 'me', finishType: 'Spin', pointsAwarded: 1 },
    ];
    expect(scoreRounds(rounds)).toEqual({ me: scoreTarget('FirstTo4'), opp: 2 });
    expect(scoreRounds(rounds.slice(0, -1))).toEqual({ me: 3, opp: 2 });
    expect(scoreTarget('FirstTo7')).toBe(7);
    expect(scoreTarget('Sparring')).toBeUndefined();
  });
  it('khôi phục bản chụp deck và ván trước khi kết thúc trận', () => {
    const fieldDraft: FieldDraft = {
      id: 'draft',
      deckName: 'Sân tập',
      format: 'FirstTo4',
      stadium: 'Hasbro Xtreme',
      combos: state.combos.slice(0, 3),
      rounds: [{ ...state.matches[0].rounds[0], comboSnapshot: a }],
    };
    expect(parseImportJson(createExportJson({ ...state, fieldDraft })).fieldDraft).toEqual(
      fieldDraft,
    );
  });
  it('từ chối tệp sai loại và các bản ghi thiếu cấu hình', () => {
    expect(() => parseImportJson('{}')).toThrow();
    expect(() => parseImportJson(JSON.stringify({ ...state, matches: [{}] }))).toThrow();
    expect(() => validateMetaSnapshotJson('{"combos":[{}]}')).toThrow();
    expect(() =>
      parseImportJson(
        createExportJson({
          ...state,
          inventory: { ...state.inventory, cxQuantities: { bad: -1 } },
        }),
      ),
    ).toThrow();
  });
});

describe('Assist Blade, Over Blade và cấu hình CX / CX Expand', () => {
  it('hiển thị đủ 19 Assist Blade, 8 Over Blade và tìm được theo tên hoặc ký hiệu', () => {
    expect(CX_ASSIST_BLADES).toHaveLength(19);
    expect(CX_OVER_BLADES).toHaveLength(8);
    const overI = CX_OVER_BLADES.find((o) => o.id === 'over-i-overblade')!;
    const overWeight = CX_OVER_BLADES.find((o) => o.id === 'over-w-weight')!;
    const assistHeavy = CX_ASSIST_BLADES.find((a) => a.id === 'assist-heavy')!;
    expect(searchPart(overI, 'I')).toBe(true);
    expect(searchPart(overWeight, 'W')).toBe(true);
    expect(searchPart(assistHeavy, 'Heavy')).toBe(true);
    expect(searchPart(assistHeavy, 'H')).toBe(true);
    expect(formatWeight(overWeight.weightGrams)).toBe('Chưa có số đo');
  });

  it('mô tả đầy đủ thứ tự linh kiện CX, CX Expand, thiếu số đo và combo cũ thiếu Over Blade', () => {
    const cxBuild = describeComboAssembly(
      {
        line: 'CX',
        bladeId: 'blade-cx-pegasus-blast',
        bladeName: 'Blast',
        cxLockChip: 'Emperor',
        cxAssistBlade: 'Heavy',
        ratchetName: '7-60',
        bitName: 'Rush',
      },
      catalogue,
      state.inventory,
    );
    expect(cxBuild.configKind).toBe('CX');
    expect(cxBuild.thumbnailCaption).toBe('Ảnh: Main Blade');
    expect(cxBuild.orderedParts.map((p) => p.role)).toEqual([
      'Lock Chip',
      'Main Blade',
      'Assist Blade',
      'Ratchet',
      'Bit',
    ]);

    const expandBuild = describeComboAssembly(
      {
        line: 'CX',
        bladeId: 'blade-cx-ragnarage',
        bladeName: 'Rage',
        cxLockChip: 'Dran',
        cxOverBlade: 'Break',
        cxAssistBlade: 'Slash',
        ratchetName: '3-60',
        bitName: 'Rush',
      },
      catalogue,
      state.inventory,
    );
    expect(expandBuild.configKind).toBe('CX Expand');
    expect(expandBuild.thumbnailCaption).toBe('Ảnh: Metal Blade');
    expect(expandBuild.orderedParts.map((p) => p.role)).toEqual([
      'Lock Chip',
      'Metal Blade',
      'Over Blade',
      'Assist Blade',
      'Ratchet',
      'Bit',
    ]);
    expect(expandBuild.weight).toBe(45.63);

    const missingWeightBuild = describeComboAssembly(
      {
        line: 'CX',
        bladeId: 'blade-cx-ragnarage',
        bladeName: 'Rage',
        cxLockChip: 'Dran',
        cxOverBlade: 'Weight',
        cxAssistBlade: 'Slash',
        ratchetName: '3-60',
        bitName: 'Rush',
      },
      catalogue,
      state.inventory,
    );
    expect(missingWeightBuild.incompatible).toBe(false);
    expect(missingWeightBuild.weight).toBeUndefined();
    expect(missingWeightBuild.missingWeightParts).toEqual(['Weight']);
    expect(missingWeightBuild.knownWeightGrams).toBe(41.85);

    const legacyMissingOver = describeComboAssembly(
      {
        line: 'CX',
        bladeId: 'blade-cx-ragnarage',
        bladeName: 'Rage',
        cxLockChip: 'Dran',
        cxAssistBlade: 'Slash',
        ratchetName: '3-60',
        bitName: 'Rush',
      },
      catalogue,
      state.inventory,
    );
    expect(legacyMissingOver.unknown).toEqual(['Over Blade']);
    expect(legacyMissingOver.orderedParts.find((p) => p.role === 'Over Blade')).toMatchObject({
      name: 'Chưa xác định',
      missing: true,
    });
  });

  it('xử lý đúng linh kiện tích hợp Ratchet hoặc Bit liền Ratchet', () => {
    const bullet = describeComboAssembly(
      {
        line: 'UX',
        bladeId: 'blade-bulletgriffon',
        bladeName: 'Bullet Griffon',
        ratchetName: '',
        bitName: 'Hexa',
      },
      catalogue,
      state.inventory,
    );
    expect(bullet.incompatible).toBe(false);
    expect(bullet.orderedParts.find((p) => p.role === 'Ratchet')?.integratedNote).toBeTruthy();

    const operate = describeComboAssembly(
      {
        line: 'UX',
        bladeName: 'Wizard Rod',
        ratchetName: 'Operate',
        bitName: '',
      },
      catalogue,
      state.inventory,
    );
    expect(operate.incompatible).toBe(false);
    expect(operate.orderedParts.find((p) => p.role === 'Bit')?.integratedNote).toBeTruthy();
  });
});
