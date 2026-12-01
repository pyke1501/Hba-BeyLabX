import {
  BeyArchetype,
  BeyCombo,
  ComboBenchmark,
  FinishType,
  MatchRecord,
  MatchRound,
  MatchFormat,
  MetaSnapshot,
  PartBenchmark,
  RecommendedDeck3on3,
} from '../types/beyblade';
import { CATALOGUE } from '../data/parts';

export const FINISH_POINTS: Record<FinishType, number> = {
  Xtreme: 3,
  Burst: 2,
  Over: 2,
  Spin: 1,
  Draw: 0,
};

export function scoreRounds(rounds: MatchRound[]) {
  const scores = { me: 0, opp: 0 };
  for (const round of rounds) {
    if (round.winner === 'me') scores.me += round.pointsAwarded;
    if (round.winner === 'opponent') scores.opp += round.pointsAwarded;
  }
  return scores;
}

export function scoreTarget(format: MatchFormat) {
  if (format === 'FirstTo4') return 4;
  if (format === 'FirstTo7') return 7;
  return undefined;
}

/**
 * Wilson Score Lower Bound (90% confidence, z = 1.645).
 * Prevents combos with tiny sample sizes (e.g., 1/1 = 100%) from outranking
 * proven combos (e.g., 16/20 = 80%).
 */
export function computeWilsonScore(wins: number, total: number, z = 1.645): number {
  if (total <= 0) return 0;
  const p = wins / total;
  const z2 = z * z;
  const denominator = 1 + z2 / total;
  const center = p + z2 / (2 * total);
  const margin = z * Math.sqrt((p * (1 - p) + z2 / (4 * total)) / total);
  return Math.max(0, ((center - margin) / denominator) * 100);
}

/**
 * Bayesian-smoothed win rate pulling small samples toward a 50% prior.
 */
export function computeBayesianWinRate(
  wins: number,
  total: number,
  priorWeight = 4,
  priorMean = 0.5
): number {
  if (total <= 0) return 0;
  return ((wins + priorWeight * priorMean) / (total + priorWeight)) * 100;
}

function emptyFinishMap(): Record<FinishType, number> {
  return { Xtreme: 0, Burst: 0, Over: 0, Spin: 0, Draw: 0 };
}

function emptyArchetypeMap(): Record<
  BeyArchetype,
  { played: number; won: number; winRate: number }
> {
  return {
    Attack: { played: 0, won: 0, winRate: 0 },
    Defense: { played: 0, won: 0, winRate: 0 },
    Stamina: { played: 0, won: 0, winRate: 0 },
    Balance: { played: 0, won: 0, winRate: 0 },
  };
}

