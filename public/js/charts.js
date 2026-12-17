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
