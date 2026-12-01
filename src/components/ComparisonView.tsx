import { useLanguage } from '../i18n/Language';
import { useMemo, useState } from 'react';
import { BeyCombo, FinishType, MatchRecord } from '../types/beyblade';
import { compareRounds, comparisonChoices, configKey, opponentOf } from '../engine/comparison';
import { SEED_MATCHES } from '../data/seed';
import { stadiumLabel } from '../data/stadiums';

const seedDates = new Map(SEED_MATCHES.map((m) => [m.id, m.date]));

export function ComparisonView({
  combos,
  matches,
  onOpenBuilder,
}: {
  combos: BeyCombo[];
  matches: MatchRecord[];
  onOpenBuilder: () => void;
}) {
  const { t: tr } = useLanguage();
  const options = useMemo(() => {
    const all = [
      ...matches.flatMap((m) => m.rounds.flatMap((r) => r.comboSnapshot ?? [])),
      ...combos,
    ];
    return [...new Map(all.map((c) => [configKey(c), c])).values()];
  }, [matches, combos]);
  const [includeSamples, setIncludeSamples] = useState(false);
  const personalMatches = useMemo(
    () => matches.filter((m) => seedDates.get(m.id) !== m.date),
    [matches],
  );
  const visibleMatches = includeSamples ? matches : personalMatches;
  const [baseKey, setBaseKey] = useState('');
  const [otherKey, setOtherKey] = useState('');
  const [filters, setFilters] = useState({
    stadium: '',
    opponent: '',
    from: '',
    until: '',
    shared: false,
  });
  const a = options.find((c) => configKey(c) === baseKey) ?? options[0];
  const { variants, others } = a ? comparisonChoices(a, options) : { variants: [], others: [] };
  const b =
    [...variants, ...others].find((c) => configKey(c) === otherKey) ?? variants[0] ?? others[0];
  const stats = a && b ? compareRounds(a, b, combos, visibleMatches, filters) : [];
  const opponents = new Map(
    visibleMatches
      .flatMap((m) => m.rounds.map(opponentOf))
      .filter(Boolean)
      .map((name) => [name.toLowerCase(), name]),
  );
  const option = (c: BeyCombo) => (
    <option key={configKey(c)} value={configKey(c)}>
      {c.name}
      {c.cxLockChip && ' · ' + c.cxLockChip}
    </option>
  );
  const row = (label: string, cells: (string | number)[]) => (
    <tr key={label} className="border-t border-slate-200 dark:border-zinc-800">
      <th className="py-2 text-left font-normal">{label}</th>
      {cells.map((v, i) => (
        <td key={i} className="px-2">
          {v}
        </td>
      ))}
    </tr>
  );
  return (
    <details className="panel mt-5">
      <summary>{tr("So sánh combo A/B")}</summary>
      <div className="controls mt-4">
        <label>
          Combo A
          <select
            disabled={!a}
            value={a ? configKey(a) : ''}
            onChange={(e) => {
              setBaseKey(e.target.value);
              setOtherKey('');
            }}
          >
            {!a && <option value="">{tr("Chưa có combo")}</option>}
            {options.map(option)}
          </select>
        </label>
        <label>
          Combo B
          <select
            disabled={!b}
            value={b ? configKey(b) : ''}
            onChange={(e) => setOtherKey(e.target.value)}
          >
            {!b && <option value="">{tr("Cần thêm một cấu hình")}</option>}
            {variants.length > 0 && (
              <optgroup label={tr("Chỉ khác một linh kiện")}>{variants.map(option)}</optgroup>
            )}
            {others.length > 0 && (
              <optgroup label={tr("So sánh toàn combo")}>{others.map(option)}</optgroup>
            )}
          </select>
        </label>
      </div>
      {!b ? (
        <div className="controls mt-3">
          <p>{tr("Cần hai cấu hình khác nhau để so sánh.")}</p>
          <button onClick={onOpenBuilder}>{tr("Mở Builder")}</button>
        </div>
      ) : (
        <>
          <p className="mt-3 text-sm">
            {variants.includes(b)
              ? tr("Hai cấu hình khác một linh kiện. Hãy đối chiếu số ván, sân và đối thủ của từng bên.")
              : tr("Đang so sánh toàn bộ hai combo. Để đánh giá riêng một linh kiện, chọn hai cấu hình chỉ khác linh kiện đó.")}
          </p>
          <div className="controls my-4">
            {personalMatches.length < matches.length && (
              <label>
                <input
                  type="checkbox"
                  checked={includeSamples}
                  onChange={(e) => {
                    setIncludeSamples(e.target.checked);
                    setFilters({ ...filters, stadium: '', opponent: '' });
                  }}
                />{' '}
                {tr("Tính cả trận mẫu (")}{matches.length - personalMatches.length})
              </label>
            )}
            <label>
              {tr("Sân")}
              <select
                value={filters.stadium}
                onChange={(e) => setFilters({ ...filters, stadium: e.target.value })}
              >
                <option value="">{tr("Tất cả")}</option>
                {[...new Set(visibleMatches.map((m) => m.stadium))].map((s) => (
                  <option key={s} value={s}>{stadiumLabel(s)}</option>
                ))}
              </select>
            </label>
            <label>
              {tr("Combo đối thủ")}
              <select
                value={filters.opponent}
                onChange={(e) => setFilters({ ...filters, opponent: e.target.value })}
              >
                <option value="">{tr("Tất cả")}</option>
                {[...opponents].map(([k, n]) => (
                  <option key={k} value={k}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {tr("Từ ngày")}
              <input
                type="date"
                value={filters.from}
                max={filters.until}
                onChange={(e) => setFilters({ ...filters, from: e.target.value })}
              />
            </label>
            <label>
              {tr("Đến ngày")}
              <input
                type="date"
                value={filters.until}
                min={filters.from}
                onChange={(e) => setFilters({ ...filters, until: e.target.value })}
              />
            </label>
            <label>
              <input
                type="checkbox"
                checked={filters.shared}
                onChange={(e) => setFilters({ ...filters, shared: e.target.checked })}
              />{' '}
              {tr("Chỉ xem đối thủ cả hai đã gặp")}
            </label>
          </div>
          <table className="w-full table-fixed tabular-nums text-sm">
            <thead>
              <tr>
                <th></th>
                <th>{a.name}</th>
                <th>{b.name}</th>
              </tr>
            </thead>
            <tbody>
              {row(
                tr("Số ván"),
                stats.map((s) => s.rounds.length || tr("Chưa có dữ liệu")),
              )}
              {row(
                tr("Thắng / Thua / Hòa"),
                stats.map((s) => [s.won, s.lost, s.draws].join(' / ')),
              )}
              {row(
                tr("Tỷ lệ thắng (bỏ hòa)"),
                stats.map((s) =>
                  s.won + s.lost ? ((100 * s.won) / (s.won + s.lost)).toFixed(1) + '%' : '—',
                ),
              )}
              {row(
                tr("Điểm Wilson"),
                stats.map((s) => (s.won + s.lost ? s.wilson.toFixed(1) : '—')),
              )}
              {row(
                tr("Đối thủ đã gặp"),
                stats.map((s) => s.opponents.join(', ') || '—'),
              )}
              {row(
                tr("Ván chưa rõ đối thủ"),
                stats.map((s) => s.unknown),
              )}
              {(['Xtreme', 'Burst', 'Over', 'Spin'] as FinishType[]).map((f) =>
                row(
                  f + tr(" · thắng / thua"),
                  stats.map((s) =>
                    ['me', 'opponent']
                      .map(
                        (w) => s.rounds.filter((r) => r.winner === w && r.finishType === f).length,
                      )
                      .join(' / '),
                  ),
                ),
              )}
              {row(
                tr("Thua Over / tổng ván"),
                stats.map((s) => {
                  if (!s.rounds.length) return '—';
                  const losses = s.rounds.filter(
                    (r) => r.winner === 'opponent' && r.finishType === 'Over',
                  ).length;
                  return (
                    losses +
                    '/' +
                    s.rounds.length +
                    ' (' +
                    ((100 * losses) / s.rounds.length).toFixed(1) +
                    '%)'
                  );
                }),
              )}
            </tbody>
          </table>
        </>
      )}
    </details>
  );
}
