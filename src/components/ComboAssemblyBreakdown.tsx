import React from 'react';
import { useLanguage } from '../i18n/Language';
import { formatWeight } from '../data/parts';
import { AssemblyPartSummary, ComboConfigKind } from '../engine/assembly';

export const ConfigKindTag: React.FC<{ kind: ComboConfigKind }> = ({ kind }) => {
  const tone =
    kind === 'CX Expand'
      ? 'border-[#D6B25E]/70 bg-[#D6B25E]/20 text-[#8A6A22] dark:text-[#F0D68C]'
      : kind === 'CX'
        ? 'border-[#D6B25E]/40 bg-[#D6B25E]/10 text-[#8A6A22] dark:text-[#D6B25E]'
        : kind === 'UX'
          ? 'border-[#8A6A22]/35 bg-[#E7E1D4] text-[#1D1B17] dark:bg-[#23201A] dark:text-[#ECE8DE] dark:border-[#3A3428]'
          : 'border-[#D5CCB9] dark:border-[#2B2822] bg-[#F2EEE5] dark:bg-[#1C1B18] text-[#5D5A53] dark:text-[#9F998C]';

  return (
    <span className={`inline-flex items-center px-1.5 py-0.5 rounded border text-[10px] font-bold tracking-wider uppercase ${tone}`}>
      {kind}
    </span>
  );
};

export const ComboOrderedPartsList: React.FC<{
  parts: AssemblyPartSummary[];
  showWeights?: boolean;
}> = ({ parts, showWeights = false }) => {
  const { t: tr } = useLanguage();
  return (
  <div className="divide-y divide-[#D5CCB9] rounded border border-[#8A6A22]/35 bg-[#F2EEE5] px-3 text-xs text-[#1D1B17]">
    {parts.map((part) => (
      <div key={part.role} className="py-1.5 flex items-center justify-between gap-2">
        <span className="text-[11px] uppercase tracking-[0.08em] text-[#5D5A53] font-semibold shrink-0">
          {part.role}
        </span>
        <span
          className={`text-right font-semibold min-w-0 truncate ${
            part.missing
              ? 'text-rose-700'
              : part.integratedNote
                ? 'text-[#5D5A53]'
                : 'text-[#1D1B17]'
          }`}
        >
          {part.missing || part.integratedNote ? tr(part.name) : part.name}
          {part.shortCode && part.shortCode.toLowerCase() !== part.name.toLowerCase()
            ? ` (${part.shortCode})`
            : ''}
          {showWeights && !part.missing && !part.integratedNote && (
            <span className="ml-1.5 font-normal text-[11px] text-[#5D5A53] tabular-nums">
              · {tr(formatWeight(part.weightGrams))}
            </span>
          )}
        </span>
      </div>
    ))}
  </div>
  );
};

export const ExpandableComboDetails: React.FC<{
  parts: AssemblyPartSummary[];
  showWeights?: boolean;
  summaryLabel?: string;
}> = ({ parts, showWeights = false, summaryLabel = 'Xem đủ linh kiện' }) => {
  const { t: tr } = useLanguage();
  return (
  <details className="w-full text-left text-[11px]">
    <summary className="cursor-pointer select-none font-semibold text-[#8A6A22] dark:text-[#D6B25E] hover:text-[#F0D68C]">
      {tr(summaryLabel)} ({parts.length} {tr('phần)')}
    </summary>
    <div className="mt-1.5">
      <ComboOrderedPartsList parts={parts} showWeights={showWeights} />
    </div>
  </details>
  );
};
