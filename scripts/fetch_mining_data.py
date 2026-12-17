#!/usr/bin/env python3
"""
Bitcoin Mining Crowding & Dynamic Cost Reflexivity ETL Pipeline.

Fetches open, zero-auth on-chain & market endpoints:
  - mempool.space/api/v1/mining/hashrate/all (2009-present daily hashrates + 470+ difficulty epochs)
  - mempool.space/api/v1/mining/blocks/rewards/all (2009-present block rewards + historical USD prices)
  - mempool.space/api/v1/difficulty-adjustment (real-time current epoch retarget estimator)
  - mempool.space/api/v1/mining/pools/1m (global mining pool concentration)
  - api.coinbase.com/v2/prices/BTC-USD/spot & mempool.space/api/v1/prices (live BTC spot price)

Computes 0-day-lag first-principles metrics from 2017-01-01 to present:
  - Hashrate (raw, 7D, 30D, 60D SMA) & Hash Ribbons capitulation windows
  - Protocol Difficulty, retarget streaks, single-epoch sharp drops (<-8%), Days since ATH
  - Exact Hashprice (USD/PH/day & BTC/PH/day)
  - Exact Puell Multiple (daily issuance USD / 365D SMA)
  - CBECI-style Power Consumption (Lower / Best-Guess / Upper GW & TWh) & Implied Active Rigs
  - Multi-tier L1 Direct Electricity Shutdown Costs, L3 Network Total Cost & Cost/Price Inversion Ratio
  - Miner Daily Cashflow Gap proxy & 4-Stage Bearish Reflexivity State Machine
"""

from __future__ import annotations
import bisect
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import shutil
import sys
from typing import Any
import urllib.request

SCRIPT_DIR = Path(__file__).resolve().parent
REPO_ROOT = SCRIPT_DIR.parent
CATALOG_DIR = REPO_ROOT / "data" / "catalog"
SNAPSHOT_DIR = REPO_ROOT / "data" / "snapshots"
PUBLIC_DATA_DIR = REPO_ROOT / "public" / "data"

TWO_POW_32 = 4294967296.0
START_DATE = "2017-01-01"
PREWARM_DATE = "2015-12-01"  # 400 days prior to 2017-01-01 for exact 365D Puell & 60D Hash Ribbons


def fetch_json(url: str, timeout: int = 20) -> Any:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": "BitcoinMiningReflexivityDashboard/1.0 (+https://github.com/yannzeng/bitcoin-dashboard)",
            "Accept": "application/json",
        },
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        return json.loads(resp.read().decode("utf-8"))


def ts_to_date(ts: int | float) -> str:
    return datetime.fromtimestamp(float(ts), tz=timezone.utc).strftime("%Y-%m-%d")


def block_subsidy_for_height(height: int | float) -> float:
    halvings = int(height) // 210_000
    if halvings >= 64:
        return 0.0
    return 50.0 / (2 ** halvings)


def rolling_mean(values: list[float], window: int) -> list[float]:
    out: list[float] = []
    running_sum = 0.0
    for i, val in enumerate(values):
        running_sum += val
        if i >= window:
            running_sum -= values[i - window]
            out.append(running_sum / window)
        else:
            out.append(running_sum / (i + 1))
    return out


def compute_elec_cost_per_btc(
    difficulty_raw: float,
    block_reward_btc: float,
    efficiency_j_th: float,
    elec_price_usd_kwh: float,
) -> float:
    """
    Exact physical protocol identity:
    Cost_elec = ((D * 2^32) / (R * 10^12)) * (eta / 3.6e6) * P_e
    """
    if block_reward_btc <= 0 or difficulty_raw <= 0:
        return 0.0
    expected_th_per_btc = (difficulty_raw * TWO_POW_32) / (block_reward_btc * 1e12)
    kwh_per_btc = (expected_th_per_btc * efficiency_j_th) / 3.6e6
    return kwh_per_btc * elec_price_usd_kwh


