#!/usr/bin/env python3
"""
Cambridge CBECI-style Bottom-Up Profitable ASIC Basket Power & Active Fleet Engine.

Implements Marc Bevand / CCAF's hybrid top-down + bottom-up methodology:
1. Filters SHA-256 ASIC models released on or before date t and within active service life (<= 5.5 years).
2. Evaluates each model's electricity breakeven threshold:
       Breakeven_Hashprice (USD/PH/day) = 24 * efficiency(W/TH) * elec_price(USD/kWh)
3. Forms the active profitable basket where spot Hashprice >= Breakeven_Hashprice.
   (When spot Hashprice crashes below all models at standard $0.05/kWh, models profitable
   under low-cost PPA $0.032/kWh remain as the survivor core.)
4. Computes:
   - Lower Bound Power (GW): 100% most efficient active model, PUE = 1.01
   - Best-Guess Power (GW) & Annualized Energy (TWh/yr): age/market-weighted efficiency, PUE = 1.10
   - Upper Bound Power (GW): 100% marginal (least efficient still-profitable) model, PUE = 1.20
   - Implied Active Rig Count (millions): Network Hashrate / weighted mean single-rig TH/s
   - Active Fleet Efficiency Tier Shares (%)
"""

from __future__ import annotations
from datetime import datetime
from typing import Any


def parse_date(date_str: str) -> datetime:
    return datetime.strptime(date_str, "%Y-%m-%d")


def compute_daily_fleet_and_power(
    date_str: str,
    hashrate_eh: float,
    hashprice_usd_ph_day: float,
    asic_models: list[dict[str, Any]],
    default_elec_usd_kwh: float = 0.05,
    ppa_floor_elec_usd_kwh: float = 0.032,
    max_age_years: float = 5.5,
) -> dict[str, Any]:
    """Compute CBECI-style GW bounds, fleet efficiency, and active rig count for a single day."""
    dt = parse_date(date_str)

    # 1. Filter released models within service window
    released = []
    for m in asic_models:
        rel_dt = parse_date(m["releaseDate"])
        if rel_dt <= dt:
            age_years = (dt - rel_dt).days / 365.25
            if age_years <= max_age_years:
                released.append((m, age_years))

    if not released:
        # Fallback to earliest model in catalog
        earliest = min(asic_models, key=lambda x: x["releaseDate"])
        released = [(earliest, 1.0)]

    # Best technically available hardware on date t (for theoretical Lower Bound)
    most_efficient_model = min(released, key=lambda pair: pair[0]["efficiencyJTH"])[0]
    eta_min = float(most_efficient_model["efficiencyJTH"])

    # 2. Profitable basket at default global industrial rate ($0.05/kWh)
    profitable = []
    for m, age_yr in released:
        breakeven_hp = 24.0 * float(m["efficiencyJTH"]) * default_elec_usd_kwh
        if hashprice_usd_ph_day >= breakeven_hp:
            profitable.append((m, age_yr))

    # Fallback during extreme capitulation: low-cost PPA ($0.032/kWh) survivors
    if not profitable:
        for m, age_yr in released:
            breakeven_ppa = 24.0 * float(m["efficiencyJTH"]) * ppa_floor_elec_usd_kwh
            if hashprice_usd_ph_day >= breakeven_ppa:
                profitable.append((m, age_yr))

    # Ultimate survivor floor: top 2 most efficient released models
    if not profitable:
        sorted_by_eff = sorted(released, key=lambda pair: pair[0]["efficiencyJTH"])
        profitable = sorted_by_eff[:2]

    # Least efficient still-profitable rig (for theoretical Upper Bound)
    marginal_model = max(profitable, key=lambda pair: pair[0]["efficiencyJTH"])[0]
    eta_max_prof = float(marginal_model["efficiencyJTH"])

    # 3. Age & ramp-up weighting across profitable basket
    # New chips take ~4-6 months to ramp wafer supply, peak at 0.5-3.0 yrs, then decay toward 5.5 yrs
    weighted_items = []
    total_w = 0.0
    for m, age_yr in profitable:
        ramp = min(1.0, 0.25 + age_yr / 0.5)
        decay = max(0.12, 1.0 - max(0.0, age_yr - 2.2) / (max_age_years - 1.5))
        # Profitability margin factor: rigs closer to shutdown experience partial curtailment
        breakeven_hp = 24.0 * float(m["efficiencyJTH"]) * default_elec_usd_kwh
        margin_factor = 1.0 if hashprice_usd_ph_day >= breakeven_hp * 1.15 else 0.55
        w = float(m.get("marketWeight", 1.0)) * ramp * decay * margin_factor
        weighted_items.append((m, w))
        total_w += w

    if total_w <= 0:
        total_w = 1.0

    # Weighted harmonic/arithmetic fleet aggregates:
    # Since w_i represents share of active network hashrate contributed by model i:
    # Total power per EH/s is proportional to sum(share_i * eta_i)
    # Total rig count per EH/s is sum(share_i / rig_hashrate_TH_i) * 1e6
    fleet_eff_jth = 0.0
    rigs_per_eh = 0.0
    tier_shares = {
        "sub12": 0.0,     # < 12 J/TH (2025-2026 hydro/next-gen)
        "j12_19": 0.0,    # 12 - 19 J/TH (S21 / M60 / CleanSpark mainstream)
        "j19_26": 0.0,    # 19 - 26 J/TH (S19 XP / S19k Pro)
        "over26": 0.0,    # > 26 J/TH (S19j Pro / M30S / S9 legacy)
    }

    for m, w in weighted_items:
        share = w / total_w
        eta = float(m["efficiencyJTH"])
        rig_th = float(m["hashrateTH"])
        fleet_eff_jth += share * eta
        rigs_per_eh += share * (1_000_000.0 / rig_th)

        if eta < 12.0:
            tier_shares["sub12"] += share * 100.0
        elif eta <= 19.0:
            tier_shares["j12_19"] += share * 100.0
        elif eta <= 26.0:
            tier_shares["j19_26"] += share * 100.0
        else:
            tier_shares["over26"] += share * 100.0

    # 4. Power bounds in GW:
    # 1 EH/s = 10^6 TH/s; 10^6 TH/s * eta (W/TH) = 10^6 * eta W = (eta / 1000) GW
    pue_lower = 1.01
    pue_best = 1.10
    pue_upper = 1.20

    power_lower_gw = (hashrate_eh * eta_min * pue_lower) / 1000.0
    power_best_gw = (hashrate_eh * fleet_eff_jth * pue_best) / 1000.0
    power_upper_gw = max(power_best_gw, (hashrate_eh * eta_max_prof * pue_upper) / 1000.0)
    annualized_twh = power_best_gw * 8.76  # 8,760 hours/year -> GW * 8.76 = TWh/year

    active_rigs_millions = (hashrate_eh * rigs_per_eh) / 1_000_000.0
    implied_avg_rig_th = (1_000_000.0 / rigs_per_eh) if rigs_per_eh > 0 else 150.0

    return {
        "powerLowerGW": round(power_lower_gw, 2),
        "powerBestGW": round(power_best_gw, 2),
        "powerUpperGW": round(power_upper_gw, 2),
        "annualizedTWh": round(annualized_twh, 2),
        "fleetEffJTH": round(fleet_eff_jth, 2),
        "marginalEffJTH": round(eta_max_prof, 1),
        "bestTechEffJTH": round(eta_min, 1),
        "activeRigsMillions": round(active_rigs_millions, 3),
        "avgRigHashrateTH": round(implied_avg_rig_th, 1),
        "tierSharesPct": {k: round(v, 1) for k, v in tier_shares.items()},
    }
