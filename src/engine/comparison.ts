import { BeyCombo, MatchRecord, MatchRound } from '../types/beyblade';
import { computeWilsonScore } from './benchmark';
import { BIT_PARTS, BLADE_PARTS, RATCHET_PARTS, catalogueById, CX_LOCK_CHIPS, CX_ASSIST_BLADES, CX_OVER_BLADES } from '../data/parts';

const normalize = (name: string) => name.trim().toLowerCase();
function partIds(parts: { id: string; name: string; shortCode?: string }[]) {
  const ids = new Map<string, string>();
  for (const part of parts) {
    ids.set(normalize(part.name), part.id);
    for (const alias of catalogueById.get(part.id)?.aliases ?? []) ids.set(normalize(alias), part.id);
    if (part.shortCode) ids.set(normalize(part.shortCode), part.id);
  }
  return ids;
}
const bladeIds = partIds(BLADE_PARTS);
const ratchetIds = partIds(RATCHET_PARTS);
const bitIds = partIds(BIT_PARTS);

const chipIds = partIds(CX_LOCK_CHIPS);
const assistIds = partIds(CX_ASSIST_BLADES);
const overIds = partIds(CX_OVER_BLADES);

export function configuration(c: BeyCombo) {
  return [
    c.bladeId || bladeIds.get(normalize(c.bladeName)) || c.bladeName,
    c.ratchetId || ratchetIds.get(normalize(c.ratchetName)) || c.ratchetName,
    c.bitId || bitIds.get(normalize(c.bitName)) || c.bitName,
    chipIds.get(normalize(c.cxLockChip ?? '')) ?? c.cxLockChip,
    assistIds.get(normalize(c.cxAssistBlade ?? '')) ?? c.cxAssistBlade,
    overIds.get(normalize(c.cxOverBlade ?? '')) ?? c.cxOverBlade,
  ].map((v) => v?.trim().toLowerCase() || '');
}
export const configKey = (c: BeyCombo) => JSON.stringify([c.line, ...configuration(c)]);

export function comparisonChoices(base: BeyCombo, options: BeyCombo[]) {
  const key = configKey(base);
  const variants: BeyCombo[] = [];
  const others: BeyCombo[] = [];
  for (const combo of options) {
    if (configKey(combo) === key) continue;
    (comparable(base, combo) ? variants : others).push(combo);
  }
  return { variants, others };
}

export function comparable(a: BeyCombo, b: BeyCombo) {
  if ([a, b].some((c) => c.line === 'CX' && (!c.cxLockChip || !c.cxAssistBlade || (catalogueById.get(c.bladeId)?.kind === 'metal' && !c.cxOverBlade)))) return false;
  const left = configuration(a),
    right = configuration(b);
  const different = left.map((v, i) => v !== right[i]);
  return different.slice(0, 3).filter(Boolean).length === 1 && !different.slice(3).some(Boolean);
}

export interface ComparisonFilters {
  stadium: string;
  opponent: string;
  from: string;
  until: string;
  shared: boolean;
}
export function opponentOf(r: MatchRound) {
  return (
    [r.opponentComboName, r.opponentBladeName]
      .map((name) => name?.trim())
      .find((name) => name && !['unknown', 'chưa rõ'].includes(normalize(name))) ?? ''
  );
}
const opponentKey = (r: MatchRound) => opponentOf(r).toLowerCase();

export function compareRounds(
  a: BeyCombo,
  b: BeyCombo,
  combos: BeyCombo[],
  matches: MatchRecord[],
  filters: ComparisonFilters,
) {
  const keys = [configKey(a), configKey(b)];
  const known = new Map(combos.map((c) => [c.id, c]));
  const groups: MatchRound[][] = [[], []];
  for (const m of matches) {
    const date = new Date(m.date);
    const day = [
      date.getFullYear(),
      String(date.getMonth() + 1).padStart(2, '0'),
      String(date.getDate()).padStart(2, '0'),
    ].join('-');
    if (
      (filters.stadium && filters.stadium !== m.stadium) ||
      (filters.from && day < filters.from) ||
      (filters.until && day > filters.until)
    )
      continue;
    for (const r of m.rounds) {
      const c = r.comboSnapshot ?? known.get(r.myComboId);
      if (!c || (filters.opponent && opponentKey(r) !== filters.opponent)) continue;
      const i = keys.indexOf(configKey(c));
      if (i >= 0) groups[i].push(r);
    }
  }
  const opponents = groups.map((rounds) => new Set(rounds.map(opponentKey).filter(Boolean)));
  return groups.map((group) => {
    const rounds = filters.shared
      ? group.filter((r) => opponents.every((set) => set.has(opponentKey(r))))
      : group;
    const won = rounds.filter((r) => r.winner === 'me').length;
    const lost = rounds.filter((r) => r.winner === 'opponent').length;
    return {
      rounds,
      won,
      lost,
      draws: rounds.length - won - lost,
      wilson: computeWilsonScore(won, won + lost),
      opponents: [...new Set(rounds.map(opponentOf).filter(Boolean))],
      unknown: rounds.filter((r) => !opponentOf(r)).length,
    };
  });
}
