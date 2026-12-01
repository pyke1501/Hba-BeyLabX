import { CX_ASSIST_BLADES, CX_LOCK_CHIPS, CX_OVER_BLADES, catalogueById, matchesPart } from '../data/parts';
import { BeyCombo, BitPart, BladePart, RatchetPart, UserInventory } from '../types/beyblade';
import { hasPartOverlap } from './benchmark';

type Part = { id: string; name: string; weightGrams?: number; shortCode?: string };
type Build = Pick<
  BeyCombo,
  'line' | 'bladeName' | 'ratchetName' | 'bitName' | 'cxLockChip' | 'cxAssistBlade' | 'cxOverBlade'
> &
  Partial<Pick<BeyCombo, 'bladeId' | 'ratchetId' | 'bitId'>>;
type Catalogue = { blades: BladePart[]; ratchets: RatchetPart[]; bits: BitPart[] };
const normalize = (s?: string) => s?.trim().toLowerCase();

function lookup<T extends Part>(parts: T[], name?: string, id?: string): T | undefined {
  if (!name && !id) return undefined;
  return (
    parts.find((p) => p.id === id) ??
    parts.find(
      (p) =>
        (name && matchesPart(p,name)) ||
        (!!p.shortCode && normalize(p.shortCode) === normalize(name)),
    )
  );
}

export type ComboConfigKind = 'BX' | 'UX' | 'CX' | 'CX Expand';

export interface AssemblyPartSummary {
  role: string;
  id?: string;
  name: string;
  shortCode?: string;
  weightGrams?: number;
  missing?: boolean;
  integratedNote?: string;
}

export function inspectAssembly(build: Build, parts: Catalogue, inventory: UserInventory) {
  const blade = lookup(parts.blades, build.bladeName, build.bladeId);
  const ratchet = lookup(parts.ratchets, build.ratchetName, build.ratchetId);
  const bit = lookup(parts.bits, build.bitName, build.bitId);
  const model = catalogueById.get(blade?.id ?? '');
  const fusion = catalogueById.get(ratchet?.id ?? '')?.kind === 'fusion';
  const requirements: [Part | undefined, string, boolean][] = [[blade, build.bladeName, inventory.ownedBladeIds.includes(blade?.id ?? '')]];
  if (!model?.includesRatchet) requirements.push([ratchet, build.ratchetName || 'Ratchet', inventory.ownedRatchetIds.includes(ratchet?.id ?? '')]);
  if (!fusion || model?.includesRatchet) requirements.push([bit, build.bitName || 'Bit', inventory.ownedBitIds.includes(bit?.id ?? '')]);
  const cxIds: string[] = [];
  let cxLockChip: Part | undefined;
  let cxAssistBlade: Part | undefined;
  let cxOverBlade: Part | undefined;
  const isCx = model?.kind === 'main' || model?.kind === 'metal' || build.line === 'CX';
  const isCxExpand = model?.kind === 'metal' || Boolean(build.cxOverBlade);
  if (isCx) {
    cxLockChip = lookup(CX_LOCK_CHIPS, build.cxLockChip);
    cxAssistBlade = lookup(CX_ASSIST_BLADES, build.cxAssistBlade);
    const modules: [Part | undefined, string][] = [
      [cxLockChip, build.cxLockChip || 'Lock Chip'],
      [cxAssistBlade, build.cxAssistBlade || 'Assist Blade'],
    ];
    if (isCxExpand) {
      cxOverBlade = lookup(CX_OVER_BLADES, build.cxOverBlade);
      modules.push([cxOverBlade, build.cxOverBlade || 'Over Blade']);
    }
    for (const [part, name] of modules) {
      if (part) cxIds.push(part.id);
      requirements.push([part, name, (inventory.cxQuantities?.[part?.id ?? ''] ?? 0) > 0]);
    }
  }
  const unknown = requirements.filter(([part]) => !part).map(([, name]) => name);
  const missing = requirements
    .filter(([part, , owned]) => part && !owned)
    .map(([part]) => part!.name);
  const ratchetType = catalogueById.get(ratchet?.id ?? '')?.ratchetType;
  const allowedRatchets = model?.restrictions?.ratchetType;
  const incompatible = Boolean(
    (model?.includesRatchet && build.ratchetName) ||
    (fusion && build.bitName) ||
    (allowedRatchets && !allowedRatchets.includes(ratchetType ?? '')) ||
    (model && model.kind !== 'metal' && build.cxOverBlade) ||
    (model?.kind === 'blade' && (build.cxAssistBlade || build.cxLockChip))
  );
  const missingWeightParts = requirements
    .filter(([part]) => part && part.weightGrams === undefined)
    .map(([part]) => part!.name);
  const knownParts = requirements.filter(([part]) => part?.weightGrams !== undefined);
  const knownWeightGrams = !incompatible && knownParts.length > 0
    ? Number(knownParts.reduce((sum, [part]) => sum + part!.weightGrams!, 0).toFixed(2))
    : undefined;
  const weight = incompatible || requirements.some(([p]) => p?.weightGrams === undefined)
    ? undefined
    : knownWeightGrams;
  const configKind: ComboConfigKind = isCxExpand
    ? 'CX Expand'
    : isCx
      ? 'CX'
      : blade?.line === 'UX' || build.line === 'UX'
        ? 'UX'
        : 'BX';
  const valid = !incompatible && unknown.length === 0;
  return {
    blade,
    ratchet,
    bit,
    cxLockChip,
    cxAssistBlade,
    cxOverBlade,
    cxIds,
    unknown,
    missing,
    incompatible,
    weight,
    knownWeightGrams,
    missingWeightParts,
    configKind,
    valid,
    available: valid && missing.length === 0,
  };
}

