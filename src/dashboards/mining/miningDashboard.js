import { fmtNum, fmtPct, fmtUSD } from '../../core/chartTheme.js';
import { fetchLiveOverlay } from '../../core/liveFeed.js';
import { renderAllMiningCharts } from './miningCharts.js';
import { initReflexivitySandbox } from './reflexivitySandbox.js';

async function loadJson(relPath) {
  const res = await fetch(relPath);
  if (!res.ok) {
    throw new Error(`Failed to load ${relPath}: HTTP ${res.status}`);
  }
  return res.json();
}

export async function renderMiningDashboard(container) {
  const [tsData, briefing, asicCatalog, minersCatalog, cyclesCatalog] = await Promise.all([
    loadJson('./data/mining_timeseries.json'),
    loadJson('./data/ai_cycle_briefing.json'),
    loadJson('./data/asic_models.json'),
    loadJson('./data/public_miners.json'),
    loadJson('./data/bear_cycles.json'),
  ]);

  const state = {
    rangeKey: '3Y',
    useLogScale: true,
    hashpriceUnit: 'USD',
    hardwareSubView: 'asic_price',
    liveSpotUSD: tsData.summary.spotPriceUSD,
    liveHashpriceUSD: tsData.summary.hashpriceUSD,
    liveCostToPriceRatio: tsData.summary.costToPriceRatio,
    nextRetarget: tsData.difficultySummary.nextRetarget,
  };

  const s = tsData.summary;
  const diff = tsData.difficultySummary;
  const stageDiag = tsData.stageDiagnosis;
  const sector = minersCatalog.sectorHighlights;
  const totalAiMW = minersCatalog.miners.reduce((acc, m) => acc + (m.aiPivotMW || 0), 0);

  // Build 4-Stage Stepper HTML
  const stageCardsHtml = cyclesCatalog.stages
    .map((st) => {
      const isCurrent = st.stage === stageDiag.currentStage;
      const isPassed = st.stage < stageDiag.currentStage;
      return `
        <div class="stage-card ${isCurrent ? 'is-current' : ''} ${isPassed ? 'is-passed' : ''}">
          <div class="stage-card-head">
            <span class="stage-card-title">${st.shortTitle}</span>
            <span class="stage-pill">${isCurrent ? '当前所处阶段' : isPassed ? '已击穿通过' : '后续观察'}</span>
          </div>
          <p class="stage-card-desc">${st.implication}</p>
        </div>
      `;
    })
    .join('');

  const triggersHtml = stageDiag.triggers
    .map(
      (tr) => `
      <div class="trigger-chip ${tr.active ? 'is-triggered' : ''}">
        <span class="trigger-name">${tr.label}</span>
        <span class="trigger-val">${tr.currentValue}</span>
      </div>
    `
    )
    .join('');

  const briefingBulletsHtml = (briefing.bullets || []).map((b) => `<li>${b}</li>`).join('');

  const minerRowsHtml = minersCatalog.miners
    .map((m) => {
      const spotBelowL1 = state.liveSpotUSD < m.l1DirectEnergyCostUSD;
      const spotBelowL2 = state.liveSpotUSD < m.l2CorporateCashCostUSD;
      let statusHtml = '<span class="status-badge online">覆盖现金成本</span>';
      if (spotBelowL1) {
        statusHtml = '<span class="status-badge shutdown">跌破L1纯电费</span>';
      } else if (spotBelowL2) {
        statusHtml = '<span class="status-badge stress">跌破L2流血/抛储</span>';
      }
      return `
        <tr>
          <td><strong>${m.ticker}</strong> · ${m.name}</td>
          <td class="num">${fmtNum(m.energizedHashrateEH, 1)} EH/s</td>
          <td class="num">${fmtNum(m.fleetEfficiencyWTH, 1)} W/TH</td>
          <td class="num"><strong>${fmtUSD(m.l1DirectEnergyCostUSD)}</strong></td>
          <td class="num">${fmtUSD(m.l2CorporateCashCostUSD)}</td>
          <td class="num" style="color:var(--text-muted);">${fmtUSD(m.l4AllInAccountingCostUSD)}</td>
          <td>${statusHtml}</td>
          <td class="num text-amber"><strong>${m.aiPivotMW} MW</strong> (${m.aiRevenueSharePct}%)</td>
          <td style="font-size:11.8px;color:var(--text-secondary);max-width:310px;">${m.treasuryPolicy}</td>
        </tr>
      `;
    })
    .join('');

  container.innerHTML = `
    <!-- 顶部驾驶舱：AI周期诊断 + 熊市四阶段负反馈状态机 -->
    <section class="panel stage-cockpit" id="section-stage-cockpit">
      <div class="panel-header" style="margin-bottom:0;">
        <div class="panel-title-group">
          <h2>看空负反馈传导驾驶舱 · ${stageDiag.stageLabel}</h2>
          <p class="panel-subtitle">
            基于协议数学恒等式自动评估 6 大链上出清触发器（已激活 <strong>${stageDiag.activeTriggerCount}/${stageDiag.totalTriggers}</strong> 项看空压力信号）
          </p>
        </div>
        <div class="panel-toolbar">
          <button
            type="button"
            class="btn-methodology"
            id="btn-meth-cockpit"
            data-methodology-key="stage_cockpit"
          >
            ⓘ 四阶段状态机与触发器逻辑
          </button>
        </div>
      </div>

      <div class="briefing-banner">
        <div class="briefing-top">
          <h3 class="briefing-headline">${briefing.headline}</h3>
          <span class="engine-tag">
            ${briefing.engine === 'github-models-ai' ? `GitHub Models AI (${briefing.modelUsed})` : '链上确定性规则诊断引擎'}
          </span>
        </div>
        <ul class="briefing-bullets">${briefingBulletsHtml}</ul>
      </div>

      <div class="stage-stepper">${stageCardsHtml}</div>
      <div class="trigger-strip">${triggersHtml}</div>
    </section>

    <!-- 核心实时 KPI 矩阵 -->
    <section class="kpi-grid" aria-label="核心链上与成本实时指标">
      <article class="kpi-card">
        <div class="kpi-label">
          <span>BTC 现货价格 (Spot)</span>
          <span class="mono text-bear">${fmtPct(s.priceDrawdownFromAthPct, 1)} vs ATH</span>
        </div>
        <div class="kpi-value" id="kpi-spot-price">${fmtUSD(state.liveSpotUSD, 0)}</div>
        <div class="kpi-delta">本轮峰值 ${fmtUSD(s.athPriceUSD, 0)} (${s.athPriceDate})</div>
      </article>

      <article class="kpi-card">
        <div class="kpi-label">
          <span>全网算力 (7D MA)</span>
          <span class="mono ${s.hashRibbonCapitulation ? 'text-bear' : 'text-bull'}">
            ${s.hashRibbonCapitulation ? '丝带死叉投降' : '30D >= 60D'}
          </span>
        </div>
        <div class="kpi-value">${fmtNum(s.hashrate7dEH, 1)} EH/s</div>
        <div class="kpi-delta">峰值 ${fmtNum(s.athHashrate7dEH, 0)} EH/s (${fmtPct(s.hashrateDrawdownPct, 1)})</div>
      </article>

      <article class="kpi-card">
        <div class="kpi-label">
          <span>协议挖矿难度 (Difficulty)</span>
          <span class="mono text-bear">${diff.daysSinceAth} 天未创新高</span>
        </div>
        <div class="kpi-value">${fmtNum(diff.currentDifficultyT, 2)} T</div>
        <div class="kpi-delta">上轮调幅 ${fmtPct(diff.lastEpochChangePct, 2)} · 较峰值 ${fmtPct(diff.drawdownFromAthPct, 1)}</div>
      </article>

      <article class="kpi-card">
        <div class="kpi-label">
          <span>实时算力价格 (Hashprice)</span>
          <span class="mono">Puell ${fmtNum(s.puellMultiple, 3)}</span>
        </div>
        <div class="kpi-value text-amber" id="kpi-hashprice">${fmtUSD(state.liveHashpriceUSD, 2)}</div>
        <div class="kpi-delta">USD / PH / 天 · 手续费占比仅 ${fmtNum(s.feeSharePct, 2)}%</div>
      </article>

      <article class="kpi-card">
        <div class="kpi-label">
          <span>全网总成本 vs 16J主力电费</span>
          <span class="mono text-bear" id="kpi-cost-ratio">${fmtNum(state.liveCostToPriceRatio, 2)}x 倒挂</span>
        </div>
        <div class="kpi-value">${fmtUSD(s.costL3NetTotalUSD, 0)}</div>
        <div class="kpi-delta">16 J/TH 现役电费线: ${fmtUSD(s.costMain16At005USD, 0)} (@$0.05)</div>
      </article>

      <article class="kpi-card">
        <div class="kpi-label">
          <span>仿剑桥 CBECI 实时耗电功率</span>
          <span class="mono">在网 ~${fmtNum(s.impliedActiveRigsM, 2)}M 台</span>
        </div>
        <div class="kpi-value text-bull">${fmtNum(s.powerBestGW, 2)} GW</div>
        <div class="kpi-delta">年化 ${fmtNum(s.annualizedTWh, 1)} TWh · 机队均效 ${fmtNum(s.impliedFleetEffJTH, 1)} J/TH</div>
      </article>
    </section>

    <!-- 模块一（特色核心交互）：价格决定成本 / 负反馈螺旋压力测试沙盘 -->
    <section class="panel" id="section-reflexivity-sandbox">
      <div class="panel-header">
        <div class="panel-title-group">
          <h2>模块一 · “价格决定成本”负反馈螺旋与边际电费塌陷推演沙盘</h2>
          <p class="panel-subtitle">
            拖动目标币价、难度回撤（老机拔电 + AI 算力分流）与电价参数，实证检验“4万–8万挖矿成本铁底”如何随去拥挤化向下坍塌
          </p>
        </div>
        <div class="panel-toolbar">
          <div class="preset-row">
            <button type="button" class="btn-preset" id="preset-current">当前链上截面 (0%)</button>
            <button type="button" class="btn-preset" id="preset-stage2">阶段二抛储 ($35k / -20%难度)</button>
            <button type="button" class="btn-preset" id="preset-stage3">阶段三出清+AI虹吸 ($25k / -35%难度)</button>
            <button type="button" class="btn-preset" id="preset-spiral">极端负反馈螺旋 ($16k / -50%难度)</button>
          </div>
          <button type="button" class="btn-methodology" data-methodology-key="reflexivity_sandbox">
            ⓘ 公式与棘轮粘性局限
          </button>
        </div>
      </div>

      <div class="sandbox-layout">
        <div class="sandbox-controls">
          <div class="control-field">
            <div class="control-label-row">
              <label for="slider-sim-price">假设 BTC 下探目标价</label>
              <span class="slider-readout" id="readout-sim-price">$45,000</span>
            </div>
            <input type="range" id="slider-sim-price" min="12000" max="100000" step="500" />
          </div>

          <div class="control-field">
            <div class="control-label-row">
              <label for="slider-sim-diff-drop">全网难度回撤 / AI分流算力退出</label>
              <span class="slider-readout" id="readout-sim-diff">-25%</span>
            </div>
            <input type="range" id="slider-sim-diff-drop" min="-65" max="15" step="1" />
          </div>

          <div class="control-field">
            <div class="control-label-row">
              <label for="slider-sim-elec">普通工业/第三方托管电价</label>
              <span class="slider-readout" id="readout-sim-elec">$0.050/kWh</span>
            </div>
            <input type="range" id="slider-sim-elec" min="0.025" max="0.090" step="0.005" />
          </div>

          <div class="control-field">
            <div class="control-label-row">
              <label for="slider-sim-ppa">自建低成本 PPA / 伴生气电价</label>
              <span class="slider-readout" id="readout-sim-ppa">$0.035/kWh</span>
            </div>
            <input type="range" id="slider-sim-ppa" min="0.020" max="0.055" step="0.005" />
          </div>

          <div style="font-size:12px;color:var(--text-muted);line-height:1.5;border-top:1px solid var(--border-subtle);padding-top:10px;">
            <strong>物理定律提示：</strong>由于比特币每日固定产出约 450 BTC（零价格弹性供给），难度每下降 30%，所有未关机矿机的单币电费成本<strong>严格同步自动下降 30%</strong>。
          </div>
        </div>

        <div>
          <div class="sandbox-summary-strip">
            <div class="sandbox-stat">
              <div class="sandbox-stat-label">模拟情景 Hashprice</div>
              <div class="sandbox-stat-val" id="sim-stat-hashprice">—</div>
            </div>
            <div class="sandbox-stat">
              <div class="sandbox-stat-label">16 J/TH 主力机队新 L1 电费带 (PPA–工业)</div>
              <div class="sandbox-stat-val" id="sim-stat-main16">—</div>
            </div>
            <div class="sandbox-stat">
              <div class="sandbox-stat-label">2026 水冷新旗舰极限 L1 现金底</div>
              <div class="sandbox-stat-val" id="sim-stat-hydro">—</div>
            </div>
          </div>

          <div id="chart-sandbox-collapse" class="chart-canvas-compact" style="margin-bottom:14px;"></div>

          <div class="table-scroll">
            <table class="data-table" id="sandbox-cohort-table">
              <thead>
                <tr>
                  <th>代表矿机梯队与硬件参数</th>
                  <th class="num">关机 Hashprice</th>
                  <th class="num">当前难度电费</th>
                  <th class="num">模拟出清工业电费</th>
                  <th class="num">模拟出清 PPA 电费</th>
                  <th class="num">单机日净利</th>
                  <th>开机 / 拔电状态</th>
                </tr>
              </thead>
              <tbody id="sandbox-cohort-tbody"></tbody>
            </table>
          </div>
        </div>
      </div>
    </section>

    <!-- 全局图表时间跨度与坐标轴控制栏 -->
    <section class="panel" style="padding:12px 18px;">
      <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;">
        <div style="font-size:13px;font-weight:600;color:var(--text-secondary);">
          历史周期图表全局联动控制器（覆盖 2018 S9投降、2021 清退暴跌、2022 算力棘轮与 2025–2026 AI 虹吸周期）
        </div>
        <div class="panel-toolbar">
          <div class="segmented-group" id="ctrl-timeframe" role="group" aria-label="图表时间跨度">
            <button type="button" class="seg-btn" data-range="1Y">1Y</button>
            <button type="button" class="seg-btn is-active" data-range="3Y">3Y</button>
            <button type="button" class="seg-btn" data-range="5Y">5Y</button>
            <button type="button" class="seg-btn" data-range="ALL">ALL (2017–2026)</button>
          </div>
          <div class="segmented-group" id="ctrl-scale" role="group" aria-label="对数或线性坐标轴">
            <button type="button" class="seg-btn is-active" data-scale="log">对数轴 (Log)</button>
            <button type="button" class="seg-btn" data-scale="linear">线性轴 (Linear)</button>
          </div>
        </div>
      </div>
    </section>

    <!-- 模块二：四级成本走廊 vs 比特币现价 & 上市矿企财报拆解 -->
    <section class="panel" id="section-cost-pyramid">
      <div class="panel-header">
        <div class="panel-title-group">
          <h2>模块二 · 四级动态挖矿成本走廊 vs 现货价格 &amp; 美股矿企财报成本拆解</h2>
          <p class="panel-subtitle">
            复盘历史实证：每当全网成本/现价比突破 1.0 发生倒挂后，成本走廊均随难度出清与机队提纯而向下迎合币价
          </p>
        </div>
        <div class="panel-toolbar">
          <button type="button" class="btn-methodology" data-methodology-key="cost_corridor">
            ⓘ 计算逻辑 · 局限 · 原站入口 ↗
          </button>
        </div>
      </div>

      <div id="chart-cost-corridor" class="chart-canvas-tall" style="margin-bottom:18px;"></div>

      <div class="grid-2col">
        <div>
          <h3 style="margin:0 0 8px;font-size:13.5px;color:var(--text-secondary);">
            全网生产成本/市价倒挂比值 (Cost/Price Ratio) 与全网日净电费现金流盈余
          </h3>
          <div id="chart-cost-ratio" class="chart-canvas"></div>
        </div>
        <div>
          <h3 style="margin:0 0 8px;font-size:13.5px;color:var(--text-secondary);">
            美股 10 大上市矿企四级成本金字塔横向对比 (SEC 10-K/10-Q · L1关机底 vs L2现金线 vs L4含折旧)
          </h3>
          <div id="chart-listed-miners" class="chart-canvas"></div>
        </div>
      </div>
    </section>

    <!-- 模块三：全网算力、Hash Ribbons 矿工投降丝带与协议难度追踪 -->
    <div class="grid-2col" id="section-hashrate-difficulty">
      <section class="panel">
        <div class="panel-header">
          <div class="panel-title-group">
            <h2>模块三 (A) · 全网算力与 Hash Ribbons 矿工投降丝带</h2>
            <p class="panel-subtitle">
              30D 下穿 60D 算力均线（红色阴影区）确认实质性拔电投降与被动抛储助跌窗口
            </p>
          </div>
          <button type="button" class="btn-methodology" data-methodology-key="hashrate_ribbons">
            ⓘ 公式 · 局限 · 原站 ↗
          </button>
        </div>
        <div id="chart-hashrate-ribbons" class="chart-canvas"></div>
      </section>

      <section class="panel">
        <div class="panel-header">
          <div class="panel-title-group">
            <h2>模块三 (B) · 协议挖矿难度阶梯与实时重定目标预测</h2>
            <p class="panel-subtitle">
              每 2,016 区块硬性校准无估算误差；深红柱标记单次 &lt;-7% 大规模集中拔电事件
            </p>
          </div>
          <button type="button" class="btn-methodology" data-methodology-key="difficulty_retarget">
            ⓘ 公式 · 局限 · 原站 ↗
          </button>
        </div>

        <div class="retarget-box" id="live-retarget-box">
          <div>
            <div style="font-size:11.5px;color:var(--text-secondary);">本轮难度周期进度 (实时)</div>
            <div class="mono" style="font-size:14px;font-weight:700;" id="retarget-progress-text">
              ${fmtNum(state.nextRetarget.progressPercent, 1)}% (剩余 ${state.nextRetarget.remainingBlocks} 区块)
            </div>
          </div>
          <div class="progress-track">
            <div class="progress-fill" id="retarget-progress-bar" style="width:${Math.min(100, state.nextRetarget.progressPercent)}%;"></div>
          </div>
          <div>
            <div style="font-size:11.5px;color:var(--text-secondary);">预计下次难度调幅 (${state.nextRetarget.estimatedRetargetDate})</div>
            <div class="mono ${state.nextRetarget.estimatedChangePct < 0 ? 'text-bear' : 'text-bull'}" style="font-size:15px;font-weight:700;" id="retarget-est-text">
              ${fmtPct(state.nextRetarget.estimatedChangePct, 2)}
            </div>
          </div>
        </div>

        <div id="chart-difficulty-epochs" class="chart-canvas-compact"></div>
      </section>
    </div>

    <!-- 模块四：Hashprice 关机阈值与 Puell Multiple -->
    <div class="grid-2col" id="section-hashprice-puell">
      <section class="panel">
        <div class="panel-header">
          <div class="panel-title-group">
            <h2>模块四 (A) · 算力价格 (Hashprice) 与四代矿机关机生死线</h2>
            <p class="panel-subtitle">
              第一性原理零延迟计算，直接对比各能效梯队在基准电价下的开机盈亏平衡阈值
            </p>
          </div>
          <div class="panel-toolbar">
            <div class="segmented-group" id="ctrl-hp-unit">
              <button type="button" class="seg-btn is-active" data-unit="USD">USD/PH/天</button>
              <button type="button" class="seg-btn" data-unit="BTC">BTC/PH/天</button>
            </div>
            <button type="button" class="btn-methodology" data-methodology-key="hashprice_puell">
              ⓘ 公式 · 局限 · 原站 ↗
            </button>
          </div>
        </div>
        <div id="chart-hashprice-thresholds" class="chart-canvas"></div>
      </section>

      <section class="panel">
        <div class="panel-header">
          <div class="panel-title-group">
            <h2>模块四 (B) · 普埃尔倍数 (Puell Multiple) 现金流挤压度</h2>
            <p class="panel-subtitle">
              当日全网矿工美元毛收入相对于 365 日均线的压缩倍率（&lt;0.60 进入历史投降出清区）
            </p>
          </div>
          <button type="button" class="btn-methodology" data-methodology-key="hashprice_puell">
            ⓘ 公式 · 局限 · 原站 ↗
          </button>
        </div>
        <div id="chart-puell-multiple" class="chart-canvas"></div>
      </section>
    </div>

    <!-- 模块五：物理耗电功率背离 (仿 CBECI) 与硬件价格废铁化指数 -->
    <div class="grid-2col" id="section-power-hardware">
      <section class="panel">
        <div class="panel-header">
          <div class="panel-title-group">
            <h2>模块五 (A) · 仿剑桥 CBECI 全球挖矿电力指数 (GW) 与活跃矿机台数</h2>
            <p class="panel-subtitle">
              识别“算力横盘但实时耗电功率 GW 与在线台数暗中缩水”的新旧矿机替换隐性去拥挤化
            </p>
          </div>
          <button type="button" class="btn-methodology" data-methodology-key="cbeci_power_fleet">
            ⓘ CBECI模型 · 局限 · 原站 ↗
          </button>
        </div>
        <div id="chart-power-divergence" class="chart-canvas"></div>
      </section>

      <section class="panel">
        <div class="panel-header">
          <div class="panel-title-group">
            <h2>模块五 (B) · 二手 ASIC 矿机价格崩塌指数与在网能效提纯结构</h2>
            <p class="panel-subtitle">
              从 2021 峰值 $120.5/TH 跌至 ~$1/TH 废铁价：扩产拥挤度枯竭且接盘方硬件折旧重置归零
            </p>
          </div>
          <div class="panel-toolbar">
            <div class="segmented-group" id="ctrl-hw-subview">
              <button type="button" class="seg-btn is-active" data-hw="asic_price">二手矿机价格 (USD/TH)</button>
              <button type="button" class="seg-btn" data-hw="efficiency">在网能效梯队占比 (%)</button>
            </div>
            <button type="button" class="btn-methodology" data-methodology-key="cbeci_power_fleet">
              ⓘ 局限 · 原站 ↗
            </button>
          </div>
        </div>
        <div id="chart-asic-fleet-structure" class="chart-canvas"></div>
      </section>
    </div>

    <!-- 模块六：矿工链上流向、上市矿企财库清仓与 AI/HPC 电力永久虹吸台账 -->
    <section class="panel" id="section-miner-flows-ai">
      <div class="panel-header">
        <div class="panel-title-group">
          <h2>模块六 · 矿池算力垄断度、上市矿企 BTC 财库抛售与 AI/HPC 电力永久虹吸台账</h2>
          <p class="panel-subtitle">
            前三大矿池控制全网 ${fmtNum(s.top3PoolSharePct, 1)}% 算力（链上无法测人数）；美股矿企已签逾 $${fmtNum(sector.totalAiHpcContractValueBillionsUSD, 0)}B AI 合同，样本库合计 <strong>${fmtNum(totalAiMW, 0)} MW</strong> 电力转向 AI 托管
          </p>
        </div>
        <div class="panel-toolbar">
          <button type="button" class="btn-methodology" data-methodology-key="miner_flows_filings">
            ⓘ 链上聚类局限 · 财报口径 · 原站入口 ↗
          </button>
        </div>
      </div>

      <div class="grid-main-aside" style="margin-bottom:18px;">
        <div>
          <div class="briefing-banner" style="height:100%;display:flex;flex-direction:column;justify-content:space-between;gap:10px;">
            <div>
              <h3 style="margin:0 0 8px;font-size:14px;">矿工链上储备与财务投降核心实证摘要</h3>
              <ul class="briefing-bullets">
                <li>
                  <strong>链上矿工总储备创 16 年新低（~${sector.onchainMinerReservesMillionBTC}M BTC）：</strong>
                  矿工电费与 ${sector.sectorTotalDebtBillionsUSD} 亿美元行业有息债务刚性以美元计价，跌破 L2 现金线后被迫 100% 卖新币并清算库存（年内 14 家上市矿企已减持约 ${sector.listedMinersReserveReduction2026Pct}% BTC 储备）。
                </li>
                <li>
                  <strong>本轮独有结构性变量——AI/HPC 永久抽走矿场电力：</strong>
                  单位兆瓦电力用于 AI 托管的回报约为挖矿的 <strong>${sector.aiPowerRevenueMultipleVsMining} 倍</strong>。不同于 2022 年破产矿场只能继续挖矿，2026 年老一代 ASIC 淘汰后，北美稀缺高压变电站配额正永久改建为 AI 数据中心。
                </li>
                <li>
                  <strong>链上钱包聚类统计局限与免费交叉核验直达：</strong>
                  商业链上平台（CryptoQuant/Glassnode）的地址聚类存在将冷热钱包整理误判为抛售的噪音，建议点击下方免费公开图表结合下表 SEC 法定披露交叉印证：
                </li>
              </ul>
            </div>
            <div class="portal-links-row">
              <a class="portal-chip" href="https://www.coinglass.com/pro/onchain/bitcoin-miner-outflows" target="_blank" rel="noopener noreferrer">CoinGlass 矿工链上流出日线 ↗</a>
              <a class="portal-chip" href="https://charts.bgeometrics.com/miner_outflow.html" target="_blank" rel="noopener noreferrer">BGeometrics 矿工流出免费图 ↗</a>
              <a class="portal-chip" href="https://cryptoquant.com/asset/btc/chart/miner-flows/miner-reserve" target="_blank" rel="noopener noreferrer">CryptoQuant 矿工储备曲线 ↗</a>
              <a class="portal-chip" href="https://ccaf.io/cbeci/" target="_blank" rel="noopener noreferrer">剑桥 CBECI 能源官网 ↗</a>
              <a class="portal-chip" href="https://hashrateindex.com/" target="_blank" rel="noopener noreferrer">Luxor HashrateIndex 终端 ↗</a>
            </div>
          </div>
        </div>

        <div>
          <h3 style="margin:0 0 6px;font-size:13px;color:var(--text-secondary);">
            近 30 日全网矿池出块集中度 (CR3 = ${fmtNum(s.top3PoolSharePct, 1)}% · mempool.space 实测)
          </h3>
          <div id="chart-pool-concentration" class="chart-canvas-compact"></div>
        </div>
      </div>

      <div class="table-scroll">
        <table class="data-table" id="listed-miners-table">
          <thead>
            <tr>
              <th>美股上市矿企</th>
              <th class="num">通电算力</th>
              <th class="num">机队能效</th>
              <th class="num">L1 纯电力底</th>
              <th class="num">L2 企业现金线</th>
              <th class="num">L4 GAAP全成本</th>
              <th>当前现价压力状态</th>
              <th class="num">AI转产配额 (营收比)</th>
              <th>BTC 财库策略、质押 LTV 风险与电力补贴特征</th>
            </tr>
          </thead>
          <tbody>${minerRowsHtml}</tbody>
        </table>
      </div>
    </section>
  `;

  // Initialize interactive sandbox
  initReflexivitySandbox({
    asicModels: asicCatalog.models,
    baseSummary: tsData.summary,
    baseDifficulty: tsData.difficultySummary,
  });

  function redrawCharts() {
    renderAllMiningCharts({
      tsData,
      asicCatalog,
      minersCatalog,
      cyclesCatalog,
      rangeKey: state.rangeKey,
      useLogScale: state.useLogScale,
      hashpriceUnit: state.hashpriceUnit,
      hardwareSubView: state.hardwareSubView,
      liveSpotUSD: state.liveSpotUSD,
    });
  }

  // Bind toolbar controls
  container.querySelectorAll('#ctrl-timeframe .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      container.querySelectorAll('#ctrl-timeframe .seg-btn').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      state.rangeKey = btn.getAttribute('data-range') || '3Y';
      redrawCharts();
    });
  });

  container.querySelectorAll('#ctrl-scale .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      container.querySelectorAll('#ctrl-scale .seg-btn').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      state.useLogScale = btn.getAttribute('data-scale') === 'log';
      redrawCharts();
    });
  });

  container.querySelectorAll('#ctrl-hp-unit .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      container.querySelectorAll('#ctrl-hp-unit .seg-btn').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      state.hashpriceUnit = btn.getAttribute('data-unit') || 'USD';
      redrawCharts();
    });
  });

  container.querySelectorAll('#ctrl-hw-subview .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      container.querySelectorAll('#ctrl-hw-subview .seg-btn').forEach((b) => b.classList.remove('is-active'));
      btn.classList.add('is-active');
      state.hardwareSubView = btn.getAttribute('data-hw') || 'asic_price';
      redrawCharts();
    });
  });

  redrawCharts();

  // Live CORS overlay sync function
  async function refreshLive() {
    const statusDot = document.getElementById('live-status-dot');
    const statusText = document.getElementById('live-status-text');
    const live = await fetchLiveOverlay(tsData.summary, tsData.difficultySummary);

    if (live.isLive) {
      state.liveSpotUSD = live.spotPriceUSD;
      state.liveHashpriceUSD = live.liveHashpriceUSD;
      state.liveCostToPriceRatio = live.liveCostToPriceRatio;
      if (live.nextRetarget) state.nextRetarget = live.nextRetarget;

      const elSpot = document.getElementById('kpi-spot-price');
      const elHp = document.getElementById('kpi-hashprice');
      const elRatio = document.getElementById('kpi-cost-ratio');
      if (elSpot) elSpot.textContent = fmtUSD(state.liveSpotUSD, 0);
      if (elHp) elHp.textContent = fmtUSD(state.liveHashpriceUSD, 2);
      if (elRatio) elRatio.textContent = `${fmtNum(state.liveCostToPriceRatio, 2)}x 倒挂`;

      if (state.nextRetarget) {
        const pText = document.getElementById('retarget-progress-text');
        const pBar = document.getElementById('retarget-progress-bar');
        const eText = document.getElementById('retarget-est-text');
        if (pText) {
          pText.textContent = `${fmtNum(state.nextRetarget.progressPercent, 1)}% (剩余 ${state.nextRetarget.remainingBlocks} 区块)`;
        }
        if (pBar) {
          pBar.style.width = `${Math.min(100, state.nextRetarget.progressPercent)}%`;
        }
        if (eText) {
          eText.textContent = fmtPct(state.nextRetarget.estimatedChangePct, 2);
          eText.className = `mono ${state.nextRetarget.estimatedChangePct < 0 ? 'text-bear' : 'text-bull'}`;
        }
      }

      if (statusDot) statusDot.classList.add('is-live');
      if (statusText) {
        statusText.textContent = `实时盘口已叠加 (${live.fetchedAtLocal}) · 快照 ${tsData.coverageEnd}`;
      }
    } else if (statusText) {
      statusText.textContent = `使用链上历史快照 (${tsData.coverageEnd})`;
    }
  }

  refreshLive();
  return { refreshLive };
}
