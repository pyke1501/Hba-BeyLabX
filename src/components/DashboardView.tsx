import { useLanguage } from '../i18n/Language';
import React, { useMemo, useState } from 'react';
import {
  BarChart3,
  Database,
  Layers,
  Plus,
  Swords,
  Trophy,
  Wrench,
} from 'lucide-react';
import { BIT_PARTS, BLADE_PARTS, CATALOGUE, RATCHET_PARTS } from '../data/parts';
import { stadiumLabel } from '../data/stadiums';
import { DEFAULT_INVENTORY } from '../db/storage';
import { describeComboAssembly } from '../engine/assembly';
import {
  BeyArchetype,
  BeyCombo,
  ComboBenchmark,
  Deck3on3,
  MatchRecord,
  PartBenchmark,
  RecommendedDeck3on3,
} from '../types/beyblade';
import { ArchetypeDot, FinishBadge, LineTag, TierBadge } from './Badges';
import { ConfigKindTag, ExpandableComboDetails } from './ComboAssemblyBreakdown';
import { PartImage } from './PartImage';

interface DashboardViewProps {
  ownedOnly: boolean;
  onOwnedOnly: (value: boolean) => void;
  benchmarks: ComboBenchmark[];
  partBenchmarks: PartBenchmark[];
  recommendedDeck: RecommendedDeck3on3 | null;
  matches: MatchRecord[];
  combos: BeyCombo[];
  decks: Deck3on3[];
  onQuickLogMatch: () => void;
  onOpenBuilder: () => void;
  onOpenDecks: () => void;
  onOpenData: () => void;
  onSaveRecommendedDeck: (deck: RecommendedDeck3on3) => void;
}

type SortKey = 'wilsonScore' | 'rawWinRate' | 'netPointDiff' | 'roundsPlayed';

