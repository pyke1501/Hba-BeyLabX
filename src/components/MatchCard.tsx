import { useLanguage } from '../i18n/Language';
import React, { useState } from 'react';
import { ChevronDown, ChevronUp, Trash2 } from 'lucide-react';
import { stadiumLabel } from '../data/stadiums';
import type { BladePart, MatchRecord } from '../types/beyblade';
import { FinishBadge } from './Badges';

export const MatchCard: React.FC<{
  match: MatchRecord;
  blades: BladePart[];
  onEdit: (match: MatchRecord) => void;
  onDelete: () => void;
}> = ({ match, blades, onEdit, onDelete }) => {
  const { t: tr, locale } = useLanguage();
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
            {isWin ? tr("Thắng") : isLoss ? tr('Thua') : tr("Hòa")} {match.myScore}–{match.opponentScore}
          </span>
          <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
            {tr(match.tag)}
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
          <span>{new Date(match.date).toLocaleDateString(locale)}</span>
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="p-1 hover:text-slate-700 dark:hover:text-white cursor-pointer"
            title={tr("Thu gọn/Mở rộng")}
          >
            {expanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
          </button>
          <button
            type="button"
            onClick={onDelete}
            className="p-1 hover:text-rose-500 cursor-pointer"
            title={tr("Xóa trận đấu")}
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
                    {r.opponentComboName || tr("Chưa rõ")}
                  </span>
                </div>
                <FinishBadge finish={r.finishType} winner={r.winner} />
              </div>
            ))}
          </div>
          <details className="text-xs text-slate-600 dark:text-slate-300">
            <summary className="font-medium hover:text-[#F0D68C]">
              {tr("Sửa / Bổ sung combo đối thủ")}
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
                  {tr("Ván")}{' '}{i + 1}
                </label>
              ))}
            </div>
            <div className="controls mt-3">
              <label>
                {tr("Blade đối thủ")}
                <select value={bladeId} onChange={(e) => setBladeId(e.target.value)}>
                  <option value="">{tr("Chọn Blade")}</option>
                  {blades.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {tr("Combo đối thủ")}
                <input
                  value={opponentCombo}
                  placeholder={tr("Tên combo (tùy chọn)")}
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
                {tr("Lưu cho ván đã chọn")}
              </button>
            </div>
          </details>
          {match.notes && (
            <p className="text-xs text-slate-500 dark:text-slate-400 pt-1">
              {tr("Ghi chú:")}{' '}{match.notes}
            </p>
          )}
        </>
      )}
    </div>
  );
};
