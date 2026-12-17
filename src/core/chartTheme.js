import * as echarts from 'echarts/core';
import { BarChart, LineChart } from 'echarts/charts';
import {
  DataZoomComponent,
  GridComponent,
  LegendComponent,
  LegendScrollComponent,
  MarkAreaComponent,
  MarkLineComponent,
  TooltipComponent,
} from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';

echarts.use([
  LineChart,
  BarChart,
  GridComponent,
  TooltipComponent,
  LegendComponent,
  LegendScrollComponent,
  DataZoomComponent,
  MarkLineComponent,
  MarkAreaComponent,
  CanvasRenderer,
]);

const activeCharts = new Map();

export function getThemePalette() {
  const isLight = document.documentElement.getAttribute('data-theme') === 'light';
  if (isLight) {
    return {
      isLight: true,
      textPrimary: '#0f172a',
      textSecondary: '#334155',
      textMuted: '#64748b',
      axisLine: 'rgba(15, 23, 42, 0.16)',
      splitLine: 'rgba(15, 23, 42, 0.07)',
      tooltipBg: 'rgba(255, 255, 255, 0.96)',
      tooltipBorder: 'rgba(15, 23, 42, 0.16)',
      amber: '#c97a10',
      crimson: '#cf342c',
      crimsonArea: 'rgba(207, 52, 44, 0.13)',
      emerald: '#138a5e',
      emeraldArea: 'rgba(19, 138, 94, 0.12)',
      steel: '#1c74d9',
      steelArea: 'rgba(28, 116, 217, 0.12)',
      ochre: '#9e7a1e',
      slate: '#94a3b8',
      priceLine: '#0f172a',
    };
  }
  return {
    isLight: false,
    textPrimary: '#ecf1f8',
    textSecondary: '#9fb0c7',
    textMuted: '#6c7e96',
    axisLine: 'rgba(148, 163, 184, 0.2)',
    splitLine: 'rgba(148, 163, 184, 0.08)',
    tooltipBg: 'rgba(13, 19, 28, 0.95)',
    tooltipBorder: 'rgba(148, 163, 184, 0.25)',
    amber: '#e5982a',
    crimson: '#e5534b',
    crimsonArea: 'rgba(229, 83, 75, 0.16)',
    emerald: '#22b57e',
    emeraldArea: 'rgba(34, 181, 126, 0.15)',
    steel: '#3b9eff',
    steelArea: 'rgba(59, 158, 255, 0.14)',
    ochre: '#d4b159',
    slate: '#64748b',
    priceLine: '#f8fafc',
  };
}

export function baseTooltipConfig(p) {
  return {
    trigger: 'axis',
    backgroundColor: p.tooltipBg,
    borderColor: p.tooltipBorder,
    borderWidth: 1,
    textStyle: {
      color: p.textPrimary,
      fontSize: 12,
      fontFamily: "'Inter', 'Noto Sans SC', sans-serif",
    },
    axisPointer: {
      type: 'cross',
      lineStyle: { color: p.textMuted, width: 1, type: 'dashed' },
      crossStyle: { color: p.textMuted },
    },
  };
}

export function mountChart(domId, optionBuilder) {
  const el = document.getElementById(domId);
  if (!el) return null;
  if (activeCharts.has(domId)) {
    activeCharts.get(domId).instance.dispose();
    activeCharts.delete(domId);
  }
  const instance = echarts.init(el);
  const option = optionBuilder(getThemePalette());
  instance.setOption(option, true);
  activeCharts.set(domId, { instance, optionBuilder });
  return instance;
}

export function refreshAllChartThemes() {
  const palette = getThemePalette();
  for (const [, entry] of activeCharts.entries()) {
    entry.instance.setOption(entry.optionBuilder(palette), true);
  }
}

export function disposeAllCharts() {
  for (const [, entry] of activeCharts.entries()) {
    entry.instance.dispose();
  }
  activeCharts.clear();
}

window.addEventListener('resize', () => {
  for (const [, entry] of activeCharts.entries()) {
    entry.instance.resize();
  }
});

export function sliceSeriesByRange(dailySeries, rangeKey) {
  if (!Array.isArray(dailySeries) || dailySeries.length === 0) return [];
  if (rangeKey === 'ALL') return dailySeries;
  const daysMap = { '6M': 183, '1Y': 365, '3Y': 1095, '5Y': 1825 };
  const count = daysMap[rangeKey] || dailySeries.length;
  return dailySeries.slice(Math.max(0, dailySeries.length - count));
}

export function fmtUSD(val, digits = 0) {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return '—';
  return (
    '$' +
    Number(val).toLocaleString('en-US', {
      minimumFractionDigits: digits,
      maximumFractionDigits: digits,
    })
  );
}

export function fmtNum(val, digits = 2) {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return '—';
  return Number(val).toLocaleString('en-US', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
}

export function fmtPct(val, digits = 2, withSign = true) {
  if (val === null || val === undefined || Number.isNaN(Number(val))) return '—';
  const n = Number(val);
  const prefix = withSign && n > 0 ? '+' : '';
  return `${prefix}${n.toFixed(digits)}%`;
}
