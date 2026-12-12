import { describe, it, expect } from 'vitest';
import { labelTable, labelAllTables } from './tableLabels.js';

function makeTable(html, cls = 'table-stack') {
  const div = document.createElement('div');
  div.innerHTML = `<table class="${cls}">${html}</table>`;
  document.body.appendChild(div);
  return div;
}

describe('tableLabels', () => {
  it('copies each column name into its cells', () => {
    const div = makeTable(`
      <thead><tr><th>Name</th><th>Phone</th><th>Status</th></tr></thead>
      <tbody><tr><td>Ana</td><td>0917</td><td>active</td></tr></tbody>`);
    labelTable(div.querySelector('table'));
    const labels = [...div.querySelectorAll('td')].map((td) => td.getAttribute('data-label'));
    expect(labels).toEqual(['Name', 'Phone', 'Status']);
    div.remove();
  });

  it('leaves full-width cells unlabeled and keeps columns aligned after a colspan', () => {
    const div = makeTable(`
      <thead><tr><th>A</th><th>B</th><th>C</th></tr></thead>
      <tbody>
        <tr><td colspan="3">No records</td></tr>
        <tr><td colspan="2">wide</td><td>c</td></tr>
      </tbody>`);
    labelTable(div.querySelector('table'));
    const cells = div.querySelectorAll('td');
    expect(cells[0].getAttribute('data-label')).toBe('');
    expect(cells[1].getAttribute('data-label')).toBe('');
    expect(cells[2].getAttribute('data-label')).toBe('C');
    div.remove();
  });

  it('only touches tables marked table-stack', () => {
    const marked = makeTable('<thead><tr><th>X</th></tr></thead><tbody><tr><td>1</td></tr></tbody>');
    const plain = makeTable('<thead><tr><th>Y</th></tr></thead><tbody><tr><td>2</td></tr></tbody>', 'table');
    labelAllTables();
    expect(marked.querySelector('td').getAttribute('data-label')).toBe('X');
    expect(plain.querySelector('td').hasAttribute('data-label')).toBe(false);
    marked.remove();
    plain.remove();
  });
});
