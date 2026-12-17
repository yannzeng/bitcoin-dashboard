import { renderMiningDashboard } from './mining/miningDashboard.js';

function renderRoadmapPlaceholder(spec) {
  return async (container) => {
    const metricCards = spec.plannedMetrics
      .map(
        (m) => `
        <div class="panel" style="padding:14px 16px;">
          <h3 style="margin:0 0 6px;font-size:14px;">${m.name}</h3>
          <p style="margin:0 0 8px;font-size:12.5px;color:var(--text-secondary);">${m.desc}</p>
          <span class="tab-tag planned">数据源规划：${m.source}</span>
        </div>
      `
      )
      .join('');

    container.innerHTML = `
      <section class="panel">
        <div class="panel-header">
          <div class="panel-title-group">
            <h2>${spec.title}（多看板扩展架构预留模块）</h2>
            <p class="panel-subtitle">${spec.thesis}</p>
          </div>
          <span class="tab-tag planned">Phase ${spec.phase} · 待接入 ETL</span>
        </div>
        <div class="briefing-banner" style="margin-bottom:16px;">
          <p class="briefing-headline" style="margin-bottom:6px;">为什么预留此看空联动看板？</p>
          <p style="margin:0;font-size:12.8px;color:var(--text-secondary);">
            ${spec.rationale}
            本仓库已通过 <code>src/dashboards/registry.js</code> 与 <code>.github/copilot-instructions.md</code> 完成插件化隔离，后续只需新增一个 Python 定时抓取脚本与对应视图文件即可无缝激活。
          </p>
        </div>
        <div class="grid-2col">${metricCards}</div>
      </section>
    `;
  };
}

export const DASHBOARD_REGISTRY = [
  {
    id: 'mining-reflexivity',
    shortLabel: '01 · 挖矿拥挤度与成本负反馈',
    status: 'live',
    statusText: 'LIVE',
    mount: renderMiningDashboard,
  },
  {
    id: 'derivatives-liquidation',
    shortLabel: '02 · 衍生品杠杆与爆仓清算瀑布',
    status: 'planned',
    statusText: 'PHASE 2',
    mount: renderRoadmapPlaceholder({
      phase: 2,
      title: 'Dashboard 02 · 比特币衍生品杠杆拥挤度与多头清算瀑布跟踪',
      thesis: '跟踪下跌趋势初期“高杠杆多头连环爆仓 → 现货被动砸盘 → 击穿矿工现金流生死线”的第一推力',
      rationale:
        '在您的看空传导链条中，衍生品高杠杆多头爆仓往往是价格快速击穿矿企 L1/L2 成本线的点火器，随后才引发矿工抛储与算力去拥挤化第二波助跌。',
      plannedMetrics: [
        {
          name: '全网合约未平仓量 / 流通市值比 (OI / Market Cap)',
          desc: '衡量场内衍生品投机杠杆拥挤度，高位拐头往往对应去杠杆踩踏起点。',
          source: 'Binance / Bybit / OKX 公开合约 API',
        },
        {
          name: '永续合约资金费率与期现基差 (Funding Rate & Basis)',
          desc: '识别多头盲目抄底杠杆负隅顽抗与空头拥挤度状态。',
          source: '交易所免鉴权 Funding Rate 历史接口',
        },
        {
          name: '多空爆仓量脉冲与清算密度分布',
          desc: '定量监测单日亿美元级多头强平瀑布与关键心理关口下方的止损流动性池。',
          source: '公开强平流聚合 + CoinGlass 核验入口',
        },
        {
          name: '美股高杠杆囤币主体 (MSTR / 矿企可转债) 溢价率与偿债压力',
          desc: '追踪企业级杠杆囤币飞轮从正溢价融资买币逆转为折价被动去杠杆的临界点。',
          source: 'SEC EDGAR & Yahoo Finance 行情对比',
        },
      ],
    }),
  },
  {
    id: 'etf-macro-liquidity',
    shortLabel: '03 · ETF 资金流与宏观美元流动性',
    status: 'planned',
    statusText: 'PHASE 3',
    mount: renderRoadmapPlaceholder({
      phase: 3,
      title: 'Dashboard 03 · 现货 ETF 申赎流向与全球宏观流动性阀门',
      thesis: '监控机构边际买盘衰竭、ETF 顺周期净流出与实际利率高企对风险资产估值中枢的压制',
      rationale:
        '比特币固定日产 450 BTC 叠加矿工抛储需要持续的法币净流入承接；一旦现货 ETF 从净流入翻转为持续净流出，需求侧坍塌将直接驱动价格与挖矿成本双双下移。',
      plannedMetrics: [
        {
          name: '美国现货 BTC ETF 每日净流入/流出与累计持仓成本带',
          desc: '追踪 IBIT、FBTC 等头部 ETF 份额赎回拐点及机构平均持仓盈亏线。',
          source: 'Farside / 发行商公开持仓 CSV',
        },
        {
          name: '美联储净流动性指标 (Fed Net Liquidity: WALCL - TGA - RRP)',
          desc: '刻画美元基础流动性扩张或收缩对比特币风险偏好的宏观锚定关系。',
          source: 'FRED 圣路易斯联储公开免费 API',
        },
        {
          name: '美债 10Y 实际收益率 (TIPS) 与美元指数 (DXY)',
          desc: '衡量无生息资产（BTC）相对于美元无风险真实回报的机会成本压力。',
          source: 'FRED & 公开外汇指数接口',
        },
        {
          name: '全网稳定币总市值增速 (USDT + USDC 30D Net Mint)',
          desc: '监测加密原生场内美元承接弹药是在净流入还是净抽水离场。',
          source: 'DefiLlama Stablecoins 免鉴权公开 API',
        },
      ],
    }),
  },
];