export function computeComboBenchmarks(
  combos: BeyCombo[],
  matches: MatchRecord[],
  metaSnapshot: MetaSnapshot
): ComboBenchmark[] {
  const comboMap = new Map<string, BeyCombo>();
  for (const combo of combos) {
    comboMap.set(combo.id, combo);
  }

  const metaTierByComboName = new Map(
    metaSnapshot.combos.map((m) => [m.name.toLowerCase(), m.tier])
  );

  interface Accumulator {
    combo: BeyCombo;
    matchIdsPlayed: Set<string>;
    matchIdsWon: Set<string>;
    roundsPlayed: number;
    roundsWon: number;
    roundsLost: number;
    roundsDraw: number;
    pointsFor: number;
    pointsAgainst: number;
    finishCounts: Record<FinishType, number>;
    concededCounts: Record<FinishType, number>;
    opponentBladeStats: Map<string, { played: number; won: number }>;
    archetypeStats: Record<BeyArchetype, { played: number; won: number; winRate: number }>;
  }

  const accMap = new Map<string, Accumulator>();

  const ensureAccumulator = (comboId: string, fallbackName: string, snapshot?: BeyCombo): Accumulator => {
    const existing = accMap.get(comboId);
    if (existing) return existing;

    const known = comboMap.get(comboId) ?? snapshot;
    const parsedParts = fallbackName.split(' ');
    const combo: BeyCombo = known ?? {
      id: comboId,
      name: fallbackName,
      line: 'UX',
      bladeId: '',
      bladeName: parsedParts.slice(0, -2).join(' ') || fallbackName,
      ratchetId: '',
      ratchetName: parsedParts[parsedParts.length - 2] || '?',
      bitId: '',
      bitName: parsedParts[parsedParts.length - 1] || '?',
      archetype: 'Balance',
      spin: 'Right',
      source: 'personal',
      createdAt: new Date().toISOString(),
    };

    const created: Accumulator = {
      combo,
      matchIdsPlayed: new Set<string>(),
      matchIdsWon: new Set<string>(),
      roundsPlayed: 0,
      roundsWon: 0,
      roundsLost: 0,
      roundsDraw: 0,
      pointsFor: 0,
      pointsAgainst: 0,
      finishCounts: emptyFinishMap(),
      concededCounts: emptyFinishMap(),
      opponentBladeStats: new Map(),
      archetypeStats: emptyArchetypeMap(),
    };
    accMap.set(comboId, created);
    return created;
  };

  for (const combo of combos) {
    ensureAccumulator(combo.id, combo.name);
  }

  for (const match of matches) {
    for (const round of match.rounds) {
      const acc = ensureAccumulator(round.myComboId, round.myComboName, round.comboSnapshot);
      acc.matchIdsPlayed.add(match.id);
      if (match.winner === 'me') {
        acc.matchIdsWon.add(match.id);
      }

      acc.roundsPlayed += 1;
      const pts = round.pointsAwarded ?? FINISH_POINTS[round.finishType];

      if (round.winner === 'me') {
        acc.roundsWon += 1;
        acc.pointsFor += pts;
        acc.finishCounts[round.finishType] += 1;
      } else if (round.winner === 'opponent') {
        acc.roundsLost += 1;
        acc.pointsAgainst += pts;
        acc.concededCounts[round.finishType] += 1;
      } else {
        acc.roundsDraw += 1;
        acc.finishCounts.Draw += 1;
      }

      const oppBlade = round.opponentBladeName.trim() || 'Chưa rõ';
      const oppEntry = acc.opponentBladeStats.get(oppBlade) ?? { played: 0, won: 0 };
      oppEntry.played += 1;
      if (round.winner === 'me') oppEntry.won += 1;
      acc.opponentBladeStats.set(oppBlade, oppEntry);

      const archStat = round.opponentArchetype && acc.archetypeStats[round.opponentArchetype];
      if (archStat) {
        archStat.played += 1;
        if (round.winner === 'me') archStat.won += 1;
        archStat.winRate = (archStat.won / archStat.played) * 100;
      }
    }
  }

  const benchmarks: ComboBenchmark[] = [];

  for (const acc of accMap.values()) {
    const decisiveRounds = acc.roundsWon + acc.roundsLost;
    const rawWinRate = decisiveRounds > 0 ? (acc.roundsWon / decisiveRounds) * 100 : 0;
    const matchesPlayed = acc.matchIdsPlayed.size;
    const matchesWon = acc.matchIdsWon.size;
    const matchWinRate = matchesPlayed > 0 ? (matchesWon / matchesPlayed) * 100 : 0;
    const avgPointsFor = acc.roundsPlayed > 0 ? acc.pointsFor / acc.roundsPlayed : 0;
    const avgPointsAgainst = acc.roundsPlayed > 0 ? acc.pointsAgainst / acc.roundsPlayed : 0;

    const matchupsByOpponentBlade = Array.from(acc.opponentBladeStats.entries())
      .map(([opponentBlade, stat]) => ({
        opponentBlade,
        played: stat.played,
        won: stat.won,
        winRate: (stat.won / stat.played) * 100,
      }))
      .sort((a, b) => b.played - a.played || b.winRate - a.winRate);

    benchmarks.push({
      comboId: acc.combo.id,
      comboName: acc.combo.name,
      archetype: acc.combo.archetype,
      line: acc.combo.line,
      bladeName: acc.combo.bladeName,
      ratchetName: acc.combo.ratchetName,
      bitName: acc.combo.bitName,
      matchesPlayed,
      matchesWon,
      roundsPlayed: acc.roundsPlayed,
      roundsWon: acc.roundsWon,
      roundsLost: acc.roundsLost,
      roundsDraw: acc.roundsDraw,
      rawWinRate,
      matchWinRate,
      wilsonScore: computeWilsonScore(acc.roundsWon, decisiveRounds),
      bayesianWinRate: computeBayesianWinRate(acc.roundsWon, decisiveRounds),
      avgPointsFor,
      avgPointsAgainst,
      netPointDiff: avgPointsFor - avgPointsAgainst,
      finishCounts: acc.finishCounts,
      concededCounts: acc.concededCounts,
      metaTier: acc.combo.metaTier ?? metaTierByComboName.get(acc.combo.name.toLowerCase()),
      matchupsByOpponentBlade,
      matchupsByArchetype: acc.archetypeStats,
    });
  }

  // Sort primarily by confidence-adjusted Wilson Score, then net point diff, then rounds played
  return benchmarks.sort((a, b) => {
    if (b.roundsPlayed === 0 && a.roundsPlayed > 0) return -1;
    if (a.roundsPlayed === 0 && b.roundsPlayed > 0) return 1;
    if (Math.abs(b.wilsonScore - a.wilsonScore) > 0.01) {
      return b.wilsonScore - a.wilsonScore;
    }
    if (Math.abs(b.netPointDiff - a.netPointDiff) > 0.01) {
      return b.netPointDiff - a.netPointDiff;
    }
    return b.roundsPlayed - a.roundsPlayed;
  });
}

