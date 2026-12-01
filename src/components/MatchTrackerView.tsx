import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronDown,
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
  MatchFormat,
  MatchRecord,
  MatchRound,
  StadiumType,
} from '../types/beyblade';
import { FinishBadge } from './Badges';
import { PartImage } from './PartImage';

interface MatchTrackerViewProps {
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
  combos,
  blades,
  matches,
  onAddMatch,
  onEditMatch,
  onDeleteMatch,
  initialOpenLogger = false,
}) => {
  const [showLogger, setShowLogger] = useState<boolean>(initialOpenLogger);
  const [format, setFormat] = useState<MatchFormat>('FirstTo4');
  const [stadium, setStadium] = useState<StadiumType>('Takara Tomy Xtreme');
  const [tag, setTag] = useState<'Giải đấu' | 'Giao hữu' | 'Test Combo'>('Giao hữu');
  const [opponentName, setOpponentName] = useState('');
  const [matchNotes, setMatchNotes] = useState('');

  const [draftRounds, setDraftRounds] = useState<MatchRound[]>([]);
  const [myComboId, setMyComboId] = useState<string>(combos[0]?.id ?? '');
  const [oppBladeName, setOppBladeName] = useState<string>('Wizard Rod');
  const [oppComboCustom, setOppComboCustom] = useState<string>('Wizard Rod 1-60 Hexa');
  const [oppArchetype, setOppArchetype] = useState<BeyArchetype>('Stamina');
  const [roundWinner, setRoundWinner] = useState<'me' | 'opponent'>('me');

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
    setOppBladeName(bladeName);
    const matched = blades.find((b) => b.name === bladeName);
    if (matched) {
      setOppArchetype(matched.archetype);
      setOppComboCustom(bladeName);
    }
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
    setDraftRounds([]);
    setOpponentName('');
    setMatchNotes('');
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
            Ghi trận & Lịch sử đấu
          </h1>
          <p className="font-editorial italic text-sm text-[#5D5A53] dark:text-[#9F998C]">
            Xtreme +3 · Burst +2 · Over +2 · Spin +1 · Hòa 0
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowLogger((v) => !v)}
          className={showLogger ? 'btn-secondary' : 'btn-primary'}
        >
          {showLogger ? (
            <>
              <ChevronUp className="w-4 h-4" /> Thu gọn form ghi trận
            </>
          ) : (
            <>
              <Plus className="w-4 h-4" /> Ghi trận mới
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
                {FORMATS.find((f) => f.id === format)?.label} · {stadiumLabel(stadium)}
              </span>
              <span className="tabular-nums font-medium">
                {draftRounds.length} ván đã ghi
              </span>
            </div>

            <div className="grid grid-cols-3 items-center text-center gap-2">
              <div className="rounded bg-[#FAF7F0] dark:bg-[#151515] border border-[#D5CCB9] dark:border-[#2A2721] py-3 px-2">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                  Bạn
                </div>
                <div className="font-display text-4xl text-[#1D1B17] dark:text-[#ECE8DE] tabular-nums mt-0.5">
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
                      ? 'Đủ điểm thắng'
                      : 'Đối thủ đủ điểm'
                    : `Ván ${draftRounds.length + 1}`}
                </span>
              </div>

              <div className="rounded bg-[#FAF7F0] dark:bg-[#151515] border border-[#D5CCB9] dark:border-[#2A2721] py-3 px-2">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-rose-600 dark:text-rose-400 truncate">
                  {opponentName.trim() || 'Đối thủ'}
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
                Combo của bạn đang dùng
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
                  onChange={(e) => setMyComboId(e.target.value)}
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
                Combo đối thủ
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
                  <option value="Custom">Khác...</option>
                </select>
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={oppComboCustom}
                  onChange={(e) => setOppComboCustom(e.target.value)}
                  placeholder="Chi tiết combo đối thủ..."
                  className={inputClass}
                />
                <select
                  value={oppArchetype}
                  onChange={(e) => setOppArchetype(e.target.value as BeyArchetype)}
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
              Đối thủ phổ biến:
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
                Bước 1 · Chọn bên thắng ván {draftRounds.length + 1}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  aria-pressed={roundWinner === 'me'}
                  onClick={() => setRoundWinner('me')}
                  className={`min-h-[44px] rounded-lg border text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    roundWinner === 'me'
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'bg-white dark:bg-[#151515] border-slate-200 dark:border-[#2A2721] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <Check className="w-4 h-4" /> Tôi thắng
                </button>
                <button
                  type="button"
                  aria-pressed={roundWinner === 'opponent'}
                  onClick={() => setRoundWinner('opponent')}
                  className={`min-h-[44px] rounded-lg border text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    roundWinner === 'opponent'
                      ? 'bg-rose-600 border-rose-600 text-white'
                      : 'bg-white dark:bg-[#151515] border-slate-200 dark:border-[#2A2721] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <X className="w-4 h-4" /> Đối thủ thắng
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  Bước 2 · Chọn kiểu Finish & điểm cộng
                </span>
                <span
                  className={
                    roundWinner === 'me'
                      ? 'font-semibold text-emerald-600 dark:text-emerald-400'
                      : 'font-semibold text-rose-600 dark:text-rose-400'
                  }
                >
                  Sẽ cộng cho: {roundWinner === 'me' ? 'Bạn' : 'Đối thủ'}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {(
                  [
                    { type: 'Xtreme', label: 'Xtreme', pts: '+3 điểm' },
                    { type: 'Burst', label: 'Burst', pts: '+2 điểm' },
                    { type: 'Over', label: 'Over', pts: '+2 điểm' },
                    { type: 'Spin', label: 'Spin', pts: '+1 điểm' },
                    { type: 'Draw', label: 'Hòa', pts: '0 điểm' },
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
                      {r.opponentComboName || 'Chưa rõ'}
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
                      aria-label={`Xóa ván ${i + 1}`}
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
              Cài đặt trận đấu (Thể thức, Sân, Tag, Tên đối thủ)
            </summary>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 mt-3">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Thể thức
                </label>
                <select
                  disabled={draftRounds.length > 0}
                  value={format}
                  onChange={(e) => setFormat(e.target.value as MatchFormat)}
                  className={inputClass}
                >
                  {FORMATS.map((f) => (
                    <option key={f.id} value={f.id}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Sân đấu
                </label>
                <select
                  value={stadium}
                  onChange={(e) => setStadium(e.target.value as StadiumType)}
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
                  Phân loại
                </label>
                <select
                  value={tag}
                  onChange={(e) =>
                    setTag(e.target.value as 'Giải đấu' | 'Giao hữu' | 'Test Combo')
                  }
                  className={inputClass}
                >
                  <option value="Giải đấu">Giải đấu</option>
                  <option value="Giao hữu">Giao hữu</option>
                  <option value="Test Combo">Test Combo</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Đối thủ (tùy chọn)
                </label>
                <input
                  type="text"
                  value={opponentName}
                  onChange={(e) => setOpponentName(e.target.value)}
                  placeholder="Tên người chơi..."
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
              onChange={(e) => setMatchNotes(e.target.value)}
              placeholder="Ghi chú góc phóng / rút kinh nghiệm..."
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
                Hoàn tác ván cuối
              </button>
              <button
                type="button"
                disabled={!draftRounds.length || (!!target && !finished)}
                onClick={handleSaveMatch}
                className="btn-primary tabular-nums"
              >
                <Save className="w-4 h-4" />
                {target && !finished
                  ? `Cần đạt ${target}đ để lưu`
                  : `Lưu trận đấu (${draftScores.me}–${draftScores.opp})`}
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
            placeholder="Tìm theo tên combo, đối thủ, ghi chú..."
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
              {t === 'ALL' ? 'Tất cả' : t}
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
            Chưa có trận đấu nào khớp với bộ lọc.
          </div>
        )}
      </div>
    </div>
  );
};

const MatchCard: React.FC<{
  match: MatchRecord;
  blades: BladePart[];
  onEdit: (match: MatchRecord) => void;
  onDelete: () => void;
}> = ({ match, blades, onEdit, onDelete }) => {
  const [expanded, setExpanded] = useState(true);
  const [selectedRounds, setSelectedRounds] = useState<string[]>([]);
  const [opponentCombo, setOpponentCombo] = useState('');
  const [bladeId, setBladeId] = useState('');
  const opponentBlade = blades.find((b) => b.id === bladeId);
  const isWin = match.winner === 'me';
  const isLoss = match.winner === 'opponent';

  return (
    <div className="panel space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2.5">
          <span
            className={`px-2 py-0.5 rounded-md text-xs font-bold tabular-nums ${
              isWin
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                : isLoss
                  ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                  : 'bg-slate-200 dark:bg-[#232834] text-slate-700 dark:text-slate-300'
            }`}
          >
            {isWin ? 'Thắng' : isLoss ? 'Thua' : 'Hòa'} {match.myScore}–{match.opponentScore}
          </span>
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            {match.tag}
          </span>
          <span className="text-xs text-slate-400">·</span>
          <span className="text-xs text-slate-500 dark:text-slate-400">
            {stadiumLabel(match.stadium)}
          </span>
          {match.opponentName && (
            <>
              <span className="text-xs text-slate-400">·</span>
              <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
                vs {match.opponentName}
              </span>
            </>
          )}
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-400">
          <span>{new Date(match.date).toLocaleDateString('vi-VN')}</span>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="p-1 hover:text-slate-700 dark:hover:text-white cursor-pointer"
            title="Thu gọn/Mở rộng"
          >
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="p-1 hover:text-rose-500 cursor-pointer"
            title="Xóa trận đấu"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>
      </div>

      {expanded && (
        <>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {match.rounds.map((r, idx) => (
              <div
                key={r.id}
                className="panel-inset flex items-center justify-between gap-2 px-3 py-2 text-xs"
              >
                <div className="truncate">
                  <span className="text-slate-400 tabular-nums mr-1.5">R{idx + 1}</span>
                  <span className="font-semibold text-slate-900 dark:text-white">
                    {r.myComboName}
                  </span>
                  <span className="text-slate-400 mx-1">vs</span>
                  <span className="text-slate-600 dark:text-slate-300">
                    {r.opponentComboName || 'Chưa rõ'}
                  </span>
                </div>
                <FinishBadge finish={r.finishType} winner={r.winner} />
              </div>
            ))}
          </div>
          <details className="text-xs text-slate-600 dark:text-slate-300">
            <summary className="font-medium hover:text-[#F0D68C]">
              Sửa / Bổ sung combo đối thủ
            </summary>
            <div className="controls mt-3">
              {match.rounds.map((r, i) => (
                <label key={r.id} className="inline-flex items-center gap-1 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={selectedRounds.includes(r.id)}
                    onChange={(e) =>
                      setSelectedRounds(
                        e.target.checked
                          ? [...selectedRounds, r.id]
                          : selectedRounds.filter((id) => id !== r.id),
                      )
                    }
                    className="accent-[#D6B25E]"
                  />
                  Ván {i + 1}
                </label>
              ))}
            </div>
            <div className="controls mt-3">
              <label>
                Blade đối thủ
                <select value={bladeId} onChange={(e) => setBladeId(e.target.value)}>
                  <option value="">Chọn Blade</option>
                  {blades.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Combo đối thủ
                <input
                  value={opponentCombo}
                  placeholder="Tên combo (tùy chọn)"
                  onChange={(e) => setOpponentCombo(e.target.value)}
                />
              </label>
              <button
                type="button"
                disabled={!opponentBlade || !selectedRounds.length}
                onClick={() => {
                  if (!opponentBlade) return;
                  onEdit({
                    ...match,
                    rounds: match.rounds.map((r) =>
                      selectedRounds.includes(r.id)
                        ? {
                            ...r,
                            opponentBladeName: opponentBlade.name,
                            opponentArchetype: opponentBlade.archetype,
                            opponentComboName: opponentCombo.trim() || opponentBlade.name,
                          }
                        : r,
                    ),
                  });
                  setSelectedRounds([]);
                }}
              >
                Lưu cho ván đã chọn
              </button>
            </div>
          </details>
          {match.notes && (
            <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
              Ghi chú: {match.notes}
            </p>
          )}
        </>
      )}
    </div>
  );
};
