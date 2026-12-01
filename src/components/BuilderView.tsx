import { useLanguage } from '../i18n/Language';
import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  Layers,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import {
  CATALOGUE,
  CX_ASSIST_BLADES,
  CX_LOCK_CHIPS,
  CX_OVER_BLADES,
  catalogueById,
  formatWeight,
  matchesPart,
  searchPart,
} from '../data/parts';
import { describeComboAssembly, validateDeck } from '../engine/assembly';
import {
  BeyCombo,
  BitPart,
  BladePart,
  Deck3on3,
  MetaSnapshot,
  RatchetPart,
  UserInventory,
} from '../types/beyblade';
import { ArchetypeDot, TierBadge } from './Badges';
import {
  ComboOrderedPartsList,
  ConfigKindTag,
  ExpandableComboDetails,
} from './ComboAssemblyBreakdown';
import { PartImage } from './PartImage';

interface BuilderViewProps {
  blades: BladePart[];
  ratchets: RatchetPart[];
  bits: BitPart[];
  combos: BeyCombo[];
  decks: Deck3on3[];
  inventory: UserInventory;
  metaSnapshot: MetaSnapshot;
  onAddCombo: (combo: BeyCombo) => void;
  onDeleteCombo: (id: string) => void;
  onAddDeck: (deck: Deck3on3) => void;
  onDeleteDeck: (id: string) => void;
}

type BuilderConfigMode = 'ALL' | 'BX_UX' | 'CX' | 'CX_EXPAND';

function getBladeConfigMode(blade: BladePart): Exclude<BuilderConfigMode, 'ALL'> {
  const kind = catalogueById.get(blade.id)?.kind;
  if (kind === 'metal') return 'CX_EXPAND';
  if (kind === 'main' || blade.line === 'CX') return 'CX';
  return 'BX_UX';
}