export function computePartBenchmarks(
  combos: BeyCombo[],
  matches: MatchRecord[]
): PartBenchmark[] {
  const comboMap = new Map(combos.map((c) => [c.id, c]));

  type PartKey = string; // `${partType}::${partName}`
  interface PartAcc {
    partType: 'Blade' | 'Ratchet' | 'Bit';
    partName: string;
    played: number;
    won: number;
    ptsDiffSum: number;
    pairings: Map<string, { played: number; won: number }>;
  }

  const accMap = new Map<PartKey, PartAcc>();

  const recordPart = (
    partType: 'Blade' | 'Ratchet' | 'Bit',
    partName: string,
    pairingName: string,
    isWin: boolean,
    isDraw: boolean,
    ptsDiff: number
  ) => {
    const key = `${partType}::${partName}`;
    let acc = accMap.get(key);
    if (!acc) {
      acc = {
        partType,
        partName,
        played: 0,
        won: 0,
        ptsDiffSum: 0,
        pairings: new Map(),
      };
      accMap.set(key, acc);
    }
    if (!isDraw) {
      acc.played += 1;
      if (isWin) acc.won += 1;
    }
    acc.ptsDiffSum += ptsDiff;

    const pair = acc.pairings.get(pairingName) ?? { played: 0, won: 0 };
    if (!isDraw) {
      pair.played += 1;
      if (isWin) pair.won += 1;
    }
    acc.pairings.set(pairingName, pair);
  };

  for (const match of matches) {
    for (const round of match.rounds) {
      const combo = round.comboSnapshot ?? comboMap.get(round.myComboId);
      if (!combo) continue;

      const pts = round.pointsAwarded ?? FINISH_POINTS[round.finishType];
      const isWin = round.winner === 'me';
      const isDraw = round.winner === 'draw';
      const ptsDiff = isWin ? pts : round.winner === 'opponent' ? -pts : 0;

      recordPart(
        'Blade',
        combo.bladeName,
        `${combo.ratchetName} ${combo.bitName}`,
        isWin,
        isDraw,
        ptsDiff
      );
      if (combo.ratchetName) recordPart(
        'Ratchet',
        combo.ratchetName,
        `${combo.bladeName} + ${combo.bitName}`,
        isWin,
        isDraw,
        ptsDiff
      );
      if (combo.bitName) recordPart(
        'Bit',
        combo.bitName,
        `${combo.bladeName} ${combo.ratchetName}`,
        isWin,
        isDraw,
        ptsDiff
      );
    }
  }

  const results: PartBenchmark[] = [];
  for (const acc of accMap.values()) {
    if (acc.played === 0) continue;
    let bestPairing: string | undefined;
    let bestScore = -1;
    for (const [pairing, stat] of acc.pairings.entries()) {
      if (stat.played === 0) continue;
      const score = computeWilsonScore(stat.won, stat.played);
      if (score > bestScore) {
        bestScore = score;
        bestPairing = `${pairing} (${Math.round((stat.won / stat.played) * 100)}% / ${stat.played}v)`;
      }
    }

    results.push({
      partType: acc.partType,
      partName: acc.partName,
      roundsPlayed: acc.played,
      roundsWon: acc.won,
      rawWinRate: (acc.won / acc.played) * 100,
      wilsonScore: computeWilsonScore(acc.won, acc.played),
      avgPointDiff: acc.ptsDiffSum / acc.played,
      bestPairing,
    });
  }

  return results.sort((a, b) => b.wilsonScore - a.wilsonScore || b.roundsPlayed - a.roundsPlayed);
}