def evaluate_bearish_stage(latest: dict[str, Any], diff_summary: dict[str, Any]) -> dict[str, Any]:
    """Deterministic 4-stage bearish reflexivity state machine."""
    cost_ratio = latest["costToPriceRatio"]
    hp = latest["hashpriceUSD"]
    puell = latest["puellMultiple"]
    ribbon_cap = latest["hashRibbonCap"]
    diff_drawdown_pct = diff_summary["drawdownFromAthPct"]
    neg_streak = diff_summary["currentNegativeStreak"]
    days_since_ath = diff_summary["daysSinceAth"]

    triggers = [
        {
            "id": "cost_inversion",
            "label": "全网总成本/现价比 > 1.0 (成本倒挂)",
            "currentValue": f"{cost_ratio:.2f}x",
            "threshold": "> 1.00x",
            "active": cost_ratio > 1.0,
        },
        {
            "id": "hashprice_stress",
            "label": "Hashprice 跌破 $26/PH/天 (工业机队承压)",
            "currentValue": f"${hp:.2f}",
            "threshold": "< $26.00",
            "active": hp < 26.0,
        },
        {
            "id": "puell_capitulation",
            "label": "Puell Multiple < 0.65 (矿工现金流极限压缩)",
            "currentValue": f"{puell:.2f}",
            "threshold": "< 0.65",
            "active": puell < 0.65,
        },
        {
            "id": "hash_ribbons_cross",
            "label": "Hash Ribbons 30D < 60D (算力死叉投降期)",
            "currentValue": "死叉投降中" if ribbon_cap else "30D >= 60D",
            "threshold": "30D < 60D",
            "active": bool(ribbon_cap),
        },
        {
            "id": "difficulty_regime",
            "label": "难度长期未创新高 (>180天去产能周期)",
            "currentValue": f"{days_since_ath} 天 ({diff_drawdown_pct:+.1f}%)",
            "threshold": "> 180 天",
            "active": days_since_ath > 180,
        },
        {
            "id": "deep_diff_flush",
            "label": "难度较峰值深度出清 > 20% (阶段三物理坍塌确认)",
            "currentValue": f"{diff_drawdown_pct:+.1f}%",
            "threshold": "<= -20.0%",
            "active": diff_drawdown_pct <= -20.0,
        },
    ]

    # Stage classification logic aligned with Jenova 4-stage roadmap
    if diff_drawdown_pct <= -20.0 and not ribbon_cap and hp > 24.0:
        current_stage = 4
        stage_label = "阶段四：出清尾声与低成本新均衡观察期"
    elif diff_drawdown_pct <= -20.0 or neg_streak >= 3:
        current_stage = 3
        stage_label = "阶段三：物理算力实质出清与成本中枢下移期"
    elif cost_ratio > 1.05 and (hp < 26.5 or puell < 0.68 or ribbon_cap):
        current_stage = 2
        stage_label = "阶段二：资产负债表挤兑、矿工抛储与负反馈加速期"
    elif cost_ratio >= 0.95 or hp < 32.0:
        current_stage = 1
        stage_label = "阶段一：成本倒挂与高成本伪支撑击穿期"
    else:
        current_stage = 0
        stage_label = "扩张期：算力拥挤度上行与李嘉图地租抬升期"

    return {
        "currentStage": current_stage,
        "stageLabel": stage_label,
        "activeTriggerCount": sum(1 for t in triggers if t["active"]),
        "totalTriggers": len(triggers),
        "triggers": triggers,
    }


