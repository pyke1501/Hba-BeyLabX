import React from 'react';
import { BeyArchetype, BeyLine, FinishType, MetaTier } from '../types/beyblade';

export const TierBadge: React.FC<{ tier?: MetaTier }> = ({ tier }) => {
  if (!tier) return null;
  const styles: Record<MetaTier, string> = {
    SS: 'bg-rose-500/15 text-rose-700 border-rose-500/30 dark:bg-rose-500/20 dark:text-rose-300 dark:border-rose-500/40',
    S: 'bg-amber-500/15 text-amber-800 border-amber-500/30 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/40',
    A: 'bg-blue-500/15 text-blue-700 border-blue-500/30 dark:bg-blue-500/20 dark:text-blue-300 dark:border-blue-500/40',
    B: 'bg-slate-200 text-slate-700 border-slate-300 dark:bg-[#232834] dark:text-slate-300 dark:border-[#323948]',
    Rogue: 'bg-slate-200 text-slate-700 border-slate-300 dark:bg-[#232834] dark:text-slate-300 dark:border-[#323948]',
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
    Stamina: 'bg-amber-500',
    Balance: 'bg-blue-500',
  };
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300">
      <span className={`w-1.5 h-1.5 rounded-full ${dotColors[archetype]}`} />
      <span>{archetype}</span>
    </span>
  );
};

export const LineTag: React.FC<{ line: BeyLine }> = ({ line }) => {
  return (
    <span className="inline-flex items-center px-1.5 py-0.5 rounded bg-slate-200/70 text-slate-700 dark:bg-[#232834] dark:text-slate-300 text-[11px] font-semibold leading-none">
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
      ? 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30 dark:text-emerald-300'
      : winner === 'opponent'
        ? 'bg-rose-500/15 text-rose-700 border-rose-500/30 dark:text-rose-300'
        : 'bg-slate-200/70 text-slate-700 border-slate-300 dark:bg-[#232834] dark:text-slate-300 dark:border-[#323948]';

  return (
    <span
      className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-xs font-semibold border tabular-nums ${color}`}
    >
      <span>{finish}</span>
      {pts > 0 && <span className="opacity-85">+{pts}</span>}
    </span>
  );
};
