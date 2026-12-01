import React from 'react';
import { formatWeight } from '../data/parts';
import { AssemblyPartSummary, ComboConfigKind } from '../engine/assembly';

export const ConfigKindTag: React.FC<{ kind: ComboConfigKind }> = ({ kind }) => {
  const tone =
    kind === 'CX Expand'
      ? 'border-[#1d6ff2]/40 bg-[#1d6ff2]/12 text-[#1d6ff2] dark:text-[#6ea8ff]'
      : kind === 'CX'
        ? 'border-purple-500/35 bg-purple-500/12 text-purple-700 dark:text-purple-300'
        : kind === 'UX'
          ? 'border-amber-500/35 bg-amber-500/12 text-amber-800 dark:text-amber-300'
          : 'border-slate-300 dark:border-[#323948] bg-slate-100 dark:bg-[#1e232d] text-slate-700 dark:text-slate-300';

  return (
    <span className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-bold tracking-wide ${tone}`}>
      {kind}
    </span>
  );
};

export const ComboOrderedPartsList: React.FC<{
  parts: AssemblyPartSummary[];
  showWeights?: boolean;
}> = ({ parts, showWeights = false }) => (
  <div className="divide-y divide-slate-200/80 dark:divide-[#2a303d] rounded-lg border border-slate-200/80 dark:border-[#2a303d] bg-slate-50/70 dark:bg-[#12151b]/70 px-2.5 text-xs">
    {parts.map((part) => (
      <div key={part.role} className="py-1.5 flex items-center justify-between gap-2">
        <span className="text-slate-500 dark:text-slate-400 shrink-0">{part.role}</span>
        <span
          className={`text-right font-semibold min-w-0 truncate ${
            part.missing
              ? 'text-amber-700 dark:text-amber-300'
              : part.integratedNote
                ? 'text-slate-500 dark:text-slate-400'
                : 'text-slate-900 dark:text-white'
          }`}
        >
          {part.name}
          {part.shortCode && part.shortCode.toLowerCase() !== part.name.toLowerCase()
            ? ` (${part.shortCode})`
            : ''}
          {showWeights && !part.missing && !part.integratedNote && (
            <span className="ml-1.5 font-normal text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
              · {formatWeight(part.weightGrams)}
            </span>
          )}
        </span>
      </div>
    ))}
  </div>
);

export const ExpandableComboDetails: React.FC<{
  parts: AssemblyPartSummary[];
  showWeights?: boolean;
  summaryLabel?: string;
}> = ({ parts, showWeights = false, summaryLabel = 'Xem đủ linh kiện' }) => (
  <details className="w-full text-left text-[11px]">
    <summary className="cursor-pointer select-none font-medium text-[#1d6ff2] dark:text-[#4d97ff]">
      {summaryLabel} ({parts.length} phần)
    </summary>
    <div className="mt-1.5">
      <ComboOrderedPartsList parts={parts} showWeights={showWeights} />
    </div>
  </details>
);
