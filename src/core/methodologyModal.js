export const METHODOLOGY_SPECS = {
  stage_cockpit: {
    dimension: '全局周期状态机 · 熊市四阶段传导框架',
    title: '看空负反馈四阶段状态机与 6 大量化出清触发器',
    formula:
      '触发器1: 成本/市价比 = L3全网总成本 ÷ BTC现价 > 1.00x\n触发器2: Hashprice < $26.00 / PH / 天\n触发器3: Puell Multiple < 0.65\n触发器4: Hash Ribbons SMA_30(Hashrate) < SMA_60(Hashrate)\n触发器5: 距离协议难度历史峰值 (ATH) 天数 > 180 天\n触发器6: 协议难度较 ATH 回撤幅度 <= -20.0%',
    logic:
      '将“价格下跌 → 矿工资产负债表挤兑抛储 → 老机拔电与电力转产 AI → 难度坍塌带动边际挖矿成本下移”的李嘉图地租负反馈拆解为可逐级验证的四阶段路线图：① 成本倒挂击穿伪支撑期 → ② 抛储挤兑顺周期助跌期 → ③ 物理算力出清与成本中枢下移期 → ④ 边际卖盘枯竭新均衡筑底期（空头止盈观察）。',
    limitations: [
      '阶段切换并非匀速直线：受北美大矿企 PPA 照付不议电力长约与预售新矿机延期交付（算力棘轮）影响，阶段一至阶段三往往历时 3–9 个月。',
      '阶段四金叉信号仅代表“来自矿工端的被动清算抛压告一段落”，并不自动等同于宏观流动性牛市重启。',
    ],
    frequency: '每次 ETL 运行（每 6 小时）重新判定基准阶段，并在网页打开时结合实时现货价动态更新倒挂指标。',
    portals: [
      { label: 'Bitbo 矿工投降算力丝带', url: 'https://charts.bitbo.io/miner-capitulation/' },
      { label: 'HashrateIndex 矿业综合面板', url: 'https://hashrateindex.com/' },
      { label: 'MacroMicro 全网成本/币价比', url: 'https://en.macromicro.me/charts/29435/bitcoin-production-total-cost' },
    ],
  },

  cost_corridor: {
    dimension: '维度三 & 四 · 四级成本金字塔与李嘉图地租验证',
    title: '比特币四级挖矿成本走廊 vs 现货价格 & 成本/市价比',
    formula:
      'L1 直接电力关机成本 (USD/BTC) = [ (D × 2^32) / (R_block × 10^12) ] × [ η (J/TH) / 3.6×10^6 ] × P_e (USD/kWh)\nL3 全网估算总成本 ≈ 全网加权 L1 纯电费 (含 PUE 1.10) ÷ 0.68\n成本/市价比 (Cost-to-Price Ratio) = L3 全网总成本 ÷ BTC 现货价格',
    logic:
      '市场上流传的“挖一枚比特币成本 4 万–8 万+ 美金”源于四级截然不同的财务口径：① L1 直接电力可变成本（3.4万–6.5万，唯一决定短期拔电关机的真实边际门槛）；② L2 企业全维持现金成本（6.0万–8.5万，含总部 SG&A 与百亿级有息债务利息，决定矿企是否现金流流血或抛售库存）；③ L3 自上而下全网总成本模型（如 MacroMicro / 摩根大通 7.8万–8.6万）；④ L4 GAAP 全口径会计成本（11.8万–24万，含3年矿机折旧 D&A 与股权激励 SBC）。由于矿机购置属沉没成本，Riot 等矿企在财报附注中明确声明短期开机决策完全忽略折旧。',
    limitations: [
      '因果倒置陷阱：固定日产 ~450 BTC 的零价格弹性供给意味着高成本矿工停机不会减少哪怕 1 枚新币供给；当成本/市价比 > 1.0 倒挂时，不是币价必然反弹去迎合高成本，而是算力去拥挤化将成本线向下拉低去迎合低币价。',
      '混合转型扭曲：Core Scientific、Cipher、TeraWulf 等为建 AI 数据中心举借高息债务，将巨额利息分摊到萎缩的 BTC 产量上会严重虚增账面 L2/L4 单币成本；观测纯挖矿底应锁定 CleanSpark、IREN 的 L1 电费与物理公式曲线。',
      '北美限电补贴垫：拥有低价固定 PPA 的大矿场在极端天气停机倒卖电力可获巨额电网抵免（如 Riot 单季每币抵扣超 $2.1 万），会推迟企业破产清算出清时点。',
    ],
    frequency: 'GitHub Actions 每 6 小时自动更新链上难度与奖励；打开网页时叠加秒级现货价格实时重算倒挂比值；上市矿企财报台账按季更新。',
    portals: [
      { label: '剑桥 CBECI 边际生产成本官网', url: 'https://ccaf.io/cbnsi/cbeci/mining_map/mining_data' },
      { label: 'MacroMicro 比特币平均挖矿总成本', url: 'https://en.macromicro.me/charts/29435/bitcoin-production-total-cost' },
      { label: 'CoinShares 矿业季度深度报告', url: 'https://coinshares.com/insights/research-data/' },
      { label: 'SEC EDGAR 上市矿企原始 10-K/10-Q', url: 'https://www.sec.gov/edgar/searchedgar/companysearch' },
    ],
  },

  reflexivity_sandbox: {
    dimension: '核心看空验证工具 · 动态负反馈沙盘',
    title: '“价格决定成本”负反馈螺旋与边际电费塌陷推演器',
    formula:
      '新难度 D_sim = D_current × (1 + ΔD%)\n各机型模拟日净利 (USD/天) = [ (86,400 × h_rig × 10^12) / (D_sim × 2^32) × R_block × P_BTC_sim ] - [ 24 × (Power_W / 1000) × P_e ]\n新 L1 单币电费 = 原 L1 单币电费 × (D_sim / D_current) × (P_e_sim / P_e_base)',
    logic:
      '通过控制变量直接验证当币价下跌引发“杠杆爆仓 + 老机击穿关机价拔电 + 到期矿场永久转产 AI/HPC”三大去拥挤通道后，单位 BTC 生产成本如何通过（1）难度 D 1:1 线性下调、（2）在网机队能效 η 向 <15 J/TH 乃至 <10 J/TH 提纯、（3）幸存算力向 $0.03–$0.035/kWh 超低 PPA 集中三大乘数共振下移。',
    limitations: [
      '算力向下粘性（棘轮效应）：2022 年熊市复盘表明，牛市预订的新一代低能耗矿机延期交付（1 台 600 TH/s 水冷新机顶替 6 台老 S19）以及 PPA“照付不议”最低用电条款，常使算力与难度出清滞后于币价暴跌 3–9 个月。',
      '二手矿机折价易手：矿企破产消灭的是股东权益而非物理矿机，债权人二折甩卖 ASIC 给伴生气/水电超低电价矿场复产会形成算力缓冲垫。',
    ],
    frequency: '浏览器端纯前端零延迟实时交互推演（基准难度与区块奖励自动锚定最新链上读数）。',
    portals: [
      { label: 'HashrateIndex 矿机盈利实时排行', url: 'https://hashrateindex.com/machines' },
      { label: 'Newhedge 难度调整推演器', url: 'https://newhedge.io/bitcoin/difficulty-estimator' },
    ],
  },

  hashrate_ribbons: {
    dimension: '维度一 · 算力竞争与矿工投降识别',
    title: '全网算力（7D / 30D / 60D MA）与算力丝带（Hash Ribbons）',
    formula:
      '全网隐含日算力 H_net ≈ (当日实际出块数 / 144) × (D × 2^32 / 600)\nHash Ribbons 矿工投降期判定：SMA_30(H_net) < SMA_60(H_net)（30日算力均线下穿60日均线“死叉”）',
    logic:
      '由于矿池 Stratum 聚合屏蔽了个体矿工 IP 与身份，全网算力并非链上直接读数，而是基于实际出块速率与当前难度反推的统计量。当 30D 算力均线下穿 60D 均线进入“死叉”（图表红色阴影带）时，确认行业级矿工拔电投降正式发生，往往伴随高负债矿工被动抛售库存 BTC 助跌币价；当 30D 重新金叉上穿 60D 时提示高成本算力清洗接近尾声。',
    limitations: [
      '单日泊松出块噪音：单日出块快慢的随机运气会导致日度反推算力出现 ±10% 假波动，研判趋势必须锁定 7D 与 30D 移动平均。',
      '算力持平 ≠ 机器未减少：在新旧半导体代际更替期，大量 >25 J/TH 老机拔电可能被少量 <10 J/TH 新旗舰上架抵消，需配合本看板模块五的“耗电功率 GW 背离图”交叉甄别。',
    ],
    frequency: 'GitHub Actions 每 6 小时同步 mempool.space 全历史算力序列并重算均线与投降区间。',
    portals: [
      { label: 'HashrateIndex 实时全网算力面板', url: 'https://hashrateindex.com/' },
      { label: 'Bitbo 矿工投降 (Hash Ribbons) 图表', url: 'https://charts.bitbo.io/miner-capitulation/' },
      { label: 'Bitbo 实时算力曲线', url: 'https://charts.bitbo.io/hashrate/' },
    ],
  },

  difficulty_retarget: {
    dimension: '维度一 · 协议硬性拥挤度基准',
    title: '挖矿难度（Difficulty）、周期调幅与下一重定目标预测',
    formula:
      '每 2,016 个区块（目标时长 14 天 = 20,160 分钟）硬性校准：D_new = D_old × (20,160 分钟 / 最近 2,016 区块实际耗时)\n单周期协议调幅上限为 4 倍，下限为 1/4。',
    logic:
      '与存在估算误差的日算力不同，挖矿难度是写入区块头的精确协议常数，是衡量单位算力竞争拥挤度最干净的中周期标尺。重点盯防三大熊市出清信号：① 单次下调超 -7%~-8%（标志大规模集中拔电，如 2021.07 -27.94%、2026.02 -11%、2026.06 -10.09%、2026.12 -7.18%）；② 连续 3 次及以上负向调整；③ 难度未创历史新高的持续天数（超 240 天确认长周期去产能）。',
    limitations: [
      '两周协议滞后窗口：在两次重定目标之间的 14 天内，若算力骤降会导致出块变慢但账面难度暂未下调，矿工承受短暂双杀，因此本面板实时集成了 mempool.space 当前周期进度与下次调幅预测器。',
    ],
    frequency: '历史周期每 2,016 区块固化；当前周期进度与下调预测在每次打开网页时通过浏览器实时拉取。',
    portals: [
      { label: 'Newhedge 实时难度重定目标预测', url: 'https://newhedge.io/bitcoin/difficulty-estimator' },
      { label: 'HashrateIndex 挖矿难度数据库', url: 'https://data.hashrateindex.com/bitcoin-compute-data/difficulty' },
      { label: 'Spark 历史难度周期全集', url: 'https://www.spark.money/tools/bitcoin-difficulty-epochs-reference' },
      { label: 'CoinWarz 难度历史', url: 'https://www.coinwarz.com/bitcoin-difficulty' },
    ],
  },

  hashprice_puell: {
    dimension: '维度四 · 单位算力经济效益与现金流压力',
    title: '算力价格（Hashprice）关机阈值与普埃尔倍数（Puell Multiple）',
    formula:
      'Hashprice (USD/PH/天) = [ (86,400 × 10^15) / (D × 2^32) ] × R_block(补贴+手续费) × BTC_USD\n机型关机盈亏平衡 Hashprice = 24 × η (W/TH) × P_e (USD/kWh)\nPuell Multiple = 当日全网新产币美元总价值 ÷ 过去 365 日日均产币美元价值',
    logic:
      'Hashprice 是矿工每天决定“继续开机还是拉闸拔电”的直接仪表盘，将币价、区块补贴、链上手续费与全网难度四大变量浓缩为每 1 PH/s 算力的日毛收入。本系统直接用协议底层区块奖励与精确难度做第一性原理计算，消除了免费第三方 API 常见的 7 天数据延迟。Puell Multiple 则刻画全行业现金流相对于过去一年均值的压缩烈度，跌破 0.60 历史上高度吻合矿工现金流断裂与投降窗口。',
    limitations: [
      'Hashprice 为毛收入口径，未扣除矿池费率（FPPS 约 1%–2%）、第三方场地托管溢价以及矿企总部财务利息。',
      '减半事件跳变：每次区块补贴减半会导致 Puell Multiple 分子出现一次性台阶下移，需结合减半后时间窗口综合判读。',
    ],
    frequency: 'GitHub Actions 每 6 小时更新完整日线；浏览器端叠加实时 BTC 现价秒级刷新当日 Hashprice。',
    portals: [
      { label: 'HashrateIndex Hashprice 官方指数', url: 'https://data.hashrateindex.com/bitcoin-compute-data/bitcoin-hashprice-index' },
      { label: 'BGeometrics Hashprice 历史图表', url: 'https://charts.bgeometrics.com/hashprice.html' },
      { label: 'The Block Hashprice 数据', url: 'https://www.theblock.co/data/bitcoin/bitcoin-hashprice-index' },
    ],
  },

  cbeci_power_fleet: {
    dimension: '维度二 & 三 · 物理能源消耗、在网机队与硬件清算',
    title: '仿剑桥 CBECI 全球挖矿电力指数（GW/TWh）、活跃矿机台数与二手 ASIC 价格',
    formula:
      '盈利矿机篮子筛选：保留房龄 ≤ 5.5 年且 Hashprice ≥ 24 × η_i × $0.05/kWh 的已上市 SHA-256 机型\n理论下界功率 (GW) = H_net(EH/s) × η_min × PUE(1.01) ÷ 1000\n最佳估计功率 (GW) = H_net(EH/s) × η_weighted × PUE(1.10) ÷ 1000（年化 TWh = GW × 8.76）\n理论上界功率 (GW) = H_net(EH/s) × η_marginal × PUE(1.20) ÷ 1000\n推算在网活跃矿机台数 = H_net(TH/s) ÷ 盈利篮子加权单机算力 h_avg(TH/s)',
    logic:
      '去中心化比特币网络无法安装总电表。本引擎复现剑桥大学 CCAF（Marc Bevand）混合自上而下模型，利用开源可审计的 18 款历代主流 ASIC 参数库动态推算三条功率边界。核心实战价值在于捕捉“算力横盘但实时功率 GW 显著下台阶”的背离信号——证明币价下跌已将 >25 J/TH 高耗能老机型踢出盈利篮子，真实物理能源投入与在线机器台数正在隐性萎缩。同时追踪二手 ASIC 价格（从 $120/TH 跌至 ~$1/TH 废铁价）监测资本开支枯竭与硬件折旧重置。',
    limitations: [
      '统一基准电价假设：默认按 $0.05/kWh 工业均价筛选盈利篮子，未能完全捕捉俄罗斯、中东、非洲油田伴生气或主权非市场化超低电价暗算力的抗跌韧性。',
      '二手矿机报价流动性较低，大宗破产整场清算往往比公开零售指数还有额外折价。',
    ],
    frequency: '功率与机队结构随每日算力与 Hashprice 自动重算；矿机型号与二手 ASIC 价格台账按月/季维护。',
    portals: [
      { label: '剑桥大学 CCAF CBECI 实时电力指数', url: 'https://ccaf.io/cbeci/' },
      { label: 'CBECI 方法论官方技术白皮书', url: 'https://ccaf.io/cbnsi/cbeci/methodology' },
      { label: 'Simple Mining 二手矿机价格历史指数', url: 'https://www.simplemining.io/asic-price-index' },
    ],
  },

  miner_flows_filings: {
    dimension: '维度五 · 链上抛压、财报透视与 AI/HPC 电力永久虹吸',
    title: '矿池集中度、全网现金流缺口、上市矿企财库清仓与 AI 转产兆瓦台账',
    formula:
      '全网日净电费现金流盈余/缺口 = 每日新产币美元总价值 - [ 最佳估计功率(GW) × 10^6 × 24h × $0.05/kWh ]\n矿池集中度 CR3 = 前三大矿池近 30 日出块数 ÷ 全网近 30 日总出块数',
    logic:
      '针对“矿工跌破成本是否会惜售托底”的多空争议，实证表明矿工资产以高波动 BTC 计价而电费与 127 亿美元行业债务以刚性 USD 计价：一旦日现金流盈余收窄乃至转负，矿工不仅 100% 抛售每日新挖 450 BTC，还被迫清算历史库存以免质押信贷爆仓（2026 年 14 家上市矿企已抛售近半数储备）。更关键的新周期变量是 AI/HPC 数据中心单位兆瓦回报约为挖矿 2 倍，美股矿企签署超 700 亿美元 AI 合同，数千兆瓦（MW）电力配额正在永久退出比特币网络。',
    limitations: [
      '商业链上钱包聚类局限：CryptoQuant / Glassnode 的 Miner Reserves 地址聚类属商业付费 API，且常将矿池/矿企内部冷热钱包整理或托管划转误判为抛售；结合美股矿企 SEC 10-K/10-Q 法定财库披露与本面板现金流缺口交叉验证更为可靠。',
      '私募算力黑箱：非上市私募矿场占全球算力过半，无公开财报披露其具体债务杠杆。',
    ],
    frequency: '矿池份额每 6 小时由 mempool.space 自动同步；上市矿企财报与 AI 转产台账支持通过本仓库 @copilot Issue 模板半自动解析提 PR 更新。',
    portals: [
      { label: 'HashrateIndex 全球矿池实时份额', url: 'https://hashrateindex.com/hashrate/pools' },
      { label: 'CoinGlass 链上矿工流出量免费日线', url: 'https://www.coinglass.com/pro/onchain/bitcoin-miner-outflows' },
      { label: 'BGeometrics 矿工链上流出图表', url: 'https://charts.bgeometrics.com/miner_outflow.html' },
      { label: 'CryptoQuant 矿工总储备图表', url: 'https://cryptoquant.com/asset/btc/chart/miner-flows/miner-reserve' },
    ],
  },
};

