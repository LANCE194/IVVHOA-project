import React, { useState } from 'react';
// Drop the seal/logo file at this path (src/assets/village-removebg-preview.png) — it's
// used as the letterhead icon, the faded card watermark, and the mini badge
// in the center of every QR code.
import logo from '../assets/village-removebg-preview.png';
import { qrDataUrl } from '../utils/qr.js';

function useQrDataUrl(value, size) {
  const [url, setUrl] = React.useState(null);
  React.useEffect(() => {
    let alive = true;
    qrDataUrl(value, size).then((u) => alive && setUrl(u)).catch(() => alive && setUrl(null));
    return () => { alive = false; };
  }, [value, size]);
  return url;
}

export const ORG_NAME = 'Isla Verde Village Home Owners Association';
export const ORG_ADDRESS = 'Zone 4-A, Isla Verde Village, Abuno, Iligan City';

// Brown palette used across the on-screen card and the canvas/PDF renderer.
const BROWN = {
  bg: '#fbf3e7',
  border: '#8b5e34',
  borderSoft: '#c9a873',
  ink: '#2e1f12',
  muted: '#8a6d4b',
};

export function QrImage({ value, size = 220, showLogo = true }) {
  // ecc=H (highest error correction) so the code still scans with a logo
  // covering part of the center.
  const url = useQrDataUrl(value, size * 2);
  // Kept small relative to the code (~18%) with a solid white ring so the
  // logo never eats into the finder squares or the ecc=H recovery budget —
  // this is what keeps the code reliably scannable at small print sizes.
  const badgeSize = Math.round(size * 0.18);
  return (
    <div style={{ position: 'relative', width: size, height: size, margin: '0 auto' }}>
      {url ? <img src={url} alt={`QR: ${value}`} width={size} height={size} style={{ display: 'block' }} /> : <div style={{ width: size, height: size, background: '#fff' }} />}
      {showLogo && (
        <div
          style={{
            position: 'absolute',
            top: '50%',
            left: '50%',
            transform: 'translate(-50%, -50%)',
            width: badgeSize + 8,
            height: badgeSize + 8,
            borderRadius: '50%',
            background: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: `0 0 0 2px #fff, 0 0 0 3px ${BROWN.borderSoft}`,
          }}
        >
          <img
            src={logo}
            alt=""
            style={{ width: badgeSize, height: badgeSize, objectFit: 'contain', borderRadius: '50%' }}
          />
        </div>
      )}
    </div>
  );
}

// Letterhead-style card: logo + org name/address centered up top, watermark
// behind the whole card, QR (with mini logo badge) in the middle, member's
// NAME (not the raw ID) big and bold at the bottom. Used on-screen, for
// print, and as the template for PNG/PDF downloads.
export function QrCard({ member, qr, size = 220, compact = false }) {
  return (
    <div
      className="qr-card"
      style={{
        position: 'relative',
        overflow: 'hidden',
        border: `2px solid ${BROWN.border}`,
        borderRadius: 14,
        padding: compact ? '14px 12px' : '20px 16px',
        textAlign: 'center',
        background: BROWN.bg,
        color: BROWN.ink,
      }}
    >
      <img
        src={logo}
        alt=""
        aria-hidden="true"
        style={{
          position: 'absolute',
          top: '52%',
          left: '50%',
          width: '78%',
          transform: 'translate(-50%, -50%)',
          opacity: 0.07,
          pointerEvents: 'none',
        }}
      />
      <div
        style={{
          position: 'relative',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          gap: 4,
          marginBottom: 10,
        }}
      >
        <img src={logo} alt="IVVHOA Seal" style={{ width: compact ? 38 : 48, height: compact ? 38 : 48, flexShrink: 0 }} />
        <div>
          <div style={{ fontWeight: 700, fontSize: compact ? 11.5 : 13, lineHeight: 1.2, color: BROWN.ink }}>{ORG_NAME}</div>
          <div style={{ fontSize: compact ? 9.5 : 10.5, color: BROWN.muted, lineHeight: 1.2 }}>{ORG_ADDRESS}</div>
        </div>
      </div>
      <div style={{ position: 'relative', borderTop: `1px solid ${BROWN.borderSoft}`, marginBottom: 14 }} />
      <div style={{ position: 'relative' }}>
        {qr ? (
          <>
            <QrImage value={qr.code_value} size={size} />
            <p
              style={{
                fontWeight: 800,
                fontSize: compact ? 15 : 18,
                lineHeight: 1.2,
                marginTop: 12,
                marginBottom: 0,
                padding: '0 4px',
                wordBreak: 'break-word',
                color: BROWN.ink,
              }}
            >
              {member.full_name}
            </p>
          </>
        ) : (
          <p style={{ padding: '30px 0', color: BROWN.muted, fontSize: 13 }}>No QR code generated</p>
        )}
      </div>
    </div>
  );
}

