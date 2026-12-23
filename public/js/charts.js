/**
 * Lazy loader for the vendored Chart.js UMD bundle.
 * The bundle sets window.Chart when imported as a module; no default export.
 */

let chartPromise = null;

export function loadChart() {
  if (typeof window !== 'undefined' && window.Chart) return Promise.resolve(window.Chart);
  if (!chartPromise) {
    chartPromise = import('/js/vendor/chart.umd.js').then(() => {
      if (!window.Chart) throw new Error('Chart.js failed to load');
      return window.Chart;
    }).catch((err) => {
      chartPromise = null;
      throw err;
    });
  }
  return chartPromise;
}

/** Resolve theme-aware colors for charts from the CSS custom properties. */
export function themeColors() {
  const css = getComputedStyle(document.documentElement);
  const v = (name) => (css.getPropertyValue(name) || '').trim();
  return {
    muted: v('--muted') || '#8b93a7',
    grid: v('--border') || '#262b36',
    card: v('--card') || '#171a21',
    text: v('--text') || '#e8eaf0',
    green: v('--green') || '#27ae60',
    red: v('--red') || '#e74c3c',
    prev: v('--prev') || '#4a5160',
  };
}
