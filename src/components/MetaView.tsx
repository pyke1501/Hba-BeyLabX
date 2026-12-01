import { useLanguage } from '../i18n/Language';
import React, { useMemo, useRef, useState } from 'react';
import { BookmarkPlus, Check, Download, RefreshCw, Upload } from 'lucide-react';
import { LATEST_META_SNAPSHOT } from '../data/meta';
import { BIT_PARTS, BLADE_PARTS, RATCHET_PARTS } from '../data/parts';
import { DEFAULT_INVENTORY, parseQuickMetaText, validateMetaSnapshotJson } from '../db/storage';
import { allowedMetaFeed, fetchMetaText, META_INPUT_LIMIT, readInputFile } from '../db/inputLimits';
import { describeComboAssembly, inspectAssembly } from '../engine/assembly';
import {
  BeyArchetype,
  BeyCombo,
  MetaComboEntry,
  MetaSnapshot,
  MetaTier,
} from '../types/beyblade';
import { ArchetypeDot, TierBadge } from './Badges';
import { ConfigKindTag, ExpandableComboDetails } from './ComboAssemblyBreakdown';
import { PartImage } from './PartImage';

interface MetaViewProps {
  availability: (combo: MetaComboEntry) => ReturnType<typeof inspectAssembly>;
  metaSnapshot: MetaSnapshot;
  savedCombos: BeyCombo[];
  metaFeedUrl: string;
  onSaveMetaCombo: (metaCombo: MetaComboEntry) => void;
  onUpdateMetaSnapshot: (snapshot: MetaSnapshot, feedUrl?: string) => void;
}

