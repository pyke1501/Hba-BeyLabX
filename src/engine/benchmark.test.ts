import { describe, expect, it } from 'vitest';
import { LATEST_META_SNAPSHOT } from '../data/meta';
import { SEED_COMBOS, SEED_MATCHES } from '../data/seed';
import {
  computeComboBenchmarks,
  computePartBenchmarks,
  computeWilsonScore,
  hasPartOverlap,
  recommendBest3on3Deck,
} from './benchmark';
import { BeyCombo, MatchRecord } from '../types/beyblade';

describe('Benchmark Engine', () => {
  it('ranks a proven high win-rate combo above a 1-round 100% fluke via Wilson score', () => {
    const fluke = computeWilsonScore(1, 1); // 1/1 = 100% raw
    const proven = computeWilsonScore(16, 20); // 16/20 = 80% raw
    expect(proven).toBeGreaterThan(fluke);
  });

  it('computes combo benchmarks and matchup matrices accurately from matches', () => {
    const benchmarks = computeComboBenchmarks(
      SEED_COMBOS,
      SEED_MATCHES,
      LATEST_META_SNAPSHOT
    );
    expect(benchmarks.length).toBe(SEED_COMBOS.length);

    const shark = benchmarks.find((b) => b.comboId === 'combo-2');
    expect(shark).toBeDefined();
    expect(shark!.roundsPlayed).toBe(4);
    expect(shark!.roundsWon).toBe(4);
    expect(shark!.rawWinRate).toBe(100);
    expect(shark!.finishCounts.Xtreme).toBe(2);
    expect(shark!.finishCounts.Burst).toBe(1);
    expect(shark!.finishCounts.Over).toBe(1);
  });

  it('recommends a legal 3on3 deck without duplicate Blades, Ratchets, or Bits', () => {
    const combos: BeyCombo[] = [
      {
        id: 'c1',
        name: 'Wizard Rod 1-60 Hexa',
        line: 'UX',
        bladeId: 'b1',
        bladeName: 'Wizard Rod',
        ratchetId: 'r1',
        ratchetName: '1-60',
        bitId: 'bit1',
        bitName: 'Hexa',
        archetype: 'Stamina',
        spin: 'Right',
        totalWeightGrams: 44.2,
        source: 'meta',
        createdAt: '2026-11-01T00:00:00Z',
      },
      {
        id: 'c2',
        name: 'Phoenix Wing 1-60 Low Rush',
        line: 'BX',
        bladeId: 'b2',
        bladeName: 'Phoenix Wing',
        ratchetId: 'r1',
        ratchetName: '1-60', // Overlaps 1-60 with c1!
        bitId: 'bit2',
        bitName: 'Low Rush',
        archetype: 'Attack',
        spin: 'Right',
        totalWeightGrams: 47.1,
        source: 'meta',
        createdAt: '2026-11-01T00:00:00Z',
      },
      {
        id: 'c3',
        name: 'Shark Scale 3-60 Rush',
        line: 'UX',
        bladeId: 'b3',
        bladeName: 'Shark Scale',
        ratchetId: 'r2',
        ratchetName: '3-60',
        bitId: 'bit3',
        bitName: 'Rush',
        archetype: 'Attack',
        spin: 'Right',
        totalWeightGrams: 46.3,
        source: 'meta',
        createdAt: '2026-11-01T00:00:00Z',
      },
      {
        id: 'c4',
        name: 'Cobalt Dragoon 5-60 Elevate',
        line: 'BX',
        bladeId: 'b4',
        bladeName: 'Cobalt Dragoon',
        ratchetId: 'r3',
        ratchetName: '5-60',
        bitId: 'bit4',
        bitName: 'Elevate',
        archetype: 'Balance',
        spin: 'Left',
        totalWeightGrams: 47.3,
        source: 'meta',
        createdAt: '2026-11-01T00:00:00Z',
      },
    ];

    const matches: MatchRecord[] = [
      {
        id: 'm1',
        date: '2026-11-29T00:00:00Z',
        format: 'FirstTo4',
        stadium: 'Takara Tomy Xtreme',
        tag: 'Giải đấu',
        myScore: 8,
        opponentScore: 0,
        winner: 'me',
        rounds: [
          {
            id: 'r1',
            myComboId: 'c1',
            myComboName: combos[0].name,
            opponentBladeName: 'Silver Wolf',
            opponentComboName: 'Silver Wolf 9-60 Ball',
            opponentArchetype: 'Defense',
            winner: 'me',
            finishType: 'Spin',
            pointsAwarded: 1,
          },
          {
            id: 'r2',
            myComboId: 'c2',
            myComboName: combos[1].name,
            opponentBladeName: 'Wizard Rod',
            opponentComboName: 'Wizard Rod 9-60 Ball',
            opponentArchetype: 'Stamina',
            winner: 'me',
            finishType: 'Xtreme',
            pointsAwarded: 3,
          },
          {
            id: 'r3',
            myComboId: 'c3',
            myComboName: combos[2].name,
            opponentBladeName: 'Wizard Rod',
            opponentComboName: 'Wizard Rod 9-60 Ball',
            opponentArchetype: 'Stamina',
            winner: 'me',
            finishType: 'Over',
            pointsAwarded: 2,
          },
          {
            id: 'r4',
            myComboId: 'c4',
            myComboName: combos[3].name,
            opponentBladeName: 'Wizard Rod',
            opponentComboName: 'Wizard Rod 1-60 Hexa',
            opponentArchetype: 'Stamina',
            winner: 'me',
            finishType: 'Spin',
            pointsAwarded: 1,
          },
        ],
      },
    ];

    const benchmarks = computeComboBenchmarks(combos, matches, LATEST_META_SNAPSHOT);
    const deck = recommendBest3on3Deck(benchmarks);

    expect(deck).not.toBeNull();
    const [a, b, c] = deck!.combos;
    expect(hasPartOverlap(a, b)).toBe(false);
    expect(hasPartOverlap(a, c)).toBe(false);
    expect(hasPartOverlap(b, c)).toBe(false);
    // Should exclude c2 (1-60 conflict with c1) and pick c1 + c3 + c4
    const ids = new Set([a.comboId, b.comboId, c.comboId]);
    expect(ids.has('c1')).toBe(true);
    expect(ids.has('c3')).toBe(true);
    expect(ids.has('c4')).toBe(true);
  });

  it('aggregates individual part benchmarks with best pairings', () => {
    const partStats = computePartBenchmarks(SEED_COMBOS, SEED_MATCHES);
    const lowRush = partStats.find(
      (p) => p.partType === 'Bit' && p.partName === 'Low Rush'
    );
    expect(lowRush).toBeDefined();
    expect(lowRush!.roundsPlayed).toBe(6);
    expect(lowRush!.roundsWon).toBe(4);
    expect(lowRush!.bestPairing).toContain('Shark Scale 3-60');
  });
});
