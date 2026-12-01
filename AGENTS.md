# AGENTS.md — HBA BeyLab X Project Guide & Coding Conventions

This file provides project context, end-to-end flows, domain invariants, architecture, and coding conventions for AI coding agents working in `d:\BeybladeX_app`.

---

## 1. Project Overview

**HBA BeyLab X** is an offline-first **Beyblade X** competitive companion web app (React + TypeScript + Vite + Tailwind CSS v4) designed for:
1. **Personal Match History Tracking & Live Field Logging**: Logging matches/rounds via `FieldLogger` and `MatchTrackerView` using official Beyblade X scoring (`Xtreme +3`, `Burst +2`, `Over +2`, `Spin +1`, `Draw 0`) across formats (`FirstTo4`, `FirstTo7`, `Deck3on3`, `Sparring`), with round undo and persisted in-progress `fieldDraft`.
2. **Canonical Catalogue & Inventory (`Kho`)**: Unified part catalogue in `src/data/catalogue.json` (`289` parts across Blades, `19` Assist Blades, `8` Over Blades, `30` Lock Chips, Ratchets including Fusion Ratchets, and Bits), local `.webp` assets in `public/part-images/`, `shortCode` + alias search, ownership/quantity tracking (`ownedBladeIds`, `ownedRatchetIds`, `ownedBitIds`, `cxQuantities`), compatibility hints, and a per-part list of matching Meta combo names and update dates.
3. **Latest Meta Reference & Import**: Maintaining up-to-date Beyblade X meta builds across **BX**, **UX**, **CX**, and **CX Expand** (`LATEST_META_SNAPSHOT` `2026.12.2`), with built-in sync (`/meta-latest.json`), quick-text parsing, JSON file/paste import, and remote feed fetch.
4. **Combo & 3on3 Deck Building**:
   - **BX / UX (3 parts)**: `Blade + Ratchet + Bit` (with support for integrated-ratchet Blades such as `Bullet Griffon` and fusion Ratchets such as `Operate`).
   - **CX (5 parts)**: `Lock Chip + Main Blade + Assist Blade + Ratchet + Bit`.
   - **CX Expand (6 parts)**: `Lock Chip + Metal Blade + Over Blade + Assist Blade + Ratchet + Bit`.
   - Enforces inline per-slot compatibility validation, preserves valid selections when switching configurations, clears invalid `cxOverBlade` when leaving `Metal Blade`, flags legacy missing parts as `"Chưa xác định"`, tolerates missing community weight measurements (`"Chưa đầy đủ"`), and validates strict WBO 3on3 legality (zero duplicate Blade, Ratchet, or Bit).
5. **Win-Rate Benchmark & A/B Variant Comparison**: Statistical ranking using Wilson Score Lower Bound (`z = 1.645`), Bayesian smoothing, per-part benchmarks, automated legal 3on3 deck recommendations, and shared-opponent A/B comparison (`ComparisonView`).

---

## 2. Tech Stack & Commands

- **Runtime / Package Manager**: Node.js + `npm`
- **Framework**: React 18, TypeScript 5.6 (`strict: true`, `noUnusedLocals`, `noUnusedParameters`), Vite 6
- **Styling**: Tailwind CSS v4 (`@tailwindcss/vite`, `@custom-variant dark (&:where(.dark, .dark *))`), `lucide-react`
- **Testing**: Vitest 5 (`vitest run`) on Node.js 24
- **Storage**: Browser `IndexedDB` (`beylab_x_db`, store `kv_store`, key `beylab_x_state_v1`) with `localStorage` fallback; theme persisted via `beylab_theme_v2` (default `dark`).

### Essential Commands
```bash
npm run dev       # Start local Vite dev server
npm test          # Run Vitest unit & asset tests (benchmark, storage, upgrades, partImages)
npm run build     # Type-check (tsc -b) + production bundle (vite build -> dist/)
npm run preview   # Preview production build
```

Always run `npm test` and `npm run build` after code changes.

The production build generates `dist/sw.js` via `scripts/build-offline.mjs` and `scripts/offline-worker.js`. The service worker precaches the app, catalogue assets and bundled Meta. Keep the manifest in sync if public asset paths change.

