#!/usr/bin/env python3
"""
Generate Daily Bearish-Reflexivity & Miner Capitulation Diagnosis Briefing.

- Always creates a deterministic quantitative diagnosis from mining_timeseries.json.
- When running inside GitHub Actions with `permissions: models: read` and `GITHUB_TOKEN`
  (or locally if GITHUB_MODELS_TOKEN is provided), queries GitHub Models
  (`https://models.github.ai/inference/chat/completions`) for an institutional-grade
  narrative update with zero external LLM API billing.
- Gracefully falls back to the deterministic engine if rate-limited or offline.
"""

from __future__ import annotations
from datetime import datetime, timezone
import json
import os
from pathlib import Path
import shutil
from typing import Any
import urllib.request

SCRIPT_DIR = Path(__file__).resolve().parent
REPO_ROOT = SCRIPT_DIR.parent
SNAPSHOT_DIR = REPO_ROOT / "data" / "snapshots"
PUBLIC_DATA_DIR = REPO_ROOT / "public" / "data"


def build_deterministic_briefing(ts_data: dict[str, Any]) -> dict[str, Any]:
    s = ts_data["summary"]
    diff = ts_data["difficultySummary"]
    stage = ts_data["stageDiagnosis"]

    price = s["spotPriceUSD"]
    hp = s["hashpriceUSD"]
    puell = s["puellMultiple"]
    cost_l3 = s["costL3NetTotalUSD"]
    cost_16_005 = s["costMain16At005USD"]
    cost_16_0035 = s["costMain16At0035USD"]
    cost_hydro = s["costHydro89At0035USD"]
    ratio = s["costToPriceRatio"]

    # Determine which hardware tiers are underwater at $0.05/kWh ($1.20/kW-day -> 24 * eta * 0.05)
    underwater_tiers = []
    for label, eta in [
        ("S19j Pro (29.5 J/TH)", 29.5),
        ("S19 XP (21.5 J/TH)", 21.5),
        ("S21 / M60S (17.5 J/TH)", 17.5),
        ("16 J/TH 现役主力机队", 16.0),
        ("S21 XP (13.5 J/TH)", 13.5),
    ]:
        if hp < 24.0 * eta * 0.05:
            underwater_tiers.append(label)

    underwater_summary = (
        "、".join(underwater_tiers) if underwater_tiers else "仅 >32 J/TH 老旧机型"
    )

    headline = (
        f"{stage['stageLabel']}：现价 ${price:,.0f} 深度倒挂全网总成本 ${cost_l3:,.0f} "
        f"({ratio:.2f}x)，Hashprice 压至 ${hp:.2f}/PH/天"
    )

    bullets = [
        (
            f"【成本底伪命题验证】按当前协议难度 {diff['currentDifficultyT']:.2f} T 测算，"
            f"全网估算总生产成本约 ${cost_l3:,.0f}/BTC（成本/市价比 {ratio:.2f}x），"
            f"16 J/TH 主流机队在 $0.05/kWh 工业电价下的静态电费线为 ${cost_16_005:,.0f}；"
            f"但随着难度较峰值 {diff['athDifficultyT']:.2f} T 已回撤 {diff['drawdownFromAthPct']:+.1f}%（连续 {diff['daysSinceAth']} 天未创新高），"
            f"该电费线已较难度峰值期自动下移。"
        ),
        (
            f"【关机击穿截面】当前实时 Hashprice 为 ${hp:.2f}/PH/天，在 $0.05/kWh 基准电价下，"
            f"{underwater_summary} 均已击穿现金电费盈亏平衡线；仅锁定 $0.035/kWh 低价 PPA 的高效机队"
            f"（L1 电费约 ${cost_16_0035:,.0f}）及 <10 J/TH 水冷新旗舰（L1 电费约 ${cost_hydro:,.0f}）维持正毛利。"
        ),
        (
            f"【负反馈下一观测锚点】Puell Multiple 当前为 {puell:.3f}（<0.60 为历史全行业现金流断裂区），"
            f"本轮难度周期进度 {diff['nextRetarget']['progressPercent']:.1f}%（预计下次调幅 {diff['nextRetarget']['estimatedChangePct']:+.2f}%）。"
            f"若全网难度进一步出清 25%，16 J/TH 低电价机队边际电费支撑将自动坍塌至 ${cost_16_0035 * 0.75:,.0f} 附近。"
        ),
    ]

    return {
        "generatedAtUTC": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "engine": "deterministic-rule-engine",
        "modelUsed": None,
        "stage": stage["currentStage"],
        "headline": headline,
        "bullets": bullets,
        "watchMetrics": {
            "nextDifficultyEstPct": diff["nextRetarget"]["estimatedChangePct"],
            "nextRetargetDate": diff["nextRetarget"]["estimatedRetargetDate"],
            "simulated25PctFlushL1FloorUSD": round(cost_16_0035 * 0.75, 0),
            "simulated40PctFlushHydroFloorUSD": round(cost_hydro * 0.60, 0),
        },
    }


