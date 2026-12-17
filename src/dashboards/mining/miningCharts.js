import {
  baseTooltipConfig,
  fmtNum,
  fmtUSD,
  mountChart,
  sliceSeriesByRange,
} from '../../core/chartTheme.js';

function filterCapZonesForDates(zones, minDate, maxDate) {
  return (zones || [])
    .filter(([start, end]) => end >= minDate && start <= maxDate)
    .map(([start, end]) => [
      { xAxis: start < minDate ? minDate : start },
      { xAxis: end > maxDate ? maxDate : end },
    ]);
}

export function renderAllMiningCharts({
  tsData,
  asicCatalog,
  minersCatalog,
  cyclesCatalog,
  rangeKey,
  useLogScale,
  hashpriceUnit,
  hardwareSubView,
  liveSpotUSD,
}) {
  const sliced = sliceSeriesByRange(tsData.dailySeries, rangeKey);
  if (!sliced.length) return;

  const dates = sliced.map((r) => r.date);
  const minDate = dates[0];
  const maxDate = dates[dates.length - 1];
  const capAreas = filterCapZonesForDates(tsData.capitulationZones, minDate, maxDate);

  // Historical event vertical markers within selected range
  const visibleEvents = (cyclesCatalog.historicalEvents || [])
    .filter((ev) => ev.date >= minDate && ev.date <= maxDate)
    .map((ev) => ({
      xAxis: ev.date,
      name: ev.label,
      label: {
        formatter: ev.label,
        fontSize: 10,
        position: 'insideEndTop',
      },
    }));

  // -------------------------------------------------------------------------
  // 1. Dynamic 4-Tier Mining Cost Corridor vs BTC Spot Price
  // -------------------------------------------------------------------------
  mountChart('chart-cost-corridor', (p) => ({
    tooltip: baseTooltipConfig(p),
    legend: {
      top: 0,
      type: 'scroll',
      textStyle: { color: p.textSecondary, fontSize: 11.5 },
    },
    grid: { left: 64, right: 26, top: 58, bottom: 52 },
    dataZoom: [{ type: 'inside' }, { type: 'slider', height: 18, bottom: 8 }],
    xAxis: {
      type: 'category',
      data: dates,
      axisLine: { lineStyle: { color: p.axisLine } },
      axisLabel: { color: p.textMuted, fontSize: 11 },
    },
    yAxis: {
      type: useLogScale ? 'log' : 'value',
      min: useLogScale ? 'dataMin' : 0,
      name: `USD / BTC (${useLogScale ? '对数轴' : '线性轴'})`,
      nameTextStyle: { color: p.textMuted, fontSize: 11 },
      axisLabel: {
        color: p.textMuted,
        fontSize: 11,
        formatter: (v) => (v >= 1000 ? `$${(v / 1000).toFixed(v < 10000 ? 1 : 0)}k` : `$${v}`),
      },
      splitLine: { lineStyle: { color: p.splitLine } },
    },
    series: [
      {
        name: 'BTC 现货价格',
        type: 'line',
        showSymbol: false,
        lineStyle: { width: 2.3, color: p.priceLine },
        itemStyle: { color: p.priceLine },
        z: 10,
        data: sliced.map((r) => Math.max(1, r.priceUSD)),
        markLine: visibleEvents.length
          ? {
              symbol: 'none',
              silent: true,
              lineStyle: { color: p.textMuted, type: 'dotted', opacity: 0.45 },
              label: { color: p.textMuted },
              data: visibleEvents,
            }
          : undefined,
      },
      {
        name: 'L3 全网估算总成本 (CBECI/MacroMicro口径)',
        type: 'line',
        showSymbol: false,
        lineStyle: { width: 1.8, color: p.crimson, type: 'dashed' },
        itemStyle: { color: p.crimson },
        data: sliced.map((r) => Math.max(1, r.costL3NetTotal)),
      },
      {
        name: 'L1 全网加权平均纯电费 ($0.05/kWh)',
        type: 'line',
        showSymbol: false,
        lineStyle: { width: 1.6, color: p.amber },
        itemStyle: { color: p.amber },
        data: sliced.map((r) => Math.max(1, r.costL1NetAvg)),
      },
      {
        name: '16 J/TH 主流高效机队电费 (@$0.05 · 常见"4万底"假设)',
        type: 'line',
        showSymbol: false,
        lineStyle: { width: 1.8, color: p.steel },
        itemStyle: { color: p.steel },
        data: sliced.map((r) => Math.max(1, r.costMain16_005)),
      },
      {
        name: '2026 水冷旗舰极限电费底 (8.9 J/TH @ $0.035 PPA)',
        type: 'line',
        showSymbol: false,
        lineStyle: { width: 1.6, color: p.emerald },
        itemStyle: { color: p.emerald },
        data: sliced.map((r) => Math.max(1, r.costHydro89_0035)),
      },
    ],
  }));

  // -------------------------------------------------------------------------
  // 2. Cost-to-Price Inversion Ratio & Daily Miner Net Electricity Cashflow
  // -------------------------------------------------------------------------
  mountChart('chart-cost-ratio', (p) => ({
    tooltip: baseTooltipConfig(p),
    legend: {
      top: 0,
      textStyle: { color: p.textSecondary, fontSize: 11.5 },
    },
    grid: { left: 56, right: 56, top: 56, bottom: 32 },
    xAxis: {
      type: 'category',
      data: dates,
      axisLine: { lineStyle: { color: p.axisLine } },
      axisLabel: { color: p.textMuted, fontSize: 11 },
    },
    yAxis: [
      {
        type: 'value',
        name: '成本/现价比 (倍)',
        nameTextStyle: { color: p.textMuted, fontSize: 11 },
        axisLabel: { color: p.textMuted, fontSize: 11, formatter: (v) => `${v.toFixed(1)}x` },
        splitLine: { lineStyle: { color: p.splitLine } },
      },
      {
        type: 'value',
        name: '日净现金流 ($M/天)',
        nameTextStyle: { color: p.textMuted, fontSize: 11 },
        axisLabel: { color: p.textMuted, fontSize: 11, formatter: (v) => `$${v}M` },
        splitLine: { show: false },
      },
    ],
    series: [
      {
        name: '全网总成本 / BTC现价比 (>1.0 成本倒挂)',
        type: 'line',
        yAxisIndex: 0,
        showSymbol: false,
        lineStyle: { width: 2, color: p.crimson },
        itemStyle: { color: p.crimson },
        data: sliced.map((r) => r.costToPriceRatio),
        markLine: {
          symbol: 'none',
          lineStyle: { color: p.crimson, width: 1.5, type: 'dashed' },
          label: { formatter: '1.00x 盈亏倒挂生死线', color: p.crimson, fontSize: 11, position: 'insideStartTop' },
          data: [{ yAxis: 1.0 }],
        },
      },
      {
        name: '全网日产币收入减电费净盈余 ($M/天)',
        type: 'line',
        yAxisIndex: 1,
        showSymbol: false,
        lineStyle: { width: 1.3, color: p.emerald, opacity: 0.8 },
        areaStyle: { color: p.emeraldArea },
        itemStyle: { color: p.emerald },
        data: sliced.map((r) => r.dailyCashflowMarginM),
      },
    ],
  }));

  // -------------------------------------------------------------------------
  // 3. US-Listed Miners 4-Tier Cost Pyramid (SEC 10-K/10-Q Benchmark)
  // -------------------------------------------------------------------------
  const sortedMiners = [...minersCatalog.miners].sort(
    (a, b) => a.l1DirectEnergyCostUSD - b.l1DirectEnergyCostUSD
  );
  const spotMarker = liveSpotUSD || tsData.summary.spotPriceUSD;

  mountChart('chart-listed-miners', (p) => ({
    tooltip: {
      ...baseTooltipConfig(p),
      axisPointer: { type: 'shadow' },
      formatter: (params) => {
        const idx = params[0]?.dataIndex ?? 0;
        const m = sortedMiners[idx];
        return `
          <strong>${m.name} (${m.ticker})</strong> · 能效 ${m.fleetEfficiencyWTH} W/TH<br/>
          L1 纯电力关机底: <strong>${fmtUSD(m.l1DirectEnergyCostUSD)}</strong>/BTC<br/>
          L2 企业全现金成本: <strong>${fmtUSD(m.l2CorporateCashCostUSD)}</strong>/BTC<br/>
          L4 GAAP全口径会计成本: <strong>${fmtUSD(m.l4AllInAccountingCostUSD)}</strong>/BTC<br/>
          AI/HPC 转产容量: <strong>${m.aiPivotMW} MW</strong> (AI营收占比 ${m.aiRevenueSharePct}%)<br/>
          <span style="color:${p.textMuted};font-size:11px;">${m.powerCreditsNote}</span>
        `;
      },
    },
    legend: {
      top: 0,
      type: 'scroll',
      textStyle: { color: p.textSecondary, fontSize: 11.5 },
    },
    grid: { left: 76, right: 32, top: 52, bottom: 30 },
    xAxis: {
      type: 'value',
      name: 'USD / BTC',
      nameTextStyle: { color: p.textMuted, fontSize: 11 },
      axisLabel: {
        color: p.textMuted,
        fontSize: 11,
        formatter: (v) => `$${(v / 1000).toFixed(0)}k`,
      },
      splitLine: { lineStyle: { color: p.splitLine } },
    },
    yAxis: {
      type: 'category',
      data: sortedMiners.map((m) => `${m.ticker} (${m.fleetEfficiencyWTH}W)`),
      axisLine: { lineStyle: { color: p.axisLine } },
      axisLabel: { color: p.textSecondary, fontSize: 11.5, fontWeight: 600 },
    },
    series: [
      {
        name: 'L1 直接电力可变成本 (真实短期关机线)',
        type: 'bar',
        stack: 'cost',
        data: sortedMiners.map((m) => m.l1DirectEnergyCostUSD),
        itemStyle: { color: p.emerald },
        markLine: {
          symbol: 'none',
          z: 10,
          lineStyle: { color: p.crimson, width: 2, type: 'dashed' },
          label: {
            formatter: `当前 BTC 现价 $${(spotMarker / 1000).toFixed(1)}k`,
            color: p.crimson,
            fontWeight: 600,
          },
          data: [{ xAxis: spotMarker }],
        },
      },
      {
        name: 'L2 企业管理费与债务利息增量 (流血抛储线)',
        type: 'bar',
        stack: 'cost',
        data: sortedMiners.map((m) =>
          Math.max(0, m.l2CorporateCashCostUSD - m.l1DirectEnergyCostUSD)
        ),
        itemStyle: { color: p.amber },
      },
      {
        name: 'L4 非现金矿机折旧 D&A 与股权激励增量 (沉没成本)',
        type: 'bar',
        stack: 'cost',
        data: sortedMiners.map((m) =>
          Math.max(0, m.l4AllInAccountingCostUSD - m.l2CorporateCashCostUSD)
        ),
        itemStyle: { color: p.slate, opacity: 0.45 },
      },
    ],
  }));

  // -------------------------------------------------------------------------
  // 4. Network Hashrate (7D / 30D / 60D MA) & Hash Ribbons Capitulation Zones
  // -------------------------------------------------------------------------
  mountChart('chart-hashrate-ribbons', (p) => ({
    tooltip: baseTooltipConfig(p),
    legend: {
      top: 0,
      type: 'scroll',
      textStyle: { color: p.textSecondary, fontSize: 11.5 },
    },
    grid: { left: 58, right: 58, top: 56, bottom: 32 },
    xAxis: {
      type: 'category',
      data: dates,
      axisLine: { lineStyle: { color: p.axisLine } },
      axisLabel: { color: p.textMuted, fontSize: 11 },
    },
    yAxis: [
      {
        type: 'value',
        name: '全网算力 (EH/s)',
        nameTextStyle: { color: p.textMuted, fontSize: 11 },
        axisLabel: { color: p.textMuted, fontSize: 11 },
        splitLine: { lineStyle: { color: p.splitLine } },
      },
      {
        type: 'log',
        min: 'dataMin',
        name: 'BTC 价格 (Log)',
        nameTextStyle: { color: p.textMuted, fontSize: 11 },
        axisLabel: {
          color: p.textMuted,
          fontSize: 11,
          formatter: (v) => (v >= 1000 ? `$${(v / 1000).toFixed(0)}k` : `$${v}`),
        },
        splitLine: { show: false },
      },
    ],
    series: [
      {
        name: '7D 算力均线 (EH/s)',
        type: 'line',
        showSymbol: false,
        lineStyle: { width: 1.1, color: p.slate, opacity: 0.55 },
        itemStyle: { color: p.slate },
        data: sliced.map((r) => r.hashrate7dEH),
      },
      {
        name: '30D 算力丝带快线 (EH/s)',
        type: 'line',
        showSymbol: false,
        lineStyle: { width: 2.1, color: p.amber },
        itemStyle: { color: p.amber },
        data: sliced.map((r) => r.hashrate30dEH),
        markArea: capAreas.length
          ? {
              silent: true,
              itemStyle: { color: p.crimsonArea },
              data: capAreas,
            }
          : undefined,
      },
      {
        name: '60D 算力丝带慢线 (死叉红区=矿工投降)',
        type: 'line',
        showSymbol: false,
        lineStyle: { width: 2.0, color: p.steel },
        itemStyle: { color: p.steel },
        data: sliced.map((r) => r.hashrate60dEH),
      },
      {
        name: 'BTC 价格 (右轴 Log)',
        type: 'line',
        yAxisIndex: 1,
        showSymbol: false,
        lineStyle: { width: 1.4, color: p.priceLine, opacity: 0.7 },
        itemStyle: { color: p.priceLine },
        data: sliced.map((r) => Math.max(1, r.priceUSD)),
      },
    ],
  }));

  // -------------------------------------------------------------------------
  // 5. Protocol Difficulty Step Curve & Epoch Adjustment % Bars
  // -------------------------------------------------------------------------
  const visibleEpochs = (tsData.difficultyEpochs || []).filter(
    (ep) => ep.date >= minDate && ep.date <= maxDate
  );

  mountChart('chart-difficulty-epochs', (p) => ({
    tooltip: baseTooltipConfig(p),
    legend: {
      top: 0,
      textStyle: { color: p.textSecondary, fontSize: 11.5 },
    },
    grid: { left: 56, right: 52, top: 56, bottom: 32 },
    xAxis: {
      type: 'category',
      data: visibleEpochs.map((e) => e.date),
      axisLine: { lineStyle: { color: p.axisLine } },
      axisLabel: { color: p.textMuted, fontSize: 11 },
    },
    yAxis: [
      {
        type: 'value',
        name: '协议难度 (T)',
        nameTextStyle: { color: p.textMuted, fontSize: 11 },
        axisLabel: { color: p.textMuted, fontSize: 11, formatter: (v) => `${v}T` },
        splitLine: { lineStyle: { color: p.splitLine } },
      },
      {
        type: 'value',
        name: '单次调幅 (%)',
        nameTextStyle: { color: p.textMuted, fontSize: 11 },
        axisLabel: { color: p.textMuted, fontSize: 11, formatter: (v) => `${v}%` },
        splitLine: { show: false },
      },
    ],
    series: [
      {
        name: '单周期难度调幅 (%)',
        type: 'bar',
        yAxisIndex: 1,
        data: visibleEpochs.map((e) => ({
          value: e.changePct,
          itemStyle: {
            color:
              e.changePct <= -7
                ? p.crimson
                : e.changePct < 0
                ? 'rgba(229, 83, 75, 0.55)'
                : 'rgba(34, 181, 126, 0.45)',
          },
        })),
      },
      {
        name: '协议挖矿难度 (T)',
        type: 'line',
        step: 'end',
        yAxisIndex: 0,
        showSymbol: false,
        lineStyle: { width: 2.2, color: p.steel },
        itemStyle: { color: p.steel },
        data: visibleEpochs.map((e) => e.difficultyT),
      },
    ],
  }));

  // -------------------------------------------------------------------------
  // 6. Hashprice (USD/PH/day or BTC/PH/day) with Hardware Shutdown Thresholds
  // -------------------------------------------------------------------------
  const isUsdHp = hashpriceUnit !== 'BTC';

  mountChart('chart-hashprice-thresholds', (p) => ({
    tooltip: baseTooltipConfig(p),
    legend: {
      top: 0,
      textStyle: { color: p.textSecondary, fontSize: 11.5 },
    },
    grid: { left: 60, right: 32, top: 56, bottom: 32 },
    xAxis: {
      type: 'category',
      data: dates,
      axisLine: { lineStyle: { color: p.axisLine } },
      axisLabel: { color: p.textMuted, fontSize: 11 },
    },
    yAxis: {
      type: useLogScale ? 'log' : 'value',
      min: useLogScale ? 'dataMin' : 0,
      name: isUsdHp ? 'Hashprice (USD / PH / 天)' : 'Hashprice (BTC / PH / 天)',
      nameTextStyle: { color: p.textMuted, fontSize: 11 },
      axisLabel: {
        color: p.textMuted,
        fontSize: 11,
        formatter: (v) => (isUsdHp ? `$${fmtNum(v, v < 50 ? 1 : 0)}` : v.toFixed(4)),
      },
      splitLine: { lineStyle: { color: p.splitLine } },
    },
    series: [
      {
        name: isUsdHp ? '现货 Hashprice (USD/PH/天)' : '币本位 Hashprice (BTC/PH/天)',
        type: 'line',
        showSymbol: false,
        lineStyle: { width: 2.1, color: p.amber },
        areaStyle: { color: 'rgba(229, 152, 42, 0.10)' },
        itemStyle: { color: p.amber },
        data: sliced.map((r) => (isUsdHp ? r.hashpriceUSD : r.hashpriceBTC)),
        markLine: isUsdHp
          ? {
              symbol: 'none',
              label: {
                position: 'insideStartTop',
                fontSize: 10.5,
                backgroundColor: p.tooltipBg,
                padding: [2, 6],
                borderRadius: 3,
              },
              data: [
                {
                  yAxis: 35.4,
                  lineStyle: { color: p.slate, type: 'dotted' },
                  label: { formatter: 'S19j Pro 关机线 $35.4 (@$0.05)', color: p.textMuted },
                },
                {
                  yAxis: 25.8,
                  lineStyle: { color: p.crimson, type: 'dashed' },
                  label: { formatter: 'S19 XP 关机线 $25.8 (@$0.05)', color: p.crimson },
                },
                {
                  yAxis: 19.2,
                  lineStyle: { color: p.steel, type: 'dashed' },
                  label: { formatter: '16 J/TH 主力机队关机线 $19.2 (@$0.05)', color: p.steel },
                },
                {
                  yAxis: 7.48,
                  lineStyle: { color: p.emerald, type: 'dashed' },
                  label: { formatter: 'S23 XP Hyd 水冷极限底 $7.5 (@$0.035 PPA)', color: p.emerald },
                },
              ],
            }
          : undefined,
      },
    ],
  }));

  // -------------------------------------------------------------------------
  // 7. Puell Multiple Cashflow Compression Curve
  // -------------------------------------------------------------------------
  mountChart('chart-puell-multiple', (p) => ({
    tooltip: baseTooltipConfig(p),
    legend: {
      top: 0,
      textStyle: { color: p.textSecondary, fontSize: 11.5 },
    },
    grid: { left: 52, right: 28, top: 56, bottom: 32 },
    xAxis: {
      type: 'category',
      data: dates,
      axisLine: { lineStyle: { color: p.axisLine } },
      axisLabel: { color: p.textMuted, fontSize: 11 },
    },
    yAxis: {
      type: 'log',
      min: 0.25,
      name: 'Puell Multiple (对数轴)',
      nameTextStyle: { color: p.textMuted, fontSize: 11 },
      axisLabel: { color: p.textMuted, fontSize: 11 },
      splitLine: { lineStyle: { color: p.splitLine } },
    },
    series: [
      {
        name: '普埃尔倍数 (Puell Multiple)',
        type: 'line',
        showSymbol: false,
        lineStyle: { width: 2, color: p.steel },
        itemStyle: { color: p.steel },
        data: sliced.map((r) => Math.max(0.25, r.puellMultiple)),
        markLine: {
          symbol: 'none',
          data: [
            {
              yAxis: 0.6,
              lineStyle: { color: p.crimson, width: 1.8, type: 'dashed' },
              label: {
                formatter: '0.60 矿工现金流断裂与投降阈值 (SSRN 2026)',
                color: p.crimson,
                position: 'insideStartTop',
                backgroundColor: p.tooltipBg,
                padding: [2, 6],
                borderRadius: 3,
                fontSize: 11,
              },
            },
            {
              yAxis: 1.0,
              lineStyle: { color: p.textMuted, type: 'dotted' },
              label: { formatter: '1.00 年均现金流中枢', color: p.textMuted, position: 'insideStartTop', fontSize: 10.5 },
            },
          ],
        },
        markArea: {
          silent: true,
          itemStyle: { color: p.crimsonArea },
          data: [[{ yAxis: 0.25 }, { yAxis: 0.6 }]],
        },
      },
    ],
  }));

  // -------------------------------------------------------------------------
  // 8. CBECI-Style Global Power Consumption (GW) vs Hashrate & Active Rig Divergence
  // -------------------------------------------------------------------------
  mountChart('chart-power-divergence', (p) => ({
    tooltip: baseTooltipConfig(p),
    legend: {
      top: 0,
      type: 'scroll',
      textStyle: { color: p.textSecondary, fontSize: 11.5 },
    },
    grid: { left: 56, right: 58, top: 58, bottom: 32 },
    xAxis: {
      type: 'category',
      data: dates,
      axisLine: { lineStyle: { color: p.axisLine } },
      axisLabel: { color: p.textMuted, fontSize: 11 },
    },
    yAxis: [
      {
        type: 'value',
        name: '实时耗电功率 (GW)',
        nameTextStyle: { color: p.textMuted, fontSize: 11 },
        axisLabel: { color: p.textMuted, fontSize: 11, formatter: (v) => `${v} GW` },
        splitLine: { lineStyle: { color: p.splitLine } },
      },
      {
        type: 'value',
        name: '活跃矿机 (百万台)',
        nameTextStyle: { color: p.textMuted, fontSize: 11 },
        axisLabel: { color: p.textMuted, fontSize: 11, formatter: (v) => `${v.toFixed(1)}M` },
        splitLine: { show: false },
      },
    ],
    series: [
      {
        name: 'CBECI模型理论上界功率 (PUE 1.20 · GW)',
        type: 'line',
        showSymbol: false,
        lineStyle: { width: 1.1, color: p.slate, type: 'dotted' },
        itemStyle: { color: p.slate },
        data: sliced.map((r) => r.powerUpperGW),
      },
      {
        name: 'CBECI模型最佳估计功率 (PUE 1.10 · GW)',
        type: 'line',
        showSymbol: false,
        lineStyle: { width: 2.3, color: p.emerald },
        areaStyle: { color: p.emeraldArea },
        itemStyle: { color: p.emerald },
        data: sliced.map((r) => r.powerBestGW),
      },
      {
        name: 'CBECI模型理论下界功率 (100%最新旗舰 · GW)',
        type: 'line',
        showSymbol: false,
        lineStyle: { width: 1.2, color: p.steel, type: 'dashed' },
        itemStyle: { color: p.steel },
        data: sliced.map((r) => r.powerLowerGW),
      },
      {
        name: '推算全球在网活跃 ASIC 台数 (百万台 · 右轴)',
        type: 'line',
        yAxisIndex: 1,
        showSymbol: false,
        lineStyle: { width: 1.9, color: p.amber },
        itemStyle: { color: p.amber },
        data: sliced.map((r) => r.activeRigsM),
      },
    ],
  }));

  // -------------------------------------------------------------------------
  // 9. Hardware Sub-View: Secondary Market ASIC Price Index OR Efficiency Purification
  // -------------------------------------------------------------------------
  if (hardwareSubView === 'efficiency') {
    mountChart('chart-asic-fleet-structure', (p) => ({
      tooltip: baseTooltipConfig(p),
      legend: { top: 0, type: 'scroll', textStyle: { color: p.textSecondary, fontSize: 11.5 } },
      grid: { left: 52, right: 24, top: 58, bottom: 32 },
      xAxis: {
        type: 'category',
        data: dates,
        axisLine: { lineStyle: { color: p.axisLine } },
        axisLabel: { color: p.textMuted, fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        max: 100,
        name: '在网算力能效结构占比 (%)',
        nameTextStyle: { color: p.textMuted, fontSize: 11 },
        axisLabel: { color: p.textMuted, fontSize: 11, formatter: (v) => `${v}%` },
        splitLine: { lineStyle: { color: p.splitLine } },
      },
      series: [
        {
          name: '< 12 J/TH (新一代水冷/超高效)',
          type: 'line',
          stack: 'tier',
          showSymbol: false,
          areaStyle: { opacity: 0.75 },
          itemStyle: { color: p.emerald },
          data: sliced.map((r) => r.tierSub12Pct),
        },
        {
          name: '12–19 J/TH (S21 / M60 主力高效)',
          type: 'line',
          stack: 'tier',
          showSymbol: false,
          areaStyle: { opacity: 0.7 },
          itemStyle: { color: p.steel },
          data: sliced.map((r) => r.tier12_19Pct),
        },
        {
          name: '19–26 J/TH (S19 XP 上代机型)',
          type: 'line',
          stack: 'tier',
          showSymbol: false,
          areaStyle: { opacity: 0.65 },
          itemStyle: { color: p.amber },
          data: sliced.map((r) => r.tier19_26Pct),
        },
        {
          name: '> 26 J/TH (S19j Pro / S9 高耗能淘汰层)',
          type: 'line',
          stack: 'tier',
          showSymbol: false,
          areaStyle: { opacity: 0.55 },
          itemStyle: { color: p.crimson },
          data: sliced.map((r) => r.tierOver26Pct),
        },
      ],
    }));
  } else {
    const asicHist = asicCatalog.asicPriceIndexHistory || [];
    mountChart('chart-asic-fleet-structure', (p) => ({
      tooltip: baseTooltipConfig(p),
      legend: { top: 0, type: 'scroll', textStyle: { color: p.textSecondary, fontSize: 11.5 } },
      grid: { left: 56, right: 24, top: 58, bottom: 32 },
      xAxis: {
        type: 'category',
        data: asicHist.map((x) => x.date),
        axisLine: { lineStyle: { color: p.axisLine } },
        axisLabel: { color: p.textMuted, fontSize: 11 },
      },
      yAxis: {
        type: 'value',
        name: '二手矿机报价 (USD / TH)',
        nameTextStyle: { color: p.textMuted, fontSize: 11 },
        axisLabel: { color: p.textMuted, fontSize: 11, formatter: (v) => `$${v}` },
        splitLine: { lineStyle: { color: p.splitLine } },
      },
      series: [
        {
          name: '< 19 J/TH 高效档 (USD/TH)',
          type: 'line',
          connectNulls: true,
          symbolSize: 6,
          lineStyle: { width: 2.2, color: p.emerald },
          itemStyle: { color: p.emerald },
          data: asicHist.map((x) => x.sub19),
        },
        {
          name: '19–25 J/TH 次新档 (USD/TH)',
          type: 'line',
          connectNulls: true,
          symbolSize: 6,
          lineStyle: { width: 2.2, color: p.amber },
          itemStyle: { color: p.amber },
          data: asicHist.map((x) => x.j19_25),
        },
        {
          name: '25–38 J/TH 中生代档 ($120.5 跌至 ~$0.8 废铁价)',
          type: 'line',
          connectNulls: true,
          symbolSize: 6,
          lineStyle: { width: 2.2, color: p.crimson },
          itemStyle: { color: p.crimson },
          data: asicHist.map((x) => x.j25_38),
        },
      ],
    }));
  }

  // -------------------------------------------------------------------------
  // 10. Global Mining Pool Concentration (30D Blocks Share)
  // -------------------------------------------------------------------------
  const pools = tsData.miningPools30d?.pools || [];
  mountChart('chart-pool-concentration', (p) => ({
    tooltip: {
      trigger: 'item',
      backgroundColor: p.tooltipBg,
      borderColor: p.tooltipBorder,
      textStyle: { color: p.textPrimary, fontSize: 12 },
      formatter: (item) =>
        `<strong>${item.name}</strong><br/>近30日出块: ${item.data.blockCount} 块 (${item.value}%)`,
    },
    grid: { left: 115, right: 32, top: 18, bottom: 26 },
    xAxis: {
      type: 'value',
      name: '全网出块份额 (%)',
      nameTextStyle: { color: p.textMuted, fontSize: 11 },
      axisLabel: { color: p.textMuted, fontSize: 11, formatter: (v) => `${v}%` },
      splitLine: { lineStyle: { color: p.splitLine } },
    },
    yAxis: {
      type: 'category',
      inverse: true,
      data: pools.map((x) => x.name),
      axisLine: { lineStyle: { color: p.axisLine } },
      axisLabel: { color: p.textSecondary, fontSize: 11.5 },
    },
    series: [
      {
        name: '30日出块占比',
        type: 'bar',
        data: pools.map((x, idx) => ({
          value: x.sharePct,
          blockCount: x.blockCount,
          itemStyle: {
            color: idx === 0 ? p.amber : idx < 3 ? p.steel : p.slate,
          },
        })),
        label: {
          show: true,
          position: 'right',
          color: p.textSecondary,
          fontSize: 11,
          formatter: '{c}%',
        },
      },
    ],
  }));
}
