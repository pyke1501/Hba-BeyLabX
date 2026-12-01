import React from 'react';
import { BeyArchetype, BeyLine, FinishType, MetaTier } from '../types/beyblade';

export const TierBadge: React.FC<{ tier?: MetaTier }> = ({ tier }) => {
  if (!tier) return null;
  const styles: Record<MetaTier, string> = {
    SS: 'bg-[#D6B25E]/20 text-[#8A6A22] border-[#D6B25E]/65 dark:text-[#F0D68C]',
    S: 'bg-amber-600/15 text-amber-800 border-amber-500/40 dark:text-amber-300',
    A: 'bg-[#E7E1D4] text-[#1D1B17] border-[#D5CCB9] dark:bg-[#24211B] dark:text-[#ECE8DE] dark:border-[#3A3428]',
    B: 'bg-[#E7E1D4] text-[#5D5A53] border-[#D5CCB9] dark:bg-[#1E1C17] dark:text-[#9F998C] dark:border-[#2B2822]',
    Rogue: 'bg-[#E7E1D4] text-[#5D5A53] border-[#D5CCB9] dark:bg-[#1E1C17] dark:text-[#9F998C] dark:border-[#2B2822]',
  };
  return (
    <span
      className={`inline-flex items-center px-1.5 py-0.5 rounded text-[11px] font-semibold border leading-none ${styles[tier]}`}
    >
      {tier}
    </span>
  );
};

export const ArchetypeDot: React.FC<{ archetype: BeyArchetype }> = ({ archetype }) => {
  const dotColors: Record<BeyArchetype, string> = {
    Attack: 'bg-rose-500',
    Defense: 'bg-emerald-500',
    Stamina: 'bg-[#D6B25E]',
    Balance: 'bg-[#9F998C]',
  };
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-[#5D5A53] dark:text-[#9F998C]">
      <span className={`w-1.5 h-1.5 rounded-full ${dotColors[archetype]}`} />
      <span>{archetype}</span>
    </span>
  );
};

export const LineTag: React.FC<{ line: BeyLine }> = ({ line }) => {
  return (
    <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-[#E7E1D4] text-[#1D1B17] dark:bg-[#23201A] dark:text-[#ECE8DE] border border-[#D5CCB9] dark:border-[#3A3428] text-[11px] font-semibold leading-none">
      {line}
    </span>
  );
};

export const FinishBadge: React.FC<{
  finish: FinishType;
  winner: 'me' | 'opponent' | 'draw';
}> = ({ finish, winner }) => {
  const pts =
    finish === 'Xtreme'
      ? 3
      : finish === 'Burst' || finish === 'Over'
        ? 2
        : finish === 'Spin'
          ? 1
          : 0;

  const color =
    winner === 'me'
      ? 'bg-emerald-500/15 text-emerald-700 border-emerald-500/35 dark:text-emerald-300'
      : winner === 'opponent'
        ? 'bg-rose-500/15 text-rose-700 border-rose-500/35 dark:text-rose-300'
        : 'bg-[#E7E1D4] text-[#5D5A53] border-[#D5CCB9] dark:bg-[#23201A] dark:text-[#9F998C] dark:border-[#3A3428]';

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-semibold border tabular-nums ${color}`}
    >
      <span>{finish}</span>
      {pts > 0 && <span className="opacity-85">+{pts}</span>}
    </span>
  );
};
