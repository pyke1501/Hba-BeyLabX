import { useLanguage } from './i18n/Language';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { CircleUserRound, Compass, Home, LogIn, Moon, PackageCheck, Sun, Swords, Wrench } from 'lucide-react';
import { BuilderView } from './components/BuilderView';
import { CloudDataPanel } from './components/CloudDataPanel';
import { ComparisonView } from './components/ComparisonView';
import { DashboardView } from './components/DashboardView';
import { FieldLogger } from './components/FieldLogger';
import { InventoryDataView } from './components/InventoryDataView';
import { MatchTrackerView } from './components/MatchTrackerView';
import { MetaView } from './components/MetaView';
import {
  AppPersistedState,
  createDefaultState,
  getAllParts,
  loadAppState,
  saveAppState,
} from './db/storage';
import { CLOUD_LOGIN, readCloudSession, type CloudSession } from './db/cloud';
import { useCloudBackup } from './db/useCloudBackup';
import { enoughModules, inspectAssembly, validateDeck } from './engine/assembly';
import {
  computeComboBenchmarks,
  computePartBenchmarks,
  recommendBest3on3Deck,
} from './engine/benchmark';
import {
  BeyCombo,
  BladePart,
  Deck3on3,
  MatchRecord,
  MetaComboEntry,
  MetaSnapshot,
  RecommendedDeck3on3,
} from './types/beyblade';

type NavTab = 'dashboard' | 'builder' | 'matches' | 'meta' | 'inventory';

export const App: React.FC = () => {
  const { t: tr } = useLanguage();
  const [session, setSession] = useState<CloudSession>({ status: 'checking' });
  useEffect(() => {
    let alive = true;
    let request = 0;
    const refresh = () => {
      const id = ++request;
      void readCloudSession().then((result) => {
        if (alive && request === id) setSession(result);
      });
    };
    refresh();
    window.addEventListener('online', refresh);
    window.addEventListener('offline', refresh);
    window.addEventListener('focus', refresh);
    return () => {
      alive = false;
      window.removeEventListener('online', refresh);
      window.removeEventListener('offline', refresh);
      window.removeEventListener('focus', refresh);
    };
  }, []);
  const signedOut = useCallback(() => setSession({ status: 'guest' }), []);
  if (session.status === 'checking') return (
    <div className="min-h-screen grid place-items-center text-sm">{tr('Đang tải dữ liệu BeyLab X...')}</div>
  );
  return <Workspace key={session.account?.id ?? 'guest'} session={session} onSignOut={signedOut} />;
};