def try_github_models_enrichment(base_briefing: dict[str, Any], ts_data: dict[str, Any]) -> dict[str, Any]:
    token = os.environ.get("GITHUB_MODELS_TOKEN") or os.environ.get("GITHUB_TOKEN")
    if not token or os.environ.get("ENABLE_GITHUB_MODELS", "").lower() not in ("1", "true", "yes"):
        return base_briefing

    model_id = os.environ.get("GITHUB_MODEL_ID", "openai/gpt-4.1-mini")
    s = ts_data["summary"]
    diff = ts_data["difficultySummary"]
    stage = ts_data["stageDiagnosis"]

    prompt_context = {
        "spotPriceUSD": s["spotPriceUSD"],
        "hashrate7dEH": s["hashrate7dEH"],
        "difficultyT": diff["currentDifficultyT"],
        "diffDrawdownFromAthPct": diff["drawdownFromAthPct"],
        "daysSinceDiffAth": diff["daysSinceAth"],
        "lastEpochChangePct": diff["lastEpochChangePct"],
        "nextRetargetEstPct": diff["nextRetarget"]["estimatedChangePct"],
        "hashpriceUSD": s["hashpriceUSD"],
        "puellMultiple": s["puellMultiple"],
        "hashRibbonCapitulation": s["hashRibbonCapitulation"],
        "costL3NetTotalUSD": s["costL3NetTotalUSD"],
        "costMain16At005USD": s["costMain16At005USD"],
        "costHydro89At0035USD": s["costHydro89At0035USD"],
        "costToPriceRatio": s["costToPriceRatio"],
        "currentStage": stage["stageLabel"],
    }

    system_msg = (
        "你是一位专注于比特币PoW挖矿微观经济学与李嘉图地租负反馈机制的机构空头研究员。"
        "请基于传入的精确链上截面JSON，输出严格的JSON对象：{\"headline\": \"一句话核心诊断(60字内)\", "
        "\"bullets\": [\"要点1(围绕成本倒挂与关机梯队)\", \"要点2(围绕难度出清与算力棘轮/AI分流)\", \"要点3(围绕若难度再跌25%-40%后的动态L1成本下移锚点)\"]}。"
        "严禁编造未提供的数字，语气客观冷峻、数据驱动。"
    )

    body = json.dumps(
        {
            "model": model_id,
            "temperature": 0.2,
            "response_format": {"type": "json_object"},
            "messages": [
                {"role": "system", "content": system_msg},
                {"role": "user", "content": json.dumps(prompt_context, ensure_ascii=False)},
            ],
        }
    ).encode("utf-8")

    req = urllib.request.Request(
        "https://models.github.ai/inference/chat/completions",
        data=body,
        headers={
            "Authorization": f"Bearer {token}",
            "Content-Type": "application/json",
            "Accept": "application/json",
        },
        method="POST",
    )

    try:
        with urllib.request.urlopen(req, timeout=20) as resp:
            res_json = json.loads(resp.read().decode("utf-8"))
            content = res_json["choices"][0]["message"]["content"]
            parsed = json.loads(content)
            if isinstance(parsed.get("headline"), str) and isinstance(parsed.get("bullets"), list) and len(parsed["bullets"]) >= 2:
                base_briefing["headline"] = parsed["headline"]
                base_briefing["bullets"] = parsed["bullets"][:3]
                base_briefing["engine"] = "github-models-ai"
                base_briefing["modelUsed"] = model_id
                print(f"[AI Briefing] Enriched via GitHub Models ({model_id}).")
    except Exception as exc:
        print(f"[AI Briefing] GitHub Models skipped/fallback to deterministic engine: {exc}")

    return base_briefing


def main() -> int:
    ts_path = SNAPSHOT_DIR / "mining_timeseries.json"
    ts_data = json.loads(ts_path.read_text(encoding="utf-8"))

    briefing = build_deterministic_briefing(ts_data)
    briefing = try_github_models_enrichment(briefing, ts_data)

    out_path = SNAPSHOT_DIR / "ai_cycle_briefing.json"
    out_path.write_text(json.dumps(briefing, ensure_ascii=False, indent=2), encoding="utf-8")

    PUBLIC_DATA_DIR.mkdir(parents=True, exist_ok=True)
    shutil.copy2(out_path, PUBLIC_DATA_DIR / "ai_cycle_briefing.json")
    print(f"[AI Briefing] Wrote {out_path} (engine={briefing['engine']}).")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
