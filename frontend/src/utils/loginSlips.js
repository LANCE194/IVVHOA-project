// Sign-in slips for member logins created in bulk: printable cards to hand
// out with the QR passes, and a CSV for the secretary's records.

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function loginSlipsCsv(rows, siteUrl) {
  const cell = (v) => {
    const s = String(v ?? '');
    // Quote, and neutralise spreadsheet formulas (=, +, -, @).
    const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
    return `"${safe.replace(/"/g, '""')}"`;
  };
  const lines = [['Name', 'Address', 'Username', 'Temporary password', 'Website'].map(cell).join(',')];
  for (const r of rows) lines.push([r.name, r.address, r.username, r.password, siteUrl].map(cell).join(','));
  return lines.join('\r\n');
}

export function loginSlipsHtml(rows, siteUrl) {
  const slips = rows.map((r) => `
    <div class="slip">
      <div class="hoa">Isla Verde Village HOA · Member Portal</div>
      <div class="name">${esc(r.name)}</div>
      ${r.address ? `<div class="addr">${esc(r.address)}</div>` : ''}
      <table>
        <tr><td>Website</td><td><b>${esc(siteUrl)}</b></td></tr>
        <tr><td>Username</td><td class="mono"><b>${esc(r.username)}</b></td></tr>
        <tr><td>Temporary password</td><td class="mono"><b>${esc(r.password)}</b></td></tr>
      </table>
      <div class="note">You'll choose your own password the first time you sign in. There you can see your attendance, penalties, payments and your QR pass.</div>
    </div>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>Member sign-in slips</title><style>
    @page { size: A4; margin: 10mm; }
    body { font-family: 'Segoe UI', Arial, sans-serif; margin: 0; color: #111; }
    .grid { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 6mm; }
    .slip { border: 1px dashed #888; border-radius: 4px; padding: 4mm 5mm; break-inside: avoid; font-size: 10.5pt; }
    .hoa { font-size: 8pt; text-transform: uppercase; letter-spacing: .05em; color: #555; }
    .name { font-size: 12.5pt; font-weight: 700; margin-top: 1mm; }
    .addr { font-size: 8.5pt; color: #444; }
    table { margin-top: 2mm; border-collapse: collapse; }
    td { padding: .6mm 3mm .6mm 0; vertical-align: top; overflow-wrap: anywhere; }
    td:first-child { color: #555; white-space: nowrap; }
    .mono { font-family: Consolas, 'Courier New', monospace; font-size: 11.5pt; }
    .note { font-size: 8pt; color: #555; margin-top: 2mm; }
  </style></head><body><div class="grid">${slips}</div></body></html>`;
}

// Prints through a hidden iframe: works in browsers and in the desktop app
// (which blocks pop-up windows).
export function printHtml(html) {
  // Android app: printed natively (printer or "Save as PDF").
  if (window.IVVHOAAndroid?.printHtml) {
    window.IVVHOAAndroid.printHtml(html, 'Member sign-in slips');
    return;
  }
  const frame = document.createElement('iframe');
  frame.style.cssText = 'position:fixed;right:0;bottom:0;width:0;height:0;border:0';
  document.body.appendChild(frame);
  const doc = frame.contentWindow.document;
  doc.open();
  doc.write(html);
  doc.close();
  setTimeout(() => {
    frame.contentWindow.focus();
    frame.contentWindow.print();
    setTimeout(() => frame.remove(), 1000);
  }, 250);
}