def main() -> int:
    sys.path.insert(0, str(SCRIPT_DIR))
    from cbeci_power_model import compute_daily_fleet_and_power

    asic_catalog = json.loads((CATALOG_DIR / "asic_models.json").read_text(encoding="utf-8"))
    asic_models = asic_catalog["models"]

    print("[ETL] Fetching mempool.space full historical hashrate & difficulty...")
    hr_payload = fetch_json("https://mempool.space/api/v1/mining/hashrate/all", timeout=30)

    print("[ETL] Fetching mempool.space full historical block rewards & USD price...")
    rewards_payload = fetch_json("https://mempool.space/api/v1/mining/blocks/rewards/all", timeout=30)

    print("[ETL] Fetching live difficulty adjustment estimator & mining pool shares...")
    diff_adj_live = fetch_json("https://mempool.space/api/v1/difficulty-adjustment", timeout=15)
    pools_1m = fetch_json("https://mempool.space/api/v1/mining/pools/1m", timeout=15)

    # Fetch live spot price (Coinbase primary, mempool fallback)
    spot_price_usd = None
    try:
        cb = fetch_json("https://api.coinbase.com/v2/prices/BTC-USD/spot", timeout=10)
        spot_price_usd = float(cb["data"]["amount"])
    except Exception as exc:
        print(f"[ETL] Coinbase spot fallback due to: {exc}")
    if not spot_price_usd:
        mp_price = fetch_json("https://mempool.space/api/v1/prices", timeout=10)
        spot_price_usd = float(mp_price["USD"])

    # 1. Index daily hashrates (H/s -> EH/s)
    hr_by_date: dict[str, float] = {}
    for item in hr_payload.get("hashrates", []):
        d = ts_to_date(item["timestamp"])
        eh = float(item["avgHashrate"]) / 1e18
        if eh > 0:
            hr_by_date[d] = eh

    # 2. Index protocol difficulty epochs (sorted by timestamp)
    diff_epochs_raw = sorted(hr_payload.get("difficulty", []), key=lambda x: x["time"])
    epoch_timestamps = [int(ep["time"]) for ep in diff_epochs_raw]

    # Build clean difficulty epoch records (2017-present) + ATH tracking
    running_ath_diff = 0.0
    running_ath_ts = 0
    neg_streak = 0
    difficulty_epochs: list[dict[str, Any]] = []
    for ep in diff_epochs_raw:
        ts = int(ep["time"])
        d_str = ts_to_date(ts)
        diff_val = float(ep["difficulty"])
        diff_t = diff_val / 1e12
        adj_ratio = float(ep.get("adjustment", 1.0))
        change_pct = (adj_ratio - 1.0) * 100.0

        if change_pct < -0.01:
            neg_streak += 1
        else:
            neg_streak = 0

        if diff_t >= running_ath_diff:
            running_ath_diff = diff_t
            running_ath_ts = ts

        days_since_ath_ep = max(0, int((ts - running_ath_ts) / 86400))
        if d_str >= START_DATE:
            difficulty_epochs.append(
                {
                    "date": d_str,
                    "timestamp": ts,
                    "height": int(ep.get("height", 0)),
                    "difficultyT": round(diff_t, 3),
                    "changePct": round(change_pct, 2),
                    "negativeStreak": neg_streak,
                    "daysSinceAth": days_since_ath_ep,
                    "isSharpDrop": change_pct <= -7.0,
                }
            )

    # 3. Index daily block rewards (sats -> BTC) & historical USD prices
    rewards_by_date: dict[str, dict[str, float]] = {}
    for item in rewards_payload:
        d = ts_to_date(item["timestamp"])
        usd = float(item.get("USD") or 0.0)
        avg_rew_btc = float(item.get("avgRewards") or 0.0) / 1e8
        height = float(item.get("avgHeight") or 0.0)
        if usd > 0 and avg_rew_btc > 0:
            rewards_by_date[d] = {
                "priceUSD": usd,
                "rewardBTC": avg_rew_btc,
                "height": height,
                "timestamp": int(item["timestamp"]),
            }

    # Ensure today's latest snapshot row exists with live spot price & current hashrate/difficulty
    today_utc = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    curr_hr_eh = float(hr_payload.get("currentHashrate") or 0.0) / 1e18
    curr_diff_raw = float(hr_payload.get("currentDifficulty") or diff_epochs_raw[-1]["difficulty"])

    all_dates = sorted(set(hr_by_date.keys()) & set(rewards_by_date.keys()))
    all_dates = [d for d in all_dates if d >= PREWARM_DATE]

    if today_utc not in all_dates and all_dates:
        last_d = all_dates[-1]
        hr_by_date[today_utc] = curr_hr_eh if curr_hr_eh > 0 else hr_by_date[last_d]
        rewards_by_date[today_utc] = {
            "priceUSD": spot_price_usd,
            "rewardBTC": rewards_by_date[last_d]["rewardBTC"],
            "height": rewards_by_date[last_d]["height"] + 144,
            "timestamp": int(datetime.now(timezone.utc).timestamp()),
        }
        all_dates.append(today_utc)
    elif all_dates:
        # Update final row with live spot price if today
        if all_dates[-1] == today_utc:
            rewards_by_date[today_utc]["priceUSD"] = spot_price_usd
            if curr_hr_eh > 0:
                hr_by_date[today_utc] = curr_hr_eh

    # 4. Precompute rolling vectors across PREWARM_DATE..today
    raw_hr_vec = [hr_by_date[d] for d in all_dates]
    hr_7d_vec = rolling_mean(raw_hr_vec, 7)
    hr_30d_vec = rolling_mean(raw_hr_vec, 30)
    hr_60d_vec = rolling_mean(raw_hr_vec, 60)

    raw_reward_vec = [rewards_by_date[d]["rewardBTC"] for d in all_dates]
    smooth_reward_7d = rolling_mean(raw_reward_vec, 7)

    # Daily total network USD issuance (actual blocks equivalent via hashrate/difficulty or 144 blocks baseline)
    daily_issuance_usd_vec: list[float] = []
    diff_raw_vec: list[float] = []
    for i, d in enumerate(all_dates):
        row_ts = rewards_by_date[d]["timestamp"]
        idx = bisect.bisect_right(epoch_timestamps, row_ts) - 1
        idx = max(0, idx)
        d_raw = float(diff_epochs_raw[idx]["difficulty"])
        if d == today_utc and curr_diff_raw > 0:
            d_raw = curr_diff_raw
        diff_raw_vec.append(d_raw)

        # Expected blocks mined that day given 7D hashrate & protocol difficulty (bounded [90, 200] for stability)
        est_blocks = (hr_7d_vec[i] * 1e18 * 86400.0) / (d_raw * TWO_POW_32)
        est_blocks = max(90.0, min(200.0, est_blocks))
        daily_usd = est_blocks * raw_reward_vec[i] * rewards_by_date[d]["priceUSD"]
        daily_issuance_usd_vec.append(daily_usd)

    issuance_365d_ma = rolling_mean(daily_issuance_usd_vec, 365)

    # 5. Assemble final daily series from START_DATE (2017-01-01) onward
    series: list[dict[str, Any]] = []
    capitulation_zones: list[list[str]] = []
    active_cap_start: str | None = None

    for i, d in enumerate(all_dates):
        if d < START_DATE:
            continue

        price_usd = rewards_by_date[d]["priceUSD"]
        height = rewards_by_date[d]["height"]
        subsidy = block_subsidy_for_height(height)
        rew_btc_raw = raw_reward_vec[i]
        rew_btc_7d = smooth_reward_7d[i]
        fee_share_pct = max(0.0, ((rew_btc_7d - subsidy) / rew_btc_7d) * 100.0) if rew_btc_7d > 0 else 0.0

        d_raw = diff_raw_vec[i]
        diff_t = d_raw / 1e12

        hr_raw = raw_hr_vec[i]
        hr_7d = hr_7d_vec[i]
        hr_30d = hr_30d_vec[i]
        hr_60d = hr_60d_vec[i]
        is_cap = hr_30d < hr_60d

        if is_cap and active_cap_start is None:
            active_cap_start = d
        elif not is_cap and active_cap_start is not None:
            capitulation_zones.append([active_cap_start, d])
            active_cap_start = None

        # Exact First-Principles Hashprice (per PH/s = 10^15 H/s per day)
        expected_blocks_per_ph_day = (86400.0 * 1e15) / (d_raw * TWO_POW_32)
        hashprice_btc = expected_blocks_per_ph_day * rew_btc_7d
        hashprice_usd = hashprice_btc * price_usd

        # Exact First-Principles Puell Multiple
        puell = daily_issuance_usd_vec[i] / issuance_365d_ma[i] if issuance_365d_ma[i] > 0 else 1.0

        # CBECI-style Fleet & Power Consumption
        fleet_power = compute_daily_fleet_and_power(
            date_str=d,
            hashrate_eh=hr_7d,
            hashprice_usd_ph_day=hashprice_usd,
            asic_models=asic_models,
        )

        # Dynamic L1 Electricity Shutdown Costs & L3 Network Total Production Cost
        # Network average L1 includes PUE 1.10 overhead at $0.05/kWh
        cost_l1_net_avg = compute_elec_cost_per_btc(
            d_raw, rew_btc_7d, fleet_power["fleetEffJTH"] * 1.10, 0.05
        )
        # L3 Top-down network total cost (CBECI / MacroMicro ~0.68 electricity-to-total ratio)
        cost_l3_net_total = cost_l1_net_avg / 0.68
        cost_to_price = cost_l3_net_total / price_usd if price_usd > 0 else 1.0

        # Representative hardware cohort L1 shutdown lines
        cost_s19j_005 = compute_elec_cost_per_btc(d_raw, rew_btc_7d, 29.5, 0.05)
        cost_s19xp_005 = compute_elec_cost_per_btc(d_raw, rew_btc_7d, 21.5, 0.05)
        cost_main16_005 = compute_elec_cost_per_btc(d_raw, rew_btc_7d, 16.0, 0.05)
        cost_main16_0035 = compute_elec_cost_per_btc(d_raw, rew_btc_7d, 16.0, 0.035)
        cost_hydro89_0035 = compute_elec_cost_per_btc(d_raw, rew_btc_7d, 8.9, 0.035)

        # Daily industry net electricity cashflow margin (USD millions/day)
        # Daily network electricity bill = Power_Best(GW) * 1e6(kW/GW) * 24h * $0.05/kWh
        daily_elec_bill_usd = fleet_power["powerBestGW"] * 1_000_000.0 * 24.0 * 0.05
        daily_net_cashflow_m = (daily_issuance_usd_vec[i] - daily_elec_bill_usd) / 1e6

        series.append(
            {
                "date": d,
                "priceUSD": round(price_usd, 2),
                "hashrateRawEH": round(hr_raw, 2),
                "hashrate7dEH": round(hr_7d, 2),
                "hashrate30dEH": round(hr_30d, 2),
                "hashrate60dEH": round(hr_60d, 2),
                "hashRibbonCap": is_cap,
                "difficultyT": round(diff_t, 3),
                "blockRewardBTC": round(rew_btc_7d, 4),
                "feeSharePct": round(fee_share_pct, 2),
                "hashpriceUSD": round(hashprice_usd, 2),
                "hashpriceBTC": round(hashprice_btc, 7),
                "puellMultiple": round(puell, 3),
                "powerLowerGW": fleet_power["powerLowerGW"],
                "powerBestGW": fleet_power["powerBestGW"],
                "powerUpperGW": fleet_power["powerUpperGW"],
                "annualizedTWh": fleet_power["annualizedTWh"],
                "fleetEffJTH": fleet_power["fleetEffJTH"],
                "activeRigsM": fleet_power["activeRigsMillions"],
                "tierSub12Pct": fleet_power["tierSharesPct"]["sub12"],
                "tier12_19Pct": fleet_power["tierSharesPct"]["j12_19"],
                "tier19_26Pct": fleet_power["tierSharesPct"]["j19_26"],
                "tierOver26Pct": fleet_power["tierSharesPct"]["over26"],
                "costL1NetAvg": round(cost_l1_net_avg, 0),
                "costL3NetTotal": round(cost_l3_net_total, 0),
                "costToPriceRatio": round(cost_to_price, 3),
                "costS19j005": round(cost_s19j_005, 0),
                "costS19xp005": round(cost_s19xp_005, 0),
                "costMain16_005": round(cost_main16_005, 0),
                "costMain16_0035": round(cost_main16_0035, 0),
                "costHydro89_0035": round(cost_hydro89_0035, 0),
                "dailyCashflowMarginM": round(daily_net_cashflow_m, 2),
            }
        )

    if active_cap_start is not None and series:
        capitulation_zones.append([active_cap_start, series[-1]["date"]])

    # 6. Summarize difficulty & pool concentration
    latest_row = series[-1]
    ath_diff_ep = max(difficulty_epochs, key=lambda x: x["difficultyT"])
    now_ts = int(datetime.now(timezone.utc).timestamp())
    days_since_diff_ath = max(0, int((now_ts - ath_diff_ep["timestamp"]) / 86400))
    curr_diff_t = curr_diff_raw / 1e12
    drawdown_from_diff_ath_pct = ((curr_diff_t - ath_diff_ep["difficultyT"]) / ath_diff_ep["difficultyT"]) * 100.0

    ath_hr_7d_row = max(series, key=lambda x: x["hashrate7dEH"])
    hr_drawdown_pct = ((latest_row["hashrate7dEH"] - ath_hr_7d_row["hashrate7dEH"]) / ath_hr_7d_row["hashrate7dEH"]) * 100.0

    ath_price_row = max(series, key=lambda x: x["priceUSD"])
    price_drawdown_pct = ((latest_row["priceUSD"] - ath_price_row["priceUSD"]) / ath_price_row["priceUSD"]) * 100.0

    diff_summary = {
        "currentDifficultyT": round(curr_diff_t, 3),
        "athDifficultyT": ath_diff_ep["difficultyT"],
        "athDifficultyDate": ath_diff_ep["date"],
        "drawdownFromAthPct": round(drawdown_from_diff_ath_pct, 2),
        "daysSinceAth": days_since_diff_ath,
        "lastEpochChangePct": difficulty_epochs[-1]["changePct"],
        "lastEpochDate": difficulty_epochs[-1]["date"],
        "lastEpochHeight": difficulty_epochs[-1]["height"],
        "currentNegativeStreak": difficulty_epochs[-1]["negativeStreak"],
        "nextRetarget": {
            "progressPercent": round(float(diff_adj_live.get("progressPercent", 0.0)), 2),
            "estimatedChangePct": round(float(diff_adj_live.get("difficultyChange", 0.0)), 2),
            "remainingBlocks": int(diff_adj_live.get("remainingBlocks", 0)),
            "estimatedRetargetDate": ts_to_date(float(diff_adj_live.get("estimatedRetargetDate", now_ts * 1000)) / 1000.0),
            "previousRetargetPct": round(float(diff_adj_live.get("previousRetarget", 0.0)), 2),
        },
    }

    # Process top mining pools (30D block count share)
    pool_list_raw = pools_1m.get("pools", [])
    total_blocks_1m = sum(int(p.get("blockCount", 0)) for p in pool_list_raw) or 1
    top_pools = []
    other_blocks = 0
    for idx, p in enumerate(pool_list_raw):
        bc = int(p.get("blockCount", 0))
        if idx < 7:
            top_pools.append(
                {
                    "name": p.get("name", "Unknown"),
                    "slug": p.get("slug", ""),
                    "blockCount": bc,
                    "sharePct": round((bc / total_blocks_1m) * 100.0, 2),
                }
            )
        else:
            other_blocks += bc
    if other_blocks > 0:
        top_pools.append(
            {
                "name": "其他中小矿池合计 (Others)",
                "slug": "others",
                "blockCount": other_blocks,
                "sharePct": round((other_blocks / total_blocks_1m) * 100.0, 2),
            }
        )
    top3_pool_share = round(sum(p["sharePct"] for p in top_pools[:3]), 2)

    stage_diagnosis = evaluate_bearish_stage(latest_row, diff_summary)

    output_payload = {
        "schemaVersion": "1.0.0",
        "generatedAtUTC": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "coverageStart": series[0]["date"],
        "coverageEnd": series[-1]["date"],
        "totalDays": len(series),
        "summary": {
            "spotPriceUSD": latest_row["priceUSD"],
            "athPriceUSD": ath_price_row["priceUSD"],
            "athPriceDate": ath_price_row["date"],
            "priceDrawdownFromAthPct": round(price_drawdown_pct, 2),
            "hashrate7dEH": latest_row["hashrate7dEH"],
            "hashrate30dEH": latest_row["hashrate30dEH"],
            "hashrate60dEH": latest_row["hashrate60dEH"],
            "athHashrate7dEH": ath_hr_7d_row["hashrate7dEH"],
            "athHashrateDate": ath_hr_7d_row["date"],
            "hashrateDrawdownPct": round(hr_drawdown_pct, 2),
            "hashRibbonCapitulation": latest_row["hashRibbonCap"],
            "hashpriceUSD": latest_row["hashpriceUSD"],
            "hashpriceBTC": latest_row["hashpriceBTC"],
            "puellMultiple": latest_row["puellMultiple"],
            "blockRewardBTC": latest_row["blockRewardBTC"],
            "feeSharePct": latest_row["feeSharePct"],
            "powerBestGW": latest_row["powerBestGW"],
            "powerLowerGW": latest_row["powerLowerGW"],
            "powerUpperGW": latest_row["powerUpperGW"],
            "annualizedTWh": latest_row["annualizedTWh"],
            "impliedFleetEffJTH": latest_row["fleetEffJTH"],
            "impliedActiveRigsM": latest_row["activeRigsM"],
            "costL1NetAvgUSD": latest_row["costL1NetAvg"],
            "costL3NetTotalUSD": latest_row["costL3NetTotal"],
            "costToPriceRatio": latest_row["costToPriceRatio"],
            "costMain16At005USD": latest_row["costMain16_005"],
            "costMain16At0035USD": latest_row["costMain16_0035"],
            "costHydro89At0035USD": latest_row["costHydro89_0035"],
            "dailyCashflowMarginM": latest_row["dailyCashflowMarginM"],
            "top3PoolSharePct": top3_pool_share,
        },
        "stageDiagnosis": stage_diagnosis,
        "difficultySummary": diff_summary,
        "miningPools30d": {
            "totalBlocks": total_blocks_1m,
            "top3ConcentrationPct": top3_pool_share,
            "pools": top_pools,
        },
        "capitulationZones": capitulation_zones,
        "difficultyEpochs": difficulty_epochs,
        "dailySeries": series,
    }

    SNAPSHOT_DIR.mkdir(parents=True, exist_ok=True)
    PUBLIC_DATA_DIR.mkdir(parents=True, exist_ok=True)

    out_file = SNAPSHOT_DIR / "mining_timeseries.json"
    out_file.write_text(json.dumps(output_payload, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

    # Sync snapshots and catalogs to public/data for Vite dev & static GitHub Pages build
    shutil.copy2(out_file, PUBLIC_DATA_DIR / "mining_timeseries.json")
    for cat_file in CATALOG_DIR.glob("*.json"):
        shutil.copy2(cat_file, PUBLIC_DATA_DIR / cat_file.name)

    print(
        f"[ETL] Success! Wrote {len(series)} daily rows ({series[0]['date']} -> {series[-1]['date']}). "
        f"Spot=${latest_row['priceUSD']:,.0f}, Diff={curr_diff_t:.2f}T ({drawdown_from_diff_ath_pct:+.1f}% from ATH), "
        f"Hashprice=${latest_row['hashpriceUSD']:.2f}/PH/d, Puell={latest_row['puellMultiple']:.3f}, "
        f"Stage={stage_diagnosis['currentStage']}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