export const MetaView: React.FC<MetaViewProps> = ({
  metaSnapshot,
  availability,
  savedCombos,
  metaFeedUrl,
  onSaveMetaCombo,
  onUpdateMetaSnapshot,
}) => {
  const { t: tr } = useLanguage();
  const [tierFilter, setTierFilter] = useState<'ALL' | MetaTier>('ALL');
  const [archFilter, setArchFilter] = useState<'ALL' | BeyArchetype>('ALL');
  const [showSyncPanel, setShowSyncPanel] = useState(false);
  const [syncTab, setSyncTab] = useState<'quick' | 'json' | 'url'>('quick');
  const [feedUrlInput, setFeedUrlInput] = useState(metaFeedUrl);
  const [quickTextInput, setQuickTextInput] = useState('');
  const [rawJsonInput, setRawJsonInput] = useState('');
  const [mergeMode, setMergeMode] = useState<'replace' | 'merge'>('merge');
  const [syncMessage, setSyncMessage] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null,
  );
  const [isSyncing, setIsSyncing] = useState(false);
  const metaFileInputRef = useRef<HTMLInputElement>(null);

  const savedComboNames = useMemo(
    () => new Set(savedCombos.map((c) => c.name.toLowerCase())),
    [savedCombos],
  );

  const filteredCombos = useMemo(() => {
    return metaSnapshot.combos.filter((c) => {
      if (tierFilter !== 'ALL' && c.tier !== tierFilter) return false;
      if (archFilter !== 'ALL' && c.archetype !== archFilter) return false;
      return true;
    });
  }, [metaSnapshot.combos, tierFilter, archFilter]);

  const applySnapshot = (incoming: MetaSnapshot, feedUrl?: string) => {
    if (mergeMode === 'merge') {
      const existingByName = new Map(
        metaSnapshot.combos.map((c) => [c.name.toLowerCase(), c]),
      );
      const nameById = new Map(metaSnapshot.combos.map((c) => [c.id, c.name.toLowerCase()]));
      for (const item of incoming.combos) {
        const name = item.name.toLowerCase();
        const oldName = nameById.get(item.id);
        if (oldName !== undefined) existingByName.delete(oldName);
        const replaced = existingByName.get(name);
        if (replaced) nameById.delete(replaced.id);
        existingByName.set(name, item);
        nameById.set(item.id, name);
      }
      const combos = [...existingByName.values()];
      const ids = new Set(combos.map((combo) => combo.id));
      const decks = new Map([...metaSnapshot.decks, ...incoming.decks].map((deck) => [deck.id, deck]));
      const merged: MetaSnapshot = {
        ...incoming,
        combos,
        decks: [...decks.values()].filter((deck) => deck.comboIds.every((id) => ids.has(id))),
      };
      onUpdateMetaSnapshot(merged, feedUrl);
      return merged.combos.length;
    }
    onUpdateMetaSnapshot(incoming, feedUrl);
    return incoming.combos.length;
  };

  const handleSyncFromBuiltIn = async () => {
    setIsSyncing(true);
    setSyncMessage(null);
    try {
      const url = new URL(import.meta.env.BASE_URL + 'meta-latest.json', window.location.href);
      const validated = validateMetaSnapshotJson(await fetchMetaText(url));
      onUpdateMetaSnapshot(validated, feedUrlInput);
      setSyncMessage({
        type: 'ok',
        text: tr("Đã đồng bộ Meta mới nhất {0} ({1} combos).", validated.version, validated.combos.length),
      });
      return;
    } catch {
      // Fallback to bundled snapshot
    } finally {
      setIsSyncing(false);
    }
    onUpdateMetaSnapshot(LATEST_META_SNAPSHOT, feedUrlInput);
    setSyncMessage({
      type: 'ok',
      text: tr("Đã đồng bộ Meta {0} ({1} combos).", LATEST_META_SNAPSHOT.version, LATEST_META_SNAPSHOT.combos.length),
    });
  };

  const handleFetchRemoteMeta = async () => {
    if (!feedUrlInput.trim()) {
      setSyncMessage({ type: 'err', text: tr("Vui lòng nhập URL JSON Meta Feed.") });
      return;
    }
    setIsSyncing(true);
    setSyncMessage(null);
    try {
      const url = allowedMetaFeed(feedUrlInput, window.location.origin);
      const text = await fetchMetaText(url);
      const validated = validateMetaSnapshotJson(text);
      const count = applySnapshot(validated, url.href);
      setSyncMessage({
        type: 'ok',
        text: tr("Đã cập nhật Meta từ URL ({0} combos).", count),
      });
    } catch (err) {
      setSyncMessage({
        type: 'err',
        text: tr("Không thể tải từ URL ({0}). Hãy dùng tab Nhập nhanh hoặc File JSON.", err instanceof Error ? tr(err.message) : tr('Lỗi mạng / CORS')),
      });
    } finally {
      setIsSyncing(false);
    }
  };

  const handleApplyQuickText = () => {
    try {
      const parsed = parseQuickMetaText(quickTextInput);
      const total = applySnapshot(parsed, feedUrlInput);
      setSyncMessage({
        type: 'ok',
        text: tr("Đã nhập {0} combo mới (Tổng: {1}).", parsed.combos.length, total),
      });
      setQuickTextInput('');
    } catch (err) {
      setSyncMessage({
        type: 'err',
        text: err instanceof Error ? tr(err.message) : tr("Dữ liệu nhập chưa đúng."),
      });
    }
  };

  const handleApplyPastedJson = () => {
    try {
      const validated = validateMetaSnapshotJson(rawJsonInput);
      const total = applySnapshot(validated, feedUrlInput);
      setSyncMessage({
        type: 'ok',
        text: tr("Đã nhập {0} combo Meta (Tổng: {1}).", validated.combos.length, total),
      });
      setRawJsonInput('');
    } catch (err) {
      setSyncMessage({
        type: 'err',
        text: err instanceof Error ? tr(err.message) : tr("JSON không hợp lệ."),
      });
    }
  };

  const handleImportMetaFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await readInputFile(file, META_INPUT_LIMIT);
      const validated = validateMetaSnapshotJson(text);
      const total = applySnapshot(validated, feedUrlInput);
      setSyncMessage({
        type: 'ok',
        text: tr("Đã import \"{0}\" ({1} combos, Tổng: {2}).", file.name, validated.combos.length, total),
      });
    } catch (err) {
      setSyncMessage({
        type: 'err',
        text: err instanceof Error ? tr(err.message) : tr("File JSON Meta không hợp lệ."),
      });
    } finally {
      e.target.value = '';
    }
  };

  const handleDownloadTemplate = () => {
    const json = JSON.stringify(metaSnapshot, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `meta-latest.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl text-[#1D1B17] dark:text-[#ECE8DE]">
            Meta Beyblade X ({metaSnapshot.lastUpdated})
          </h1>
          <p className="font-editorial italic text-sm text-[#5D5A53] dark:text-[#9F998C]">
            {tr(metaSnapshot.sourceLabel)}{' '}{tr("· Phiên bản")}{' '}{metaSnapshot.version} · {metaSnapshot.combos.length} combos
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSyncFromBuiltIn}
            disabled={isSyncing}
            className="btn-primary !min-h-[38px] !py-1.5 !px-3.5 !text-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isSyncing ? 'animate-spin' : ''}`} />
            {tr("Đồng bộ Meta mới nhất")}
          </button>
          <button
            type="button"
            onClick={() => setShowSyncPanel((v) => !v)}
            className="btn-secondary !min-h-[38px] !py-1.5 !px-3.5 !text-xs"
          >
            {showSyncPanel ? tr("Đóng bảng Import") : tr("Import / Cập nhật riêng")}
          </button>
        </div>
      </div>

      {/* Sync Panel */}
      {showSyncPanel && (
        <div className="panel p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-[#2A2721]">
            <div className="inline-flex rounded-lg border border-slate-200 dark:border-[#2A2721] bg-slate-100 dark:bg-[#0C0C0C] p-0.5">
              {(
                [
                  { id: 'quick', label: tr("Nhập nhanh") },
                  { id: 'json', label: 'File / JSON' },
                  { id: 'url', label: 'URL Feed' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSyncTab(t.id)}
                  className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer transition ${
                    syncTab === t.id
                      ? 'bg-[#D6B25E] text-[#0C0C0C]'
                      : 'text-slate-600 dark:text-slate-400'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="flex items-center gap-3 text-xs">
              <label className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="radio"
                  name="mergeMode"
                  checked={mergeMode === 'merge'}
                  onChange={() => setMergeMode('merge')}
                  className="accent-[#D6B25E]"
                />
                {tr("Gộp thêm")}
              </label>
              <label className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300 cursor-pointer">
                <input
                  type="radio"
                  name="mergeMode"
                  checked={mergeMode === 'replace'}
                  onChange={() => setMergeMode('replace')}
                  className="accent-[#D6B25E]"
                />
                {tr("Thay thế toàn bộ")}
              </label>
            </div>
          </div>

          {syncTab === 'quick' && (
            <div className="space-y-2.5">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {tr("Dán mỗi dòng 1 combo theo mẫu")}{' '}
                <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#1C1B18] text-slate-800 dark:text-slate-200">
                  {tr("Tên Combo | Tier | Hệ | Ghi chú")}
                </code>{' '}
                {tr("hoặc")}{' '}
                <code className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-[#1C1B18] text-slate-800 dark:text-slate-200">
                  Impact Drake 9-60 Low Rush (S)
                </code>
              </p>
              <textarea
                rows={4}
                value={quickTextInput}
                onChange={(e) => setQuickTextInput(e.target.value)}
                placeholder={tr("Impact Drake 9-60 Low Rush | S | Attack | Cao su đánh văng rất mạnh\nMeteor Dragoon 9-60 Elevate (S)")}
                className="w-full rounded-lg border border-slate-200 dark:border-[#2A2721] bg-white dark:bg-[#0E0E0E] p-3 text-xs font-mono text-slate-800 dark:text-slate-200"
              />
              <button
                type="button"
                disabled={!quickTextInput.trim()}
                onClick={handleApplyQuickText}
                className="btn-primary !min-h-[36px] !text-xs"
              >
                {tr("Import danh sách này")}
              </button>
            </div>
          )}

          {syncTab === 'json' && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => metaFileInputRef.current?.click()}
                  className="btn-primary !min-h-[36px] !text-xs"
                >
                  <Upload className="w-3.5 h-3.5" />
                  {tr("Chọn file .json từ máy")}
                </button>
                <input
                  ref={metaFileInputRef}
                  type="file"
                  accept="application/json,.json"
                  onChange={handleImportMetaFile}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={handleDownloadTemplate}
                  className="btn-secondary !min-h-[36px] !text-xs"
                >
                  <Download className="w-3.5 h-3.5" />
                  {tr("Tải JSON mẫu")}
                </button>
              </div>
              <textarea
                rows={4}
                value={rawJsonInput}
                onChange={(e) => setRawJsonInput(e.target.value)}
                placeholder={tr("Hoặc dán JSON Meta vào đây: {\"version\": \"2027.01\", \"combos\": [...]}")}
                className="w-full rounded-lg border border-slate-200 dark:border-[#2A2721] bg-white dark:bg-[#0E0E0E] p-2.5 text-xs font-mono text-slate-800 dark:text-slate-200"
              />
              <button
                type="button"
                disabled={!rawJsonInput.trim()}
                onClick={handleApplyPastedJson}
                className="btn-primary !min-h-[36px] !text-xs"
              >
                {tr("Áp dụng JSON")}
              </button>
            </div>
          )}

          {syncTab === 'url' && (
            <div className="space-y-2.5">
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {tr("Dùng URL HTTPS cùng website hoặc từ raw.githubusercontent.com. Giới hạn 2 MiB.")}
              </p>
              <div className="flex gap-2">
                <input
                  type="url"
                  value={feedUrlInput}
                  onChange={(e) => setFeedUrlInput(e.target.value)}
                  placeholder="https://raw.githubusercontent.com/.../meta-latest.json"
                  className="flex-1 min-w-0 rounded-lg border border-slate-200 dark:border-[#2A2721] bg-white dark:bg-[#0E0E0E] px-3 py-2 text-xs text-slate-900 dark:text-slate-100"
                />
                <button
                  type="button"
                  disabled={isSyncing}
                  onClick={handleFetchRemoteMeta}
                  className="btn-primary !min-h-[36px] !text-xs"
                >
                  {isSyncing ? tr("Đang tải...") : tr("Tải về")}
                </button>
              </div>
            </div>
          )}

          {syncMessage && (
            <div
              className={`text-xs px-3 py-2 rounded-lg border ${
                syncMessage.type === 'ok'
                  ? 'bg-emerald-500/15 text-emerald-700 border-emerald-500/30 dark:text-emerald-300'
                  : 'bg-rose-500/15 text-rose-700 border-rose-500/30 dark:text-rose-300'
              }`}
            >
              {tr(syncMessage.text)}
            </div>
          )}
        </div>
      )}

      {/* 3on3 Blueprints with Part Thumbnails */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {metaSnapshot.decks.map((deck) => {
          const deckCombos = deck.comboIds
            .map((id) => metaSnapshot.combos.find((c) => c.id === id))
            .filter((c): c is MetaComboEntry => Boolean(c));
          return (
            <div key={deck.id} className="panel p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  {tr(deck.title)}
                </h2>
                <TierBadge tier={deck.tier} />
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-400">{tr(deck.description)}</p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {deckCombos.map((c) => {
                  const stock = availability(c);
                  const info = describeComboAssembly(
                    c,
                    { blades: BLADE_PARTS, ratchets: RATCHET_PARTS, bits: BIT_PARTS },
                    DEFAULT_INVENTORY,
                  );
                  return (
                    <div
                      key={c.id}
                      className="panel-inset p-2.5 flex flex-col items-center text-center gap-1.5"
                    >
                      <PartImage id={stock.blade?.id ?? info.thumbnailPartId ?? ''} name={c.bladeName} size="sm" />
                      {info.thumbnailCaption && (
                        <span className="text-[10px] text-slate-400">{tr(info.thumbnailCaption)}</span>
                      )}
                      <div className="flex flex-wrap items-center justify-center gap-1">
                        <ConfigKindTag kind={info.configKind} />
                        <span className="text-xs font-semibold text-slate-900 dark:text-white line-clamp-2 leading-tight">
                          {c.name}
                        </span>
                      </div>
                      <ExpandableComboDetails parts={info.orderedParts} />
                    </div>
                  );
                })}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 pt-2 border-t border-slate-200 dark:border-[#2A2721]">
                {tr(deck.strategyNotes)}
              </p>
            </div>
          );
        })}
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="inline-flex rounded-lg border border-slate-200 dark:border-[#2A2721] bg-white dark:bg-[#151515] p-0.5">
          {(['ALL', 'SS', 'S', 'A'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTierFilter(t)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer ${
                tierFilter === t
                  ? 'bg-[#D6B25E] text-[#0C0C0C]'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {t === 'ALL' ? tr("Mọi Tier") : `Tier ${t}`}
            </button>
          ))}
        </div>

        <div className="inline-flex rounded-lg border border-slate-200 dark:border-[#2A2721] bg-white dark:bg-[#151515] p-0.5">
          {(['ALL', 'Attack', 'Stamina', 'Defense', 'Balance'] as const).map((a) => (
            <button
              key={a}
              type="button"
              onClick={() => setArchFilter(a)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer ${
                archFilter === a
                  ? 'bg-[#D6B25E] text-[#0C0C0C]'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {a === 'ALL' ? tr("Mọi Hệ") : a}
            </button>
          ))}
        </div>
      </div>

      {/* Combo Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filteredCombos.map((combo) => {
          const stock = availability(combo);
          const info = describeComboAssembly(
            combo,
            { blades: BLADE_PARTS, ratchets: RATCHET_PARTS, bits: BIT_PARTS },
            DEFAULT_INVENTORY,
          );
          const isSaved = savedComboNames.has(combo.name.toLowerCase());
          const statusText = stock.incompatible
            ? tr("Không tương thích")
            : stock.available
              ? tr("Lắp được")
              : [
                  stock.missing.length > 0 && tr("Thiếu {0}", stock.missing.join(', ')),
                  stock.unknown.length > 0 && tr("Chưa rõ {0}", stock.unknown.map((part) => tr(part)).join(', ')),
                ]
                  .filter(Boolean)
                  .join(' · ');

          return (
            <div key={combo.id} className="panel p-5 flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <TierBadge tier={combo.tier} />
                      <ConfigKindTag kind={info.configKind} />
                      <span
                        className={`px-2 py-0.5 rounded text-[11px] font-semibold ${
                          stock.incompatible
                            ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                            : stock.available
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                        }`}
                      >
                        {statusText}
                      </span>
                    </div>
                    <h3 className="text-base font-bold text-slate-900 dark:text-white mt-1.5">
                      {combo.name}
                    </h3>
                    <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-slate-500 dark:text-slate-400">
                      <ArchetypeDot archetype={combo.archetype} />
                      <span>·</span>
                      <span>{combo.spin === 'Left' ? tr("Quay Trái") : tr("Quay Phải")}</span>
                      <span>·</span>
                      <span className="tabular-nums">{combo.metaSharePercent}{tr("% sử dụng")}</span>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={isSaved || !stock.valid}
                    onClick={() => onSaveMetaCombo(combo)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 shrink-0 transition ${
                      isSaved
                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 cursor-default'
                      : 'bg-[#D6B25E] enabled:hover:bg-[#F0D68C] text-[#0C0C0C] enabled:cursor-pointer disabled:opacity-50'
                    }`}
                  >
                    {isSaved ? (
                      <>
                        <Check className="w-3.5 h-3.5" />{' '}{tr("Đã lưu")}
                      </>
                    ) : (
                      <>
                        <BookmarkPlus className="w-3.5 h-3.5" />{' '}{tr("Lưu Combo")}
                      </>
                    )}
                  </button>
                </div>

                {/* Part Thumbnails + Configuration */}
                <div className="panel-inset p-2.5 space-y-2.5 text-xs">
                  <div className="grid grid-cols-3 gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <PartImage id={stock.blade?.id ?? ''} name={combo.bladeName} size="sm" />
                      <div className="min-w-0">
                        <div className="text-[10px] text-slate-400">
                          {info.thumbnailCaption ? tr(info.thumbnailCaption) : 'Blade'}
                        </div>
                        <div className="font-semibold text-slate-900 dark:text-white truncate">
                          {combo.bladeName}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 min-w-0">
                      <PartImage id={stock.ratchet?.id ?? ''} name={combo.ratchetName} size="sm" />
                      <div className="min-w-0">
                        <div className="text-[10px] text-slate-400">Ratchet</div>
                        <div className="font-semibold text-slate-900 dark:text-white truncate">
                          {combo.ratchetName || tr("Liền Blade")}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 min-w-0">
                      <PartImage id={stock.bit?.id ?? ''} name={combo.bitName} size="sm" />
                      <div className="min-w-0">
                        <div className="text-[10px] text-slate-400">Bit</div>
                        <div className="font-semibold text-slate-900 dark:text-white truncate">
                          {combo.bitName || tr("Liền Ratchet")}
                        </div>
                      </div>
                    </div>
                  </div>

                  <ExpandableComboDetails parts={info.orderedParts} showWeights />
                </div>

                <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed">
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {tr("Cách vận hành:")}{' '}
                  </span>
                  {tr(combo.winCondition)}
                </p>

                <div className="text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-semibold text-slate-700 dark:text-slate-300">
                    {tr("Khắc chế:")}{' '}
                  </span>
                  {combo.counters.map((counter) => tr(counter)).join(' · ')}
                </div>
              </div>

              <div className="pt-2.5 border-t border-slate-200 dark:border-[#2A2721] text-xs text-slate-500 dark:text-slate-400 flex flex-wrap justify-between gap-2">
                <span>{tr(combo.recommendedLaunch)}</span>
                <span className="font-medium text-slate-700 dark:text-slate-300">
                  {combo.recommendedStadium}
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
