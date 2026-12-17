import './styles/index.css';
import { DASHBOARD_REGISTRY } from './dashboards/registry.js';
import { disposeAllCharts, refreshAllChartThemes } from './core/chartTheme.js';
import { initMethodologyDrawer } from './core/methodologyModal.js';

let currentDashboardId = DASHBOARD_REGISTRY[0].id;
let activeController = null;

function initThemeToggle() {
  const saved = localStorage.getItem('btc-terminal-theme') || 'dark';
  applyTheme(saved);

  const btn = document.getElementById('btn-theme-toggle');
  if (btn) {
    btn.addEventListener('click', () => {
      const curr = document.documentElement.getAttribute('data-theme') || 'dark';
      const next = curr === 'dark' ? 'light' : 'dark';
      applyTheme(next);
      localStorage.setItem('btc-terminal-theme', next);
      refreshAllChartThemes();
    });
  }
}

function applyTheme(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  const btn = document.getElementById('btn-theme-toggle');
  if (btn) {
    btn.textContent = theme === 'dark' ? '浅色模式' : '深色模式';
  }
}

function renderDashboardNav() {
  const nav = document.getElementById('nav-dashboard-tabs');
  if (!nav) return;

  nav.innerHTML = DASHBOARD_REGISTRY.map(
    (d) => `
      <button
        type="button"
        class="nav-tab-btn ${d.id === currentDashboardId ? 'is-active' : ''}"
        id="tab-btn-${d.id}"
        data-dashboard-id="${d.id}"
      >
        <span>${d.shortLabel}</span>
        <span class="tab-tag ${d.status}">${d.statusText}</span>
      </button>
    `
  ).join('');

  nav.querySelectorAll('.nav-tab-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.getAttribute('data-dashboard-id');
      if (targetId && targetId !== currentDashboardId) {
        switchDashboard(targetId);
      }
    });
  });
}

async function switchDashboard(dashboardId) {
  currentDashboardId = dashboardId;
  renderDashboardNav();
  disposeAllCharts();

  const root = document.getElementById('app-root');
  const entry = DASHBOARD_REGISTRY.find((d) => d.id === dashboardId);
  if (!root || !entry) return;

  root.innerHTML = `
    <div class="loading-state">
      <div class="loader-bar"></div>
      <p>正在加载模块视图...</p>
    </div>
  `;

  activeController = await entry.mount(root);
}

async function bootstrap() {
  initThemeToggle();
  initMethodologyDrawer();
  renderDashboardNav();

  const refreshBtn = document.getElementById('btn-refresh-live');
  if (refreshBtn) {
    refreshBtn.addEventListener('click', async () => {
      if (activeController && typeof activeController.refreshLive === 'function') {
        refreshBtn.disabled = true;
        refreshBtn.textContent = '同步中...';
        try {
          await activeController.refreshLive();
        } finally {
          refreshBtn.disabled = false;
          refreshBtn.textContent = '刷新实时盘口';
        }
      }
    });
  }

  await switchDashboard(currentDashboardId);
}

bootstrap();
