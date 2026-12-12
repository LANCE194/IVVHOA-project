// Tables with className "table-stack" turn into one card per row on phones
// (see palette.css). Each cell then needs its column name next to it; this
// copies the header text into every cell's data-label, and keeps doing so as
// React adds rows, sorts or changes pages.

export function labelTable(table) {
  const head = table.tHead?.rows?.[table.tHead.rows.length - 1];
  if (!head) return;
  const names = [];
  for (const th of head.cells) {
    const text = (th.getAttribute('data-label') ?? th.textContent ?? '').trim();
    for (let i = 0; i < (th.colSpan || 1); i += 1) names.push(text);
  }
  for (const body of table.tBodies) {
    for (const row of body.rows) {
      let col = 0;
      for (const cell of row.cells) {
        const name = cell.colSpan > 1 ? '' : (names[col] || '');
        if (cell.getAttribute('data-label') !== name) cell.setAttribute('data-label', name);
        col += cell.colSpan || 1;
      }
    }
  }
}

export function labelAllTables(root = document) {
  root.querySelectorAll('table.table-stack').forEach(labelTable);
}

export function installTableLabels() {
  if (typeof window === 'undefined' || typeof MutationObserver === 'undefined' || window.__ivvhoaTableLabels) return;
  window.__ivvhoaTableLabels = true;
  let queued = false;
  const run = () => { queued = false; labelAllTables(); };
  const observer = new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(run);
  });
  const start = () => {
    observer.observe(document.body, { childList: true, subtree: true, characterData: true });
    run();
  };
  if (document.body) start();
  else document.addEventListener('DOMContentLoaded', start, { once: true });
}
