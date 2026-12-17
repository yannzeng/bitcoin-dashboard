# Bitcoin Macro & On-Chain Bearish Research Terminal

> **核心研究命题（李嘉图地租与动态成本负反馈）**：比特币的单位挖矿成本**不是**决定币价下限的外生刚性铁底，而是由币价与全网算力拥挤度共同决定的内生结果变量。由于比特币协议每 2,016 个区块动态校准难度，日均新币供给恒定在约 **450 BTC**（零价格弹性供给），高成本矿工拔电停机不会减少哪怕一枚新比特币的市场供给。相反，当币价进入下行趋势引发杠杆爆仓、老旧矿机击穿现金电费关机、高负债矿企抛售库存 BTC 以及矿场电力永久转向 AI/HPC 数据中心时，全网算力与难度 $D$ 的回撤、在网机队能效 $\bar{\eta}$ 的提纯以及边际电价 $\bar{P}_e$ 的重定价将把挖矿成本中枢主动向下拉低。

---

## 一、 已上线与规划看板（Multi-Dashboard Hub）

| 看板编号 | 看板名称 | 状态 | 核心覆盖内容 |
| :--- | :--- | :---: | :--- |
| **Dashboard 01** | **挖矿拥挤度与动态成本负反馈看板** | `LIVE` | 四阶段熊市状态机、交互式负反馈压力测试沙盘、四级成本走廊 vs 现价、全网算力与 Hash Ribbons、协议难度与实时预测器、第一性原理零延迟 Hashprice & Puell Multiple、仿剑桥 CBECI 电力消耗指数 (GW/TWh) 与活跃矿机台数、二手 ASIC 价格指数、矿池集中度及美股矿企财库/AI 转产 MW 台账 |
| **Dashboard 02** | **衍生品杠杆与爆仓清算瀑布看板** | `PHASE 2` | OI/市值比、资金费率与期现基差、多头强平密度、高杠杆囤币主体溢价率监控（插件槽已就绪） |
| **Dashboard 03** | **现货 ETF 资金流与全球宏观流动性看板** | `PHASE 3` | 美国现货 ETF 每日净申赎、美联储净流动性 (WALCL-TGA-RRP)、10Y 美债实际收益率、稳定币净铸造增速（插件槽已就绪） |

---

## 二、 协议底层物理恒等式与数据管道

单枚 BTC 的直接可变电力成本（L1 短期真实关机底）严格遵循协议数学恒等式：

$$\text{Cost}_{\text{elec}} = \frac{D \times 2^{32}}{R_{\text{block}} \times 10^{12}} \times \frac{\eta(\text{J/TH})}{3.6 \times 10^6} \times P_e(\text{USD/kWh})$$

每投入 $1\ \text{PH/s}$ 算力的日毛收入（Hashprice）与机型关机盈亏平衡阈值为：

$$\text{Hashprice (USD/PH/天)} = \frac{86,400 \times 10^{15}}{D \times 2^{32}} \times R_{\text{block}} \times P_{\text{BTC}}, \qquad \text{Breakeven Hashprice} = 24 \times \eta(\text{W/TH}) \times P_e(\text{USD/kWh})$$

### 零成本混合数据架构
1. **GitHub Actions 定时 ETL（每 6 小时自动运行）**：
   - `scripts/fetch_mining_data.py` 从免鉴权公开接口（`mempool.space` 2009–至今全历史算力/470+次协议难度周期/真实区块总奖励/矿池分布 + `Coinbase` 现货价）执行第一性原理零延迟计算，彻底规避第三方免费指标 API 常见的 7 天数据延迟。
   - `scripts/cbeci_power_model.py` 基于 `data/catalog/asic_models.json` 开源硬件参数库复现剑桥 CCAF（Marc Bevand）盈利矿机篮子模型，推算全网实时耗电功率上/中/下三界（GW & 年化 TWh）与隐含在线矿机台数。
   - `scripts/generate_ai_briefing.py` 利用 GitHub Actions 内置 `GITHUB_TOKEN`（`models: read` 权限）调用 **GitHub Models** 自动生成顶部周期诊断摘要（限流或离线时自动无感回退至确定性规则诊断引擎）。
2. **浏览器实时盘口叠加（秒级刷新）**：
   - 前端打开时自动通过 CORS 请求最新 BTC 现价与当前 2,016 区块周期的实时重定目标进度，动态更新实时 Hashprice 与成本倒挂倍率。

---

## 三、 本地开发与数据刷新

```bash
# 1. 安装前端依赖 (Vite + Apache ECharts)
npm install

# 2. (可选) 重新拉取最新链上历史数据、生成诊断简报并校验数学恒等式
npm run etl

# 3. 启动本地开发预览服务器 (自动同步 data/ 至 public/data/)
npm run dev

# 4. 构建生产环境静态站点至 dist/
npm run build
```

---

## 四、 使用 GitHub Copilot Pro+ (`@copilot`) 半自动更新矿企财报台账

美股上市矿企（MARA、CLSK、RIOT、IREN、CIFR、CORZ、WULF、BTDR 等）的季度 L1/L2/L4 成本与转产 AI/HPC 兆瓦配额维护在 `data/catalog/public_miners.json`：
1. 在 GitHub 仓库点击 **Issues → New issue → 选择「更新上市矿企季报成本与 AI/HPC 转产台账 (@copilot)」**；
2. 填入股票代码与最新 `10-Q/10-K` 或月度产币/AI 合同摘要并提交；
3. 将该 Issue 指派给 **`@copilot`**（Copilot Cloud Agent），代理将自动解析更新 JSON 台账、通过 `ci.yml` 公式与构建校验并提交 Pull Request。

---

*免责声明：本仓库所有数据模型与推演沙盘仅用于比特币工作量证明（PoW）微观经济学与链上周期研究，不构成任何投资或交易建议。*