export const BuilderView: React.FC<BuilderViewProps> = ({
  blades,
  ratchets,
  bits,
  combos,
  decks,
  inventory,
  metaSnapshot,
  onAddCombo,
  onDeleteCombo,
  onAddDeck,
  onDeleteDeck,
}) => {
  const { t: tr } = useLanguage();
  const [configMode, setConfigMode] = useState<BuilderConfigMode>('ALL');
  const [selectedBladeId, setSelectedBladeId] = useState<string>(blades[0]?.id ?? '');
  const [selectedRatchetId, setSelectedRatchetId] = useState<string>(ratchets[0]?.id ?? '');
  const [selectedBitId, setSelectedBitId] = useState<string>(bits[0]?.id ?? '');
  const [selectedLockChipId, setSelectedLockChipId] = useState<string>(CX_LOCK_CHIPS[0].id);
  const [selectedAssistId, setSelectedAssistId] = useState<string>(CX_ASSIST_BLADES[0].id);
  const [overId, setOverId] = useState('');
  const [search, setSearch] = useState('');
  const [customNotes, setCustomNotes] = useState('');
  const [onlyOwned, setOnlyOwned] = useState(false);

  const [deckName, setDeckName] = useState('');
  const [slot1, setSlot1] = useState<string>(combos[0]?.id ?? '');
  const [slot2, setSlot2] = useState<string>(combos[1]?.id ?? '');
  const [slot3, setSlot3] = useState<string>(combos[2]?.id ?? '');

  const visibleBlades = useMemo(
    () =>
      blades.filter(
        (b) =>
          (!onlyOwned || inventory.ownedBladeIds.includes(b.id)) &&
          (configMode === 'ALL' || getBladeConfigMode(b) === configMode),
      ),
    [blades, inventory.ownedBladeIds, onlyOwned, configMode],
  );

  const blade = visibleBlades.find((b) => b.id === selectedBladeId);
  const model = catalogueById.get(blade?.id ?? '');
  const integrated = !!model?.includesRatchet;
  const metal = blade ? model?.kind === 'metal' : configMode === 'CX_EXPAND';

  const visibleRatchets = ratchets.filter(
    (r) =>
      (!onlyOwned || inventory.ownedRatchetIds.includes(r.id)) &&
      (!model?.restrictions?.ratchetType ||
        model.restrictions.ratchetType.includes(catalogueById.get(r.id)?.ratchetType ?? '')),
  );
  const visibleBits = useMemo(
    () => (onlyOwned ? bits.filter((b) => inventory.ownedBitIds.includes(b.id)) : bits),
    [bits, inventory.ownedBitIds, onlyOwned],
  );

  const chips = CX_LOCK_CHIPS.filter(
    (c) => !onlyOwned || (inventory.cxQuantities?.[c.id] ?? 0) > 0,
  );
  const assists = CX_ASSIST_BLADES.filter(
    (c) => !onlyOwned || (inventory.cxQuantities?.[c.id] ?? 0) > 0,
  );
  const overs = CX_OVER_BLADES.filter(
    (p) => !onlyOwned || (inventory.cxQuantities?.[p.id] ?? 0) > 0,
  );

  const ratchet = visibleRatchets.find((r) => r.id === selectedRatchetId);
  const fusion = !integrated && catalogueById.get(ratchet?.id ?? '')?.kind === 'fusion';
  const over = metal ? overs.find((p) => p.id === overId) : undefined;
  const bit = visibleBits.find((b) => b.id === selectedBitId);
  const lockChip = chips.find((c) => c.id === selectedLockChipId);
  const assistBlade = assists.find((a) => a.id === selectedAssistId);

  const isCx = blade
    ? blade.line === 'CX' || model?.kind === 'main' || model?.kind === 'metal'
    : configMode === 'CX' || configMode === 'CX_EXPAND';

  const applyBladeCompatibility = (nextBlade: BladePart | undefined) => {
    if (!nextBlade) return;
    const nextModel = catalogueById.get(nextBlade.id);
    if (nextModel?.kind !== 'metal') {
      setOverId('');
    }
    if (nextModel?.restrictions?.ratchetType && selectedRatchetId) {
      const currentRatchetType = catalogueById.get(selectedRatchetId)?.ratchetType ?? '';
      if (!nextModel.restrictions.ratchetType.includes(currentRatchetType)) {
        setSelectedRatchetId('');
      }
    }
  };

  const handleSelectBlade = (nextBladeId: string) => {
    const nextBlade = blades.find((b) => b.id === nextBladeId);
    setSelectedBladeId(nextBladeId);
    applyBladeCompatibility(nextBlade);
    if (nextBlade && configMode !== 'ALL' && getBladeConfigMode(nextBlade) !== configMode) {
      setConfigMode(getBladeConfigMode(nextBlade));
    }
  };

  const handleConfigModeChange = (nextMode: BuilderConfigMode) => {
    setConfigMode(nextMode);
    const matching = blades.filter(
      (b) =>
        (!onlyOwned || inventory.ownedBladeIds.includes(b.id)) &&
        (nextMode === 'ALL' || getBladeConfigMode(b) === nextMode),
    );
    const currentStillValid = matching.some((b) => b.id === selectedBladeId);
    if (!currentStillValid) {
      const nextBlade = matching[0];
      setSelectedBladeId(nextBlade?.id ?? '');
      applyBladeCompatibility(nextBlade);
    } else {
      const current = blades.find((b) => b.id === selectedBladeId);
      applyBladeCompatibility(current);
    }
  };

  const selection = {
    line: blade?.line,
    bladeId: blade?.id,
    bladeName: blade?.name ?? '',
    ratchetId: integrated ? '' : ratchet?.id ?? '',
    ratchetName: integrated ? '' : ratchet?.name ?? '',
    bitId: fusion ? '' : bit?.id ?? '',
    bitName: fusion ? '' : bit?.name ?? '',
    cxLockChip: isCx ? lockChip?.name : undefined,
    cxAssistBlade: isCx ? assistBlade?.name : undefined,
    cxOverBlade: metal ? over?.name : undefined,
  };

  const previewName = [
    selection.cxLockChip,
    selection.bladeName || tr("Chưa chọn Blade"),
    metal ? (over?.shortCode ?? '?') : undefined,
    isCx ? assistBlade?.shortCode : undefined,
    selection.ratchetName,
    selection.bitName,
  ]
    .filter(Boolean)
    .join(' ');

  const describedAssembly = describeComboAssembly(
    {
      ...selection,
      line: blade?.line ?? (configMode === 'CX' || configMode === 'CX_EXPAND' ? 'CX' : 'BX'),
      bladeName: blade?.name ?? '',
    },
    { blades, ratchets, bits },
    inventory,
  );
  const totalWeight = blade && !describedAssembly.incompatible ? describedAssembly.weight : undefined;

  const slotErrors = {
    blade: !blade
      ? onlyOwned && visibleBlades.length === 0
        ? tr("Chưa có Blade thuộc cấu hình này trong Kho.")
        : tr("Vui lòng chọn Blade.")
      : undefined,
    ratchet:
      blade && !integrated && !ratchet
        ? model?.restrictions?.ratchetType
          ? tr("Blade này chỉ dùng Ratchet Simple (O) — vui lòng chọn lại.")
          : onlyOwned && visibleRatchets.length === 0
            ? tr("Chưa có Ratchet phù hợp trong Kho.")
            : tr("Vui lòng chọn Ratchet.")
        : undefined,
    bit:
      blade && !fusion && !bit
        ? onlyOwned && visibleBits.length === 0
          ? tr("Chưa có Bit phù hợp trong Kho.")
          : tr("Vui lòng chọn Bit.")
        : undefined,
    lockChip:
      isCx && !lockChip
        ? onlyOwned && chips.length === 0
          ? tr("Chưa có Lock Chip trong Kho.")
          : tr("Thiếu Lock Chip bắt buộc cho cấu hình CX.")
        : undefined,
    overBlade:
      metal && !over
        ? onlyOwned && overs.length === 0
          ? tr("Chưa có Over Blade trong Kho (CX Expand).")
          : tr("Chưa xác định Over Blade — hãy chọn part tương thích.")
        : undefined,
    assistBlade:
      isCx && !assistBlade
        ? onlyOwned && assists.length === 0
          ? tr("Chưa có Assist Blade trong Kho.")
          : tr("Thiếu Assist Blade bắt buộc cho cấu hình CX.")
        : undefined,
  };

  const complete = !!(
    blade &&
    !describedAssembly.incompatible &&
    !slotErrors.blade &&
    !slotErrors.ratchet &&
    !slotErrors.bit &&
    !slotErrors.lockChip &&
    !slotErrors.overBlade &&
    !slotErrors.assistBlade
  );

  const matchedMeta = useMemo(() => {
    return metaSnapshot.combos.find(
      (m) =>
        (!isCx ||
          (!!lockChip &&
            matchesPart(lockChip, m.cxLockChip ?? '') &&
            !!assistBlade &&
            matchesPart(assistBlade, m.cxAssistBlade ?? '') &&
            (over ? matchesPart(over, m.cxOverBlade ?? '') : !m.cxOverBlade))) &&
        !!blade &&
        matchesPart(blade, m.bladeName) &&
        (integrated ? !m.ratchetName : !!ratchet && matchesPart(ratchet, m.ratchetName)) &&
        (fusion ? !m.bitName : !!bit && matchesPart(bit, m.bitName)),
    );
  }, [metaSnapshot.combos, blade, ratchet, bit, integrated, fusion, isCx, lockChip, assistBlade, over]);

  const synergyHint = useMemo(() => {
    if (integrated || fusion || !blade || !ratchet || !bit) return '';
    if (blade.spin === 'Left' && bit.name === 'Elevate') {
      return tr("Left-spin kết hợp Elevate tạo khả năng cướp vòng quay (LAD) rất tốt ở cuối trận.");
    }
    if (blade.archetype === 'Stamina' && (bit.name === 'Hexa' || bit.name === 'Free Ball')) {
      return tr("Phối hợp chuẩn Meta Stamina/Defense: trụ tâm chắc và giữ thế cân bằng tốt.");
    }
    if (blade.archetype === 'Attack' && (bit.name === 'Low Rush' || bit.name === 'Rush')) {
      return tr("Phối hợp chuẩn Meta Attack: tốc độ Xtreme Dash cao nhưng vẫn giữ thể lực.");
    }
    if ((ratchet.heightMm ?? Infinity) <= 6 && bit.burstResistance === 'High') {
      return tr("Trọng tâm thấp (≤6 mm) và khả năng chống Burst cao, an toàn khi va chạm.");
    }
    if (ratchet.burstResistance === 'Low' && blade.archetype === 'Attack') {
      return tr("Lưu ý: Ratchet này dễ bị móc Burst khi đánh Attack va chạm mạnh.");
    }
    return tr("Cấu hình cân bằng — hãy lưu lại và test thực tế để kiểm chứng tỉ lệ thắng.");
  }, [tr, blade, ratchet, bit, integrated, fusion]);

  const handleSaveBuiltCombo = () => {
    if (!complete || !blade) return;
    const newCombo: BeyCombo = {
      id: `combo-${Date.now()}`,
      name: previewName,
      line: blade.line,
      bladeId: blade.id,
      bladeName: blade.name,
      cxLockChip: selection.cxLockChip,
      cxAssistBlade: selection.cxAssistBlade,
      cxOverBlade: selection.cxOverBlade,
      ratchetId: selection.ratchetId,
      ratchetName: selection.ratchetName,
      bitId: selection.bitId,
      bitName: selection.bitName,
      archetype: blade.archetype,
      spin: blade.spin,
      totalWeightGrams: totalWeight,
      source: matchedMeta ? 'meta' : 'personal',
      metaTier: matchedMeta?.tier,
      notes: customNotes.trim() || undefined,
      createdAt: new Date().toISOString(),
    };
    onAddCombo(newCombo);
    setCustomNotes('');
  };

  const handleLoadSavedCombo = (c: BeyCombo) => {
    setOnlyOwned(false);
    const matchedBlade =
      blades.find((b) => b.id === c.bladeId) ??
      blades.find((b) => matchesPart(b, c.bladeName));
    setSelectedBladeId(matchedBlade?.id ?? '');
    setConfigMode(matchedBlade ? getBladeConfigMode(matchedBlade) : 'ALL');

    const loadedModel = catalogueById.get(matchedBlade?.id ?? '');
    const loadedIntegrated = !!loadedModel?.includesRatchet;
    const loadedIsCx =
      matchedBlade?.line === 'CX' ||
      loadedModel?.kind === 'main' ||
      loadedModel?.kind === 'metal' ||
      c.line === 'CX';

    const matchedRatchet =
      c.ratchetId || c.ratchetName
        ? ratchets.find((r) => r.id === c.ratchetId) ??
          ratchets.find((r) => matchesPart(r, c.ratchetName))
        : undefined;
    if (!loadedIntegrated) {
      setSelectedRatchetId(matchedRatchet?.id ?? '');
    }

    const loadedFusion = !loadedIntegrated && catalogueById.get(matchedRatchet?.id ?? '')?.kind === 'fusion';
    const matchedBit =
      c.bitId || c.bitName
        ? bits.find((b) => b.id === c.bitId) ??
          bits.find((b) => matchesPart(b, c.bitName))
        : undefined;
    if (!loadedFusion) {
      setSelectedBitId(matchedBit?.id ?? '');
    }

    if (loadedIsCx) {
      const matchedChip = c.cxLockChip
        ? CX_LOCK_CHIPS.find((ch) => matchesPart(ch, c.cxLockChip!))
        : undefined;
      setSelectedLockChipId(matchedChip?.id ?? '');

      const matchedAssist = c.cxAssistBlade
        ? CX_ASSIST_BLADES.find((a) => matchesPart(a, c.cxAssistBlade!))
        : undefined;
      setSelectedAssistId(matchedAssist?.id ?? '');
    }

    const matchedOver = c.cxOverBlade
      ? CX_OVER_BLADES.find((o) => matchesPart(o, c.cxOverBlade!))
      : undefined;
    setOverId(matchedOver?.id ?? '');

    setCustomNotes(c.notes ?? '');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const deckValidation = useMemo(() => validateDeck(
    [slot1, slot2, slot3].map((id) => combos.find((combo) => combo.id === id)),
    { blades, ratchets, bits },
    inventory,
  ), [combos, slot1, slot2, slot3, blades, ratchets, bits, inventory]);

  const handleSaveDeck = () => {
    if (!deckValidation.valid) return;
    const deck: Deck3on3 = {
      id: `deck-${Date.now()}`,
      name: deckName.trim() || `Deck 3on3 #${decks.length + 1}`,
      comboIds: [slot1, slot2, slot3],
      createdAt: new Date().toISOString(),
    };
    onAddDeck(deck);
    setDeckName('');
  };

  const selectClass =
    'w-full rounded-lg border border-slate-200 dark:border-[#2A2721] bg-white dark:bg-[#0E0E0E] px-3 py-2 text-sm text-slate-900 dark:text-slate-100';

  const activeVisualParts: { id: string; name: string; role: string }[] = [
    ...(isCx && lockChip ? [{ id: lockChip.id, name: lockChip.name, role: 'Lock Chip' }] : []),
    ...(blade ? [{ id: blade.id, name: blade.name, role: metal ? 'Metal' : isCx ? 'Main' : 'Blade' }] : []),
    ...(metal && over ? [{ id: over.id, name: over.name, role: 'Over' }] : []),
    ...(isCx && assistBlade ? [{ id: assistBlade.id, name: assistBlade.name, role: 'Assist' }] : []),
    ...(!integrated && ratchet ? [{ id: ratchet.id, name: ratchet.name, role: 'Ratchet' }] : []),
    ...(!fusion && bit ? [{ id: bit.id, name: bit.name, role: 'Bit' }] : []),
  ];

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl text-[#1D1B17] dark:text-[#ECE8DE]">
            {tr("Lắp combo & Deck 3on3")}
          </h1>
          <p className="font-editorial italic text-sm text-[#5D5A53] dark:text-[#9F998C]">
            {tr("Cấu hình BX / UX / CX / CX Expand, xem trước từng lớp linh kiện và kiểm tra luật 3on3")}
          </p>
        </div>

        <label className="inline-flex items-center gap-2 text-xs font-medium text-[#1D1B17] dark:text-[#ECE8DE] panel !p-2.5 cursor-pointer">
          <input
            type="checkbox"
            checked={onlyOwned}
            onChange={(e) => setOnlyOwned(e.target.checked)}
            className="accent-[#D6B25E]"
          />
          {tr("Chỉ hiện linh kiện đang sở hữu")}
        </label>
      </div>

      {onlyOwned && !complete && (
        <div className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-4 py-2.5 text-xs font-medium text-amber-800 dark:text-amber-300">
          {tr("Kho hiện chưa đủ linh kiện cho cấu hình này. Hãy tắt bộ lọc hoặc bổ sung trong Kho.")}
        </div>
      )}

      {/* Builder Slots + Sticky Preview */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left: Search & Image-Centered Part Slots */}
        <div className="lg:col-span-7 panel p-4 sm:p-5 space-y-4">
          {/* Configuration Mode Selector (BX/UX vs CX vs CX Expand) */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              role="group"
              aria-label={tr("Chọn cấu hình dòng Bey")}
              className="inline-flex flex-wrap gap-1 rounded-lg border border-slate-200 dark:border-[#2A2721] bg-slate-100 dark:bg-[#0C0C0C] p-1"
            >
              {(
                [
                  { id: 'ALL', label: tr("Tất cả") },
                  { id: 'BX_UX', label: tr("BX / UX (3 món)") },
                  { id: 'CX', label: tr("CX (5 món)") },
                  { id: 'CX_EXPAND', label: tr("CX Expand (6 món)") },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => handleConfigModeChange(m.id)}
                  className={`px-2.5 py-1 rounded text-xs font-semibold cursor-pointer transition ${
                    configMode === m.id
                      ? 'bg-[#D6B25E] text-[#0C0C0C]'
                      : 'text-[#5D5A53] dark:text-[#9F998C] hover:text-[#1D1B17] dark:hover:text-[#F0D68C]'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400">
              <span>{tr("Đang lắp:")}</span>
              <ConfigKindTag kind={describedAssembly.configKind} />
            </div>
          </div>

          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              aria-label={tr("Tìm linh kiện theo tên hoặc bí danh")}
              className="w-full rounded-lg border border-slate-200 dark:border-[#2A2721] bg-white dark:bg-[#0E0E0E] pl-9 pr-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
              placeholder={tr("Tìm linh kiện theo tên, ký hiệu hoặc bí danh (VD: Blast, Rage, H, Break, 9-60)...")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>

          {search.trim() && (
            <div className="controls">
              {CATALOGUE.filter((p) => searchPart(p, search))
                .filter((p) =>
                  (
                    ['blade', 'main', 'metal'].includes(p.kind)
                      ? blades.filter((b) => !onlyOwned || inventory.ownedBladeIds.includes(b.id))
                      : p.kind === 'over'
                        ? metal
                          ? overs
                          : []
                        : p.kind === 'chip'
                          ? isCx
                            ? chips
                            : []
                          : p.kind === 'assist'
                            ? isCx
                              ? assists
                              : []
                            : p.kind === 'bit'
                              ? fusion
                                ? []
                                : visibleBits
                              : integrated
                                ? []
                                : visibleRatchets
                  ).some((v) => v.id === p.id),
                )
                .slice(0, 24)
                .map((p) => (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => {
                      if (['blade', 'main', 'metal'].includes(p.kind)) {
                        handleSelectBlade(p.id);
                      } else if (p.kind === 'bit') {
                        setSelectedBitId(p.id);
                      } else if (p.kind === 'chip') {
                        setSelectedLockChipId(p.id);
                      } else if (p.kind === 'assist') {
                        setSelectedAssistId(p.id);
                      } else if (p.kind === 'over') {
                        setOverId(p.id);
                      } else {
                        setSelectedRatchetId(p.id);
                      }
                      setSearch('');
                    }}
                    className="!text-xs !py-1.5 !min-h-[32px]"
                  >
                    {p.name} · {p.kind}
                  </button>
                ))}
            </div>
          )}

          {/* Primary 3 Slots: Blade / Ratchet / Bit */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {/* Blade Slot */}
            <div
              className={`panel-inset p-3 flex flex-col justify-between gap-2.5 ${
                slotErrors.blade ? '!border-rose-500/70' : ''
              }`}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  {metal ? 'Metal Blade' : isCx ? 'Main Blade' : 'Blade'} ({visibleBlades.length})
                </span>
                {blade && (
                  <span className="tabular-nums text-slate-500 dark:text-slate-400">
                    {tr(formatWeight(blade.weightGrams))}
                  </span>
                )}
              </div>

              <div className="flex items-center sm:flex-col sm:text-center gap-3 py-1">
                {blade && <PartImage id={blade.id} name={blade.name} size="lg" />}
                <div className="min-w-0">
                  <div className="text-sm font-bold text-slate-900 dark:text-white line-clamp-2">
                    {blade?.name ?? tr("Chưa chọn")}
                  </div>
                  {blade && (
                    <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {describedAssembly.configKind} · {blade.archetype}
                    </div>
                  )}
                </div>
              </div>

              <label className="block space-y-1">
                <span className="sr-only">{tr("Đổi Blade")}</span>
                <select
                  aria-label={tr("Đổi Blade")}
                  value={blade?.id ?? ''}
                  onChange={(e) => handleSelectBlade(e.target.value)}
                  className={selectClass}
                >
                  {!blade && <option value="">{tr("-- Chọn Blade --")}</option>}
                  {visibleBlades.map((b) => (
                    <option key={b.id} value={b.id}>
                      [{catalogueById.get(b.id)?.kind === 'metal' ? 'CX Expand' : b.line}] {b.name} ({tr(formatWeight(b.weightGrams))})
                    </option>
                  ))}
                </select>
                {slotErrors.blade && (
                  <p role="alert" className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                    {slotErrors.blade}
                  </p>
                )}
              </label>
            </div>

            {/* Ratchet Slot */}
            <div
              className={`panel-inset p-3 flex flex-col justify-between gap-2.5 ${
                slotErrors.ratchet ? '!border-rose-500/70' : ''
              }`}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  Ratchet ({visibleRatchets.length})
                </span>
                {!integrated && ratchet && (
                  <span className="tabular-nums text-slate-500 dark:text-slate-400">
                    {tr(formatWeight(ratchet.weightGrams))}
                  </span>
                )}
              </div>

              <div className="flex items-center sm:flex-col sm:text-center gap-3 py-1">
                {integrated ? (
                  <>
                    <span className="inline-flex h-24 w-24 shrink-0 items-center justify-center rounded-xl border border-dashed border-slate-300 dark:border-[#3A3428] text-[11px] text-slate-500 dark:text-slate-400 text-center p-2">
                      {tr("Liền Blade")}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-500 dark:text-slate-400">
                        {tr("Tích hợp liền Blade")}
                      </div>
                    </div>
                  </>
                ) : ratchet ? (
                  <>
                    <PartImage id={ratchet.id} name={ratchet.name} size="lg" />
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 dark:text-white line-clamp-2">
                        {ratchet.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
                        {ratchet.burstResistance
                          ? `Burst: ${ratchet.burstResistance}`
                          : ratchet.heightMm !== undefined
                            ? tr("Cao {0} mm · {1} cạnh", ratchet.heightMm, ratchet.sides ?? '—')
                            : 'Ratchet'}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="text-sm font-semibold text-amber-700 dark:text-amber-300 py-4">
                    {tr("Chưa xác định")}
                  </div>
                )}
              </div>

              <label className="block space-y-1">
                <span className="sr-only">{tr("Đổi Ratchet")}</span>
                <select
                  aria-label={tr("Đổi Ratchet")}
                  disabled={integrated}
                  value={integrated ? '' : ratchet?.id ?? ''}
                  onChange={(e) => setSelectedRatchetId(e.target.value)}
                  className={selectClass}
                >
                  {integrated && <option value="">{tr("Liền Blade")}</option>}
                  {!integrated && !ratchet && <option value="">{tr("-- Chọn Ratchet --")}</option>}
                  {!integrated &&
                    visibleRatchets.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.name} ({tr(formatWeight(r.weightGrams))})
                      </option>
                    ))}
                </select>
                {slotErrors.ratchet && (
                  <p role="alert" className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                    {slotErrors.ratchet}
                  </p>
                )}
              </label>
            </div>

            {/* Bit Slot */}
            <div
              className={`panel-inset p-3 flex flex-col justify-between gap-2.5 ${
                slotErrors.bit ? '!border-rose-500/70' : ''
              }`}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  Bit ({visibleBits.length})
                </span>
                {!fusion && bit && (
                  <span className="tabular-nums text-slate-500 dark:text-slate-400">
                    {tr(formatWeight(bit.weightGrams))}
                  </span>
                )}
              </div>

              <div className="flex items-center sm:flex-col sm:text-center gap-3 py-1">
                {fusion ? (
                  <>
                    <span className="inline-flex h-24 w-24 shrink-0 items-center justify-center rounded-xl border border-dashed border-slate-300 dark:border-[#3A3428] text-[11px] text-slate-500 dark:text-slate-400 text-center p-2">
                      {tr("Liền Ratchet")}
                    </span>
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-slate-500 dark:text-slate-400">
                        {tr("Tích hợp liền Ratchet")}
                      </div>
                    </div>
                  </>
                ) : bit ? (
                  <>
                    <PartImage id={bit.id} name={bit.name} size="lg" />
                    <div className="min-w-0">
                      <div className="text-sm font-bold text-slate-900 dark:text-white line-clamp-2">
                        {bit.name}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {bit.shortCode} · {bit.archetype}
                      </div>
                    </div>
                  </>
                ) : (
                  <div className="text-sm font-semibold text-amber-700 dark:text-amber-300 py-4">
                    {tr("Chưa xác định")}
                  </div>
                )}
              </div>

              <label className="block space-y-1">
                <span className="sr-only">{tr("Đổi Bit")}</span>
                <select
                  aria-label={tr("Đổi Bit")}
                  disabled={fusion}
                  value={fusion ? '' : bit?.id ?? ''}
                  onChange={(e) => setSelectedBitId(e.target.value)}
                  className={selectClass}
                >
                  {fusion && <option value="">{tr("Liền Ratchet")}</option>}
                  {!fusion && !bit && <option value="">{tr("-- Chọn Bit --")}</option>}
                  {!fusion &&
                    visibleBits.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.shortCode}) · {b.archetype}
                      </option>
                    ))}
                </select>
                {slotErrors.bit && (
                  <p role="alert" className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                    {slotErrors.bit}
                  </p>
                )}
              </label>
            </div>
          </div>

          {/* CX Expand Over Blade Slot (Metal Blade) */}
          {metal && (
            <div
              className={`panel-inset p-3.5 space-y-2 ${
                slotErrors.overBlade ? '!border-rose-500/70' : ''
              }`}
            >
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  Over Blade ({overs.length}{tr(") · Bắt buộc cho CX Expand")}
                </span>
                {over && (
                  <span className="tabular-nums text-slate-500 dark:text-slate-400">
                    +{tr(formatWeight(over.weightGrams))}
                  </span>
                )}
              </div>
              <div className="flex items-center gap-3">
                {over ? (
                  <PartImage id={over.id} name={over.name} size="md" />
                ) : (
                  <span className="inline-flex h-16 w-16 shrink-0 items-center justify-center rounded-lg border border-dashed border-amber-500/60 bg-amber-500/10 text-[10px] font-medium text-amber-700 dark:text-amber-300 text-center p-1">
                    {tr("Chưa xác định")}
                  </span>
                )}
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div
                    className={`text-sm font-bold ${
                      over
                        ? 'text-slate-900 dark:text-white'
                        : 'text-amber-700 dark:text-amber-300'
                    }`}
                  >
                    {over ? `${over.name} (${over.shortCode})` : tr("Chưa xác định")}
                  </div>
                  <select
                    aria-label={tr("Đổi Over Blade")}
                    className={selectClass}
                    value={over?.id ?? ''}
                    onChange={(e) => setOverId(e.target.value)}
                  >
                    <option value="">{tr("Chưa xác định — Chọn Over Blade")}</option>
                    {overs.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.shortCode}) · {tr(formatWeight(p.weightGrams))}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              {slotErrors.overBlade && (
                <p role="alert" className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                  {slotErrors.overBlade}
                </p>
              )}
            </div>
          )}

          {/* CX Modular Slots (Lock Chip & Assist Blade) */}
          {isCx && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div
                className={`panel-inset p-3.5 space-y-2 ${
                  slotErrors.lockChip ? '!border-rose-500/70' : ''
                }`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">
                    CX Lock Chip ({chips.length})
                  </span>
                  {lockChip && (
                    <span className="tabular-nums text-slate-500 dark:text-slate-400">
                      +{tr(formatWeight(lockChip.weightGrams))}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  {lockChip && <PartImage id={lockChip.id} name={lockChip.name} size="md" />}
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {lockChip?.name ?? tr("Chưa xác định")}
                    </div>
                    <select
                      aria-label={tr("Đổi CX Lock Chip")}
                      value={lockChip?.id ?? ''}
                      onChange={(e) => setSelectedLockChipId(e.target.value)}
                      className={selectClass}
                    >
                      {!lockChip && <option value="">{tr("Chưa xác định — Chọn Lock Chip")}</option>}
                      {chips.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.name} (+{tr(formatWeight(c.weightGrams))})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                {slotErrors.lockChip && (
                  <p role="alert" className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                    {slotErrors.lockChip}
                  </p>
                )}
              </div>

              <div
                className={`panel-inset p-3.5 space-y-2 ${
                  slotErrors.assistBlade ? '!border-rose-500/70' : ''
                }`}
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-600 dark:text-slate-300">
                    CX Assist Blade ({assists.length})
                  </span>
                  {assistBlade && (
                    <span className="tabular-nums text-slate-500 dark:text-slate-400">
                      +{tr(formatWeight(assistBlade.weightGrams))}
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3">
                  {assistBlade && (
                    <PartImage id={assistBlade.id} name={assistBlade.name} size="md" />
                  )}
                  <div className="min-w-0 flex-1 space-y-1.5">
                    <div className="text-sm font-bold text-slate-900 dark:text-white truncate">
                      {assistBlade ? `${assistBlade.name} (${assistBlade.shortCode})` : tr("Chưa xác định")}
                    </div>
                    <select
                      aria-label={tr("Đổi CX Assist Blade")}
                      value={assistBlade?.id ?? ''}
                      onChange={(e) => setSelectedAssistId(e.target.value)}
                      className={selectClass}
                    >
                      {!assistBlade && <option value="">{tr("Chưa xác định — Chọn Assist Blade")}</option>}
                      {assists.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.name} ({a.shortCode}) · +{tr(formatWeight(a.weightGrams))} · {a.archetype}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                {slotErrors.assistBlade && (
                  <p role="alert" className="text-[11px] font-medium text-rose-600 dark:text-rose-400">
                    {slotErrors.assistBlade}
                  </p>
                )}
              </div>
            </div>
          )}

          {/* Notes + Mobile Save */}
          <div className="flex flex-wrap gap-2.5 pt-1">
            <input
              type="text"
              value={customNotes}
              onChange={(e) => setCustomNotes(e.target.value)}
              placeholder={tr("Ghi chú riêng cho combo...")}
              className="flex-1 min-w-[200px] rounded-lg border border-slate-200 dark:border-[#2A2721] bg-white dark:bg-[#0E0E0E] px-3 py-2 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400"
            />
            <button
              type="button"
              disabled={!complete}
              onClick={handleSaveBuiltCombo}
              className="btn-primary w-full sm:w-auto"
            >
              <Plus className="w-4 h-4" />
              {tr("Lưu Combo")}
            </button>
          </div>
        </div>

        {/* Right: Sticky Visual Combo Preview */}
        <aside className="lg:col-span-5 lg:sticky lg:top-20 panel-gold lookbook-rings p-5 space-y-4">
          {!blade ? (
            <div className="py-8 text-center text-xs text-slate-500 dark:text-slate-400">
              {tr("Chọn Blade hoặc tắt bộ lọc \"Chỉ hiện linh kiện đang sở hữu\" để xem cấu hình hoàn chỉnh.")}
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  {tr("Cấu hình hoàn chỉnh")}
                </span>
                <div className="flex items-center gap-1.5">
                  <ConfigKindTag kind={describedAssembly.configKind} />
                  <TierBadge tier={matchedMeta?.tier ?? blade.tier} />
                </div>
              </div>

              {/* Assembly Strip */}
              <div className="panel-inset p-3 flex flex-wrap items-center justify-center gap-2">
                {activeVisualParts.map((part) => (
                  <div key={`${part.role}-${part.id}`} className="flex flex-col items-center gap-1">
                    <PartImage id={part.id} name={part.name} size="sm" />
                    <span className="text-[10px] font-medium text-slate-500 dark:text-slate-400">
                      {part.role}
                    </span>
                  </div>
                ))}
                {metal && !over && (
                  <div className="flex flex-col items-center gap-1">
                    <span className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-dashed border-amber-500/70 bg-amber-500/10 text-[9px] font-semibold text-amber-700 dark:text-amber-300 text-center p-1">
                      ?
                    </span>
                    <span className="text-[10px] font-medium text-amber-700 dark:text-amber-300">
                      Over Blade
                    </span>
                  </div>
                )}
              </div>

              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="text-lg font-bold text-slate-900 dark:text-white leading-snug">
                    {previewName}
                  </h2>
                  <div className="flex items-center gap-2.5 mt-1 text-xs text-slate-500 dark:text-slate-400">
                    <ArchetypeDot archetype={blade.archetype} />
                    <span>·</span>
                    <span>{blade.spin === 'Left' ? tr("Quay Trái") : tr("Quay Phải")}</span>
                  </div>
                </div>
                <div className="text-right shrink-0 tabular-nums">
                  <div className="font-score text-2xl sm:text-3xl text-[#8A6A22] dark:text-[#D6B25E]">
                    {totalWeight !== undefined
                      ? `${totalWeight}g`
                      : complete && describedAssembly.missingWeightParts.length > 0
                        ? tr("Chưa đầy đủ")
                        : '—'}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    {complete && describedAssembly.missingWeightParts.length > 0
                      ? tr("~{0}g+ (thiếu {1})", describedAssembly.knownWeightGrams ?? 0, describedAssembly.missingWeightParts.join(', '))
                      : tr("Tổng trọng lượng")}
                  </div>
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
                  {tr("Chi tiết cấu hình (")}{describedAssembly.configKind})
                </div>
                <ComboOrderedPartsList parts={describedAssembly.orderedParts} showWeights />
              </div>

              <div className="divide-y divide-slate-200 dark:divide-[#2A2721] border-t border-b border-slate-200 dark:border-[#2A2721] text-xs">
                <div className="py-2 flex justify-between">
                  <span className="text-slate-500 dark:text-slate-400">{tr("Chiều cao Ratchet")}</span>
                  <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                    {integrated
                      ? tr("Liền Blade")
                      : ratchet?.heightMm !== undefined
                        ? `${ratchet.heightMm} mm`
                        : tr("Chưa rõ")}
                  </span>
                </div>
                {(ratchet?.burstResistance || bit?.burstResistance || integrated || fusion) && (
                  <div className="py-2 flex justify-between">
                    <span className="text-slate-500 dark:text-slate-400">{tr("Chống Burst")}</span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {[
                        integrated
                          ? tr("Ratchet Liền Blade")
                          : ratchet?.burstResistance
                            ? `Ratchet ${ratchet.burstResistance}`
                            : null,
                        fusion
                          ? tr("Bit Liền Ratchet")
                          : bit?.burstResistance
                            ? `Bit ${bit.burstResistance}`
                            : null,
                      ]
                        .filter(Boolean)
                        .join(' · ')}
                    </span>
                  </div>
                )}
                {bit?.xDashSpeed !== undefined && !fusion && (
                  <div className="py-2 flex justify-between tabular-nums">
                    <span className="text-slate-500 dark:text-slate-400">{tr("Tốc độ X-Dash")}</span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {bit.xDashSpeed}/10
                    </span>
                  </div>
                )}
                {bit?.staminaRating !== undefined && !fusion && (
                  <div className="py-2 flex justify-between tabular-nums">
                    <span className="text-slate-500 dark:text-slate-400">{tr("Độ bền Stamina")}</span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {bit.staminaRating}/10
                    </span>
                  </div>
                )}
              </div>

              {synergyHint && (
                <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                  {synergyHint}
                </p>
              )}

              {matchedMeta && (
                <div className="text-xs bg-emerald-500/15 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 rounded-lg px-3 py-2 font-medium">
                  {tr("Khớp Meta Tier")}{' '}{matchedMeta.tier} ({matchedMeta.metaSharePercent}{tr("% tỉ lệ dùng).")}
                </div>
              )}
            </>
          )}
        </aside>
      </div>

      {/* Saved Combos & Deck 3on3 */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="panel p-5 space-y-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            {tr("Combo đã lưu (")}{combos.length})
          </h2>
          <div className="divide-y divide-slate-200 dark:divide-[#2A2721] max-h-96 overflow-y-auto">
            {combos.map((c) => {
              const info = describeComboAssembly(c, { blades, ratchets, bits }, inventory);
              return (
                <div key={c.id} className="py-3 space-y-2">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div className="flex flex-col items-center gap-0.5 shrink-0">
                        <PartImage id={info.thumbnailPartId ?? c.bladeId} name={c.bladeName} size="sm" />
                        {info.thumbnailCaption && (
                          <span className="text-[9px] text-slate-400 leading-tight text-center max-w-[54px]">
                            {tr(info.thumbnailCaption)}
                          </span>
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                            {c.name}
                          </span>
                          <ConfigKindTag kind={info.configKind} />
                          <TierBadge tier={c.metaTier} />
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          <ArchetypeDot archetype={c.archetype} />
                          <span>·</span>
                          <span className="tabular-nums">
                            {c.totalWeightGrams !== undefined
                              ? `${c.totalWeightGrams}g`
                              : info.missingWeightParts.length > 0
                                ? tr("Chưa đầy đủ (~{0}g+)", info.knownWeightGrams ?? 0)
                                : tr("Chưa rõ số đo")}
                          </span>
                          {info.configKind === 'CX Expand' && !c.cxOverBlade && (
                            <span className="text-amber-700 dark:text-amber-300 font-medium">
                              {tr("· Over Blade: Chưa xác định")}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleLoadSavedCombo(c)}
                      className="px-2.5 py-1 rounded border border-[#D5CCB9] dark:border-[#2A2721] text-xs font-medium text-[#1D1B17] dark:text-[#ECE8DE] hover:border-[#F0D68C] inline-flex items-center gap-1 cursor-pointer"
                      title={tr("Mở cấu hình này trong Builder")}
                    >
                        <ArrowUpRight className="w-3.5 h-3.5" />
                        {tr("Mở")}
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteCombo(c.id)}
                        className="text-slate-400 hover:text-rose-500 p-1.5 cursor-pointer"
                        aria-label={tr("Xóa combo {0}", c.name)}
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                  <ExpandableComboDetails parts={info.orderedParts} showWeights />
                </div>
              );
            })}
          </div>
        </div>

        {/*HBA Deck 3on3 */}
        <div id="deck-3on3" className="panel p-5 space-y-4 scroll-mt-20">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-[#D6B25E]" />
            <div>
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                {tr("Deck 3on3 (0 trùng part)")}
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {tr("Kiểm tra tự động luật không trùng Blade, Ratchet hoặc Bit")}
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            <input
              type="text"
              value={deckName}
              onChange={(e) => setDeckName(e.target.value)}
              placeholder={tr("Tên Deck...")}
              className={selectClass}
            />
            {[
              { label: 'Slot 1', val: slot1, setter: setSlot1 },
              { label: 'Slot 2', val: slot2, setter: setSlot2 },
              { label: 'Slot 3', val: slot3, setter: setSlot3 },
            ].map((s) => (
              <div key={s.label} className="flex items-center gap-2">
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400 w-12 shrink-0">
                  {s.label}
                </span>
                <select
                  value={s.val}
                  onChange={(e) => s.setter(e.target.value)}
                  className={selectClass}
                >
                  {combos.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} ({c.archetype})
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          <div
            className={`flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs font-medium ${
              deckValidation.valid
                ? 'bg-emerald-500/15 border-emerald-500/30 text-emerald-700 dark:text-emerald-300'
                : 'bg-rose-500/15 border-rose-500/30 text-rose-700 dark:text-rose-300'
            }`}
          >
            <span className="flex items-center gap-1.5">
              {deckValidation.valid ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertTriangle className="w-4 h-4 shrink-0" />
              )}
              {tr(deckValidation.reason)}
            </span>
            <button
              type="button"
              disabled={!deckValidation.valid}
              onClick={handleSaveDeck}
              className="btn-primary !min-h-[32px] !py-1 !px-3 !text-xs shrink-0"
            >
              {tr("Lưu Deck")}
            </button>
          </div>

          <div className="divide-y divide-slate-200 dark:divide-[#2A2721] pt-1">
            {decks.map((d) => (
              <div key={d.id} className="py-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">
                    {d.name}
                  </span>
                  <button
                    type="button"
                    onClick={() => onDeleteDeck(d.id)}
                    className="text-slate-400 hover:text-rose-500 p-1 cursor-pointer"
                    aria-label={tr("Xóa deck {0}", d.name)}
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  {d.comboIds.map((cid, idx) => {
                    const c = combos.find((x) => x.id === cid);
                    const info = c
                      ? describeComboAssembly(c, { blades, ratchets, bits }, inventory)
                      : null;
                    return (
                      <div
                        key={`${cid}-${idx}`}
                        className="panel-inset p-2.5 flex flex-col items-center text-center gap-1.5"
                      >
                        <PartImage
                          id={info?.thumbnailPartId ?? c?.bladeId ?? ''}
                          name={c?.bladeName ?? `Slot ${idx + 1}`}
                          size="sm"
                        />
                        {info?.thumbnailCaption && (
                          <span className="text-[10px] text-slate-400">
                            {tr(info.thumbnailCaption)}
                          </span>
                        )}
                        <div className="flex flex-wrap items-center justify-center gap-1">
                          {info && <ConfigKindTag kind={info.configKind} />}
                          <span className="text-[11px] font-medium text-slate-800 dark:text-slate-200 line-clamp-2 leading-tight">
                            {c?.name ?? cid}
                          </span>
                        </div>
                        {info && <ExpandableComboDetails parts={info.orderedParts} />}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