The standard logger persists `matchDraft`; the field logger persists `fieldDraft`. Both round-trip through backup. Saving a match clears its draft in the same state update. `MatchCard.tsx` owns the display and opponent edits for saved matches.

The Node backend in `server/` uses Microsoft SQL Server (`mssql`) and runs T-SQL migrations from `migrations/` (with a standalone SSMS/sqlcmd setup script in `scripts/sqlserver-setup.sql`). Data is stored in per-feature relational tables (`dbo.users`, `dbo.sessions`, `dbo.combos`, `dbo.decks`, `dbo.matches`, `dbo.match_rounds`, `dbo.inventory_items`, `dbo.custom_parts`, `dbo.meta_settings`, `dbo.meta_combos`, `dbo.meta_decks`, `dbo.user_drafts`) with automatic migration from any legacy `dbo.personal_data` snapshots. `api.js` owns Google OAuth, opaque sessions and resource APIs for matches, combos, decks, inventory, custom parts, drafts, Meta and benchmark. All profile and resource writes share a transactional revision check on `dbo.users` in `database.js`. Account and guest keys stay separate in `storage.ts`. Revisions and pending-write flags are local metadata and stay outside portable JSON. `useCloudBackup` syncs through `/api/profile` after the first save or restore.
The masthead offers Google sign-in to guests when the cloud API is enabled. The account button opens the cloud controls in Inventory for signed-in users and deployments without cloud configuration.

`inspectAssembly` distinguishes a valid configuration from one available in inventory. `validateDeck` checks distinct combos, valid assemblies and duplicate parts for Builder and the field logger. Recommendations check assembly validity even with inventory filtering off and use score bounds to prune the search without an arbitrary candidate limit.

The build bundles `server/index.js` into `dist-server/` (keeping `mssql` external). `npm start` serves the app and API on one origin. Terminate HTTPS at the reverse proxy in production and keep the feed origin in `src/db/inputLimits.ts` synchronized with the CSP in `server/index.js`. Configure SQL Server connection settings via `MSSQL_CONNECTION_STRING` or `DB_SERVER`/`DB_PORT`/`DB_NAME`/`DB_USER`/`DB_PASSWORD` in `.env` (never committed). Inputs, backups and Meta continue to use the shared validators in `src/db/`.

---

## 3. Repository Structure