const PDF_PAGE_OPTIONS = [9, 12, 15, 18, 21, 24, 27, 30];

function PrintAllTile({ entry }) {
  return (
    <div className="qr-print-tile" style={{ breakInside: 'avoid' }}>
      <QrCard member={entry.member} qr={entry.qr} size={170} compact />
    </div>
  );
}

// ---------- Canvas-based PNG generation (for individual + bulk download) ----------

function loadImage(src, crossOrigin) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    if (crossOrigin) img.crossOrigin = crossOrigin;
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function wrapText(ctx, text, x, y, maxWidth, lineHeight) {
  const words = text.split(' ');
  let line = '';
  let curY = y;
  words.forEach((word, i) => {
    const testLine = line + word + ' ';
    if (ctx.measureText(testLine).width > maxWidth && line) {
      ctx.fillText(line.trim(), x, curY);
      line = word + ' ';
      curY += lineHeight;
    } else {
      line = testLine;
    }
    if (i === words.length - 1) ctx.fillText(line.trim(), x, curY);
  });
}

// Shrinks the font size (in steps) until `text` fits within `maxWidth` at
// the given fontWeight/family, so long member names stay on one line and
// still fit the card. Returns the fitted font size.
function fitFontSize(ctx, text, maxWidth, startSize, minSize, weight = 'bold', family = 'sans-serif') {
  let size = startSize;
  ctx.font = `${weight} ${size}px ${family}`;
  while (ctx.measureText(text).width > maxWidth && size > minSize) {
    size -= 2;
    ctx.font = `${weight} ${size}px ${family}`;
  }
  return size;
}

// Renders the same letterhead design as <QrCard/> onto a <canvas>, for
// generating a downloadable PNG (no html2canvas dependency needed) and for
// the bulk PDF layout.
export async function renderQrCardCanvas(member, qrValue, { width = 700, height = 900 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = BROWN.bg;
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = BROWN.border;
  ctx.lineWidth = 4;
  ctx.strokeRect(10, 10, width - 20, height - 20);

  const [logoImg, qrImg] = await Promise.all([
    loadImage(logo).catch(() => null),
    qrDataUrl(qrValue, 700, 3).then((u) => loadImage(u)),
  ]);

  if (logoImg) {
    ctx.save();
    ctx.globalAlpha = 0.08;
    const wm = width * 0.8;
    ctx.drawImage(logoImg, (width - wm) / 2, (height - wm) / 2 + 20, wm, wm);
    ctx.restore();
  }

  // Centered letterhead: logo, then org name, then address, all centered.
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  let headerY = 26;
  const headerLogoSize = Math.round(width * 0.09);
  if (logoImg) {
    ctx.drawImage(logoImg, width / 2 - headerLogoSize / 2, headerY, headerLogoSize, headerLogoSize);
    headerY += headerLogoSize + 10;
  }
  ctx.fillStyle = BROWN.ink;
  ctx.font = `bold ${Math.round(width * 0.032)}px sans-serif`;
  wrapText(ctx, ORG_NAME, width / 2, headerY, width - 80, Math.round(width * 0.038));
  headerY += Math.round(width * 0.038) * 2 + 6;
  ctx.font = `${Math.round(width * 0.02)}px sans-serif`;
  ctx.fillStyle = BROWN.muted;
  ctx.fillText(ORG_ADDRESS, width / 2, headerY);
  headerY += Math.round(width * 0.03) + 14;

  ctx.strokeStyle = BROWN.borderSoft;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(30, headerY);
  ctx.lineTo(width - 30, headerY);
  ctx.stroke();
  headerY += 24;

  const qrSize = Math.min(width - 120, 480, height - headerY - 120);
  const qrX = (width - qrSize) / 2;
  const qrY = headerY;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(qrX - 12, qrY - 12, qrSize + 24, qrSize + 24);
  ctx.strokeStyle = BROWN.borderSoft;
  ctx.strokeRect(qrX - 12, qrY - 12, qrSize + 24, qrSize + 24);
  ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);

  // Mini logo badge in the center of the QR code (QR is generated with
  // ecc=H above so it still scans with the center covered).
  if (logoImg) {
    const cx = qrX + qrSize / 2;
    const cy = qrY + qrSize / 2;
    const badgeR = qrSize * 0.09; // ~18% of the code's width — safe with ecc=H
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, badgeR + 6, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = BROWN.borderSoft;
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();

    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, badgeR, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(logoImg, cx - badgeR, cy - badgeR, badgeR * 2, badgeR * 2);
    ctx.restore();
  }

  // Big, bold member name — auto-shrinks to stay on one line and fit the card.
  const nameMaxWidth = width - 80;
  const nameFontSize = fitFontSize(ctx, member.full_name, nameMaxWidth, Math.round(width * 0.062), Math.round(width * 0.03));
  ctx.fillStyle = BROWN.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `bold ${nameFontSize}px sans-serif`;
  ctx.fillText(member.full_name, width / 2, qrY + qrSize + 46);
  ctx.textAlign = 'left';

  return canvas;
}

