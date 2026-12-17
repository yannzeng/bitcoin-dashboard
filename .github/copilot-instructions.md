# GitHub Copilot & Agent Architecture Instructions (`yannzeng/bitcoin-dashboard`)

## 1. Project Purpose & Analytical Framework
This repository powers the **Bitcoin Macro & On-Chain Bearish Research Terminal**, hosted statically on GitHub Pages with scheduled Python ETL via GitHub Actions.
- **Core Thesis**: Bitcoin production cost is an endogenous **Ricardian Rent** variable driven by BTC price and network crowding (Hashrate / Difficulty), NOT an exogenous price floor. Because daily BTC issuance is fixed (~450 BTC/day, zero price elasticity of supply), price declines force high-cost miners offline or permanently divert power (MW) to AI/HPC data centers, lowering Difficulty $D$, purifying fleet efficiency $\bar{\eta}$, and pulling L1 marginal electricity shutdown costs downward.

## 2. Directory & Data Contracts
- `data/catalog/asic_models.json`: Single source of truth for SHA-256 hardware specs (`id`, `name`, `releaseDate`, `hashrateTH`, `powerWatts`, `efficiencyJTH`, `tier`, `isSpotlight`) and `asicPriceIndexHistory` (`USD/TH`).
- `data/catalog/public_miners.json`: Quarterly SEC `10-K/10-Q` & monthly operational ledger for US-listed miners (`ticker`, `energizedHashrateEH`, `fleetEfficiencyWTH`, `l1DirectEnergyCostUSD`, `l2CorporateCashCostUSD`, `daDepreciationUSD`, `l4AllInAccountingCostUSD`, `aiPivotMW`, `aiRevenueSharePct`, `treasuryPolicy`).
  - **Invariant**: `l1DirectEnergyCostUSD <= l2CorporateCashCostUSD <= l4AllInAccountingCostUSD` must hold (except rare one-off tax credit quarters, which must still satisfy `l1DirectEnergyCostUSD <= l4AllInAccountingCostUSD`).
- `data/catalog/bear_cycles.json`: 4-stage bearish reflexivity definitions and historical cycle event annotations.
- `scripts/fetch_mining_data.py` & `scripts/cbeci_power_model.py`: Zero-API-key Python 3.12 standard-library ETL pipeline writing `data/snapshots/mining_timeseries.json`.
- `scripts/validate_schema.py`: Must be run (`python3 scripts/validate_schema.py`) after any edit to `data/` or `scripts/`.

## 3. Frontend & Multi-Dashboard Extension Rules
- **Tech Stack**: Vite + ES Modules + Vanilla CSS (`src/styles/index.css`) + tree-shaken Apache ECharts (`src/core/chartTheme.js`). Do NOT add TailwindCSS or heavy UI frameworks.
- **Visual Rules**: Maintain institutional financial terminal aesthetics (obsidian slate dark mode + clean light mode toggle, `tabular-nums` monospace numbers, semantic amber/crimson/emerald/steel accents, no purple-on-dark, no gradient text, no grid mesh backgrounds).
- **Adding a New Dashboard (e.g. Dashboard 02 Derivatives or Dashboard 03 ETF/Macro)**:
  1. Add an ETL script in `scripts/fetch_<topic>_data.py` outputting `data/snapshots/<topic>_timeseries.json` and update `scripts/validate_schema.py`.
  2. Create `src/dashboards/<topic>/<topic>Dashboard.js` exporting `async function render<Topic>Dashboard(container)` returning `{ refreshLive }`.
  3. Register the module in `src/dashboards/registry.js` and change `status` from `'planned'` to `'live'`.
  4. Every chart panel MUST include a `[data-methodology-key="..."]` button wired into `src/core/methodologyModal.js` documenting exact formulas, statistical limitations, update frequency, and free external verification URLs.
