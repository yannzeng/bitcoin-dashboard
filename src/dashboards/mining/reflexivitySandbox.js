import { baseTooltipConfig, fmtNum, fmtPct, fmtUSD, mountChart } from '../../core/chartTheme.js';

const TWO_POW_32 = 4294967296;
const PEAK_DIFFICULTY_T = 155.97; // 2025-10-29 historical peak

function calcElecCostPerBtc(difficultyT, rewardBtc, effJTH, elecUsdKwh) {
  const diffRaw = difficultyT * 1e12;
  const expectedThPerBtc = (diffRaw * TWO_POW_32) / (rewardBtc * 1e12);
  const kwhPerBtc = (expectedThPerBtc * effJTH) / 3.6e6;
  return kwhPerBtc * elecUsdKwh;
}

function calcHashpriceUsdPhDay(difficultyT, rewardBtc, btcPriceUsd) {
  const diffRaw = difficultyT * 1e12;
  const blocksPerPhDay = (86400 * 1e15) / (diffRaw * TWO_POW_32);
  return blocksPerPhDay * rewardBtc * btcPriceUsd;
}

export function initReflexivitySandbox({ asicModels, baseSummary, baseDifficulty }) {
  const spotlightModels = asicModels
    .filter((m) => m.isSpotlight)
    .sort((a, b) => b.efficiencyJTH - a.efficiencyJTH);

  const currDiffT = baseDifficulty.currentDifficultyT || 134.68;
  const rewardBtc = baseSummary.blockRewardBTC || 3.146;
  const initPrice = Math.round((baseSummary.spotPriceUSD || 45200) / 500) * 500;

  const priceInput = document.getElementById('slider-sim-price');
  const diffDropInput = document.getElementById('slider-sim-diff-drop');
  const indElecInput = document.getElementById('slider-sim-elec');
  const ppaElecInput = document.getElementById('slider-sim-ppa');

  if (!priceInput || !diffDropInput || !indElecInput || !ppaElecInput) return null;

  priceInput.value = String(initPrice);
  diffDropInput.value = '-25';
  indElecInput.value = '0.050';
  ppaElecInput.value = '0.035';

  function evaluateAndRender() {
    const simPrice = Number(priceInput.value);
    const diffDeltaPct = Number(diffDropInput.value);
    const indElec = Number(indElecInput.value);
    const ppaElec = Number(ppaElecInput.value);

    const simDiffT = Math.max(15, currDiffT * (1 + diffDeltaPct / 100));
    const simHashprice = calcHashpriceUsdPhDay(simDiffT, rewardBtc, simPrice);
    const currHashprice = calcHashpriceUsdPhDay(currDiffT, rewardBtc, baseSummary.spotPriceUSD);

    // Update slider readouts
    document.getElementById('readout-sim-price').textContent = fmtUSD(simPrice, 0);
    document.getElementById('readout-sim-diff').textContent = `${fmtPct(diffDeltaPct, 0)} (${fmtNum(simDiffT, 1)} T)`;
    document.getElementById('readout-sim-elec').textContent = `$${indElec.toFixed(3)}/kWh`;
    document.getElementById('readout-sim-ppa').textContent = `$${ppaElec.toFixed(3)}/kWh`;

    // Mainstream 16 J/TH and Hydro 8.9 J/TH reference floors
    const curr16Ind = calcElecCostPerBtc(currDiffT, rewardBtc, 16.0, 0.05);
    const sim16Ind = calcElecCostPerBtc(simDiffT, rewardBtc, 16.0, indElec);
    const sim16Ppa = calcElecCostPerBtc(simDiffT, rewardBtc, 16.0, ppaElec);
    const simHydroPpa = calcElecCostPerBtc(simDiffT, rewardBtc, 8.9, ppaElec);

    document.getElementById('sim-stat-hashprice').innerHTML = `
      <span class="${simHashprice < 24 ? 'text-bear' : 'text-amber'}">${fmtUSD(simHashprice, 2)}</span>
      <span style="font-size:11.5px;color:var(--text-muted);font-weight:400;"> /PH/天 (现值 ${fmtUSD(currHashprice, 2)})</span>
    `;
    document.getElementById('sim-stat-main16').innerHTML = `
      <span class="text-amber">${fmtUSD(sim16Ppa, 0)} – ${fmtUSD(sim16Ind, 0)}</span>
      <span style="font-size:11.5px;color:var(--text-muted);font-weight:400;"> (现基准 ${fmtUSD(curr16Ind, 0)})</span>
    `;
    document.getElementById('sim-stat-hydro').innerHTML = `
      <span class="text-bull">${fmtUSD(simHydroPpa, 0)}</span>
      <span style="font-size:11.5px;color:var(--text-muted);font-weight:400;"> /BTC (S23 XP Hyd + PPA)</span>
    `;

    // Render cohort table
    const tbody = document.getElementById('sandbox-cohort-tbody');
    const chartCategories = [];
    const peakCosts = [];
    const currCosts = [];
    const simIndCosts = [];
    const simPpaCosts = [];

    const rowsHtml = spotlightModels
      .map((m) => {
        const eta = m.efficiencyJTH;
        const breakevenInd = 24 * eta * indElec;
        const breakevenPpa = 24 * eta * ppaElec;

        const peakCost = calcElecCostPerBtc(PEAK_DIFFICULTY_T, 3.15, eta, 0.05);
        const currCost = calcElecCostPerBtc(currDiffT, rewardBtc, eta, 0.05);
        const simCostInd = calcElecCostPerBtc(simDiffT, rewardBtc, eta, indElec);
        const simCostPpa = calcElecCostPerBtc(simDiffT, rewardBtc, eta, ppaElec);

        // Daily profit per single rig at industrial rate
        const rigPh = m.hashrateTH / 1000;
        const dailyRevUsd = rigPh * simHashprice;
        const dailyPowerCostInd = (m.powerWatts / 1000) * 24 * indElec;
        const dailyNetInd = dailyRevUsd - dailyPowerCostInd;

        let badgeClass = 'online';
        let badgeText = '工业电价盈利开机';
        if (simHashprice < breakevenPpa) {
          badgeClass = 'shutdown';
          badgeText = '全面击穿拔电关机';
        } else if (simHashprice < breakevenInd) {
          badgeClass = 'stress';
          badgeText = '工业关机 / 仅PPA存活';
        }

        chartCategories.push(`${m.name.replace('头部矿企现役主力机队 (CleanSpark / S21+ 级)', '16 J/TH 主力机队')}\n(${eta} J/TH)`);
        peakCosts.push(Math.round(peakCost));
        currCosts.push(Math.round(currCost));
        simIndCosts.push(Math.round(simCostInd));
        simPpaCosts.push(Math.round(simCostPpa));

        return `
          <tr>
            <td>
              <strong>${m.cohortLabel || m.name}</strong>
              <div style="font-size:11px;color:var(--text-muted);">${m.hashrateTH} TH/s · ${m.powerWatts} W</div>
            </td>
            <td class="num">${fmtUSD(breakevenInd, 2)}</td>
            <td class="num" style="color:var(--text-muted);">${fmtUSD(currCost, 0)}</td>
            <td class="num"><strong>${fmtUSD(simCostInd, 0)}</strong></td>
            <td class="num text-bull"><strong>${fmtUSD(simCostPpa, 0)}</strong></td>
            <td class="num ${dailyNetInd >= 0 ? 'text-bull' : 'text-bear'}">
              ${dailyNetInd >= 0 ? '+' : ''}${fmtUSD(dailyNetInd, 2)}/天
            </td>
            <td><span class="status-badge ${badgeClass}">${badgeText}</span></td>
          </tr>
        `;
      })
      .join('');

    if (tbody) tbody.innerHTML = rowsHtml;

    // Render / update dynamic cost collapse comparison chart
    mountChart('chart-sandbox-collapse', (p) => ({
      tooltip: {
        ...baseTooltipConfig(p),
        axisPointer: { type: 'shadow' },
      },
      legend: {
        top: 0,
        type: 'scroll',
        textStyle: { color: p.textSecondary, fontSize: 11.5 },
      },
      grid: { left: 58, right: 24, top: 54, bottom: 48 },
      xAxis: {
        type: 'category',
        data: chartCategories,
        axisLine: { lineStyle: { color: p.axisLine } },
        axisLabel: { color: p.textSecondary, fontSize: 11, interval: 0 },
      },
      yAxis: {
        type: 'value',
        name: '单币 L1 电费 (USD/BTC)',
        nameTextStyle: { color: p.textMuted, fontSize: 11 },
        axisLabel: {
          color: p.textMuted,
          fontSize: 11,
          formatter: (v) => `$${(v / 1000).toFixed(0)}k`,
        },
        splitLine: { lineStyle: { color: p.splitLine } },
      },
      series: [
        {
          name: '2025峰值难度 (156T @ $0.05)',
          type: 'bar',
          data: peakCosts,
          itemStyle: { color: p.slate, opacity: 0.55 },
        },
        {
          name: `当前难度 (${currDiffT.toFixed(1)}T @ $0.05)`,
          type: 'bar',
          data: currCosts,
          itemStyle: { color: p.steel },
        },
        {
          name: `模拟出清后工业电价 ($${indElec.toFixed(3)})`,
          type: 'bar',
          data: simIndCosts,
          itemStyle: { color: p.amber },
        },
        {
          name: `模拟出清后低价PPA ($${ppaElec.toFixed(3)})`,
          type: 'bar',
          data: simPpaCosts,
          itemStyle: { color: p.emerald },
          markLine: {
            symbol: 'none',
            label: {
              formatter: `假设 BTC 目标价: $${(simPrice / 1000).toFixed(1)}k`,
              color: p.crimson,
              fontWeight: 600,
              position: 'insideEndTop',
            },
            lineStyle: { color: p.crimson, width: 2, type: 'dashed' },
            data: [{ yAxis: simPrice }],
          },
        },
      ],
    }));
  }

  [priceInput, diffDropInput, indElecInput, ppaElecInput].forEach((el) => {
    el.addEventListener('input', evaluateAndRender);
  });

  // Scenario preset buttons
  const presets = {
    'preset-current': { price: Math.round(baseSummary.spotPriceUSD || 45200), diff: 0, elec: 0.05, ppa: 0.035 },
    'preset-stage2': { price: 35000, diff: -20, elec: 0.05, ppa: 0.035 },
    'preset-stage3': { price: 25000, diff: -35, elec: 0.045, ppa: 0.032 },
    'preset-spiral': { price: 16000, diff: -50, elec: 0.04, ppa: 0.028 },
  };

  Object.entries(presets).forEach(([btnId, cfg]) => {
    const btn = document.getElementById(btnId);
    if (btn) {
      btn.addEventListener('click', () => {
        priceInput.value = String(cfg.price);
        diffDropInput.value = String(cfg.diff);
        indElecInput.value = cfg.elec.toFixed(3);
        ppaElecInput.value = cfg.ppa.toFixed(3);
        evaluateAndRender();
      });
    }
  });

  evaluateAndRender();
  return { refresh: evaluateAndRender };
}
