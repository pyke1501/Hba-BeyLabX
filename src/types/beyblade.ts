import type { STADIUM_LABELS } from '../data/stadiums';

export type BeyLine = 'BX' | 'UX' | 'CX';

export type BeyArchetype = 'Attack' | 'Defense' | 'Stamina' | 'Balance';

export type SpinDirection = 'Right' | 'Left' | 'Dual';

export type MetaTier = 'SS' | 'S' | 'A' | 'B' | 'Rogue';

export type FinishType = 'Xtreme' | 'Burst' | 'Over' | 'Spin' | 'Draw';

export type MatchFormat = 'FirstTo4' | 'FirstTo7' | 'Deck3on3' | 'Sparring';

export type StadiumType = keyof typeof STADIUM_LABELS;

export interface BladePart {
  id: string;
  name: string;
  line: BeyLine;
  archetype: BeyArchetype;
  spin: SpinDirection;
  weightGrams?: number;
  tier?: MetaTier;
  releaseCode?: string;
  notes: string;
  isCxMain?: boolean;
}

export interface CxLockChip {
  id: string;
  name: string;
  spin: SpinDirection;
  weightGrams?: number;
  notes: string;
}

export interface CxAssistBlade {
  id: string;
  name: string;
  shortCode: string;
  archetype: BeyArchetype;
  weightGrams?: number;
  tier?: MetaTier;
  notes: string;
}

export interface RatchetPart {
  id: string;
  name: string; // e.g., "1-60", "9-60", "3-60"
  sides?: number;
  heightMm?: number; // Millimetres, e.g. 6 for a 9-60 Ratchet
  weightGrams?: number;
  tier?: MetaTier;
  burstResistance?: 'High' | 'Medium' | 'Low' | 'Ultra Low';
  notes: string;
}

export interface BitPart {
  id: string;
  name: string; // e.g., "Hexa", "Low Rush", "Elevate", "Free Ball"
  shortCode: string; // e.g., "H", "LR", "E", "FB"
  archetype: BeyArchetype;
  weightGrams?: number;
  tier?: MetaTier;
  xDashSpeed?: number; // 1-10
  staminaRating?: number; // 1-10
  burstResistance?: 'High' | 'Medium' | 'Low' | 'Ultra Low';
  notes: string;
}

export interface BeyCombo {
  id: string;
  name: string; // e.g., "Wizard Rod 1-60 Hexa"
  line: BeyLine;
  bladeId: string;
  bladeName: string;
  // Optional CX sub-parts
  cxLockChip?: string;
  cxOverBlade?: string;
  cxAssistBlade?: string;
  ratchetId: string;
  ratchetName: string;
  bitId: string;
  bitName: string;
  archetype: BeyArchetype;
  spin: SpinDirection;
  totalWeightGrams?: number; // Unknown when a feed references uncatalogued parts.
  source: 'personal' | 'meta';
  metaTier?: MetaTier;
  notes?: string;
  createdAt: string;
}

export interface MetaComboEntry {
  id: string;
  name: string;
  tier: MetaTier;
  line: BeyLine;
  archetype: BeyArchetype;
  spin: SpinDirection;
  bladeName: string;
  cxLockChip?: string;
  cxOverBlade?: string;
  cxAssistBlade?: string;
  ratchetName: string;
  bitName: string;
  metaSharePercent: number;
  winCondition: string;
  strengths: string[];
  counters: string[];
  recommendedLaunch: string;
  recommendedStadium: StadiumType;
  difficulty: 'Dễ' | 'Trung bình' | 'Khó';
  updatedAt: string;
}

export interface MetaDeckBlueprint {
  id: string;
  title: string;
  description: string;
  tier: MetaTier;
  comboIds: string[];
  strategyNotes: string;
}

export interface MatchRound {
  id: string;
  myComboId: string;
  myComboName: string;
  opponentBladeName: string;
  opponentComboName: string;
  opponentArchetype?: BeyArchetype;
  comboSnapshot?: BeyCombo;
  winner: 'me' | 'opponent' | 'draw';
  finishType: FinishType;
  pointsAwarded: number; // 3 for Xtreme, 2 for Burst/Over, 1 for Spin, 0 for Draw
  notes?: string;
}

export interface MatchRecord {
  id: string;
  date: string; // ISO string
  format: MatchFormat;
  stadium: StadiumType;
  tag: 'Giải đấu' | 'Giao hữu' | 'Test Combo';
  myScore: number;
  opponentScore: number;
  winner: 'me' | 'opponent' | 'draw';
  opponentName?: string;
  rounds: MatchRound[];
  notes?: string;
}

export interface Deck3on3 {
  id: string;
  name: string;
  comboIds: [string, string, string];
  notes?: string;
  createdAt: string;
}

export interface FieldDraft {
  id: string;
  deckName: string;
  combos: BeyCombo[];
  rounds: MatchRound[];
  format: MatchFormat;
  stadium: StadiumType;
}

export interface MatchDraft {
  format: MatchFormat;
  stadium: StadiumType;
  tag: MatchRecord['tag'];
  opponentName: string;
  matchNotes: string;
  rounds: MatchRound[];
  myComboId: string;
  oppBladeName: string;
  oppComboCustom: string;
  oppArchetype: BeyArchetype;
  roundWinner: 'me' | 'opponent';
}

export interface UserInventory {
  cxQuantities?: Record<string, number>;
  ownedBladeIds: string[];
  ownedRatchetIds: string[];
  ownedBitIds: string[];
}

export interface MetaSnapshot {
  version: string;
  lastUpdated: string;
  sourceLabel: string;
  combos: MetaComboEntry[];
  decks: MetaDeckBlueprint[];
}

export interface ComboBenchmark {
  comboId: string;
  comboName: string;
  archetype: BeyArchetype;
  line: BeyLine;
  bladeName: string;
  ratchetName: string;
  bitName: string;
  matchesPlayed: number;
  matchesWon: number;
  roundsPlayed: number;
  roundsWon: number;
  roundsLost: number;
  roundsDraw: number;
  rawWinRate: number; // 0-100 (round win rate)
  matchWinRate: number; // 0-100
  wilsonScore: number; // 0-100 lower bound 95% CI (confidence-adjusted)
  bayesianWinRate: number; // 0-100 smoothed with prior
  avgPointsFor: number;
  avgPointsAgainst: number;
  netPointDiff: number;
  finishCounts: Record<FinishType, number>;
  concededCounts: Record<FinishType, number>;
  metaTier?: MetaTier;
  matchupsByOpponentBlade: {
    opponentBlade: string;
    played: number;
    won: number;
    winRate: number;
  }[];
  matchupsByArchetype: Record<
    BeyArchetype,
    { played: number; won: number; winRate: number }
  >;
}

export interface PartBenchmark {
  partType: 'Blade' | 'Ratchet' | 'Bit';
  partName: string;
  roundsPlayed: number;
  roundsWon: number;
  rawWinRate: number;
  wilsonScore: number;
  avgPointDiff: number;
  bestPairing?: string;
}

export interface RecommendedDeck3on3 {
  combos: ComboBenchmark[];
  combinedConfidenceScore: number;
  averageWinRate: number;
  roleCoverage: string[];
  reason: string;
}

