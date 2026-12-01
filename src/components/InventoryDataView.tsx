import React, { useRef, useState } from 'react';
import { Check, Download, Plus, RotateCcw, Search, Trash2, Upload } from 'lucide-react';
import {
  CX_ASSIST_BLADES,
  CX_LOCK_CHIPS,
  CX_OVER_BLADES,
  catalogueById,
  formatWeight,
  searchPart,
} from '../data/parts';
import { AppPersistedState, createExportJson, parseImportJson } from '../db/storage';
import {
  BeyArchetype,
  BeyLine,
  BitPart,
  BladePart,
  RatchetPart,
  SpinDirection,
  UserInventory,
} from '../types/beyblade';
import { LineTag, TierBadge } from './Badges';
import { PartImage } from './PartImage';

interface InventoryDataViewProps {
  onQuantity: (id: string, quantity: number) => void;
  state: AppPersistedState;
  blades: BladePart[];
  ratchets: RatchetPart[];
  bits: BitPart[];
  onToggleOwned: (type: 'blade' | 'ratchet' | 'bit', id: string) => void;
  onAddCustomBlade: (blade: BladePart) => void;
  onImportState: (newState: AppPersistedState) => void;
  onResetSampleData: () => void;
  onClearMatchesOnly: () => void;
}

export const InventoryDataView: React.FC<InventoryDataViewProps> = ({
  state,
  blades,
  ratchets,
  bits,
  onToggleOwned,
  onQuantity,
  onAddCustomBlade,
  onImportState,
  onResetSampleData,
  onClearMatchesOnly,
}) => {
  const [partTab, setPartTab] = useState<'all' | 'blade' | 'assist' | 'over' | 'chip' | 'ratchet' | 'bit'>('all');
  const [newBladeName, setNewBladeName] = useState('');
  const [query, setQuery] = useState('');
  const visible = (part: { id: string; name: string }) => searchPart(part, query);
  const [newBladeLine, setNewBladeLine] = useState<BeyLine>('UX');
  const [newBladeArch, setNewBladeArch] = useState<BeyArchetype>('Attack');
  const [newBladeSpin, setNewBladeSpin] = useState<SpinDirection>('Right');
  const [newBladeWeight, setNewBladeWeight] = useState('37.0');
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const inventory: UserInventory = state.inventory;

  const handleAddCustom = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newBladeName.trim()) return;
    const custom: BladePart = {
      id: `custom-blade-${Date.now()}`,
      name: newBladeName.trim(),
      line: newBladeLine,
      archetype: newBladeArch,
      spin: newBladeSpin,
      weightGrams: parseFloat(newBladeWeight) || 36.5,
      tier: 'Rogue',
      notes: 'Linh kiện người dùng tự thêm.',
    };
    onAddCustomBlade(custom);
    setNewBladeName('');
    setStatusMsg(`Đã thêm "${custom.name}" vào kho.`);
  };

  const handleExport = () => {
    const json = createExportJson(state);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `beylab-x-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setStatusMsg('Đã xuất file JSON sao lưu.');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const restored = parseImportJson(text);
      onImportState(restored);
      setStatusMsg('Khôi phục dữ liệu thành công.');
    } catch {
      setStatusMsg('File JSON không hợp lệ.');
    } finally {
      e.target.value = '';
    }
  };

  const inputClass =
    'rounded-lg border border-slate-200 dark:border-[#2A2721] bg-white dark:bg-[#0E0E0E] px-2.5 py-2 text-xs text-slate-900 dark:text-slate-100';

  const filteredBlades = blades.filter(visible);
  const filteredAssists = CX_ASSIST_BLADES.filter(visible);
  const filteredOvers = CX_OVER_BLADES.filter(visible);
  const filteredChips = CX_LOCK_CHIPS.filter(visible);
  const filteredRatchets = ratchets.filter(visible);
  const filteredBits = bits.filter(visible);

  const ownedAssistCount = CX_ASSIST_BLADES.filter((p) => (inventory.cxQuantities?.[p.id] ?? 0) > 0).length;
  const ownedOverCount = CX_OVER_BLADES.filter((p) => (inventory.cxQuantities?.[p.id] ?? 0) > 0).length;
  const ownedChipCount = CX_LOCK_CHIPS.filter((p) => (inventory.cxQuantities?.[p.id] ?? 0) > 0).length;
  const totalCatalogCount =
    blades.length +
    CX_ASSIST_BLADES.length +
    CX_OVER_BLADES.length +
    CX_LOCK_CHIPS.length +
    ratchets.length +
    bits.length;
  const totalFilteredCount =
    filteredBlades.length +
    filteredAssists.length +
    filteredOvers.length +
    filteredChips.length +
    filteredRatchets.length +
    filteredBits.length;

  const getKindLabel = (id: string, fallback: string) => {
    const kind = catalogueById.get(id)?.kind;
    switch (kind) {
      case 'main':
        return 'Main Blade (CX)';
      case 'metal':
        return 'Metal Blade (CX Expand)';
      case 'assist':
        return 'Assist Blade';
      case 'over':
        return 'Over Blade';
      case 'chip':
        return 'Lock Chip';
      case 'fusion':
        return 'Fusion Ratchet';
      case 'ratchet':
        return 'Ratchet';
      case 'bit':
        return 'Bit';
      default:
        return fallback;
    }
  };

  const getCompatibilityLabel = (id: string) => {
    const row = catalogueById.get(id);
    if (!row) return null;
    if (row.kind === 'assist') return 'Tương thích: CX & CX Expand (Main Blade hoặc Over Blade)';
    if (row.kind === 'over') return 'Tương thích: Chỉ CX Expand (lắp cùng Metal Blade)';
    if (row.kind === 'chip') return 'Tương thích: CX & CX Expand';
    if (row.kind === 'metal') return 'Tương thích: CX Expand (cần Lock Chip, Over Blade, Assist Blade)';
    if (row.kind === 'main') return 'Tương thích: CX (cần Lock Chip, Assist Blade)';
    if (row.includesRatchet) return 'Tương thích: Tích hợp sẵn Ratchet';
    if (row.restrictions?.ratchetType?.length) {
      return `Tương thích: Chỉ Ratchet ${row.restrictions.ratchetType.join(', ')}`;
    }
    if (row.kind === 'fusion') return 'Tương thích: Tích hợp sẵn Bit (không lắp Bit rời)';
    return null;
  };

  const renderReleaseDetails = (id: string) => {
    const row = catalogueById.get(id);
    if (!row || (!row.releases?.length && !row.dataUrl)) return null;
    return (
      <details
        className="w-full pt-1.5 border-t border-[#D5CCB9] dark:border-[#2A2721] text-[11px]"
        onClick={(e) => e.stopPropagation()}
      >
        <summary className="cursor-pointer select-none font-semibold text-[#8A6A22] dark:text-[#D6B25E] hover:text-[#F0D68C]">
          Chi tiết phát hành ({row.releases?.length ?? 0}) & nguồn
        </summary>
        <div className="mt-1.5 space-y-1 paper-inset">
          {row.releases?.slice(0, 4).map((rel) => (
            <div key={rel.id} className="leading-snug text-[#1D1B17]">
              <span className="font-semibold">{rel.name}</span>
              {rel.date && <span className="text-[#5D5A53]"> · {rel.date}</span>}
              {rel.url && (
                <>
                  {' · '}
                  <a
                    href={rel.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[#8A6A22] font-semibold underline"
                  >
                    Nguồn
                  </a>
                </>
              )}
            </div>
          ))}
          {(row.releases?.length ?? 0) > 4 && (
            <div className="text-[10px] text-[#5D5A53]">
              Và {(row.releases?.length ?? 0) - 4} đợt phát hành khác
            </div>
          )}
          {row.weightSource && (
            <div className="text-[10px] text-[#5D5A53]">
              Nguồn cân nặng: {row.weightSource}
            </div>
          )}
          {row.dataUrl && (
            <div>
              <a
                href={row.dataUrl}
                target="_blank"
                rel="noreferrer"
                className="text-[10px] text-[#8A6A22] font-semibold underline"
              >
                Dữ liệu catalogue gốc
              </a>
            </div>
          )}
        </div>
      </details>
    );
  };

  const renderCxModuleSection = (
    title: string,
    items: Array<{
      id: string;
      name: string;
      shortCode?: string;
      archetype?: BeyArchetype;
      weightGrams?: number;
    }>,
    partTypeLabel: string,
  ) => (
    <section className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
          {title} ({items.length})
        </h2>
      </div>
      {items.length === 0 ? (
        <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
          Không tìm thấy {partTypeLabel} phù hợp trong kho.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
          {items.map((p) => {
            const qty = inventory.cxQuantities?.[p.id] ?? 0;
            const owned = qty > 0;
            const compat = getCompatibilityLabel(p.id);
            const showCode = p.shortCode && p.shortCode.toLowerCase() !== p.name.toLowerCase();
            return (
              <div
                key={p.id}
                className={`p-3 rounded-lg border transition flex flex-col justify-between gap-2.5 ${
                  owned
                    ? 'bg-[#D6B25E]/12 border-[#D6B25E]/70'
                    : 'bg-white dark:bg-[#151515] border-slate-200 dark:border-[#2A2721]'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-start gap-2.5">
                    <PartImage id={p.id} name={p.name} size="md" />
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-sm text-slate-900 dark:text-white">
                          {p.name}
                        </span>
                        {showCode && (
                          <span className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#23201A] text-[10px] font-semibold text-slate-700 dark:text-slate-300">
                            {p.shortCode}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-medium text-[#8A6A22] dark:text-[#D6B25E]">
                        {partTypeLabel}
                        {p.archetype ? ` · ${p.archetype}` : ''}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatWeight(p.weightGrams)}
                      </div>
                      {compat && (
                        <div className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                          {compat}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-col items-end gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onQuantity(p.id, owned ? 0 : 1)}
                      aria-label={`${owned ? 'Bỏ đánh dấu' : 'Đánh dấu đang có'} ${p.name}`}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded text-[11px] font-semibold border cursor-pointer transition ${
                        owned
                          ? 'bg-[#D6B25E] border-[#D6B25E] text-[#0C0C0C]'
                          : 'border-slate-300 dark:border-[#3A3428] text-slate-600 dark:text-slate-300 hover:border-slate-400'
                      }`}
                    >
                      {owned && <Check className="w-3 h-3" />}
                      {owned ? 'Đang có' : 'Chưa có'}
                    </button>
                    <label className="flex items-center gap-1 text-[10px] text-slate-500 dark:text-slate-400">
                      <span>SL</span>
                      <input
                        aria-label={`Số lượng ${p.name}`}
                        className="field w-14 py-1 px-1.5 text-center text-xs tabular-nums"
                        type="number"
                        min="0"
                        step="1"
                        value={qty}
                        onChange={(e) =>
                          onQuantity(
                            p.id,
                            Number.isSafeInteger(e.target.valueAsNumber)
                              ? Math.max(0, e.target.valueAsNumber)
                              : 0,
                          )
                        }
                      />
                    </label>
                  </div>
                </div>
                {renderReleaseDetails(p.id)}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="font-display text-2xl text-[#1D1B17] dark:text-[#ECE8DE]">
            Kho linh kiện & Dữ liệu
          </h1>
          <p className="font-editorial italic text-sm text-[#5D5A53] dark:text-[#9F998C]">
            Tìm nhanh theo tên hoặc ký hiệu, đánh dấu sở hữu và sao lưu dữ liệu IndexedDB / JSON
          </p>
        </div>
        <a
          href={import.meta.env.BASE_URL + 'part-image-credits.md'}
          className="text-xs font-semibold text-[#8A6A22] dark:text-[#D6B25E] hover:text-[#F0D68C] underline"
          target="_blank"
          rel="noreferrer"
        >
          Nguồn ảnh linh kiện
        </a>
      </div>

      {statusMsg && (
        <div
          role="status"
          className="rounded-lg border border-[#D6B25E]/50 bg-[#D6B25E]/12 px-4 py-2.5 text-xs font-medium text-[#8A6A22] dark:text-[#D6B25E]"
        >
          {statusMsg}
        </div>
      )}

      {/* Search + Part Type Filter right at the top for fast access */}
      <div className="panel p-4 sm:p-5 space-y-4">
        <div className="space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              aria-label="Tìm trong kho theo tên hoặc ký hiệu"
              className="w-full rounded-lg border border-slate-200 dark:border-[#2A2721] bg-white dark:bg-[#0E0E0E] pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
              placeholder="Tìm trong kho theo tên, bí danh hoặc ký hiệu (vd: Heavy, H, Break, B, W)..."
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>

          <div
            role="tablist"
            aria-label="Bộ lọc loại linh kiện trong kho"
            className="flex flex-wrap gap-1.5 rounded-lg border border-slate-200 dark:border-[#2A2721] bg-slate-100 dark:bg-[#0C0C0C] p-1"
          >
            {(
              [
                {
                  id: 'all',
                  label: `Tất cả (${totalCatalogCount})`,
                },
                {
                  id: 'blade',
                  label: `Blades (${inventory.ownedBladeIds.length}/${blades.length})`,
                },
                {
                  id: 'assist',
                  label: `Assist Blade (${ownedAssistCount}/${CX_ASSIST_BLADES.length})`,
                },
                {
                  id: 'over',
                  label: `Over Blade (${ownedOverCount}/${CX_OVER_BLADES.length})`,
                },
                {
                  id: 'chip',
                  label: `Lock Chip (${ownedChipCount}/${CX_LOCK_CHIPS.length})`,
                },
                {
                  id: 'ratchet',
                  label: `Ratchets (${inventory.ownedRatchetIds.length}/${ratchets.length})`,
                },
                {
                  id: 'bit',
                  label: `Bits (${inventory.ownedBitIds.length}/${bits.length})`,
                },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={partTab === t.id}
                onClick={() => setPartTab(t.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition ${
                  partTab === t.id
                    ? 'bg-[#D6B25E] text-[#0C0C0C]'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {partTab === 'all' && totalFilteredCount === 0 && (
          <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
            Không tìm thấy linh kiện phù hợp trong toàn bộ kho.
          </div>
        )}

        {(partTab === 'blade' || (partTab === 'all' && filteredBlades.length > 0)) && (
          <section className="space-y-2.5">
            {partTab === 'all' && (
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                Blades ({filteredBlades.length})
              </h2>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {filteredBlades.map((b) => {
                const owned = inventory.ownedBladeIds.includes(b.id);
                const compat = getCompatibilityLabel(b.id);
                return (
                  <div
                    key={b.id}
                    className={`p-3 rounded-lg border transition flex flex-col justify-between gap-2 ${
                      owned
                        ? 'bg-[#D6B25E]/12 border-[#D6B25E]/70'
                        : 'bg-white dark:bg-[#151515] border-slate-200 dark:border-[#2A2721] hover:border-slate-400'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onToggleOwned('blade', b.id)}
                      className="text-left w-full cursor-pointer flex items-start justify-between gap-2"
                    >
                      <div className="flex min-w-0 flex-col items-start gap-2">
                        <PartImage id={b.id} name={b.name} size="md" />
                        <div className="flex flex-wrap items-center gap-1.5 font-semibold text-sm text-slate-900 dark:text-white">
                          <LineTag line={b.line} />
                          <span>{b.name}</span>
                          <TierBadge tier={b.tier} />
                        </div>
                        <div className="text-[11px] font-medium text-[#8A6A22] dark:text-[#D6B25E]">
                          {getKindLabel(b.id, 'Blade')} · {b.archetype}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {formatWeight(b.weightGrams)} · {b.spin}
                        </div>
                        {compat && (
                          <div className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                            {compat}
                          </div>
                        )}
                      </div>
                      <div className="flex flex-col items-end gap-1 shrink-0">
                        <span
                          className={`w-5 h-5 rounded flex items-center justify-center border ${
                            owned
                              ? 'bg-[#D6B25E] border-[#D6B25E] text-[#0C0C0C]'
                              : 'border-slate-300 dark:border-[#3A3428]'
                          }`}
                        >
                          {owned && <Check className="w-3.5 h-3.5" />}
                        </span>
                        <span
                          className={`text-[10px] font-semibold ${
                            owned
                              ? 'text-[#8A6A22] dark:text-[#D6B25E]'
                              : 'text-slate-400 dark:text-slate-500'
                          }`}
                        >
                          {owned ? 'Đang có' : 'Chưa có'}
                        </span>
                      </div>
                    </button>
                    {renderReleaseDetails(b.id)}
                  </div>
                );
              })}
              {partTab === 'blade' && filteredBlades.length === 0 && (
                <div className="col-span-full py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  Không tìm thấy Blade phù hợp trong kho.
                </div>
              )}
            </div>
          </section>
        )}

        {(partTab === 'assist' || (partTab === 'all' && filteredAssists.length > 0)) &&
          renderCxModuleSection('Assist Blade', filteredAssists, 'Assist Blade')}

        {(partTab === 'over' || (partTab === 'all' && filteredOvers.length > 0)) &&
          renderCxModuleSection('Over Blade', filteredOvers, 'Over Blade')}

        {(partTab === 'chip' || (partTab === 'all' && filteredChips.length > 0)) &&
          renderCxModuleSection('Lock Chip', filteredChips, 'Lock Chip')}

        {(partTab === 'ratchet' || (partTab === 'all' && filteredRatchets.length > 0)) && (
          <section className="space-y-2.5">
            {partTab === 'all' && (
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                Ratchets ({filteredRatchets.length})
              </h2>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {filteredRatchets.map((r) => {
                const owned = inventory.ownedRatchetIds.includes(r.id);
                const compat = getCompatibilityLabel(r.id);
                return (
                  <div
                    key={r.id}
                    className={`p-3 rounded-lg border transition flex flex-col justify-between gap-2 ${
                      owned
                        ? 'bg-[#D6B25E]/12 border-[#D6B25E]/70'
                        : 'bg-white dark:bg-[#151515] border-slate-200 dark:border-[#2A2721] hover:border-slate-400'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onToggleOwned('ratchet', r.id)}
                      className="text-left w-full cursor-pointer flex items-start justify-between gap-2"
                    >
                      <div className="flex min-w-0 flex-col items-start gap-2">
                        <PartImage id={r.id} name={r.name} size="md" />
                        <div className="flex items-center gap-1.5">
                          <span className="font-semibold text-sm text-slate-900 dark:text-white">
                            {r.name}
                          </span>
                          <TierBadge tier={r.tier} />
                        </div>
                        <div className="text-[11px] font-medium text-[#8A6A22] dark:text-[#D6B25E]">
                          {getKindLabel(r.id, 'Ratchet')}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {formatWeight(r.weightGrams)}
                          {r.heightMm !== undefined && ` · ${r.heightMm} mm`}
                        </div>
                        {compat && (
                          <div className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                            {compat}
                          </div>
                        )}
                      </div>
                      <span
                        className={`w-5 h-5 rounded flex items-center justify-center shrink-0 border ${
                          owned
                            ? 'bg-[#D6B25E] border-[#D6B25E] text-[#0C0C0C]'
                            : 'border-slate-300 dark:border-[#3A3428]'
                        }`}
                      >
                        {owned && <Check className="w-3.5 h-3.5" />}
                      </span>
                    </button>
                    {renderReleaseDetails(r.id)}
                  </div>
                );
              })}
              {partTab === 'ratchet' && filteredRatchets.length === 0 && (
                <div className="col-span-full py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  Không tìm thấy Ratchet phù hợp trong kho.
                </div>
              )}
            </div>
          </section>
        )}

        {(partTab === 'bit' || (partTab === 'all' && filteredBits.length > 0)) && (
          <section className="space-y-2.5">
            {partTab === 'all' && (
              <h2 className="text-xs font-semibold uppercase tracking-wide text-slate-600 dark:text-slate-300">
                Bits ({filteredBits.length})
              </h2>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
              {filteredBits.map((b) => {
                const owned = inventory.ownedBitIds.includes(b.id);
                return (
                  <div
                    key={b.id}
                    className={`p-3 rounded-lg border transition flex flex-col justify-between gap-2 ${
                      owned
                        ? 'bg-[#D6B25E]/12 border-[#D6B25E]/70'
                        : 'bg-white dark:bg-[#151515] border-slate-200 dark:border-[#2A2721] hover:border-slate-400'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => onToggleOwned('bit', b.id)}
                      className="text-left w-full cursor-pointer flex items-start justify-between gap-2"
                    >
                      <div className="flex min-w-0 flex-col items-start gap-2">
                        <PartImage id={b.id} name={b.name} size="md" />
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-sm text-slate-900 dark:text-white">
                            {b.name} ({b.shortCode})
                          </span>
                          <TierBadge tier={b.tier} />
                        </div>
                        <div className="text-[11px] font-medium text-[#8A6A22] dark:text-[#D6B25E]">
                          Bit · {b.archetype}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                          {formatWeight(b.weightGrams)}
                        </div>
                      </div>
                      <span
                        className={`w-5 h-5 rounded flex items-center justify-center shrink-0 border ${
                          owned
                            ? 'bg-[#D6B25E] border-[#D6B25E] text-[#0C0C0C]'
                            : 'border-slate-300 dark:border-[#3A3428]'
                        }`}
                      >
                        {owned && <Check className="w-3.5 h-3.5" />}
                      </span>
                    </button>
                    {renderReleaseDetails(b.id)}
                  </div>
                );
              })}
              {partTab === 'bit' && filteredBits.length === 0 && (
                <div className="col-span-full py-8 text-center text-xs text-slate-500 dark:text-slate-400">
                  Không tìm thấy Bit phù hợp trong kho.
                </div>
              )}
            </div>
          </section>
        )}
      </div>

      {/* Add Custom Blade */}
      <form onSubmit={handleAddCustom} className="panel p-5 space-y-3">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
          <Plus className="w-4 h-4 text-[#D6B25E]" />
          Thêm Blade mới
        </h2>
        <div className="grid grid-cols-2 md:grid-cols-6 gap-2.5">
          <input
            type="text"
            value={newBladeName}
            onChange={(e) => setNewBladeName(e.target.value)}
            placeholder="Tên Blade..."
            className={`col-span-2 ${inputClass}`}
          />
          <select
            value={newBladeLine}
            onChange={(e) => setNewBladeLine(e.target.value as BeyLine)}
            className={inputClass}
          >
            <option value="UX">UX</option>
            <option value="BX">BX</option>
            <option value="CX">CX</option>
          </select>
          <select
            value={newBladeArch}
            onChange={(e) => setNewBladeArch(e.target.value as BeyArchetype)}
            className={inputClass}
          >
            <option value="Attack">Attack</option>
            <option value="Stamina">Stamina</option>
            <option value="Defense">Defense</option>
            <option value="Balance">Balance</option>
          </select>
          <select
            value={newBladeSpin}
            onChange={(e) => setNewBladeSpin(e.target.value as SpinDirection)}
            className={inputClass}
          >
            <option value="Right">Quay Phải</option>
            <option value="Left">Quay Trái</option>
          </select>
          <div className="flex gap-2">
            <input
              type="number"
              step="0.1"
              value={newBladeWeight}
              onChange={(e) => setNewBladeWeight(e.target.value)}
              className={`w-20 ${inputClass}`}
            />
            <button type="submit" className="btn-primary !min-h-[36px] !py-1.5 !px-3 !text-xs flex-1">
              Thêm
            </button>
          </div>
        </div>
      </form>

      {/* Backup & Data Management */}
      <div id="data-management" className="panel p-5 space-y-3 scroll-mt-20">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
          Sao lưu & Quản lý dữ liệu
        </h2>
        <div className="flex flex-wrap gap-2.5">
          <button
            type="button"
            onClick={handleExport}
            className="btn-primary !min-h-[38px] !py-1.5 !px-3.5 !text-xs"
          >
            <Download className="w-3.5 h-3.5" />
            Export JSON
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="btn-secondary !min-h-[38px] !py-1.5 !px-3.5 !text-xs"
          >
            <Upload className="w-3.5 h-3.5" />
            Import JSON
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            onChange={handleImportFile}
            className="hidden"
          />

          <button
            type="button"
            onClick={() => {
              onClearMatchesOnly();
              setStatusMsg('Đã xóa lịch sử đấu để bắt đầu ghi mới.');
            }}
            className="btn-secondary !min-h-[38px] !py-1.5 !px-3.5 !text-xs !border-rose-500/40 text-rose-600 dark:text-rose-400"
          >
            <Trash2 className="w-3.5 h-3.5" />
            Xóa lịch sử đấu
          </button>

          <button
            type="button"
            onClick={() => {
              onResetSampleData();
              setStatusMsg('Đã khôi phục dữ liệu mẫu.');
            }}
            className="btn-secondary !min-h-[38px] !py-1.5 !px-3.5 !text-xs"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Khôi phục dữ liệu mẫu
          </button>
        </div>
      </div>
    </div>
  );
};
