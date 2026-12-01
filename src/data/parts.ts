import rows from './catalogue.json';
import type { BeyArchetype, BeyLine, BitPart, BladePart, CxAssistBlade, CxLockChip, RatchetPart, SpinDirection } from '../types/beyblade';

export const CATALOGUE = rows;
export const catalogueById = new Map(rows.map(row => [row.id, row]));
export function searchPart(part: { id: string; name: string }, query: string) {
  const term = query.trim().toLowerCase();
  if (!term) return true;
  const row = catalogueById.get(part.id);
  return [part.name, row?.shortCode ?? '', ...(row?.aliases ?? [])]
    .some(name => name.toLowerCase().includes(term));
}
export function matchesPart(part: {id: string; name: string}, text: string) {
  const key = text.trim().toLowerCase();
  return [part.name, ...(catalogueById.get(part.id)?.aliases ?? [])].some(name => name.toLowerCase() === key);
}
export function formatWeight(weight?: number) {
  return weight === undefined ? 'Chưa có số đo' : weight.toFixed(2) + ' g';
}
type Row = typeof rows[number];
const base = (r: Row) => ({
  id: r.id, name: r.name, weightGrams: r.weightGrams ?? undefined,
  notes: r.releases[0]?.name ?? '',
});
export const BLADE_PARTS: BladePart[] = rows.filter(r => ['blade','main','metal'].includes(r.kind)).map(r => ({
  ...base(r), line: (r.kind !== 'blade' ? 'CX' : (r.series as string[]).includes('UX') ? 'UX' : 'BX') as BeyLine,
  spin: r.spin as SpinDirection, archetype: r.archetype as BeyArchetype, isCxMain: r.kind === 'main',
}));
export const CX_LOCK_CHIPS: CxLockChip[] = rows.filter(r => r.kind === 'chip').map(r => ({...base(r),spin:r.spin as SpinDirection}));
const modulePart = (r: Row): CxAssistBlade => ({...base(r),shortCode:r.shortCode ?? r.name,archetype:r.archetype as BeyArchetype});
export const CX_ASSIST_BLADES = rows.filter(r => r.kind === 'assist').map(modulePart);
export const CX_OVER_BLADES = rows.filter(r => r.kind === 'over').map(modulePart);
export const RATCHET_PARTS: RatchetPart[] = rows.filter(r => ['ratchet','fusion'].includes(r.kind)).map(r => ({
  ...base(r), heightMm: r.kind === 'fusion' ? undefined : Number(r.name.split('-')[1]) / 10,
  sides: /^\d+-/.test(r.name) ? Number(r.name.split('-')[0]) : undefined,
}));
export const BIT_PARTS: BitPart[] = rows.filter(r => r.kind === 'bit').map(r => ({
  ...base(r), archetype:r.archetype as BeyArchetype, shortCode:r.shortCode ?? r.name,
  burstResistance:r.resistance as BitPart['burstResistance'],
}));