```text
d:\BeybladeX_app\
├── index.html                           # App entry HTML (lang="vi")
├── public/
│   ├── meta-latest.json                 # Served static Meta JSON snapshot (synced with src/data/meta.ts)
│   ├── part-image-credits.md            # Attribution for local part thumbnails
│   └── part-images/                     # Local normalized WebP images keyed by catalogue id
├── docs/
│   └── catalogue/
│       └── README.md                    # Catalogue audit metrics, weight gaps, & thumbnail proofs
├── tests/
│   └── partImages.test.ts               # Verifies every catalogue ID maps to a valid local WebP image
├── src/
│   ├── main.tsx                         # React root mount
│   ├── App.tsx                          # Top-level state, Graphite Dark/Light theme, mobile/desktop nav, toast
│   ├── index.css                        # Tailwind v4 tokens (--bg-canvas, --bg-surface, --accent-electric), focus ring, tabular-nums
│   ├── types/
│   │   └── beyblade.ts                  # Canonical domain TypeScript interfaces & union types
│   ├── data/
│   │   ├── catalogue.json               # Canonical Beyblade X parts dataset (289 rows: BX/UX/CX/CXE/Fusion)
│   │   ├── partImages.ts                # PART_IMAGES id -> local path map
│   │   ├── parts.ts                     # BLADE_PARTS, CX_LOCK_CHIPS, CX_ASSIST_BLADES, CX_OVER_BLADES, RATCHET_PARTS, BIT_PARTS, searchPart, formatWeight
│   │   ├── meta.ts                      # LATEST_META_SNAPSHOT (versioned meta combos & 3on3 blueprints)
│   │   ├── stadiums.ts                  # Stadium metadata & labels
│   │   └── seed.ts                      # SEED_COMBOS, SEED_MATCHES, SEED_DECKS for first-time initialization
│   ├── db/
│   │   ├── storage.ts                   # IndexedDB/localStorage persistence, migrations, DEFAULT_INVENTORY, JSON export/import, parseQuickMetaText
│   │   └── storage.test.ts              # Unit tests for storage serialization & meta parsers
│   ├── engine/
│   │   ├── assembly.ts                  # inspectAssembly, enoughModules, describeComboAssembly (BX/UX/CX/CX Expand)
│   │   ├── benchmark.ts                 # Pure analytics: Wilson score, combo/part benchmarks, 3on3 deck recommender
│   │   ├── benchmark.test.ts            # Unit tests for statistical ranking & 3on3 rules
│   │   ├── comparison.ts                # comparisonChoices, compareRounds, comparable, configKey
│   │   └── upgrades.test.ts             # Unit tests for CX/CX Expand assembly, Kho search/weights, drafts & comparison
│   └── components/
│       ├── Badges.tsx                   # TierBadge, ArchetypeDot, LineTag, FinishBadge
│       ├── PartImage.tsx                # Shared centered square image frame (sm/md/lg) with "Chưa có ảnh" fallback
│       ├── ComboAssemblyBreakdown.tsx   # ConfigKindTag (BX/UX/CX/CX Expand), ComboOrderedPartsList, ExpandableComboDetails
│       ├── DashboardView.tsx            # Benchmark overview, quick actions, top combo, 3on3 deck cards, matchups, part stats
│       ├── ComparisonView.tsx           # Shared-opponent A/B combo variant comparison
│       ├── FieldLogger.tsx              # Competitive two-side round logger + draft state
│       ├── MatchTrackerView.tsx         # Match history, filters & integrated FieldLogger launcher
│       ├── MetaView.tsx                 # Meta tier list, blueprints, 1-click save combo, quick-text/JSON/URL sync
│       ├── BuilderView.tsx              # BX/UX, CX & CX Expand combo builder, inline validation & legal 3on3 deck builder
│       └── InventoryDataView.tsx        # Kho with 7 filters (incl. Assist Blade & Over Blade), ownership/qty, custom blade & JSON backup
├── AGENTS.md                            # AI agent instructions, flows & conventions (this file)
└── README.md                            # Human-facing project documentation
```

---

## 4. Coding Conventions & End-to-End Flows

### TypeScript & Architecture
- **Strict typing**: Keep `strict: true`, `noUnusedLocals: true`, and `noUnusedParameters: true` passing cleanly. Avoid `any`; define explicit interfaces/unions in `src/types/beyblade.ts`.
- **Pure domain logic**: Keep statistical calculations (`src/engine/benchmark.ts`), assembly inspection/breakdown (`src/engine/assembly.ts`), and variant comparisons (`src/engine/comparison.ts`) free of React or DOM dependencies so they remain unit-testable in Vitest.
- **Persistence boundary**: All IndexedDB / `localStorage` access, schema migrations (`mergeWithDefaults`), and JSON validation must go through `src/db/storage.ts` — never scatter raw storage calls inside view components (only UI theme preference lives in `App.tsx`).
- **State updates**: Mutate app state exclusively through `updateState` in `src/App.tsx` so changes persist automatically via `saveAppState`.
- **No duplicate logic**: Reuse shared catalogue lookups (`CATALOGUE`, `catalogueById`, `searchPart`, `formatWeight` in `src/data/parts.ts`), shared assembly/weight computation (`inspectAssembly`, `describeComboAssembly` in `src/engine/assembly.ts`), and shared visual primitives (`PartImage`, `ComboAssemblyBreakdown`).