function canvasToBlob(canvas) {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

// Individual member download.
export async function downloadQrCard(member, qr) {
  if (!qr) return;
  const canvas = await renderQrCardCanvas(member, qr.code_value);
  const blob = await canvasToBlob(canvas);
  triggerDownload(blob, `${member.full_name.replace(/\s+/g, '_')}_QR.png`);
}

// Bulk download — bundles every member's card into a single .zip.
// Requires the `jszip` package: npm install jszip
export async function downloadAllQrCards(entries, onProgress) {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  const withCodes = entries.filter((e) => e.qr);
  for (let i = 0; i < withCodes.length; i++) {
    const entry = withCodes[i];
    const canvas = await renderQrCardCanvas(entry.member, entry.qr.code_value);
    const blob = await canvasToBlob(canvas);
    zip.file(`${entry.member.full_name.replace(/\s+/g, '_')}_QR.png`, blob);
    if (onProgress) onProgress(i + 1, withCodes.length);
  }
  const content = await zip.generateAsync({ type: 'blob' });
  triggerDownload(content, 'IVVHOA_QR_Codes.zip');
}

// Compact tile used only for the bulk PDF grid. The full <QrCard/> letterhead
// (address line, larger margins) is fine for a single printed page, but at
// 9–30 tiles on one sheet every bit of the tile's area matters — printed QR
// size is what scanners actually depend on, not the decoration around it.
// This trims the header to logo + org name only and gives the freed-up space
// straight to the QR code, while still requesting the code at high
// resolution (700x700, ecc=H) so it stays crisp no matter how small the
// tile ends up being printed.
export async function renderQrTileCanvas(member, qrValue, { width = 500, height = 640 } = {}) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');

  ctx.fillStyle = BROWN.bg;
  ctx.fillRect(0, 0, width, height);
  ctx.strokeStyle = BROWN.border;
  ctx.lineWidth = Math.max(2, Math.round(width * 0.006));
  ctx.strokeRect(6, 6, width - 12, height - 12);

  const [logoImg, qrImg] = await Promise.all([
    loadImage(logo).catch(() => null),
    qrDataUrl(qrValue, 700, 3).then((u) => loadImage(u)),
  ]);

  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  let headerY = Math.round(height * 0.025);
  const headerLogoSize = Math.round(width * 0.14);
  if (logoImg) {
    ctx.drawImage(logoImg, width / 2 - headerLogoSize / 2, headerY, headerLogoSize, headerLogoSize);
    headerY += headerLogoSize + 6;
  }
  ctx.fillStyle = BROWN.ink;
  const headerFont = Math.round(width * 0.052);
  ctx.font = `bold ${headerFont}px sans-serif`;
  wrapText(ctx, ORG_NAME, width / 2, headerY, width - 30, headerFont + 3);
  headerY += (headerFont + 3) * 2 + 8;

  ctx.strokeStyle = BROWN.borderSoft;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(16, headerY);
  ctx.lineTo(width - 16, headerY);
  ctx.stroke();
  headerY += 14;

  // Reserve just enough room below for the name, then give everything else
  // that's left to the QR code.
  const nameZone = Math.round(height * 0.16);
  const qrSize = Math.min(width - 40, height - headerY - nameZone - 16);
  const qrX = (width - qrSize) / 2;
  const qrY = headerY + 6;
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(qrX - 8, qrY - 8, qrSize + 16, qrSize + 16);
  ctx.strokeStyle = BROWN.borderSoft;
  ctx.strokeRect(qrX - 8, qrY - 8, qrSize + 16, qrSize + 16);
  ctx.drawImage(qrImg, qrX, qrY, qrSize, qrSize);

  // Mini logo badge, kept to ~18% of the code's width so it stays inside the
  // ecc=H recovery budget regardless of how small the tile prints.
  if (logoImg) {
    const cx = qrX + qrSize / 2;
    const cy = qrY + qrSize / 2;
    const badgeR = qrSize * 0.09;
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, badgeR + 5, 0, Math.PI * 2);
    ctx.fillStyle = '#ffffff';
    ctx.fill();
    ctx.strokeStyle = BROWN.borderSoft;
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.arc(cx, cy, badgeR, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(logoImg, cx - badgeR, cy - badgeR, badgeR * 2, badgeR * 2);
    ctx.restore();
  }

  const nameMaxWidth = width - 30;
  const nameFontSize = fitFontSize(ctx, member.full_name, nameMaxWidth, Math.round(width * 0.075), Math.round(width * 0.04));
  ctx.fillStyle = BROWN.ink;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.font = `bold ${nameFontSize}px sans-serif`;
  ctx.fillText(member.full_name, width / 2, qrY + qrSize + Math.round(nameFontSize * 1.3));
  ctx.textAlign = 'left';

  return canvas;
}