export function validateDeck(
  members: (BeyCombo | undefined)[],
  parts: Catalogue,
  inventory: UserInventory,
) {
  const combos = members.filter((combo): combo is BeyCombo => !!combo);
  if (members.length !== 3 || combos.length !== 3)
    return { valid: false, reason: 'Vui lòng chọn đủ 3 combo.' };
  if (new Set(combos.map((combo) => combo.id)).size !== 3)
    return { valid: false, reason: 'Không được chọn trùng cùng 1 combo.' };
  const invalid = combos.find((combo) => !inspectAssembly(combo, parts, inventory).valid);
  if (invalid)
    return { valid: false, reason: `Combo “${invalid.name}” thiếu linh kiện hoặc không tương thích.` };
  if (combos.some((combo, i) => combos.slice(i + 1).some((other) => hasPartOverlap(combo, other))))
    return { valid: false, reason: 'Vi phạm luật 3on3: có Blade, Ratchet hoặc Bit bị trùng.' };
  return { valid: true, reason: 'Hợp lệ chuẩn giải đấu 3on3 (0 part trùng).' };
}

export function describeComboAssembly(build: Build, parts: Catalogue, inventory: UserInventory) {
  const inspected = inspectAssembly(build, parts, inventory);
  const model = catalogueById.get(inspected.blade?.id ?? '');
  const fusion = catalogueById.get(inspected.ratchet?.id ?? '')?.kind === 'fusion';
  const orderedParts: AssemblyPartSummary[] = [];

  if (inspected.configKind === 'CX' || inspected.configKind === 'CX Expand') {
    orderedParts.push({
      role: 'Lock Chip',
      id: inspected.cxLockChip?.id,
      name: inspected.cxLockChip?.name ?? (build.cxLockChip || 'Chưa xác định'),
      shortCode: inspected.cxLockChip?.shortCode,
      weightGrams: inspected.cxLockChip?.weightGrams,
      missing: !inspected.cxLockChip,
    });
    orderedParts.push({
      role: inspected.configKind === 'CX Expand' ? 'Metal Blade' : 'Main Blade',
      id: inspected.blade?.id,
      name: inspected.blade?.name ?? (build.bladeName || 'Chưa xác định'),
      shortCode: catalogueById.get(inspected.blade?.id ?? '')?.shortCode ?? undefined,
      weightGrams: inspected.blade?.weightGrams,
      missing: !inspected.blade,
    });
    if (inspected.configKind === 'CX Expand') {
      orderedParts.push({
        role: 'Over Blade',
        id: inspected.cxOverBlade?.id,
        name: inspected.cxOverBlade?.name ?? (build.cxOverBlade || 'Chưa xác định'),
        shortCode: inspected.cxOverBlade?.shortCode,
        weightGrams: inspected.cxOverBlade?.weightGrams,
        missing: !inspected.cxOverBlade,
      });
    }
    orderedParts.push({
      role: 'Assist Blade',
      id: inspected.cxAssistBlade?.id,
      name: inspected.cxAssistBlade?.name ?? (build.cxAssistBlade || 'Chưa xác định'),
      shortCode: inspected.cxAssistBlade?.shortCode,
      weightGrams: inspected.cxAssistBlade?.weightGrams,
      missing: !inspected.cxAssistBlade,
    });
  } else {
    orderedParts.push({
      role: 'Blade',
      id: inspected.blade?.id,
      name: inspected.blade?.name ?? (build.bladeName || 'Chưa xác định'),
      shortCode: catalogueById.get(inspected.blade?.id ?? '')?.shortCode ?? undefined,
      weightGrams: inspected.blade?.weightGrams,
      missing: !inspected.blade,
    });
  }

  if (model?.includesRatchet) {
    orderedParts.push({
      role: 'Ratchet',
      name: 'Tích hợp trong Blade',
      integratedNote: model.name,
    });
  } else {
    orderedParts.push({
      role: 'Ratchet',
      id: inspected.ratchet?.id,
      name: inspected.ratchet?.name ?? (build.ratchetName || 'Chưa xác định'),
      shortCode: catalogueById.get(inspected.ratchet?.id ?? '')?.shortCode ?? undefined,
      weightGrams: inspected.ratchet?.weightGrams,
      missing: !inspected.ratchet,
    });
  }

  if (fusion && !model?.includesRatchet) {
    orderedParts.push({
      role: 'Bit',
      name: `Tích hợp trong ${inspected.ratchet?.name ?? build.ratchetName}`,
      integratedNote: inspected.ratchet?.name ?? build.ratchetName,
    });
  } else {
    orderedParts.push({
      role: 'Bit',
      id: inspected.bit?.id,
      name: inspected.bit?.name ?? (build.bitName || 'Chưa xác định'),
      shortCode: inspected.bit?.shortCode,
      weightGrams: inspected.bit?.weightGrams,
      missing: !inspected.bit,
    });
  }

  const thumbnailCaption =
    inspected.configKind === 'CX Expand'
      ? 'Ảnh: Metal Blade'
      : inspected.configKind === 'CX'
        ? 'Ảnh: Main Blade'
        : undefined;

  return {
    ...inspected,
    orderedParts,
    thumbnailPartId: inspected.blade?.id,
    thumbnailCaption,
  };
}

export function enoughModules(groups: string[][], inventory: UserInventory) {
  const used = new Map<string, number>();
  for (const id of groups.flat()) used.set(id, (used.get(id) ?? 0) + 1);
  return [...used].every(([id, count]) => count <= (inventory.cxQuantities?.[id] ?? 0));
}