### UI / UX Design System
- **Anti-"AI slop" visual rule**: Keep the UI clean, restrained, tactile, and data-first. Avoid neon glows, multi-color gradient card backgrounds, or stacking 3+ colorful pills on a single row.
- **HBA Lookbook 2026 Theme (Charcoal + Antique Gold + Cream Paper)**: Default **Dark Mode** (`#0C0C0C` canvas, `#151515` cards, `#1C1B18` inset, `#2A2721` borders, `#ECE8DE` primary text, `#D6B25E` antique gold accent, `#F0D68C` hover/focus) with **Cream Paper** (`#F2EEE5` / `#E7E1D4` with `#1D1B17` dark ink) for spec sheets, part breakdown tables (`ComboOrderedPartsList`), and release details, plus optional Light Mode (`beylab_theme_v2`) defined in `src/index.css`.
- **Watermark Backdrop (`public/hoa_tiet_trong_dong_2400.webp`)**: Static non-interactive `.trong-dong-backdrop` layer centered behind content in both themes. The vignette uses `--bg-canvas`. Pattern opacity is `0.25` desktop and `0.20` mobile in light mode, and `0.20` desktop and `0.16` mobile in dark mode. Cards, tables and scoreboards use opaque surfaces.
- **Panel Watermark**: `.lookbook-rings` uses the same asset in both themes for the Dashboard profile and Builder preview. Its gradient uses `--bg-surface` to keep text readable.
- **Typography**: Use `.font-display` for the masthead and page titles, and `.font-editorial` for short descriptions. Both use locally bundled Be Vietnam Pro with Latin and Vietnamese WOFF2 subsets in `public/fonts/`. Buttons/forms/filters/tables use Segoe UI or system sans, and `.font-score` uses the same sans in bold with tabular numerals for large scores and metrics.
- **Responsive Navigation**: Dark `#0C0C0C` masthead with gold `HBA BeyLab X` branding; 5-tab mobile bottom navigation (`Trang chủ`, `Lắp combo`, `Ghi trận`, `Meta`, `Kho`) at `< md` viewports (`390px`), and sticky top navigation on desktop; always verify bottom controls sit cleanly above the mobile bottom nav without horizontal overflow.
- **Image Framing**: Always render part images through `<PartImage size="sm" | "md" | "lg" />` (`object-contain object-center`) so blades/bits never distort or clip; fallback displays `"Chưa có ảnh"`. When a compact thumbnail represents only a CX Main Blade or CX Expand Metal Blade, display `thumbnailCaption` (`"Ảnh: Main Blade"` / `"Ảnh: Metal Blade"`).
- **Typography & Alignment**: Use `.tabular-nums` on all scores, win percentages, weights, W-L counts, and point differentials.
- **Language Convention**:
  - Vietnamese is the default. Route UI text and alerts through `useLanguage()` and add its English translation to `src/i18n/en.json`. Keep persisted enum values and user-entered names and notes independent of the selected language. The VI / EN switch stores the preference in `beylab_language_v1`.
  - Official Beyblade X part/combo names, lines (`BX`, `UX`, `CX`, `CX Expand`), archetypes, and finish terms remain in **international English**.

### End-to-End Data & UI Flows (Keep Connected)
1. **Catalogue -> Kho (`InventoryDataView`)**:
   - All parts flow from `src/data/catalogue.json` -> `src/data/parts.ts`.
   - `Kho` exposes `Tất cả`, `Blades`, `Assist Blade`, `Over Blade`, `Lock Chip`, `Ratchets`, and `Bits` filters.
   - `searchPart` matches `name`, `shortCode`, and `aliases`; missing weight shows `"Chưa có số đo"`.
   - Marking Blades/Ratchets/Bits (`owned*Ids`) or Lock Chip / Assist Blade / Over Blade (`cxQuantities > 0`) feeds directly into Builder's `"Chỉ hiện linh kiện đang sở hữu"` filter and Meta/Dashboard availability checks (`inspectAssembly`, `enoughModules`).
2. **Kho -> Builder (`BuilderView`)**:
   - Users pick `Tất cả`, `BX / UX (3 món)`, `CX (5 món)`, or `CX Expand (6 món)`.
   - Switching modes or Blades retains compatible parts and clears incompatible ones (`cxOverBlade` cleared outside `metal`; incompatible `ratchetType` cleared).
   - Missing required slots (including legacy Metal combos without `cxOverBlade`) show `"Chưa xác định"` + inline error on the offending slot and block `Lưu Combo`.
   - Valid assemblies lacking a weight measurement (`weight === undefined`, e.g., `Over Blade: Weight`) remain saveable and display `"Chưa đầy đủ"`.
3. **Builder / Meta -> Saved Combos, Deck 3on3 & Dashboard Cards**:
   - Saving from Builder (`handleSaveBuiltCombo`) and from Meta (`handleSaveMetaCombo` in `App.tsx`) share `inspectAssembly` weight rules (every physical part counted once).
   - Saved combos, Blueprint decks, Recommended decks, and Recent decks use `describeComboAssembly` + `ComboAssemblyBreakdown` to display config badge (`CX` / `CX Expand`), thumbnail caption, and ordered full-part breakdown.