const partIdByTypeAndName = new Map<string, string>();
for (const part of CATALOGUE) {
  const kind =
    part.kind === 'ratchet' || part.kind === 'fusion'
      ? 'Ratchet'
      : part.kind === 'bit'
        ? 'Bit'
        : 'Blade';
  const key = `${kind}:${part.name.toLowerCase()}`;
  if (!partIdByTypeAndName.has(key)) {
    partIdByTypeAndName.set(key, part.id);
  }
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  ownedOnly,
  onOwnedOnly,
  benchmarks,
  partBenchmarks,
  recommendedDeck,
  matches,
  combos,
  decks,
  onQuickLogMatch,
  onOpenBuilder,
  onOpenDecks,
  onOpenData,
  onSaveRecommendedDeck,
}) => {
  const { t: tr } = useLanguage();
  const [sortBy, setSortBy] = useState<SortKey>('wilsonScore');
  const [selectedComboId, setSelectedComboId] = useState<string | null>(null);
  const [partFilter, setPartFilter] = useState<'Blade' | 'Ratchet' | 'Bit'>('Blade');

  const comboById = useMemo(() => new Map(combos.map((c) => [c.id, c])), [combos]);

  const latestMatch = useMemo(() => {
    if (matches.length === 0) return null;
    return [...matches].sort(
      (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
    )[0];
  }, [matches]);

  const latestDeck = useMemo(() => {
    if (decks.length === 0) return null;
    return [...decks].sort(
      (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    )[0];
  }, [decks]);

  const playedBenchmarks = useMemo(
    () => benchmarks.filter((b) => b.roundsPlayed > 0),
    [benchmarks],
  );

  const sortedBenchmarks = useMemo(() => {
    const copy = [...playedBenchmarks];
    copy.sort((a, b) => {
      if (sortBy === 'wilsonScore') return b.wilsonScore - a.wilsonScore;
      if (sortBy === 'rawWinRate') return b.rawWinRate - a.rawWinRate;
      if (sortBy === 'netPointDiff') return b.netPointDiff - a.netPointDiff;
      return b.roundsPlayed - a.roundsPlayed;
    });
    return copy;
  }, [playedBenchmarks, sortBy]);

  const topCombo = sortedBenchmarks[0] ?? null;
  const topComboRecord = topCombo ? comboById.get(topCombo.comboId) : undefined;

  const selectedCombo = useMemo(() => {
    if (selectedComboId) {
      return playedBenchmarks.find((b) => b.comboId === selectedComboId) ?? topCombo;
    }
    return topCombo;
  }, [playedBenchmarks, selectedComboId, topCombo]);

  const globalStats = useMemo(() => {
    const totalMatches = matches.length;
    const wonMatches = matches.filter((m) => m.winner === 'me').length;
    const totalRounds = matches.reduce((sum, m) => sum + m.rounds.length, 0);
    const wonRounds = matches.reduce(
      (sum, m) => sum + m.rounds.filter((r) => r.winner === 'me').length,
      0,
    );
    const xtremeCount = matches.reduce(
      (sum, m) =>
        sum + m.rounds.filter((r) => r.winner === 'me' && r.finishType === 'Xtreme').length,
      0,
    );
    return {
      totalMatches,
      matchWinRate: totalMatches > 0 ? (wonMatches / totalMatches) * 100 : 0,
      totalRounds,
      roundWinRate: totalRounds > 0 ? (wonRounds / totalRounds) * 100 : 0,
      xtremeCount,
    };
  }, [matches]);

  const filteredParts = useMemo(
    () => partBenchmarks.filter((p) => p.partType === partFilter).slice(0, 8),
    [partBenchmarks, partFilter],
  );

  const scrollToBenchmark = () => {
    const el = document.getElementById('benchmark-section');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <div className="space-y-5">
      {/* Lookbook Hero + Primary Actions */}
      <section className="panel-gold lookbook-rings space-y-4">
        <div className="relative z-10 grid grid-cols-1 lg:grid-cols-[1.25fr_0.75fr] lg:items-center gap-5">
          <div className="space-y-3">
            <div className="text-[11px] font-semibold uppercase tracking-[0.26em] text-[#8A6A22] dark:text-[#D6B25E]">
              {tr("Hồ sơ thi đấu Beyblade X")}
            </div>
            <h1 className="font-display text-2xl sm:text-3xl tracking-wide text-[#1D1B17] dark:text-[#ECE8DE]">
              {tr("HBA BeyLab X: Tra cứu meta và so sánh tỉ lệ thắng thực tế")}
            </h1>
            <p className="font-editorial italic text-sm sm:text-base text-[#5D5A53] dark:text-[#CFC9BB] max-w-xl">
              {tr("Ghi điểm tại sân, lắp combo BX / UX / CX / CX Expand và kiểm chứng tỉ lệ thắng thực tế.")}
            </p>

            {/* Two prominent actions immediately visible on mobile & desktop */}
            <div className="grid grid-cols-2 sm:flex sm:flex-wrap gap-2.5 pt-1">
              <button
                type="button"
                onClick={onQuickLogMatch}
                className="btn-primary w-full sm:w-auto"
              >
                <Swords className="w-4 h-4" />
                {tr("Ghi trận")}
              </button>
              <button
                type="button"
                onClick={onOpenBuilder}
                className="btn-secondary w-full sm:w-auto"
              >
                <Wrench className="w-4 h-4" />
                {tr("Lắp combo")}
              </button>
            </div>
          </div>

          {/* Featured Bey Spotlight (Desktop) */}
          {(topComboRecord || combos[0]) && (
            <div className="hidden lg:flex flex-col items-center justify-center text-center gap-2 py-2">
              <PartImage
                id={(topComboRecord ?? combos[0]).bladeId}
                name={(topComboRecord ?? combos[0]).bladeName}
                size="lg"
                shape="circle"
              />
              <div className="text-xs font-semibold text-[#1D1B17] dark:text-[#F0D68C] truncate max-w-[240px]">
                {(topComboRecord ?? combos[0]).name}
              </div>
              {topCombo && (
                <div className="text-[11px] uppercase tracking-[0.16em] text-[#5D5A53] dark:text-[#9F998C] tabular-nums">
                  Win {topCombo.rawWinRate.toFixed(1)}{tr("% · Tin cậy")}{' '}{topCombo.wilsonScore.toFixed(1)}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Clear Quick Access Links: Deck 3on3, Benchmark, Quản lý dữ liệu */}
        <div className="relative z-10 flex flex-wrap items-center gap-2 pt-3 border-t border-[#D5CCB9] dark:border-[#2A2721]">
          <button
            type="button"
            onClick={onOpenDecks}
            className="inline-flex items-center gap-1.5 rounded border border-[#D5CCB9] dark:border-[#2A2721] bg-[#E7E1D4] dark:bg-[#1C1B18] px-3 py-1.5 text-xs font-medium text-[#1D1B17] dark:text-[#ECE8DE] hover:border-[#D6B25E] transition cursor-pointer"
          >
            <Layers className="w-3.5 h-3.5 text-[#8A6A22] dark:text-[#D6B25E]" />
            Deck 3on3 ({decks.length})
          </button>
          <button
            type="button"
            onClick={scrollToBenchmark}
            className="inline-flex items-center gap-1.5 rounded border border-[#D5CCB9] dark:border-[#2A2721] bg-[#E7E1D4] dark:bg-[#1C1B18] px-3 py-1.5 text-xs font-medium text-[#1D1B17] dark:text-[#ECE8DE] hover:border-[#D6B25E] transition cursor-pointer"
          >
            <BarChart3 className="w-3.5 h-3.5 text-[#8A6A22] dark:text-[#D6B25E]" />
            Benchmark ({playedBenchmarks.length} combo)
          </button>
          <button
            type="button"
            onClick={onOpenData}
            className="inline-flex items-center gap-1.5 rounded border border-[#D5CCB9] dark:border-[#2A2721] bg-[#E7E1D4] dark:bg-[#1C1B18] px-3 py-1.5 text-xs font-medium text-[#1D1B17] dark:text-[#ECE8DE] hover:border-[#D6B25E] transition cursor-pointer"
          >
            <Database className="w-3.5 h-3.5 text-[#8A6A22] dark:text-[#D6B25E]" />
            {tr("Quản lý dữ liệu")}
          </button>
        </div>
      </section>

      {/* Recent Activity: Latest Match + Recent Deck 3on3 */}
      {(latestMatch || latestDeck) && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {latestMatch && (
            <section className="panel flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200 dark:border-[#2A2721]">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {tr("Trận gần nhất")}
                </h2>
                <span
                  className={`px-2 py-0.5 rounded text-xs font-semibold ${
                    latestMatch.winner === 'me'
                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                      : latestMatch.winner === 'opponent'
                        ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                        : 'bg-slate-200 dark:bg-[#232834] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {latestMatch.winner === 'me'
                    ? tr("Thắng trận")
                    : latestMatch.winner === 'opponent'
                      ? tr("Thua trận")
                      : tr("Hòa")}
                </span>
              </div>

              <div className="flex items-center justify-between gap-4">
                <div className="min-w-0 space-y-1">
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
                    {tr(latestMatch.tag)} · {stadiumLabel(latestMatch.stadium)}
                  </div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                    {latestMatch.opponentName ? tr("Đối thủ: {0}", latestMatch.opponentName) : tr("Trận đấu cá nhân")}
                  </div>
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {latestMatch.rounds.slice(0, 4).map((r) => (
                      <FinishBadge key={r.id} finish={r.finishType} winner={r.winner} />
                    ))}
                  </div>
                </div>

                <div className="text-right shrink-0 tabular-nums">
                  <div className="text-3xl font-extrabold tracking-tight text-slate-900 dark:text-white">
                    {latestMatch.myScore}–{latestMatch.opponentScore}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {latestMatch.rounds.length}{' '}{tr("ván")}
                  </div>
                </div>
              </div>
            </section>
          )}

          {latestDeck && (
            <section className="panel flex flex-col justify-between gap-3">
              <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-slate-200 dark:border-[#2A2721]">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {tr("Deck 3on3 gần đây:")}{' '}{latestDeck.name}
                </h2>
                <button
                  type="button"
                  onClick={onOpenDecks}
                  className="text-xs font-semibold text-[#8A6A22] dark:text-[#D6B25E] hover:underline shrink-0 cursor-pointer"
                >
                  {tr("Xem Deck")}
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {latestDeck.comboIds.map((cid, idx) => {
                  const combo = comboById.get(cid);
                  const info = combo
                    ? describeComboAssembly(
                        combo,
                        { blades: BLADE_PARTS, ratchets: RATCHET_PARTS, bits: BIT_PARTS },
                        DEFAULT_INVENTORY,
                      )
                    : null;
                  return (
                    <div
                      key={`${cid}-${idx}`}
                      className="panel-inset flex flex-col items-center text-center gap-1.5 p-2.5"
                    >
                      <PartImage
                        id={info?.thumbnailPartId ?? combo?.bladeId ?? ''}
                        name={combo?.bladeName ?? `Slot ${idx + 1}`}
                        size="sm"
                      />
                      {info?.thumbnailCaption && (
                        <span className="text-[10px] text-slate-400">
                          {tr(info.thumbnailCaption)}
                        </span>
                      )}
                      <div className="flex flex-wrap items-center justify-center gap-1">
                        {info && <ConfigKindTag kind={info.configKind} />}
                        <span className="text-xs font-semibold text-slate-900 dark:text-white line-clamp-2 leading-tight">
                          {combo?.name ?? cid}
                        </span>
                      </div>
                      {info && <ExpandableComboDetails parts={info.orderedParts} />}
                    </div>
                  );
                })}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Summary Metrics Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 rounded-md border border-[#D5CCB9] dark:border-[#2A2721] bg-[#FAF7F0] dark:bg-[#151515] divide-y lg:divide-y-0 lg:divide-x divide-[#D5CCB9] dark:divide-[#2A2721]">
        <div className="p-4">
          <div className="text-[11px] uppercase tracking-[0.14em] font-semibold text-[#5D5A53] dark:text-[#9F998C]">
            {tr("Tổng số trận")}
          </div>
          <div className="mt-1 flex items-baseline gap-2 tabular-nums">
            <span className="font-score text-3xl text-[#1D1B17] dark:text-[#ECE8DE]">
              {globalStats.totalMatches}
            </span>
            <span className="text-xs text-[#5D5A53] dark:text-[#9F998C]">
              ({globalStats.totalRounds}{' '}{tr("ván)")}
            </span>
          </div>
        </div>

        <div className="p-4">
          <div className="text-[11px] uppercase tracking-[0.14em] font-semibold text-[#5D5A53] dark:text-[#9F998C]">
            {tr("Tỉ lệ thắng trận")}
          </div>
          <div className="mt-1 font-score text-3xl text-[#1D1B17] dark:text-[#ECE8DE] tabular-nums">
            {globalStats.matchWinRate.toFixed(1)}%
          </div>
        </div>

        <div className="p-4">
          <div className="text-[11px] uppercase tracking-[0.14em] font-semibold text-[#5D5A53] dark:text-[#9F998C]">
            {tr("Tỉ lệ thắng ván")}
          </div>
          <div className="mt-1 font-score text-3xl text-emerald-700 dark:text-emerald-400 tabular-nums">
            {globalStats.roundWinRate.toFixed(1)}%
          </div>
        </div>

        <div className="p-4">
          <div className="text-[11px] uppercase tracking-[0.14em] font-semibold text-[#5D5A53] dark:text-[#9F998C]">
            {tr("Xtreme Finish (+3đ)")}
          </div>
          <div className="mt-1 font-score text-3xl text-[#8A6A22] dark:text-[#D6B25E] tabular-nums">
            {globalStats.xtremeCount}
          </div>
        </div>
      </div>

      {/* Top Personal Combo & Recommended 3on3 Deck */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="panel p-5 flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between gap-2 pb-3 border-b border-[#D5CCB9] dark:border-[#2A2721]">
              <div className="flex items-center gap-2">
                <Trophy className="w-4 h-4 text-[#D6B25E]" />
                <h2 className="text-sm font-semibold text-[#1D1B17] dark:text-[#ECE8DE]">
                  {tr("Combo hiệu quả nhất")}
                </h2>
              </div>
              {topCombo && <TierBadge tier={topCombo.metaTier} />}
            </div>

            {topCombo ? (
              <div className="mt-4 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <PartImage
                      id={topComboRecord?.bladeId ?? partIdByTypeAndName.get(`Blade:${topCombo.bladeName.toLowerCase()}`) ?? ''}
                      name={topCombo.bladeName}
                      size="md"
                    />
                    <div className="min-w-0">
                      <h3 className="text-base sm:text-lg font-bold text-[#1D1B17] dark:text-[#ECE8DE] truncate">
                        {topCombo.comboName}
                      </h3>
                      <div className="flex flex-wrap items-center gap-2 mt-1">
                        <LineTag line={topCombo.line} />
                        <ArchetypeDot archetype={topCombo.archetype} />
                        <span className="text-xs text-[#5D5A53] dark:text-[#9F998C] tabular-nums">
                          {topCombo.roundsWon}W–{topCombo.roundsLost}L ({topCombo.roundsPlayed}{' '}{tr("ván)")}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <div className="font-score text-2xl sm:text-3xl text-[#8A6A22] dark:text-[#D6B25E]">
                      {topCombo.rawWinRate.toFixed(1)}%
                    </div>
                    <div className="text-xs text-[#5D5A53] dark:text-[#9F998C]">
                      {tr("Tin cậy")}{' '}{topCombo.wilsonScore.toFixed(1)}
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-2 pt-1">
                  {[
                    { label: 'Xtreme +3', val: topCombo.finishCounts.Xtreme },
                    { label: 'Burst +2', val: topCombo.finishCounts.Burst },
                    { label: 'Over +2', val: topCombo.finishCounts.Over },
                    { label: 'Spin +1', val: topCombo.finishCounts.Spin },
                  ].map((item) => (
                    <div key={item.label} className="paper-inset p-2.5 text-center">
                      <div className="text-[10px] uppercase tracking-wider font-semibold text-[#5D5A53]">
                        {item.label}
                      </div>
                      <div className="font-score text-base text-[#1D1B17] tabular-nums mt-0.5">
                        {item.val}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="py-10 text-center space-y-3">
                <p className="text-sm text-[#5D5A53] dark:text-[#9F998C]">
                  {tr("Chưa có dữ liệu đấu cá nhân để xếp hạng combo.")}
                </p>
                <button type="button" onClick={onQuickLogMatch} className="btn-primary">
                  <Plus className="w-4 h-4" />
                  {tr("Ghi trận đầu tiên")}
                </button>
              </div>
            )}
          </div>

          <p className="mt-4 pt-3 border-t border-[#D5CCB9] dark:border-[#2A2721] text-xs text-[#5D5A53] dark:text-[#9F998C]">
            {tr("Xếp hạng theo Điểm Tin Cậy (Wilson 90% CI) để tránh lệch số liệu khi mẫu còn ít.")}
          </p>
        </div>

        {/* Recommended 3on3 Deck */}
        <div className="panel p-5 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200 dark:border-[#2A2721]">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tr("Đội hình 3on3 đề xuất")}
              </h2>
              <div className="flex items-center gap-3">
                <label className="inline-flex items-center gap-1.5 text-xs text-slate-600 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={ownedOnly}
                    onChange={(e) => onOwnedOnly(e.target.checked)}
                    className="accent-[#D6B25E]"
                  />
                  {tr("Chỉ part tôi có")}
                </label>
                {recommendedDeck && (
                  <button
                    type="button"
                    onClick={() => onSaveRecommendedDeck(recommendedDeck)}
                    className="text-xs font-semibold text-[#8A6A22] dark:text-[#D6B25E] hover:underline cursor-pointer"
                  >
                    {tr("Lưu Deck")}
                  </button>
                )}
              </div>
            </div>

            {recommendedDeck ? (
              <div className="mt-3 divide-y divide-slate-200 dark:divide-[#2A2721]">
                {recommendedDeck.combos.map((c, idx) => {
                  const recCombo = comboById.get(c.comboId);
                  const info = recCombo
                    ? describeComboAssembly(
                        recCombo,
                        { blades: BLADE_PARTS, ratchets: RATCHET_PARTS, bits: BIT_PARTS },
                        DEFAULT_INVENTORY,
                      )
                    : null;
                  return (
                    <div
                      key={c.comboId}
                      className="py-2.5 space-y-2"
                    >
                      <div className="flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-5 h-5 rounded-full bg-[#D6B25E]/18 text-[#8A6A22] dark:text-[#F0D68C] text-xs font-bold flex items-center justify-center shrink-0 tabular-nums">
                            {idx + 1}
                          </span>
                          <div className="flex flex-col items-center gap-0.5 shrink-0">
                            <PartImage
                              id={recCombo?.bladeId ?? partIdByTypeAndName.get(`Blade:${c.bladeName.toLowerCase()}`) ?? ''}
                              name={c.bladeName}
                              size="sm"
                            />
                            {info?.thumbnailCaption && (
                              <span className="text-[9px] text-slate-400 leading-tight">
                                {tr(info.thumbnailCaption)}
                              </span>
                            )}
                          </div>
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                                {c.comboName}
                              </span>
                              {info && <ConfigKindTag kind={info.configKind} />}
                            </div>
                            <div className="flex items-center gap-2 mt-0.5">
                              <ArchetypeDot archetype={c.archetype} />
                              <span className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                                {c.roundsWon}/{c.roundsPlayed}{' '}{tr("ván")}
                              </span>
                            </div>
                          </div>
                        </div>
                        <div className="text-right shrink-0 tabular-nums">
                          <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400">
                            {c.rawWinRate.toFixed(0)}%
                          </div>
                          <div className="text-[11px] text-slate-500 dark:text-slate-400">
                            {c.netPointDiff >= 0 ? '+' : ''}
                            {c.netPointDiff.toFixed(2)}{' '}{tr("đ/ván")}
                          </div>
                        </div>
                      </div>
                      {info && <ExpandableComboDetails parts={info.orderedParts} />}
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                {ownedOnly
                  ? tr("Cần 3 combo đã đấu, đủ linh kiện trong kho và không trùng part.")
                  : tr("Cần tối thiểu 3 combo khác nhau (không trùng linh kiện) có dữ liệu đấu.")}
              </div>
            )}
          </div>

          {recommendedDeck && (
            <p className="mt-3 pt-3 border-t border-slate-200 dark:border-[#2A2721] text-xs text-slate-500 dark:text-slate-400">
              {tr(recommendedDeck.reason)}
            </p>
          )}
        </div>
      </div>

      {/* Benchmark Leaderboard + Matchup Inspector */}
      <div id="benchmark-section" className="grid grid-cols-1 lg:grid-cols-3 gap-5 scroll-mt-20">
        <div className="lg:col-span-2 panel p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {tr("Bảng xếp hạng Benchmark")}
            </h2>

            <div className="inline-flex rounded-lg border border-slate-200 dark:border-[#2A2721] bg-slate-100 dark:bg-[#0C0C0C] p-0.5">
              {(
                [
                  { id: 'wilsonScore', label: tr("Tin cậy") },
                  { id: 'rawWinRate', label: 'Win %' },
                  { id: 'netPointDiff', label: tr("Hiệu số") },
                  { id: 'roundsPlayed', label: tr("Số ván") },
                ] as { id: SortKey; label: string }[]
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setSortBy(tab.id)}
                  className={`px-2.5 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
                    sortBy === tab.id
                      ? 'bg-[#D6B25E] text-[#0C0C0C]'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-[#2A2721] text-xs text-slate-500 dark:text-slate-400">
                  <th className="py-2 pr-3 font-medium">#</th>
                  <th className="py-2 px-2 font-medium">Combo</th>
                  <th className="py-2 px-2 font-medium text-right">W-L</th>
                  <th className="py-2 px-2 font-medium text-right">Win %</th>
                  <th className="py-2 px-2 font-medium text-right">{tr("Tin cậy")}</th>
                  <th className="py-2 pl-2 font-medium text-right">{tr("Hiệu số")}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 dark:divide-[#2A2721] text-sm">
                {sortedBenchmarks.map((b, index) => {
                  const isSelected = selectedCombo?.comboId === b.comboId;
                  return (
                    <tr
                      key={b.comboId}
                      onClick={() => setSelectedComboId(b.comboId)}
                      className={`cursor-pointer transition ${
                        isSelected
                          ? 'bg-[#D6B25E]/12'
                          : 'hover:bg-slate-50 dark:hover:bg-[#1f242e]'
                      }`}
                    >
                      <td className="py-3 pr-3 text-xs font-semibold text-slate-500 dark:text-slate-400 tabular-nums">
                        {index + 1}
                      </td>
                      <td className="py-3 px-2">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {b.comboName}
                          </span>
                          <TierBadge tier={b.metaTier} />
                        </div>
                        <div className="mt-0.5 flex items-center gap-2">
                          <ArchetypeDot archetype={b.archetype} />
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            {b.line}
                          </span>
                        </div>
                      </td>
                      <td className="py-3 px-2 text-right text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                        {b.roundsWon}-{b.roundsLost}
                      </td>
                      <td className="py-3 px-2 text-right font-bold text-slate-900 dark:text-white tabular-nums">
                        {b.rawWinRate.toFixed(1)}%
                      </td>
                      <td className="py-3 px-2 text-right text-xs font-semibold text-[#8A6A22] dark:text-[#D6B25E] tabular-nums">
                        {b.wilsonScore.toFixed(1)}
                      </td>
                      <td
                        className={`py-3 pl-2 text-right text-xs font-semibold tabular-nums ${
                          b.netPointDiff >= 0
                            ? 'text-emerald-600 dark:text-emerald-400'
                            : 'text-rose-600 dark:text-rose-400'
                        }`}
                      >
                        {b.netPointDiff >= 0 ? '+' : ''}
                        {b.netPointDiff.toFixed(2)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {sortedBenchmarks.length === 0 && (
              <div className="py-10 text-center text-sm text-slate-500 dark:text-slate-400">
                {tr("Chưa có dữ liệu. Nhấn vào dòng combo sau khi ghi trận để xem thống kê.")}
              </div>
            )}
          </div>
        </div>

        {/* Selected Combo Matchup Breakdown */}
        <div className="panel p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white pb-3 border-b border-slate-200 dark:border-[#2A2721]">
            {tr("Chi tiết đối đầu (Matchup)")}
          </h2>

          {selectedCombo ? (
            <div className="mt-4 space-y-5">
              <div>
                <div className="text-sm font-bold text-slate-900 dark:text-white">
                  {selectedCombo.comboName}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                  {tr("Ghi TB")} {selectedCombo.avgPointsFor.toFixed(2)} {tr("đ · Mất TB")}{' '}
                  {selectedCombo.avgPointsAgainst.toFixed(2)}{tr("đ / ván")}
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2.5">
                  {tr("Theo hệ đối thủ")}
                </div>
                <div className="space-y-2.5">
                  {(['Attack', 'Stamina', 'Defense', 'Balance'] as BeyArchetype[]).map(
                    (arch) => {
                      const stat = selectedCombo.matchupsByArchetype[arch];
                      return (
                        <div key={arch} className="space-y-1">
                          <div className="flex justify-between text-xs">
                            <span className="text-slate-700 dark:text-slate-200">{arch}</span>
                            <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                              {stat.played > 0
                                ? `${stat.won}/${stat.played} (${stat.winRate.toFixed(0)}%)`
                                : tr("Chưa gặp")}
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-200 dark:bg-[#232834] overflow-hidden">
                            <div
                              className="h-full bg-[#D6B25E] rounded-full"
                              style={{ width: `${stat.played > 0 ? stat.winRate : 0}%` }}
                            />
                          </div>
                        </div>
                      );
                    },
                  )}
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mb-2">
                  {tr("Theo Blade đối thủ")}
                </div>
                {selectedCombo.matchupsByOpponentBlade.length > 0 ? (
                  <div className="divide-y divide-slate-200 dark:divide-[#2A2721] max-h-48 overflow-y-auto">
                    {selectedCombo.matchupsByOpponentBlade.map((opp) => (
                      <div
                        key={opp.opponentBlade}
                        className="py-2 flex items-center justify-between text-xs"
                      >
                        <span className="text-slate-700 dark:text-slate-200">
                          vs {opp.opponentBlade}
                        </span>
                        <span
                          className={`font-semibold tabular-nums ${
                            opp.winRate >= 50
                              ? 'text-emerald-600 dark:text-emerald-400'
                              : 'text-rose-600 dark:text-rose-400'
                          }`}
                        >
                          {opp.won}/{opp.played} ({opp.winRate.toFixed(0)}%)
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-500 dark:text-slate-400">{tr("Chưa có dữ liệu.")}</p>
                )}
              </div>
            </div>
          ) : (
            <div className="py-12 text-center text-xs text-slate-500 dark:text-slate-400">
              {tr("Chọn một combo từ bảng bên cạnh để xem chi tiết.")}
            </div>
          )}
        </div>
      </div>

      {/* Part-Level Benchmarks */}
      <div className="panel p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {tr("Hiệu suất từng linh kiện")}
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {tr("Tìm linh kiện và cặp ghép đạt tỉ lệ thắng cao nhất")}
            </p>
          </div>
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-[#2A2721] bg-slate-100 dark:bg-[#0C0C0C] p-0.5">
            {(['Blade', 'Ratchet', 'Bit'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setPartFilter(t)}
                className={`px-3 py-1 rounded-md text-xs font-semibold transition cursor-pointer ${
                  partFilter === t
                    ? 'bg-[#D6B25E] text-[#0C0C0C]'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          {filteredParts.map((part) => {
            const partId = partIdByTypeAndName.get(`${part.partType}:${part.partName.toLowerCase()}`) ?? '';
            return (
              <div
                key={`${part.partType}-${part.partName}`}
                className="panel-inset p-3.5 space-y-2"
              >
                <div className="flex items-center gap-2.5">
                  <PartImage id={partId} name={part.partName} size="sm" />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                        {part.partName}
                      </span>
                      <span className="text-sm font-bold text-emerald-600 dark:text-emerald-400 tabular-nums shrink-0">
                        {part.rawWinRate.toFixed(0)}%
                      </span>
                    </div>
                    <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                      {part.roundsWon}/{part.roundsPlayed}{' '}{tr("ván · Tin cậy")}{' '}{part.wilsonScore.toFixed(1)}
                    </div>
                  </div>
                </div>
                {part.bestPairing && (
                  <div className="pt-2 border-t border-slate-200 dark:border-[#2A2721] text-xs text-slate-600 dark:text-slate-300">
                    {tr("Hợp nhất:")}{' '}<span className="font-medium">{part.bestPairing}</span>
                  </div>
                )}
              </div>
            );
          })}
          {filteredParts.length === 0 && (
            <div className="col-span-full py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              {tr("Chưa có dữ liệu thống kê cho loại linh kiện này.")}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
