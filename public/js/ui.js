/** Small shared UI helpers for the views. */

export function emptyState(message = 'No data yet. Tap the refresh button to sync.') {
  return `<section class="card"><p class="empty">${message}</p></section>`;
}