### Beyblade X Domain Invariants
1. **Scoring**: `Xtreme = 3`, `Burst = 2`, `Over = 2`, `Spin = 1`, `Draw = 0` (`FINISH_POINTS` in `src/engine/benchmark.ts`).
2. **3on3 Deck Legality**: A valid 3on3 deck has 3 distinct combos with **zero overlapping** `bladeName`, `ratchetName`, or `bitName` (case-insensitive check via `hasPartOverlap`).
3. **CX & CX Expand Assembly**:
   - `CX` (`kind === 'main'`): requires `Lock Chip`, `Main Blade`, `Assist Blade`, `Ratchet`, `Bit`.
   - `CX Expand` (`kind === 'metal'`): requires `Lock Chip`, `Metal Blade`, `Over Blade`, `Assist Blade`, `Ratchet`, `Bit`.
   - Integrated parts (`includesRatchet` Blade or `fusion` Ratchet) suppress the redundant slot without double-counting weight.
4. **Statistical Fairness**: Rank personal combos primarily by `wilsonScore` (Wilson Lower Bound) rather than raw win rate alone.

---

## 5. Updating Meta & Catalogue Data Safely

When updating Beyblade X parts or Meta:
1. **Catalogue & Images**: Add/verify entries in `src/data/catalogue.json`, place matching normalized `.webp` files in `public/part-images/`, register mappings in `src/data/partImages.ts`, and update `public/part-image-credits.md` + `docs/catalogue/README.md`. Confirm `tests/partImages.test.ts` passes (`100%` ID-to-image coverage).
2. **Update `LATEST_META_SNAPSHOT`** in `src/data/meta.ts`:
   - Bump `version` monotonically (e.g., `2026.12.2` -> `2027.01.1`) and `lastUpdated` (`YYYY-MM-DD`).
   - Keep `sourceLabel` consistent if `mergeWithDefaults` (`src/db/storage.ts`) should auto-upgrade existing users' built-in meta snapshot without touching personal data.
3. **Regenerate `public/meta-latest.json`** so it stays identical to `LATEST_META_SNAPSHOT`.

---

## 6. Post-Upgrade Flow & Documentation Update Protocol (Mandatory)

After **every** feature, catalogue, schema, engine, or UI upgrade, AI coding agents MUST complete all steps below before finishing:

1. **Audit Connected End-to-End Flows** (never edit a single screen in isolation):
   - **Data & Migration**: Verify `src/data/catalogue.json` / `src/data/parts.ts` / `src/db/storage.ts` (`parseImportJson` & `mergeWithDefaults`) stay backward-compatible with saved backups and legacy combos.
   - **Kho -> Builder**: Verify new/updated part kinds appear in Kho search (`shortCode` + name), filters, ownership toggles, and Builder's `"Chỉ hiện linh kiện đang sở hữu"` filter.
   - **Builder Validation & Cards**: Verify switching between configurations preserves compatible parts, clears invalid ones, blocks invalid saves with inline slot errors, and renders consistently via `ComboAssemblyBreakdown` across `BuilderView`, `MetaView`, and `DashboardView`.
   - **Tests**: Add or update unit tests in `src/engine/*.test.ts`, `src/db/storage.test.ts`, and `tests/partImages.test.ts` covering the new behavior and edge cases.
2. **Update Project Documentation**:
   - Update **`AGENTS.md`**: keep Sections 1–5 synchronized with any new files, symbols, engine helpers, domain invariants, test suites, or UI patterns.
   - Update **`README.md`**: keep user-facing feature descriptions, Meta snapshot version, folder structure, and workflow overview current.
   - Update **`docs/catalogue/README.md`**: whenever parts, weights, or images in `catalogue.json` change.
3. **Final Verification**:
   - Run `npm test` and `npm run build` (`tsc -b && vite build`) with 0 errors.
   - For UI/flow changes, verify the running app in both Desktop (`1280px`) and Mobile (`390px`) viewports (checking console/network errors, image loading, bottom-nav clearance, and reload persistence).