function Workspace({ session, onSignOut }: { session: CloudSession; onSignOut: () => void }) {
  const { language, toggleLanguage, t: tr } = useLanguage();
  const accountId = session.account?.id;
  const [state, setState] = useState<AppPersistedState | null>(null);
  const [ownedOnly, setOwnedOnly] = useState(false);
  const [activeTab, setActiveTab] = useState<NavTab>(() =>
    new URLSearchParams(window.location.search).has('cloud') ? 'inventory' : 'dashboard',
  );
  const [openLoggerOnMatchTab, setOpenLoggerOnMatchTab] = useState(false);
  const [pendingScrollTarget, setPendingScrollTarget] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('beylab_theme_v2');
      return saved ? saved === 'dark' : true;
    } catch {
      return true;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (isDark) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('beylab_theme_v2', isDark ? 'dark' : 'light');
    } catch {
      // ignore
    }
  }, [isDark]);

  useEffect(() => {
    let mounted = true;
    void loadAppState(accountId).then((loaded) => {
      if (mounted) setState(loaded);
    });
    return () => {
      mounted = false;
    };
  }, [accountId]);

  useEffect(() => {
    if (state)
      void saveAppState(state, accountId).catch(() =>
        setToast("Chưa lưu được dữ liệu trên thiết bị. Hãy xuất bản sao lưu."),
      );
  }, [state, accountId]);

  useEffect(() => {
    if (!pendingScrollTarget) return;
    const timer = window.setTimeout(() => {
      const el = document.getElementById(pendingScrollTarget);
      if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
      setPendingScrollTarget(null);
    }, 60);
    return () => window.clearTimeout(timer);
  }, [activeTab, pendingScrollTarget]);

  const replaceState = useCallback((updater: (prev: AppPersistedState) => AppPersistedState) => {
    setState((prev) => (prev ? updater(prev) : prev));
  }, []);
  const updateState = (updater: (prev: AppPersistedState) => AppPersistedState) => {
    replaceState((prev) => {
      const next = updater(prev);
      return prev.cloudRevision === undefined || next === prev
        ? next : { ...next, cloudRevision: prev.cloudRevision, cloudDirty: true };
    });
  };
  const cloud = useCloudBackup(session, state, replaceState, onSignOut);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3000);
  };

  const parts = useMemo(
    () => (state ? getAllParts(state) : { blades: [], ratchets: [], bits: [] }),
    [state?.customBlades, state?.customRatchets, state?.customBits],
  );

  const benchmarks = useMemo(() => {
    if (!state) return [];
    return computeComboBenchmarks(state.combos, state.matches, state.metaSnapshot);
  }, [state?.combos, state?.matches, state?.metaSnapshot]);

  const partBenchmarks = useMemo(() => {
    if (!state) return [];
    return computePartBenchmarks(state.combos, state.matches);
  }, [state?.combos, state?.matches]);

  const recommendedDeck = useMemo(() => {
    if (!state) return null;
    const available = new Map(
      state.combos.map((c) => [c.id, inspectAssembly(c, parts, state.inventory)]),
    );
    const candidates = benchmarks.filter(
      (b) => {
        const assembly = available.get(b.comboId);
        return assembly?.valid && (!ownedOnly || assembly.available);
      },
    );
    return recommendBest3on3Deck(
      candidates,
      ownedOnly
        ? (triple) =>
            enoughModules(
              triple.map((b) => available.get(b.comboId)!.cxIds),
              state.inventory,
            )
        : undefined,
    );
  }, [benchmarks, state?.combos, state?.inventory, parts, ownedOnly]);

  if (!state) {
    return (
      <div className="min-h-screen flex items-center justify-center text-slate-500 dark:text-slate-400 text-sm">
        {tr("Đang tải dữ liệu BeyLab X...")}
      </div>
    );
  }

  const navigateTo = (tab: NavTab, options?: { openLogger?: boolean; scrollToId?: string }) => {
    setOpenLoggerOnMatchTab(Boolean(options?.openLogger));
    setPendingScrollTarget(options?.scrollToId ?? null);
    setActiveTab(tab);
  };

  const handleAddMatch = (match: MatchRecord) => {
    updateState((prev) => ({
      ...prev,
      matchDraft: undefined,
      matches: [match, ...prev.matches],
    }));
    showToast(tr("Đã lưu trận đấu ({0} – {1}).", match.myScore, match.opponentScore));
  };

  const handleDeleteMatch = (matchId: string) => {
    updateState((prev) => ({
      ...prev,
      matches: prev.matches.filter((m) => m.id !== matchId),
    }));
    showToast(tr("Đã xóa trận đấu."));
  };

  const handleSaveMetaCombo = (metaCombo: MetaComboEntry) => {
    const { blade, ratchet, bit, weight, valid } = inspectAssembly(metaCombo, parts, state.inventory);
    if (!valid) return;
    const newCombo: BeyCombo = {
      id: `combo-${Date.now()}`,
      name: metaCombo.name,
      line: metaCombo.line,
      bladeId: blade?.id ?? '',
      bladeName: blade?.name ?? metaCombo.bladeName,
      cxOverBlade: metaCombo.cxOverBlade,
      cxLockChip: metaCombo.cxLockChip,
      cxAssistBlade: metaCombo.cxAssistBlade,
      ratchetId: ratchet?.id ?? '',
      ratchetName: ratchet?.name ?? metaCombo.ratchetName,
      bitId: bit?.id ?? '',
      bitName: bit?.name ?? metaCombo.bitName,
      archetype: metaCombo.archetype,
      spin: metaCombo.spin,
      totalWeightGrams: weight,
      source: 'meta',
      metaTier: metaCombo.tier,
      notes: metaCombo.winCondition,
      createdAt: new Date().toISOString(),
    };

    updateState((prev) => ({
      ...prev,
      combos: [newCombo, ...prev.combos],
    }));
    showToast(tr("Đã lưu \"{0}\" vào danh sách combo.", metaCombo.name));
  };

  const handleUpdateMetaSnapshot = (snapshot: MetaSnapshot, feedUrl?: string) => {
    updateState((prev) => ({
      ...prev,
      metaSnapshot: snapshot,
      metaFeedUrl: feedUrl !== undefined ? feedUrl : prev.metaFeedUrl,
    }));
    showToast(tr("Đã cập nhật Meta {0}.", snapshot.version));
  };

  const handleAddCombo = (combo: BeyCombo) => {
    updateState((prev) => ({
      ...prev,
      combos: [combo, ...prev.combos],
    }));
    showToast(tr("Đã lưu combo \"{0}\".", combo.name));
  };

  const handleDeleteCombo = (id: string) => {
    if (
      state.decks.some((d) => d.comboIds.includes(id)) &&
      !window.confirm(tr("Xóa combo và các deck đang sử dụng combo này?"))
    )
      return;
    updateState((prev) => ({
      ...prev,
      combos: prev.combos.filter((c) => c.id !== id),
      decks: prev.decks.filter((d) => !d.comboIds.includes(id)),
      matches: prev.matches.map((m) => ({
        ...m,
        rounds: m.rounds.map((r) =>
          r.myComboId === id && !r.comboSnapshot
            ? { ...r, comboSnapshot: prev.combos.find((c) => c.id === id) }
            : r,
        ),
      })),
    }));
    showToast(tr("Đã xóa combo."));
  };

  const handleAddDeck = (deck: Deck3on3) => {
    updateState((prev) => ({
      ...prev,
      decks: [deck, ...prev.decks],
    }));
    showToast(tr("Đã lưu Deck \"{0}\".", deck.name));
  };

  const handleDeleteDeck = (id: string) => {
    updateState((prev) => ({
      ...prev,
      decks: prev.decks.filter((d) => d.id !== id),
    }));
  };

  const handleSaveRecommendedDeck = (rec: RecommendedDeck3on3) => {
    const ids: [string, string, string] = [
      rec.combos[0].comboId,
      rec.combos[1].comboId,
      rec.combos[2].comboId,
    ];
    handleAddDeck({
      id: `deck-rec-${Date.now()}`,
      name: `Deck Tối Ưu (${rec.averageWinRate.toFixed(0)}% Win)`,
      comboIds: ids,
      notes: rec.reason,
      createdAt: new Date().toISOString(),
    });
  };

  const handleToggleOwned = (type: 'blade' | 'ratchet' | 'bit', id: string) => {
    updateState((prev) => {
      const key =
        type === 'blade' ? 'ownedBladeIds' : type === 'ratchet' ? 'ownedRatchetIds' : 'ownedBitIds';
      const list = prev.inventory[key];
      const nextList = list.includes(id) ? list.filter((x) => x !== id) : [...list, id];
      return {
        ...prev,
        inventory: {
          ...prev.inventory,
          [key]: nextList,
        },
      };
    });
  };

  const handleAddCustomBlade = (blade: BladePart) => {
    updateState((prev) => ({
      ...prev,
      customBlades: [blade, ...prev.customBlades],
      inventory: {
        ...prev.inventory,
        ownedBladeIds: [blade.id, ...prev.inventory.ownedBladeIds],
      },
    }));
  };

  const navItems: { id: NavTab; label: string; icon: React.ReactNode }[] = [
    { id: 'dashboard', label: tr("Trang chủ"), icon: <Home className="w-4 h-4" /> },
    { id: 'builder', label: tr("Lắp combo"), icon: <Wrench className="w-4 h-4" /> },
    { id: 'matches', label: tr("Ghi trận"), icon: <Swords className="w-4 h-4" /> },
    { id: 'meta', label: 'Meta', icon: <Compass className="w-4 h-4" /> },
    { id: 'inventory', label: tr('Kho'), icon: <PackageCheck className="w-4 h-4" /> },
  ];
  const accountLabel = tr(session.status === 'guest' ? 'Đăng nhập bằng Google' : 'Tài khoản');
  const accountControl = 'inline-flex h-9 items-center gap-1.5 rounded border border-[#2B2822] px-2 text-xs font-semibold text-[#D6B25E] hover:border-[#D6B25E]/60 hover:text-[#F0D68C]';

  return (
    <div className="relative min-h-screen pb-24 md:pb-10">
      <div aria-hidden="true" className="trong-dong-backdrop" />

      {/* Top Header (Lookbook Dark Masthead) */}
      <header className="sticky top-0 z-30 border-b border-[#262626] bg-[#0C0C0C]/95 backdrop-blur-sm text-[#ECE8DE]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-4">
          <button
            type="button"
            onClick={() => navigateTo('dashboard')}
            className="flex min-w-0 items-center gap-2.5 text-left cursor-pointer"
          >
            <img
              src={import.meta.env.BASE_URL + 'hba-logo.png'}
              alt="Logo HBA BeyLab X"
              width={36}
              height={36}
              className="w-9 h-9 rounded border border-[#D6B25E]/45 bg-[#0C0C0C] object-contain shrink-0"
            />
            <span className="font-display truncate text-[#D6B25E] text-xl leading-none">
              HBA BeyLab X
            </span>
          </button>

          {/* Desktop Navigation */}
          <nav className="hidden md:flex items-center gap-1" aria-label={tr("Điều hướng chính")}>
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={active ? 'page' : undefined}
                  onClick={() => navigateTo(item.id)}
                  className={`px-3 py-1.5 rounded text-[13px] font-semibold flex items-center gap-1.5 transition cursor-pointer ${
                    active
                      ? 'bg-[#D6B25E] text-[#0C0C0C]'
                      : 'text-[#A9A295] hover:text-[#F0D68C] hover:bg-[#151515]'
                  }`}
                >
                  {item.icon}
                  {item.label}
                </button>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-2">
            {session.status === 'guest' ? (
              <a className={accountControl} href={CLOUD_LOGIN} aria-label={accountLabel} title={accountLabel}>
                <LogIn aria-hidden="true" className="h-4 w-4" />
                <span className="hidden xl:inline">{tr('Đăng nhập')}</span>
              </a>
            ) : (
              <button
                className={`${accountControl} cursor-pointer`}
                type="button"
                onClick={() => navigateTo('inventory', { scrollToId: 'cloud-data' })}
                aria-label={accountLabel}
                title={accountLabel}
              >
                <CircleUserRound aria-hidden="true" className="h-4 w-4" />
                <span className="hidden xl:inline">{accountLabel}</span>
              </button>
            )}
            <button
              type="button"
              onClick={toggleLanguage}
              className="rounded border border-[#2B2822] px-2 py-2 text-xs font-semibold text-[#ECE8DE] hover:border-[#D6B25E]/60 hover:text-[#F0D68C]"
              aria-label={tr('Đổi ngôn ngữ sang tiếng Anh')}
              title={tr('Đổi ngôn ngữ sang tiếng Anh')}
            >
              <span lang="vi" className={language === 'vi' ? 'text-[#F0D68C]' : 'text-[#A9A295]'}>VI</span>
              <span aria-hidden="true" className="mx-1 text-[#A9A295]">/</span>
              <span lang="en" className={language === 'en' ? 'text-[#F0D68C]' : 'text-[#A9A295]'}>EN</span>
            </button>
            <button
              type="button"
              onClick={() => setIsDark((d) => !d)}
              className="p-2 rounded border border-[#2B2822] text-[#A9A295] hover:text-[#F0D68C] hover:border-[#D6B25E]/60 hover:bg-[#151515] transition cursor-pointer"
              title={isDark ? tr("Chuyển sang nền Kem Giấy Sáng") : tr("Chuyển sang nền Đen Than Tối")}
              aria-label={tr("Đổi giao diện Sáng/Tối")}
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 max-w-6xl mx-auto px-4 sm:px-6 py-5">
        {activeTab === 'dashboard' && (
          <>
            <DashboardView
              ownedOnly={ownedOnly}
              onOwnedOnly={setOwnedOnly}
              benchmarks={benchmarks}
              partBenchmarks={partBenchmarks}
              recommendedDeck={recommendedDeck}
              matches={state.matches}
              combos={state.combos}
              decks={state.decks}
              onQuickLogMatch={() => navigateTo('matches', { openLogger: true })}
              onOpenBuilder={() => navigateTo('builder')}
              onOpenDecks={() => navigateTo('builder', { scrollToId: 'deck-3on3' })}
              onOpenData={() => navigateTo('inventory', { scrollToId: 'cloud-data' })}
              onSaveRecommendedDeck={handleSaveRecommendedDeck}
            />
            <ComparisonView
              combos={state.combos}
              matches={state.matches}
              onOpenBuilder={() => navigateTo('builder')}
            />
          </>
        )}

        {activeTab === 'matches' && (
          <div className="space-y-5">
            <FieldLogger
              draft={state.fieldDraft}
              validateMembers={(members) => validateDeck(members, parts, state.inventory).valid}
              decks={state.decks}
              combos={state.combos}
              onDraft={(fieldDraft) => updateState((prev) => ({ ...prev, fieldDraft }))}
              onFinish={(match) =>
                updateState((prev) => ({
                  ...prev,
                  fieldDraft: undefined,
                  matches: [match, ...prev.matches.filter((m) => m.id !== match.id)],
                }))
              }
            />
            <MatchTrackerView
              draft={state.matchDraft}
              onDraft={(update) => updateState((prev) => ({ ...prev, matchDraft: update(prev.matchDraft) }))}
              onEditMatch={(record) =>
                updateState((prev) => ({
                  ...prev,
                  matches: prev.matches.map((m) => (m.id === record.id ? record : m)),
                }))
              }
              combos={state.combos}
              blades={parts.blades}
              matches={state.matches}
              onAddMatch={handleAddMatch}
              onDeleteMatch={handleDeleteMatch}
              initialOpenLogger={openLoggerOnMatchTab}
            />
          </div>
        )}

        {activeTab === 'meta' && (
          <MetaView
            availability={(combo) => inspectAssembly(combo, parts, state.inventory)}
            metaSnapshot={state.metaSnapshot}
            savedCombos={state.combos}
            metaFeedUrl={state.metaFeedUrl}
            onSaveMetaCombo={handleSaveMetaCombo}
            onUpdateMetaSnapshot={handleUpdateMetaSnapshot}
          />
        )}

        {activeTab === 'builder' && (
          <BuilderView
            blades={parts.blades}
            ratchets={parts.ratchets}
            bits={parts.bits}
            combos={state.combos}
            decks={state.decks}
            inventory={state.inventory}
            metaSnapshot={state.metaSnapshot}
            onAddCombo={handleAddCombo}
            onDeleteCombo={handleDeleteCombo}
            onAddDeck={handleAddDeck}
            onDeleteDeck={handleDeleteDeck}
          />
        )}

        {activeTab === 'inventory' && (
          <div className="space-y-5">
            <div id="cloud-data" className="scroll-mt-20">
              <CloudDataPanel session={session} cloud={cloud}
                linked={state.cloudRevision !== undefined} dirty={state.cloudDirty === true} />
            </div>
            <InventoryDataView
            onQuantity={(id, quantity) =>
              updateState((prev) => ({
                ...prev,
                inventory: {
                  ...prev.inventory,
                  cxQuantities: { ...prev.inventory.cxQuantities, [id]: quantity },
                },
              }))
            }
            state={state}
            blades={parts.blades}
            ratchets={parts.ratchets}
            bits={parts.bits}
            onToggleOwned={handleToggleOwned}
            onAddCustomBlade={handleAddCustomBlade}
            onImportState={(restored) => {
              updateState(() => restored);
            }}
            onResetSampleData={() => {
              const def = createDefaultState();
              updateState(() => def);
            }}
            onClearMatchesOnly={() => {
              updateState((prev) => ({ ...prev, matches: [] }));
            }}
            />
          </div>
        )}
      </main>

      {/* Mobile Bottom Nav */}
      <nav
        aria-label={tr("Điều hướng di động")}
        className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[#262626] bg-[#0C0C0C]/95 backdrop-blur-md grid grid-cols-5"
      >
        {navItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => navigateTo(item.id)}
              className={`min-h-[58px] py-2 flex flex-col items-center justify-center gap-1 text-[11px] font-semibold cursor-pointer transition ${
                active
                  ? 'text-[#D6B25E]'
                  : 'text-[#8B867B] hover:text-[#F0D68C]'
              }`}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-20 md:bottom-6 right-4 z-40 rounded border border-[#D6B25E]/60 bg-[#151515] text-[#ECE8DE] px-4 py-2.5 shadow-xl text-xs font-medium"
        >
          {tr(toast)}
        </div>
      )}
    </div>
  );
}

export default App;