// Picks whichever cols x rows split of `n` tiles leaves the QR tile as large
// as possible on the page (rather than always forcing 3 columns), so density
// options from 9 up to 30/page all print at the biggest size they can.
function bestGrid(n, usableW, usableH, gap, tileW, tileH) {
  let best = null;
  for (let cols = 1; cols <= n; cols++) {
    if (n % cols !== 0) continue;
    const rows = n / cols;
    const cellW = (usableW - gap * (cols - 1)) / cols;
    const cellH = (usableH - gap * (rows - 1)) / rows;
    if (cellW <= 0 || cellH <= 0) continue;
    const scale = Math.min(cellW / tileW, cellH / tileH);
    if (!best || scale > best.scale) best = { cols, rows, scale };
  }
  return best || { cols: n, rows: 1, scale: 1 };
}

// Bulk PDF — lays every member's tile out in a grid sized to fit the chosen
// cards-per-page count (9 through 30), one grid per page.
// Requires the `jspdf` package: npm install jspdf
export async function downloadAllQrCardsPDF(entries, { onProgress, cardsPerPage = 9 } = {}) {
  const { jsPDF } = await import('jspdf');
  const withCodes = entries.filter((e) => e.qr);

  const pdf = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
  const pageWidth = pdf.internal.pageSize.getWidth();
  const pageHeight = pdf.internal.pageSize.getHeight();
  const margin = 24;
  const gap = 10;
  const usableW = pageWidth - margin * 2;
  const usableH = pageHeight - margin * 2;

  const tileW = 500;
  const tileH = 640;
  const { cols, rows } = bestGrid(cardsPerPage, usableW, usableH, gap, tileW, tileH);
  const perPage = cols * rows;
  const cellW = (usableW - gap * (cols - 1)) / cols;
  const cellH = (usableH - gap * (rows - 1)) / rows;

  for (let i = 0; i < withCodes.length; i++) {
    const entry = withCodes[i];
    const posOnPage = i % perPage;
    if (i > 0 && posOnPage === 0) pdf.addPage();

    const col = posOnPage % cols;
    const row = Math.floor(posOnPage / cols);
    const cellX = margin + col * (cellW + gap);
    const cellY = margin + row * (cellH + gap);

    // Rendered at full resolution (not shrunk to the print cell size) so
    // the QR code stays crisp — and therefore scannable — even after
    // jsPDF scales it down to fit the grid cell.
    const canvas = await renderQrTileCanvas(entry.member, entry.qr.code_value, { width: tileW, height: tileH });
    const imgData = canvas.toDataURL('image/png');

    // Fit the tile into its cell, preserving aspect ratio, centered.
    const scale = Math.min(cellW / canvas.width, cellH / canvas.height);
    const drawW = canvas.width * scale;
    const drawH = canvas.height * scale;
    const drawX = cellX + (cellW - drawW) / 2;
    const drawY = cellY + (cellH - drawH) / 2;

    pdf.addImage(imgData, 'PNG', drawX, drawY, drawW, drawH);
    if (onProgress) onProgress(i + 1, withCodes.length);
  }

  pdf.save('IVVHOA_QR_Codes.pdf');
}