export function initMethodologyDrawer() {
  const backdrop = document.getElementById('methodology-backdrop');
  const closeBtn = document.getElementById('btn-close-drawer');

  function closeDrawer() {
    if (backdrop) backdrop.hidden = true;
  }

  if (closeBtn) closeBtn.addEventListener('click', closeDrawer);
  if (backdrop) {
    backdrop.addEventListener('click', (e) => {
      if (e.target === backdrop) closeDrawer();
    });
  }
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && backdrop && !backdrop.hidden) {
      closeDrawer();
    }
  });

  document.addEventListener('click', (e) => {
    const trigger = e.target.closest('[data-methodology-key]');
    if (!trigger) return;
    const key = trigger.getAttribute('data-methodology-key');
    openMethodologyDrawer(key);
  });
}

export function openMethodologyDrawer(key) {
  const spec = METHODOLOGY_SPECS[key];
  const backdrop = document.getElementById('methodology-backdrop');
  const dimEl = document.getElementById('drawer-dimension');
  const titleEl = document.getElementById('drawer-title');
  const bodyEl = document.getElementById('drawer-body');

  if (!spec || !backdrop || !bodyEl) return;

  dimEl.textContent = spec.dimension;
  titleEl.textContent = spec.title;

  const limItems = spec.limitations.map((item) => `<li>${item}</li>`).join('');
  const portalChips = spec.portals
    .map(
      (p) =>
        `<a class="portal-chip" href="${p.url}" target="_blank" rel="noopener noreferrer">${p.label} ↗</a>`
    )
    .join('');

  bodyEl.innerHTML = `
    <div class="drawer-section">
      <h4>1. 计算逻辑与核心数学公式</h4>
      <p>${spec.logic}</p>
      <pre class="formula-box">${spec.formula}</pre>
    </div>
    <div class="drawer-section">
      <h4>2. 统计局限性与市场认知误区（看空必读）</h4>
      <ul>${limItems}</ul>
    </div>
    <div class="drawer-section">
      <h4>3. 更新频率与数据管道</h4>
      <p>${spec.frequency}</p>
    </div>
    <div class="drawer-section">
      <h4>4. 免费公开权威查看与交叉核验入口</h4>
      <div class="portal-links-row">${portalChips}</div>
    </div>
  `;

  backdrop.hidden = false;
}
