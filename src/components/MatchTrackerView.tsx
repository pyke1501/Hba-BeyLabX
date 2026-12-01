import { useLanguage } from '../i18n/Language';
import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronUp,
  Plus,
  RotateCcw,
  Save,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { STADIUM_LABELS, stadiumLabel } from '../data/stadiums';
import { FINISH_POINTS, scoreRounds, scoreTarget } from '../engine/benchmark';
import {
  BeyArchetype,
  BeyCombo,
  BladePart,
  FinishType,
  MatchDraft,
  MatchFormat,
  MatchRecord,
  MatchRound,
  StadiumType,
} from '../types/beyblade';
import { FinishBadge } from './Badges';
import { MatchCard } from './MatchCard';
import { PartImage } from './PartImage';

interface MatchTrackerViewProps {
  draft?: MatchDraft;
  onDraft: (update: (previous: MatchDraft | undefined) => MatchDraft) => void;
  onEditMatch: (match: MatchRecord) => void;
  combos: BeyCombo[];
  blades: BladePart[];
  matches: MatchRecord[];
  onAddMatch: (match: MatchRecord) => void;
  onDeleteMatch: (matchId: string) => void;
  initialOpenLogger?: boolean;
}

const FORMATS: { id: MatchFormat; label: string }[] = [
  { id: 'FirstTo4', label: 'Chuẩn giải (4 điểm)' },
  { id: 'FirstTo7', label: 'First to 7 (7 điểm)' },
  { id: 'Deck3on3', label: '3on3 Deck' },
  { id: 'Sparring', label: 'Sparring tự do' },
];

const QUICK_OPPONENTS = [
  'Wizard Rod',
  'Shark Scale',
  'Cobalt Dragoon',
  'Aero Pegasus',
  'Silver Wolf',
];