/**
 * Recommends the best legal 3on3 Deck (no duplicate Blade, Ratchet, or Bit)
 * maximizing personal confidence-adjusted win rates + archetype diversity.
 */
export function recommendBest3on3Deck(
  benchmarks: ComboBenchmark[],
  canAssemble?: (triple: ComboBenchmark[]) => boolean
): RecommendedDeck3on3 | null {
  const candidates = benchmarks.filter((b) => b.roundsPlayed > 0)
    .sort((a, b) => b.wilsonScore - a.wilsonScore);
  if (candidates.length < 3) return null;

  let bestComboTriple: [ComboBenchmark, ComboBenchmark, ComboBenchmark] | null = null;
  let bestScore = -1;

  const limit = candidates.length;
  const upperBound = (i: number, j: number, k: number) =>
    (candidates[i].wilsonScore + candidates[j].wilsonScore + candidates[k].wilsonScore) / 3 + 6;

  for (let i = 0; i < limit - 2; i++) {
    if (upperBound(i, i + 1, i + 2) <= bestScore) break;
    for (let j = i + 1; j < limit - 1; j++) {
      if (upperBound(i, j, j + 1) <= bestScore) break;
      if (hasPartOverlap(candidates[i], candidates[j])) continue;
      for (let k = j + 1; k < limit; k++) {
        if (upperBound(i, j, k) <= bestScore) break;
        if (
          hasPartOverlap(candidates[i], candidates[k]) ||
          hasPartOverlap(candidates[j], candidates[k])
        ) {
          continue;
        }
        const triple: [ComboBenchmark, ComboBenchmark, ComboBenchmark] = [
          candidates[i],
          candidates[j],
          candidates[k],
        ];
        if (canAssemble && !canAssemble(triple)) continue;
        const distinctRoles = new Set(triple.map((c) => c.archetype)).size;
        const roleBonus = distinctRoles === 3 ? 6 : distinctRoles === 2 ? 3 : 0;
        const avgWilson =
          (triple[0].wilsonScore + triple[1].wilsonScore + triple[2].wilsonScore) / 3;
        const totalScore = avgWilson + roleBonus;

        if (totalScore > bestScore) {
          bestScore = totalScore;
          bestComboTriple = triple;
        }
      }
    }
  }

  if (!bestComboTriple) return null;

  const avgWinRate =
    (bestComboTriple[0].rawWinRate +
      bestComboTriple[1].rawWinRate +
      bestComboTriple[2].rawWinRate) /
    3;
  const roles = Array.from(new Set(bestComboTriple.map((c) => c.archetype)));

  return {
    combos: bestComboTriple,
    combinedConfidenceScore: bestScore,
    averageWinRate: avgWinRate,
    roleCoverage: roles,
    reason:
      roles.length >= 2
        ? `Hợp lệ luật 3on3 (0 trùng part), phủ ${roles.length} hệ (${roles.join(' / ')}) với độ tin cậy thắng cao nhất từ lịch sử đấu.`
        : `Hợp lệ luật 3on3 (0 trùng part) với tỉ lệ thắng trung bình ${avgWinRate.toFixed(1)}%.`,
  };
}

const overlapNames = new Map<string, string>();
for (const part of CATALOGUE) {
  const slot = ['blade', 'main', 'metal'].includes(part.kind) ? 'bladeName'
    : ['ratchet', 'fusion'].includes(part.kind) ? 'ratchetName' : part.kind === 'bit' ? 'bitName' : undefined;
  if (slot) for (const name of [part.name, ...part.aliases])
    overlapNames.set(slot + '/' + name.trim().toLowerCase(), part.id);
}

export function hasPartOverlap(a: Pick<ComboBenchmark, 'bladeName' | 'ratchetName' | 'bitName'>, b: Pick<ComboBenchmark, 'bladeName' | 'ratchetName' | 'bitName'>): boolean {
  return (['bladeName', 'ratchetName', 'bitName'] as const).some(slot => {
    const left = a[slot].trim().toLowerCase(), right = b[slot].trim().toLowerCase();
    return !!left && !!right && (overlapNames.get(slot + '/' + left) ?? left) === (overlapNames.get(slot + '/' + right) ?? right);
  });
}
