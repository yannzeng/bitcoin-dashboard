---
description: 'Parse a listed Bitcoin miner SEC 10-Q/10-K filing or monthly production / AI-HPC power update and update data/catalog/public_miners.json'
---

Please update `data/catalog/public_miners.json` (and `lastUpdated`) using the filing or press release details provided:

1. Extract or recalculate standardized per-BTC USD cost tiers:
   - `l1DirectEnergyCostUSD`: Direct net electricity & hosting variable cost per BTC mined (net of ERCOT/grid power curtailment credits; note any power credits in `powerCreditsNote`).
   - `l2CorporateCashCostUSD`: L1 + cash SG&A (excluding non-cash stock-based compensation) + net cash debt interest per BTC.
   - `daDepreciationUSD`: Non-cash depreciation & amortization per BTC.
   - `l4AllInAccountingCostUSD`: Total GAAP all-in cost per BTC.
2. Update `energizedHashrateEH`, `fleetEfficiencyWTH`, `aiPivotMW` (megawatts allocated/contracted to AI/HPC hosting), `aiRevenueSharePct`, and `treasuryPolicy` (BTC reserve sales, HODL policy changes, or BTC-backed loan LTV risks).
3. Run `npm run sync-data && python3 scripts/validate_schema.py && npm run build` to verify schema invariants and frontend build before opening a Pull Request.
