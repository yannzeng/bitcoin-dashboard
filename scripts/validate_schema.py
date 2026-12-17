#!/usr/bin/env python3
"""
Schema & First-Principles Mathematical Integrity Validator for Bitcoin Mining Dashboard Data.
Runs in CI and after every ETL execution before deploying to GitHub Pages.
"""

from __future__ import annotations
import json
from pathlib import Path
import sys

REPO_ROOT = Path(__file__).resolve().parent.parent
CATALOG_DIR = REPO_ROOT / "data" / "catalog"
SNAPSHOT_DIR = REPO_ROOT / "data" / "snapshots"
PUBLIC_DATA_DIR = REPO_ROOT / "public" / "data"
TWO_POW_32 = 4294967296.0


def assert_true(cond: bool, msg: str) -> None:
    if not cond:
        raise AssertionError(msg)


def main() -> int:
    # 1. Check catalogs
    asic_data = json.loads((CATALOG_DIR / "asic_models.json").read_text(encoding="utf-8"))
    assert_true(len(asic_data.get("models", [])) >= 12, "Expected >= 12 ASIC models in catalog")
    assert_true(len(asic_data.get("asicPriceIndexHistory", [])) >= 10, "Expected ASIC price history")

    miners_data = json.loads((CATALOG_DIR / "public_miners.json").read_text(encoding="utf-8"))
    assert_true(len(miners_data.get("miners", [])) >= 8, "Expected >= 8 listed miners in catalog")
    for m in miners_data["miners"]:
        assert_true(
            m["l1DirectEnergyCostUSD"] <= m["l4AllInAccountingCostUSD"],
            f"Miner {m['ticker']} L1 cost cannot exceed L4 GAAP cost",
        )

    cycles_data = json.loads((CATALOG_DIR / "bear_cycles.json").read_text(encoding="utf-8"))
    assert_true(len(cycles_data.get("stages", [])) == 4, "Expected 4 bearish reflexivity stages")

    # 2. Check timeseries snapshot
    ts = json.loads((SNAPSHOT_DIR / "mining_timeseries.json").read_text(encoding="utf-8"))
    series = ts.get("dailySeries", [])
    assert_true(len(series) >= 3000, f"Expected >= 3000 daily records since 2017, got {len(series)}")

    latest = series[-1]
    assert_true(latest["priceUSD"] > 1000, f"Unrealistic BTC spot price: {latest['priceUSD']}")
    assert_true(latest["hashrate7dEH"] > 100, f"Unrealistic 7D hashrate: {latest['hashrate7dEH']}")
    assert_true(latest["difficultyT"] > 20, f"Unrealistic difficulty T: {latest['difficultyT']}")
    assert_true(
        latest["powerLowerGW"] <= latest["powerBestGW"] <= latest["powerUpperGW"],
        "CBECI power bounds violated: Lower <= Best <= Upper must hold",
    )

    # 3. Verify exact Ricardian electricity cost equation against Jenova benchmark:
    # At D = 145.09 T, R = 3.15 BTC, eta = 16.0 J/TH, Pe = $0.05/kWh -> ~$43,962 USD/BTC
    benchmark_cost = (
        ((145.09e12 * TWO_POW_32) / (3.15 * 1e12)) * (16.0 / 3.6e6) * 0.05
    )
    assert_true(
        abs(benchmark_cost - 43962) < 50,
        f"Benchmark cost identity drift: got {benchmark_cost:.2f}, expected ~43962",
    )

    # Verify latest row costMain16_005 matches exact formula
    expected_latest_16 = (
        ((latest["difficultyT"] * 1e12 * TWO_POW_32) / (latest["blockRewardBTC"] * 1e12))
        * (16.0 / 3.6e6)
        * 0.05
    )
    assert_true(
        abs(latest["costMain16_005"] - expected_latest_16) <= 5.0,
        f"Latest row L1 16 J/TH cost mismatch: {latest['costMain16_005']} vs {expected_latest_16:.1f}",
    )

    # 4. Check AI cycle briefing & public/data sync
    briefing = json.loads((SNAPSHOT_DIR / "ai_cycle_briefing.json").read_text(encoding="utf-8"))
    assert_true(bool(briefing.get("headline")) and len(briefing.get("bullets", [])) >= 2, "Invalid briefing")

    for required_public in [
        "mining_timeseries.json",
        "ai_cycle_briefing.json",
        "asic_models.json",
        "public_miners.json",
        "bear_cycles.json",
    ]:
        assert_true(
            (PUBLIC_DATA_DIR / required_public).is_file(),
            f"Missing synced public asset: public/data/{required_public}",
        )

    print(
        f"[Validate] OK! Verified {len(series)} days, catalogs, CBECI bounds, and exact cost identity "
        f"(145.09T/16J/0.05 benchmark = ${benchmark_cost:,.0f}/BTC)."
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