export const MatchTrackerView: React.FC<MatchTrackerViewProps> = ({
  draft,
  onDraft,
  combos,
  blades,
  matches,
  onAddMatch,
  onEditMatch,
  onDeleteMatch,
  initialOpenLogger = false,
}) => {
  const { t: tr } = useLanguage();
  const [showLogger, setShowLogger] = useState(initialOpenLogger || !!draft?.rounds.length);
  const defaults: MatchDraft = {
    format: 'FirstTo4', stadium: 'Takara Tomy Xtreme', tag: 'Giao hữu',
    opponentName: '', matchNotes: '', rounds: [], myComboId: combos[0]?.id ?? '',
    oppBladeName: 'Wizard Rod', oppComboCustom: 'Wizard Rod 1-60 Hexa',
    oppArchetype: 'Stamina', roundWinner: 'me',
  };
  const { format, stadium, tag, opponentName, matchNotes, rounds: draftRounds, myComboId,
    oppBladeName, oppComboCustom, oppArchetype, roundWinner } = draft ?? defaults;
  const updateDraft = (changes: Partial<MatchDraft>) =>
    onDraft((previous) => ({ ...(previous ?? defaults), ...changes }));
  const setDraftRounds = (update: (rounds: MatchRound[]) => MatchRound[]) =>
    onDraft((previous) => {
      const current = previous ?? defaults;
      return { ...current, rounds: update(current.rounds) };
    });

  const [searchQuery, setSearchQuery] = useState('');
  const [tagFilter, setTagFilter] = useState<string>('ALL');

  useEffect(() => {
    if (initialOpenLogger) {
      setShowLogger(true);
    }
  }, [initialOpenLogger]);

  const activeCombo = combos.find((c) => c.id === myComboId) ?? combos[0];
  const oppBladeObj = blades.find((b) => b.name === oppBladeName);
  const draftScores = useMemo(() => scoreRounds(draftRounds), [draftRounds]);
  const target = scoreTarget(format);
  const finished = !!target && Math.max(draftScores.me, draftScores.opp) >= target;

  const handleQuickAddRound = (finishType: FinishType) => {
    if (!activeCombo || finished) return;

    const effectiveWinner = finishType === 'Draw' ? 'draw' : roundWinner;
    const pts = FINISH_POINTS[finishType];

    const newRound: MatchRound = {
      id: `rnd-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      comboSnapshot: activeCombo,
      myComboId: activeCombo.id,
      myComboName: activeCombo.name,
      opponentBladeName: oppBladeName.trim() || 'Unknown',
      opponentComboName: oppComboCustom.trim() || oppBladeName.trim() || 'Unknown',
      opponentArchetype: oppArchetype,
      winner: effectiveWinner,
      finishType,
      pointsAwarded: pts,
    };

    setDraftRounds((prev) => [...prev, newRound]);
  };

  const handleUndoLastRound = () => {
    setDraftRounds((prev) => prev.slice(0, -1));
  };

  const handleSelectOpponentBlade = (bladeName: string) => {
    const matched = blades.find((b) => b.name === bladeName);
    updateDraft(matched
      ? { oppBladeName: bladeName, oppArchetype: matched.archetype, oppComboCustom: bladeName }
      : { oppBladeName: bladeName });
  };

  const handleSaveMatch = () => {
    if (!draftRounds.length || (target && !finished)) return;
    const winner: 'me' | 'opponent' | 'draw' =
      draftScores.me > draftScores.opp
        ? 'me'
        : draftScores.opp > draftScores.me
          ? 'opponent'
          : 'draw';

    const record: MatchRecord = {
      id: `match-${Date.now()}`,
      date: new Date().toISOString(),
      format,
      stadium,
      tag,
      myScore: draftScores.me,
      opponentScore: draftScores.opp,
      winner,
      opponentName: opponentName.trim() || undefined,
      rounds: draftRounds,
      notes: matchNotes.trim() || undefined,
    };

    onAddMatch(record);
  };

  const filteredMatches = useMemo(() => {
    return [...matches]
      .sort((a, b) => new Date(b.date).getTime() - new Date(a.date).getTime())
      .filter((m) => {
        if (tagFilter !== 'ALL' && m.tag !== tagFilter) return false;
        if (!searchQuery.trim()) return true;
        const q = searchQuery.toLowerCase();
        return (
          (m.opponentName ?? '').toLowerCase().includes(q) ||
          (m.notes ?? '').toLowerCase().includes(q) ||
          m.rounds.some(
            (r) =>
              r.myComboName.toLowerCase().includes(q) ||
              r.opponentComboName.toLowerCase().includes(q),
          )
        );
      });
  }, [matches, searchQuery, tagFilter]);

  const inputClass =
    'w-full rounded-lg border border-slate-200 dark:border-[#2A2721] bg-white dark:bg-[#0E0E0E] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 dark:placeholder:text-slate-500';

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl text-[#1D1B17] dark:text-[#ECE8DE]">
            {tr("Ghi trận & Lịch sử đấu")}
          </h1>
          <p className="font-editorial italic text-sm text-[#5D5A53] dark:text-[#9F998C]">
            {tr("Xtreme +3 · Burst +2 · Over +2 · Spin +1 · Hòa 0")}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowLogger((v) => !v)}
          className={showLogger ? 'btn-secondary' : 'btn-primary'}
        >
          {showLogger ? (
            <>
              <ChevronUp className="w-4 h-4" />{' '}{tr("Thu gọn form ghi trận")}
            </>
          ) : (
            <>
              <Plus className="w-4 h-4" />{' '}{tr("Ghi trận mới")}
            </>
          )}
        </button>
      </div>

      {/* Match Logger */}
      {showLogger && (
        <div className="panel p-4 sm:p-5 space-y-5">
          {/* 1. Top Two-Sided Scoreboard */}
          <div className="panel-inset p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 mb-3">
              <span>
                {tr(FORMATS.find((f) => f.id === format)?.label ?? '')} · {stadiumLabel(stadium)}
              </span>
              <span className="tabular-nums font-medium">
                {draftRounds.length === 1 ? tr('1 ván đã ghi') : tr('{0} ván đã ghi', draftRounds.length)}
              </span>
            </div>

            <div className="grid grid-cols-3 items-center text-center gap-2">
              <div className="rounded bg-[#FAF7F0] dark:bg-[#151515] border border-[#D5CCB9] dark:border-[#2A2721] py-3 px-2">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                  {tr("Bạn")}
                </div>
                <div className="font-score text-4xl text-[#1D1B17] dark:text-[#ECE8DE] tabular-nums mt-0.5">
                  {draftScores.me}
                </div>
              </div>

              <div className="flex flex-col items-center justify-center gap-1">
                <span className="text-xs font-bold text-[#8B867B]">VS</span>
                <span
                  className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${
                    finished
                      ? draftScores.me > draftScores.opp
                        ? 'bg-emerald-500/15 text-emerald-700 border-emerald-500/35 dark:text-emerald-300'
                        : 'bg-rose-500/15 text-rose-700 border-rose-500/35 dark:text-rose-300'
                      : 'bg-[#D6B25E]/20 text-[#8A6A22] border-[#D6B25E]/50 dark:text-[#F0D68C]'
                  }`}
                >
                  {finished
                    ? draftScores.me > draftScores.opp
                      ? tr("Đủ điểm thắng")
                      : tr("Đối thủ đủ điểm")
                    : tr("Ván {0}", draftRounds.length + 1)}
                </span>
              </div>

              <div className="rounded bg-[#FAF7F0] dark:bg-[#151515] border border-[#D5CCB9] dark:border-[#2A2721] py-3 px-2">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-rose-600 dark:text-rose-400 truncate">
                  {opponentName.trim() || tr("Đối thủ")}
                </div>
                <div className="text-4xl font-extrabold tracking-tight text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {draftScores.opp}
                </div>
              </div>
            </div>
          </div>

          {/* 2. Active Combo & Opponent right below Scoreboard */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="panel-inset p-3 space-y-2">
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                {tr("Combo của bạn đang dùng")}
              </div>
              <div className="flex items-center gap-2.5">
                {activeCombo && (
                  <PartImage
                    id={activeCombo.bladeId}
                    name={activeCombo.bladeName}
                    size="sm"
                  />
                )}
                <select
                  value={activeCombo?.id ?? ''}
                  onChange={(e) => updateDraft({ myComboId: e.target.value })}
                  className={inputClass}
                >
                  {combos.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="panel-inset p-3 space-y-2">
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                {tr("Combo đối thủ")}
              </div>
              <div className="flex items-center gap-2">
                {oppBladeObj && (
                  <PartImage id={oppBladeObj.id} name={oppBladeObj.name} size="sm" />
                )}
                <select
                  value={oppBladeName}
                  onChange={(e) => handleSelectOpponentBlade(e.target.value)}
                  className={inputClass}
                >
                  {blades.map((b) => (
                    <option key={b.id} value={b.name}>
                      {b.name} ({b.archetype})
                    </option>
                  ))}
                  <option value="Custom">{tr("Khác...")}</option>
                </select>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={oppComboCustom}
                  onChange={(e) => updateDraft({ oppComboCustom: e.target.value })}
                  placeholder={tr("Chi tiết combo đối thủ...")}
                  className={inputClass}
                />
                <select
                  value={oppArchetype}
                  onChange={(e) => updateDraft({ oppArchetype: e.target.value as BeyArchetype })}
                  className="rounded-lg border border-slate-200 dark:border-[#2A2721] bg-white dark:bg-[#0E0E0E] px-2 text-xs text-slate-800 dark:text-slate-200"
                >
                  <option value="Attack">Attack</option>
                  <option value="Stamina">Stamina</option>
                  <option value="Defense">Defense</option>
                  <option value="Balance">Balance</option>
                </select>
              </div>
            </div>
          </div>

          {/* Quick Opponent Chips */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-slate-500 dark:text-slate-400 mr-1">
              {tr("Đối thủ phổ biến:")}
            </span>
            {QUICK_OPPONENTS.map((name) => (
              <button
                key={name}
                type="button"
                onClick={() => handleSelectOpponentBlade(name)}
                className={`px-2.5 py-1 rounded-md text-xs font-medium border transition cursor-pointer ${
                  oppBladeName === name
                    ? 'bg-[#D6B25E] text-[#0C0C0C] border-[#D6B25E]'
                    : 'bg-white dark:bg-[#151515] text-slate-700 dark:text-slate-300 border-slate-200 dark:border-[#2A2721] hover:border-[#F0D68C]'
                }`}
              >
                {name}
              </button>
            ))}
          </div>

          {/* 3. Separated Winner Selection & Finish Buttons */}
          <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-[#2A2721]">
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                {tr("Bước 1 · Chọn bên thắng ván")}{' '}{draftRounds.length + 1}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  aria-pressed={roundWinner === 'me'}
                  onClick={() => updateDraft({ roundWinner: 'me' })}
                  className={`min-h-[44px] rounded-lg border text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    roundWinner === 'me'
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'bg-white dark:bg-[#151515] border-slate-200 dark:border-[#2A2721] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <Check className="w-4 h-4" />{' '}{tr("Tôi thắng")}
                </button>
                <button
                  type="button"
                  aria-pressed={roundWinner === 'opponent'}
                  onClick={() => updateDraft({ roundWinner: 'opponent' })}
                  className={`min-h-[44px] rounded-lg border text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    roundWinner === 'opponent'
                      ? 'bg-rose-600 border-rose-600 text-white'
                      : 'bg-white dark:bg-[#151515] border-slate-200 dark:border-[#2A2721] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <X className="w-4 h-4" />{' '}{tr("Đối thủ thắng")}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  {tr("Bước 2 · Chọn kiểu Finish & điểm cộng")}
                </span>
                <span
                  className={
                    roundWinner === 'me'
                      ? 'font-semibold text-emerald-600 dark:text-emerald-400'
                      : 'font-semibold text-rose-600 dark:text-rose-400'
                  }
                >
                  {tr("Sẽ cộng cho:")}{' '}{roundWinner === 'me' ? tr("Bạn") : tr("Đối thủ")}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {(
                  [
                    { type: 'Xtreme', label: 'Xtreme', pts: tr("+3 điểm") },
                    { type: 'Burst', label: 'Burst', pts: tr("+2 điểm") },
                    { type: 'Over', label: 'Over', pts: tr("+2 điểm") },
                    { type: 'Spin', label: 'Spin', pts: tr("+1 điểm") },
                    { type: 'Draw', label: tr("Hòa"), pts: tr("0 điểm") },
                  ] as { type: FinishType; label: string; pts: string }[]
                ).map((btn) => (
                  <button
                    disabled={finished}
                    key={btn.type}
                    type="button"
                    onClick={() => handleQuickAddRound(btn.type)}
                    className="min-h-[48px] rounded-lg border border-slate-200 dark:border-[#2A2721] bg-white dark:bg-[#151515] hover:border-[#F0D68C] disabled:opacity-45 disabled:cursor-not-allowed px-3 py-2 flex flex-col items-center justify-center transition cursor-pointer"
                  >
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      {btn.label}
                    </span>
                    <span className="text-[11px] font-semibold text-[#8A6A22] dark:text-[#D6B25E] tabular-nums">
                      {btn.pts}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Recorded Draft Rounds + Undo */}
          {draftRounds.length > 0 && (
            <div className="divide-y divide-slate-200 dark:divide-[#2A2721] rounded-lg border border-slate-200 dark:border-[#2A2721] bg-slate-50 dark:bg-[#0E0E0E]">
              {draftRounds.map((r, i) => (
                <div
                  key={r.id}
                  className="px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <span className="text-slate-400 tabular-nums">#{i + 1}</span>
                    <span className="font-semibold text-slate-900 dark:text-white truncate">
                      {r.myComboName}
                    </span>
                    <span className="text-slate-400">vs</span>
                    <span className="text-slate-600 dark:text-slate-300 truncate">
                      {r.opponentComboName || tr("Chưa rõ")}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <FinishBadge finish={r.finishType} winner={r.winner} />
                    <button
                      type="button"
                      onClick={() =>
                        setDraftRounds((prev) => prev.filter((item) => item.id !== r.id))
                      }
                      className="text-slate-400 hover:text-rose-500 p-1 cursor-pointer"
                      aria-label={tr("Xóa ván {0}", i + 1)}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Match Metadata (Format, Stadium, Tag, Opponent Name) */}
          <details className="rounded-lg border border-slate-200 dark:border-[#2A2721] p-3">
            <summary className="text-xs font-semibold text-slate-700 dark:text-slate-300">
              {tr("Cài đặt trận đấu (Thể thức, Sân, Tag, Tên đối thủ)")}
            </summary>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {tr("Thể thức")}
                </label>
                <select
                  disabled={draftRounds.length > 0}
                  value={format}
                  onChange={(e) => updateDraft({ format: e.target.value as MatchFormat })}
                  className={inputClass}
                >
                  {FORMATS.map((f) => (
                    <option key={f.id} value={f.id}>
                      {tr(f.label)}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {tr("Sân đấu")}
                </label>
                <select
                  value={stadium}
                  onChange={(e) => updateDraft({ stadium: e.target.value as StadiumType })}
                  className={inputClass}
                >
                  {Object.entries(STADIUM_LABELS).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {tr("Phân loại")}
                </label>
                <select
                  value={tag}
                  onChange={(e) =>
                    updateDraft({ tag: e.target.value as 'Giải đấu' | 'Giao hữu' | 'Test Combo' })
                  }
                  className={inputClass}
                >
                  <option value="Giải đấu">{tr("Giải đấu")}</option>
                  <option value="Giao hữu">{tr("Giao hữu")}</option>
                  <option value="Test Combo">{tr('Test Combo')}</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  {tr("Đối thủ (tùy chọn)")}
                </label>
                <input
                  type="text"
                  value={opponentName}
                  onChange={(e) => updateDraft({ opponentName: e.target.value })}
                  placeholder={tr("Tên người chơi...")}
                  className={inputClass}
                />
              </div>
            </div>
          </details>

          {/* 4. Action Bar: Notes, Undo, Save */}
          <div className="flex flex-wrap items-center justify-between gap-2.5 pt-2 border-t border-slate-200 dark:border-[#2A2721]">
            <input
              type="text"
              value={matchNotes}
              onChange={(e) => updateDraft({ matchNotes: e.target.value })}
              placeholder={tr("Ghi chú góc phóng / rút kinh nghiệm...")}
              className="flex-1 min-w-[200px] rounded-lg border border-slate-200 dark:border-[#2A2721] bg-white dark:bg-[#0E0E0E] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
            />
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={draftRounds.length === 0}
                onClick={handleUndoLastRound}
                className="btn-secondary"
              >
                <RotateCcw className="w-4 h-4" />
                {tr("Hoàn tác ván cuối")}
              </button>
              <button
                type="button"
                disabled={!draftRounds.length || (!!target && !finished)}
                onClick={handleSaveMatch}
                className="btn-primary tabular-nums"
              >
                <Save className="w-4 h-4" />
                {target && !finished
                  ? tr("Cần đạt {0}đ để lưu", target)
                  : tr("Lưu trận đấu ({0}–{1})", draftScores.me, draftScores.opp)}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Search & Filter */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={tr("Tìm theo tên combo, đối thủ, ghi chú...")}
            className="w-full rounded-lg border border-slate-200 dark:border-[#2A2721] bg-white dark:bg-[#151515] pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
          />
        </div>
        <div className="inline-flex rounded-lg border border-slate-200 dark:border-[#2A2721] bg-white dark:bg-[#151515] p-0.5">
          {['ALL', 'Giải đấu', 'Giao hữu', 'Test Combo'].map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTagFilter(t)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer ${
                tagFilter === t
                  ? 'bg-[#D6B25E] text-[#0C0C0C]'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              {t === 'ALL' ? tr("Tất cả") : tr(t)}
            </button>
          ))}
        </div>
      </div>

      {/* Match History List */}
      <div className="space-y-3">
        {filteredMatches.map((match) => (
          <MatchCard
            key={match.id}
            match={match}
            blades={blades}
            onEdit={onEditMatch}
            onDelete={() => onDeleteMatch(match.id)}
          />
        ))}
        {filteredMatches.length === 0 && (
          <div className="panel py-12 text-center text-sm text-slate-500 dark:text-slate-400">
            {tr("Chưa có trận đấu nào khớp với bộ lọc.")}
          </div>
        )}
      </div>
    </div>
  );
};
