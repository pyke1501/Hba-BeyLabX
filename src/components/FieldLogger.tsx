import { useLanguage } from '../i18n/Language';
import { useState } from 'react';
import { RotateCcw, Save, X } from 'lucide-react';
import { STADIUM_LABELS, stadiumLabel } from '../data/stadiums';
import { FINISH_POINTS, scoreRounds, scoreTarget } from '../engine/benchmark';
import {
  BeyCombo,
  Deck3on3,
  FieldDraft,
  FinishType,
  MatchFormat,
  MatchRecord,
  MatchRound,
  StadiumType,
} from '../types/beyblade';
import { FinishBadge } from './Badges';
import { PartImage } from './PartImage';

const newId = () =>
  crypto.randomUUID?.() ?? Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');

interface Props {
  draft?: FieldDraft;
  decks: Deck3on3[];
  combos: BeyCombo[];
  validateMembers: (members: BeyCombo[]) => boolean;
  onDraft: (draft?: FieldDraft) => void;
  onFinish: (record: MatchRecord) => void;
}

export function FieldLogger({ draft, decks, combos, validateMembers, onDraft, onFinish }: Props) {
  const { t: tr } = useLanguage();
  const choices = decks.flatMap((deck) => {
    const members = deck.comboIds
      .map((id) => combos.find((c) => c.id === id))
      .filter((c): c is BeyCombo => !!c);
    return validateMembers(members) ? [{ deck, members }] : [];
  });

  const [deckId, setDeckId] = useState('');
  const [format, setFormat] = useState<MatchFormat>('FirstTo4');
  const [stadium, setStadium] = useState<StadiumType>('Takara Tomy Xtreme');
  const [selectedId, setSelectedId] = useState('');
  const [winner, setWinner] = useState<'me' | 'opponent'>('me');
  const choice = choices.find((c) => c.deck.id === deckId) ?? choices[0];

  if (!draft) {
    return (
      <details className="panel">
        <summary className="flex items-center justify-between text-sm font-semibold text-slate-900 dark:text-white">
          <span>{tr("Ghi nhanh theo Deck 3on3 tại sân")}</span>
          <span className="text-xs font-normal text-slate-500 dark:text-slate-400">
            {choices.length > 0 ? tr("{0} deck hợp lệ", choices.length) : tr("Chưa có deck")}
          </span>
        </summary>
        {choice ? (
          <div className="controls mt-3">
            <label>
              Deck
              <select value={choice.deck.id} onChange={(e) => setDeckId(e.target.value)}>
                {choices.map(({ deck }) => (
                  <option key={deck.id} value={deck.id}>
                    {deck.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {tr("Thể thức")}
              <select value={format} onChange={(e) => setFormat(e.target.value as MatchFormat)}>
                {['FirstTo4', 'FirstTo7', 'Deck3on3', 'Sparring'].map((s) => (
                  <option key={s}>{s}</option>
                ))}
              </select>
            </label>
            <label>
              {tr("Sân đấu")}
              <select value={stadium} onChange={(e) => setStadium(e.target.value as StadiumType)}>
                {Object.entries(STADIUM_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <button
              type="button"
              onClick={() => {
                setSelectedId(choice.members[0].id);
                setWinner('me');
                onDraft({
                  id: newId(),
                  deckName: choice.deck.name,
                  combos: choice.members,
                  format,
                  stadium,
                  rounds: [],
                });
              }}
              className="!bg-[#D6B25E] !text-[#0C0C0C] !border-[#D6B25E]"
            >
              {tr("Bắt đầu trận")}
            </button>
          </div>
        ) : (
          <p className="mt-3 text-xs text-slate-500 dark:text-slate-400">
            {tr("Hãy lưu một deck hợp lệ trong mục Lắp combo để ghi nhanh tại sân.")}
          </p>
        )}
      </details>
    );
  }

  const selected = draft.combos.find((c) => c.id === selectedId) ?? draft.combos[0];
  const { me, opp } = scoreRounds(draft.rounds);
  const target = scoreTarget(draft.format);
  const finished = !!target && Math.max(me, opp) >= target;

  function record(finish: FinishType) {
    if (!draft || finished || !selected) return;
    const round: MatchRound = {
      id: newId(),
      myComboId: selected.id,
      myComboName: selected.name,
      comboSnapshot: selected,
      opponentBladeName: '',
      opponentComboName: '',
      winner: finish === 'Draw' ? 'draw' : winner,
      finishType: finish,
      pointsAwarded: FINISH_POINTS[finish],
    };
    onDraft({ ...draft, rounds: [...draft.rounds, round] });
  }

  return (
    <section className="panel p-4 sm:p-5 space-y-4">
      {/* 1. Top Two-Sided Scoreboard */}
      <div className="panel-inset p-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400 mb-3">
          <span className="font-semibold text-slate-800 dark:text-slate-200">
            {tr("Ghi nhanh ·")} {draft.deckName}
          </span>
          <span className="tabular-nums">
            {draft.format}
            {target ? tr(" (Mục tiêu {0}đ)", target) : ''} · {stadiumLabel(draft.stadium)} · {draft.rounds.length}{' '}{tr("ván")}
          </span>
        </div>

        <div className="grid grid-cols-3 items-center text-center gap-2">
          <div className="rounded-lg bg-white dark:bg-[#151515] border border-slate-200 dark:border-[#2A2721] py-3 px-2">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-emerald-600 dark:text-emerald-400">
              {tr("Bạn")}
            </div>
            <div className="font-score text-4xl text-[#1D1B17] dark:text-[#ECE8DE] tabular-nums mt-0.5">
              {me}
            </div>
          </div>

          <div className="flex flex-col items-center justify-center gap-1">
            <span className="text-xs font-bold text-[#8B867B]">VS</span>
            <span
              className={`px-2 py-0.5 rounded text-[11px] font-semibold border ${
                finished
                  ? me > opp
                    ? 'bg-emerald-500/15 text-emerald-700 border-emerald-500/35 dark:text-emerald-300'
                    : 'bg-rose-500/15 text-rose-700 border-rose-500/35 dark:text-rose-300'
                  : 'bg-[#D6B25E]/20 text-[#8A6A22] border-[#D6B25E]/50 dark:text-[#F0D68C]'
              }`}
            >
              {finished ? (me > opp ? tr("Thắng trận") : tr("Thua trận")) : tr("Ván {0}", draft.rounds.length + 1)}
            </span>
          </div>

          <div className="rounded bg-[#FAF7F0] dark:bg-[#151515] border border-[#D5CCB9] dark:border-[#2A2721] py-3 px-2">
            <div className="text-[11px] font-semibold uppercase tracking-wide text-rose-600 dark:text-rose-400">
              {tr("Đối thủ")}
            </div>
            <div className="font-score text-4xl text-[#1D1B17] dark:text-[#ECE8DE] tabular-nums mt-0.5">
              {opp}
            </div>
          </div>
        </div>
      </div>

      {/* 2. Active Combo Picker right below Scoreboard */}
      {!finished && (
        <>
          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
              {tr("Combo đang dùng:")}{' '}<span className="text-slate-900 dark:text-white">{selected?.name}</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {draft.combos.map((c) => {
                const active = selected.id === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setSelectedId(c.id)}
                    className={`flex items-center gap-2.5 p-2 rounded-lg border text-left transition cursor-pointer ${
                      active
                        ? 'border-[#D6B25E] bg-[#D6B25E]/12'
                        : 'border-slate-200 dark:border-[#2A2721] bg-white dark:bg-[#151515] hover:border-slate-400'
                    }`}
                  >
                    <PartImage id={c.bladeId} name={c.bladeName} size="sm" />
                    <span className="text-xs font-semibold text-slate-900 dark:text-white line-clamp-2">
                      {c.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3. Separate Winner vs Finish Buttons */}
          <div className="space-y-3 pt-2 border-t border-slate-200 dark:border-[#2A2721]">
            <div className="space-y-1.5">
              <div className="text-xs font-semibold text-slate-600 dark:text-slate-300">
                {tr("Bước 1 · Chọn bên thắng ván này")}
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  aria-pressed={winner === 'me'}
                  onClick={() => setWinner('me')}
                  className={`min-h-[44px] rounded-lg border text-sm font-semibold transition cursor-pointer ${
                    winner === 'me'
                      ? 'bg-emerald-600 border-emerald-600 text-white'
                      : 'bg-white dark:bg-[#151515] border-slate-200 dark:border-[#2A2721] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {tr("✓ Tôi thắng")}
                </button>
                <button
                  type="button"
                  aria-pressed={winner === 'opponent'}
                  onClick={() => setWinner('opponent')}
                  className={`min-h-[44px] rounded-lg border text-sm font-semibold transition cursor-pointer ${
                    winner === 'opponent'
                      ? 'bg-rose-600 border-rose-600 text-white'
                      : 'bg-white dark:bg-[#151515] border-slate-200 dark:border-[#2A2721] text-slate-700 dark:text-slate-300'
                  }`}
                >
                  {tr("✕ Đối thủ thắng")}
                </button>
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  {tr("Bước 2 · Chọn kiểu Finish")}
                </span>
                <span
                  className={
                    winner === 'me'
                      ? 'font-semibold text-emerald-600 dark:text-emerald-400'
                      : 'font-semibold text-rose-600 dark:text-rose-400'
                  }
                >
                  {tr("Đang cộng điểm cho:")}{' '}{winner === 'me' ? tr("Bạn") : tr("Đối thủ")}
                </span>
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                {(Object.keys(FINISH_POINTS) as FinishType[]).map((f) => (
                  <button
                    key={f}
                    type="button"
                    onClick={() => record(f)}
                    className="min-h-[48px] rounded-lg border border-slate-200 dark:border-[#2A2721] bg-white dark:bg-[#151515] hover:border-[#F0D68C] px-3 py-2 flex flex-col items-center justify-center transition cursor-pointer"
                  >
                    <span className="text-xs font-bold text-slate-900 dark:text-white">
                      {f === 'Draw' ? tr("Hòa") : f}
                    </span>
                    <span className="text-[11px] font-semibold text-[#8A6A22] dark:text-[#D6B25E] tabular-nums">
                      +{FINISH_POINTS[f]}{' '}{tr("điểm")}
                    </span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Recorded Draft Rounds */}
      {draft.rounds.length > 0 && (
        <div className="flex flex-wrap gap-1.5 pt-1">
          {draft.rounds.map((r, i) => (
            <span
              key={r.id}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 dark:border-[#2A2721] bg-slate-50 dark:bg-[#1C1B18] px-2 py-1 text-xs"
            >
              <span className="text-slate-400 tabular-nums">#{i + 1}</span>
              <span className="font-medium text-slate-800 dark:text-slate-200">
                {r.myComboName}
              </span>
              <FinishBadge finish={r.finishType} winner={r.winner} />
            </span>
          ))}
        </div>
      )}

      {/* 4. Undo / Save / Discard */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200 dark:border-[#2A2721]">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!draft.rounds.length}
            onClick={() => onDraft({ ...draft, rounds: draft.rounds.slice(0, -1) })}
            className="btn-secondary !min-h-[40px] !px-3 !text-xs"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            {tr("Hoàn tác ván cuối")}
          </button>
          <button
            type="button"
            onClick={() => {
              if (!draft.rounds.length || window.confirm(tr("Bỏ các ván trong trận nháp?")))
                onDraft(undefined);
            }}
            className="btn-secondary !min-h-[40px] !px-3 !text-xs text-rose-600 dark:text-rose-400"
          >
            <X className="w-3.5 h-3.5" />
            {tr("Bỏ trận nháp")}
          </button>
        </div>

        <button
          type="button"
          disabled={!draft.rounds.length || (!!target && !finished)}
          onClick={() =>
            onFinish({
              id: draft.id,
              date: new Date().toISOString(),
              format: draft.format,
              stadium: draft.stadium,
              tag: 'Giao hữu',
              myScore: me,
              opponentScore: opp,
              winner: me === opp ? 'draw' : me > opp ? 'me' : 'opponent',
              rounds: draft.rounds,
            })
          }
          className="btn-primary !min-h-[40px]"
        >
          <Save className="w-4 h-4" />
          {target && !finished
            ? tr("Cần đạt {0}đ để lưu", target)
            : tr("Lưu trận ({0}–{1})", me, opp)}
        </button>
      </div>
    </section>
  );
}