export function PrintAllView({ entries, onClose }) {
  const [downloading, setDownloading] = useState(false);
  const [progress, setProgress] = useState(null);
  const [pdfLayout, setPdfLayout] = useState(9);
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [pdfProgress, setPdfProgress] = useState(null);

  async function handleDownloadAll() {
    setDownloading(true);
    setProgress({ done: 0, total: entries.filter((e) => e.qr).length });
    try {
      await downloadAllQrCards(entries, (done, total) => setProgress({ done, total }));
    } finally {
      setDownloading(false);
      setProgress(null);
    }
  }

  async function handleDownloadPDF() {
    setGeneratingPdf(true);
    setPdfProgress({ done: 0, total: entries.filter((e) => e.qr).length });
    try {
      await downloadAllQrCardsPDF(entries, {
        cardsPerPage: pdfLayout,
        onProgress: (done, total) => setPdfProgress({ done, total }),
      });
    } finally {
      setGeneratingPdf(false);
      setPdfProgress(null);
    }
  }

  return (
    <div>
      <style>{`
        @media print {
          body * { visibility: hidden; }
          #qr-print-all, #qr-print-all * { visibility: visible; }
          #qr-print-all { position: absolute; left: 0; top: 0; width: 100%; }
          .qr-print-hide-on-print { display: none !important; }
        }
      `}</style>

      <div className="qr-print-hide-on-print" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14, flexWrap: 'wrap', gap: 8 }}>
        <p style={{ fontSize: 13, color: 'var(--ivgva-muted)', margin: 0 }}>
          {entries.filter((e) => e.qr).length} of {entries.length} members have a QR code.
          {downloading && progress && ` — zipping ${progress.done}/${progress.total}…`}
          {generatingPdf && pdfProgress && ` — building PDF ${pdfProgress.done}/${pdfProgress.total}…`}
        </p>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <button className="btn" onClick={() => window.print()}>Print All</button>
          <button className="btn-outline" onClick={handleDownloadAll} disabled={downloading}>
            {downloading ? 'Preparing ZIP…' : 'Download All (.zip)'}
          </button>
          <select
            className="input"
            value={pdfLayout}
            onChange={(e) => setPdfLayout(Number(e.target.value))}
            style={{
              padding: '6px 8px',
              colorScheme: 'dark',
              backgroundColor: 'var(--ivgva-card, #221a15)',
              color: 'var(--ivgva-text, #fff)',
            }}
          >
            {PDF_PAGE_OPTIONS.map((n) => (
              <option
                key={n}
                value={n}
                style={{ backgroundColor: 'var(--ivgva-card, #221a15)', color: 'var(--ivgva-text, #fff)' }}
              >
                {n} / page
              </option>
            ))}
          </select>
          <button className="btn-outline" onClick={handleDownloadPDF} disabled={generatingPdf}>
            {generatingPdf ? 'Building PDF…' : 'Download PDF'}
          </button>
          <button className="btn-outline" onClick={onClose}>Back</button>
        </div>
      </div>
      <p className="qr-print-hide-on-print" style={{ fontSize: 11.5, color: 'var(--ivgva-muted)', margin: '4px 0 0' }}>
        Codes are generated at high resolution with strong error-correction, but denser pages (24–30/page) print smaller —
        test-scan one printed page before running the full batch.
      </p>

      <div
        id="qr-print-all"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(200px, 1fr))',
          gap: 16,
        }}
      >
        {entries.map((entry) => (
          <PrintAllTile key={entry.member.id} entry={entry} />
        ))}
      </div>
    </div>
  );
}