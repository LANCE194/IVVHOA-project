import React, { useEffect, useState } from 'react';
import { api, getToken } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { isAdmin } from '../utils/permissions.js';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import logo from '../assets/village-removebg-preview.png';
import DeleteConfirmationModal from '../components/DeleteConfirmationModal.jsx';

// ==== IVGVA AttendTrack — Added: Excel (.xlsx) & Word (.docx) report export ====
// Requires: npm install xlsx docx
import ExcelJS from 'exceljs';
import { Document, Packer, Paragraph, Table, TableRow, TableCell, TextRun, HeadingLevel, WidthType, ImageRun, BorderStyle, VerticalAlign, TableLayoutType } from 'docx';
// ==== END added imports ====

/* ---------- CSV parsing ----------
   Handles quoted fields (including embedded commas and escaped "" quotes),
   since a naive split(',') breaks on any real-world exported report. */
function parseCSV(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (c === '"' && next === '"') { field += '"'; i += 1; }
      else if (c === '"') { inQuotes = false; }
      else { field += c; }
    } else if (c === '"') {
      inQuotes = true;
    } else if (c === ',') {
      row.push(field); field = '';
    } else if (c === '\r') {
      // skip, handled by \n
    } else if (c === '\n') {
      row.push(field); field = '';
      rows.push(row); row = [];
    } else {
      field += c;
    }
  }
  if (field.length > 0 || row.length > 0) { row.push(field); rows.push(row); }
  return rows.filter((r) => r.length > 1 || (r.length === 1 && r[0] !== ''));
}

/* ---------- Association logo ----------
   Loaded once and cached as a data URL so every report reuses the same
   fetch instead of re-requesting it per download. Place the provided logo
   file at `public/ivgva-logo.png` in the project so it's served at
   `/ivgva-logo.png`. If it's missing for any reason, reports still
   generate — just without the logo — rather than failing the download. */
const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
function isPngSignature(buffer) {
  const bytes = new Uint8Array(buffer.slice(0, 8));
  return PNG_SIGNATURE.every((b, i) => bytes[i] === b);
}

// Reads the real pixel width/height straight out of the PNG's IHDR chunk
// (bytes 16-23, big-endian). The PDF and Word letterheads force the logo
// into a fixed 52x52pt square and that reads fine there, but Excel's own
// square-forcing was stretching the actual (non-square) source image out
// of shape — this lets the Excel path fit the logo into its box instead
// of distorting it. Returns null if the buffer is too short to contain
// an IHDR (shouldn't happen for a real PNG, but keeps this from throwing).
function getPngDimensions(buffer) {
  if (!buffer || buffer.byteLength < 24) return null;
  const view = new DataView(buffer);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

// Fetches the logo once as raw PNG bytes and caches the promise — this is
// the form docx's ImageRun and exceljs's addImage both want directly.
// getLogoDataUrl() (below, used by the PDF path) derives its data: URL from
// this same cached buffer instead of doing a second fetch.
let logoBufferPromise = null;
function getLogoArrayBuffer() {
  if (!logoBufferPromise) {
    // `logo` is the bundler-resolved URL for the imported asset above (a
    // hashed build path in production, or a dev-server path/blob URL
    // locally) — always correct regardless of how `public/` is configured,
    // unlike a hardcoded absolute path which an SPA fallback route can
    // silently swap for index.html.
    logoBufferPromise = fetch(logo)
      .then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error('logo not found'))))
      .then((buf) => {
        // A 200 response isn't proof it's actually the PNG — many dev
        // servers/SPAs fall back to serving index.html for any unmatched
        // path, which is also a 200. Checking the real PNG magic bytes
        // catches that case so a missing file just skips the logo instead
        // of feeding jsPDF/docx/exceljs corrupt image data (which is what
        // threw the original "wrong PNG signature" error).
        if (!isPngSignature(buf)) throw new Error('response is not a PNG');
        return buf;
      })
      .catch(() => null);
  }
  return logoBufferPromise;
}

let logoDataUrlPromise = null;
function getLogoDataUrl() {
  if (!logoDataUrlPromise) {
    logoDataUrlPromise = getLogoArrayBuffer().then((buf) => {
      if (!buf) return null;
      const blob = new Blob([buf], { type: 'image/png' });
      return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(blob);
      });
    });
  }
  return logoDataUrlPromise;
}

/* ---------- shared fetch/parse helpers ---------- */

// The report endpoints require the same Bearer token as every other API
// call. Without this header the request 401s and the download just
// silently fails.
async function fetchCsvText(url) {
  const headers = {};
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  const res = await fetch(url, { headers });
  if (!res.ok) throw new Error(`Report request failed (${res.status})`);
  return res.text();
}

// Turns parsed CSV text into everything autoTable needs: a numbered "#"
// header, exact-duplicate rows dropped (keeping the first occurrence), and
// per-column alignment decided from the data (numeric/date-like columns
// read better right-aligned).
function buildTableFromCsv(text) {
  const rows = parseCSV(text);
  if (rows.length === 0) return null;

  const [header, ...rawBody] = rows;

  const seenRows = new Set();
  const dedupedBody = [];
  for (const row of rawBody) {
    const key = row.join('\u0001');
    if (seenRows.has(key)) continue;
    seenRows.add(key);
    dedupedBody.push(row);
  }

  const header_ = ['#', ...header];
  const body = dedupedBody.map((row, i) => [String(i + 1), ...row]);

  const numericLike = /^-?[\d.,]+%?$|^\d{4}-\d{2}-\d{2}/;
  const colCount = header_.length;
  const columnStyles = { 0: { halign: 'right', cellWidth: 28 } };
  for (let c = 1; c < colCount; c += 1) {
    const sampleValues = body.slice(0, 15).map((r) => (r[c] ?? '').trim()).filter(Boolean);
    const looksNumeric = sampleValues.length > 0 && sampleValues.every((v) => numericLike.test(v));
    columnStyles[c] = { halign: looksNumeric ? 'right' : 'left' };
  }

  return { header_, body, columnStyles, colCount };
}

// Draws the association letterhead (logo + name + report title + generated
// timestamp) on whatever page of `doc` is currently active. Shared by the
// single-report PDF and every page of the combined PDF so they look
// identical.
function drawReportHeader(doc, { title, margin, pageWidth, logoDataUrl }) {
  const logoSize = 52;
  const textStartX = logoDataUrl ? margin + logoSize + 12 : margin;

  if (logoDataUrl) {
    doc.addImage(logoDataUrl, 'PNG', margin, 8, logoSize, logoSize);
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(20, 16, 10);
  doc.text('Isla Verde Village Homeowners Association', textStartX, 30);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(12);
  doc.text(title, textStartX, 50);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 90, 74);
  doc.text(`Generated ${new Date().toLocaleString()}`, textStartX, 66);
}

// Renders one full report table (header + autoTable) onto whatever page of
// `doc` is currently active. `showPageOfTotal` controls whether the footer
// says "Page X of Y" (correct for a single-section PDF) or just "Page X"
// (used in the combined PDF, where the final total page count isn't known
// until every section has been added).
function renderReportTable(doc, { title, table, logoDataUrl, showPageOfTotal, didParseCell }) {
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 40;
  const usableWidth = pageWidth - margin * 2;

  // Narrow tables (few columns) are capped and centered instead of being
  // stretched edge to edge, the way a normal printed document lays out a
  // short table rather than justifying it full width.
  const isNarrowTable = table.colCount <= 4;
  const tableWidth = isNarrowTable ? Math.min(320, usableWidth) : usableWidth;
  const tableLeftMargin = isNarrowTable ? margin + (usableWidth - tableWidth) / 2 : margin;

  drawReportHeader(doc, { title, margin, pageWidth, logoDataUrl });

  autoTable(doc, {
    head: [table.header_],
    body: table.body,
    startY: 84,
    margin: { left: tableLeftMargin, right: margin, bottom: margin },
    theme: 'grid',
    tableWidth,
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      cellPadding: { top: 6, right: 8, bottom: 6, left: 8 },
      overflow: 'linebreak',
      valign: 'middle',
      halign: 'left',
      lineColor: [227, 224, 217],
      lineWidth: 0.5,
    },
    columnStyles: table.columnStyles,
    headStyles: {
      fillColor: [36, 31, 23],
      textColor: [228, 227, 224],
      fontStyle: 'bold',
      halign: 'left',
      valign: 'middle',
    },
    alternateRowStyles: {
      fillColor: [247, 245, 240],
    },
    showHead: 'everyPage',
    ...(didParseCell ? { didParseCell } : {}),
    didDrawPage: () => {
      const current = doc.internal.getCurrentPageInfo().pageNumber;
      doc.setFontSize(8);
      doc.setTextColor(140, 130, 112);
      const label = showPageOfTotal
        ? `Page ${current} of ${doc.internal.getNumberOfPages()}`
        : `Page ${current}`;
      doc.text(label, pageWidth - margin, pageHeight - 16, { align: 'right' });
    },
  });
}

/* ---------- single-report PDF ----------
   Fetches the same CSV endpoint used for the CSV download, parses it,
   and lays it out as a properly fitted, paginated table. */
async function downloadReportAsPdf(url, { title, filename }) {
  const text = await fetchCsvText(url);
  const table = buildTableFromCsv(text);
  if (!table) throw new Error('Report returned no data.');

  const orientation = table.colCount > 6 ? 'landscape' : 'portrait';
  const doc = new jsPDF({ orientation, unit: 'pt', format: 'a4' });
  const logoDataUrl = await getLogoDataUrl();

  renderReportTable(doc, { title, table, logoDataUrl, showPageOfTotal: true });
  doc.save(filename);
  return doc.output('blob');
}

/* ---------- combined report PDF ----------
   Attendance and Penalties, one after another in a single PDF, each on its
   own page(s) with its own orientation (wide summary tables land in
   landscape, the narrow penalties table stays portrait). */
async function downloadCombinedReportAsPdf({ attendanceUrl, penaltiesUrl, filename }) {
  const [attText, penText] = await Promise.all([
    fetchCsvText(attendanceUrl).catch(() => null),
    fetchCsvText(penaltiesUrl).catch(() => null),
  ]);
  const attTable = attText ? buildTableFromCsv(attText) : null;
  const penTable = penText ? buildTableFromCsv(penText) : null;

  if (!attTable && !penTable) {
    throw new Error('No data found for the selected filters.');
  }

  const logoDataUrl = await getLogoDataUrl();
  const firstTable = attTable || penTable;
  const doc = new jsPDF({
    unit: 'pt',
    format: 'a4',
    orientation: firstTable.colCount > 6 ? 'landscape' : 'portrait',
  });

  let pageStarted = false;
  if (attTable) {
    renderReportTable(doc, { title: 'Attendance Report', table: attTable, logoDataUrl, showPageOfTotal: false });
    pageStarted = true;
  }
  if (penTable) {
    if (pageStarted) doc.addPage('a4', penTable.colCount > 6 ? 'landscape' : 'portrait');
    renderReportTable(doc, { title: 'Penalties Report', table: penTable, logoDataUrl, showPageOfTotal: false });
  }

  doc.save(filename);
  return doc.output('blob');
}

// ==== IVGVA AttendTrack — Added: Excel (.xlsx) & Word (.docx) report export ====
// Reuses the exact same CSV fetch + buildTableFromCsv() table data as the
// PDF path above, so all four formats (CSV/PDF/Excel/Word) always agree.

// Browsers have no built-in "save" for a Blob the way jsPDF's doc.save()
// does — this is the shared trigger for the xlsx/docx downloads below.
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

/* ---------- Excel (.xlsx) letterhead ----------
   SheetJS's free `xlsx` package (used above for CSV<->sheet conversion)
   can't embed images when writing a workbook — that's a paid-tier-only
   feature there. `exceljs` supports anchored images natively, so it's used
   just for the two functions below, giving the .xlsx the same logo +
   association-name + title + timestamp letterhead as the PDF, at the same
   size and spacing as drawReportHeader's 52pt logo + 12pt gap. Returns the
   row number the data table should start on. */
const XLSX_LOGO_SIZE_PT = 52;
const XLSX_LOGO_GAP_PT = 12;
// Excel row heights are in points, same unit as the PDF, so the logo's
// row can just be set to XLSX_LOGO_SIZE_PT directly. Column widths are in
// "character units" instead, so points need converting via the standard
// pt->px (96 DPI) ->character-unit (Calibri 11, ~7px/unit) approximation.
const ptToColWidth = (pt) => ((pt * 96) / 72 - 5) / 7;

async function addLetterheadToWorksheet(workbook, ws, title) {
  const logoBuffer = await getLogoArrayBuffer();
  const textCol = logoBuffer ? 'C' : 'A';
  // The data table below used to always start at column 1, sharing columns
  // 1-2 with the logo/gap. writeReportTable's per-column autosizing widens
  // whatever column it's given to fit real data ("Member", "Events
  // Attended", etc.) — which clobbered the narrow 12pt gap column and blew
  // the spacing open, since column widths apply to the whole column, not
  // just the header rows. Starting the table at `startCol` instead keeps
  // columns 1-2 reserved for the letterhead only, so they hold the exact
  // sizes set below no matter what the table data looks like.
  const startCol = logoBuffer ? 3 : 1;

  // Name/title/timestamp each get their own row, sized to what that line
  // actually needs (bold 14, bold 12, regular 9) rather than one oversized
  // row — this also gives the three-row block a real total height to
  // vertically center the logo against, below.
  const NAME_ROW_PT = 22;
  const TITLE_ROW_PT = 18;
  const TIMESTAMP_ROW_PT = 16;
  ws.getRow(1).height = NAME_ROW_PT;
  ws.getRow(2).height = TITLE_ROW_PT;
  ws.getRow(3).height = TIMESTAMP_ROW_PT;

  if (logoBuffer) {
    const PT_TO_PX = 96 / 72;
    const EMU_PER_PIXEL = 9525;
    const boxWidthPx = Math.round(XLSX_LOGO_SIZE_PT * PT_TO_PX);
    // The logo used to be vertically centered only within row 1 (which
    // used to carry the full 52pt on its own) — but the letterhead text
    // spans all 3 rows, so the logo ended up sitting near the top of the
    // block instead of centered against it. Centering against the combined
    // height of all 3 rows instead fixes that.
    const rowHeightsPx = [NAME_ROW_PT, TITLE_ROW_PT, TIMESTAMP_ROW_PT].map((pt) => pt * PT_TO_PX);
    const boxHeightPx = rowHeightsPx.reduce((a, b) => a + b, 0);

    const dims = getPngDimensions(logoBuffer);
    // Fit the logo inside the box instead of forcing it square — a
    // non-square source (common after background removal, which trims to
    // the visible content's real bounding box) was being stretched out of
    // shape by the old hardcoded width=height.
    const scale = dims && dims.width > 0 && dims.height > 0
      ? Math.min(boxWidthPx / dims.width, boxHeightPx / dims.height)
      : 1;
    const logoW = dims ? Math.round(dims.width * scale) : boxWidthPx;
    const logoH = dims ? Math.round(dims.height * scale) : boxHeightPx;
    const colOff = Math.round(((boxWidthPx - logoW) / 2) * EMU_PER_PIXEL);

    // Vertical centering offset is measured from the top of row 1, but may
    // spill past row 1's own height into row 2 (or row 3) — walk the row
    // heights to convert that flat pixel offset into the {row, rowOff}
    // exceljs's anchor actually wants.
    let remainingOffsetPx = (boxHeightPx - logoH) / 2;
    let anchorRow = 0;
    for (let i = 0; i < rowHeightsPx.length; i += 1) {
      if (remainingOffsetPx < rowHeightsPx[i]) { anchorRow = i; break; }
      remainingOffsetPx -= rowHeightsPx[i];
      anchorRow = i + 1;
    }
    const rowOff = Math.round(remainingOffsetPx * EMU_PER_PIXEL);

    const imageId = workbook.addImage({ buffer: logoBuffer, extension: 'png' });
    ws.addImage(imageId, { tl: { col: 0, row: anchorRow, colOff, rowOff }, ext: { width: logoW, height: logoH } });
    ws.getColumn(1).width = ptToColWidth(XLSX_LOGO_SIZE_PT);
    ws.getColumn(2).width = ptToColWidth(XLSX_LOGO_GAP_PT);
  }

  ws.getCell(`${textCol}1`).value = 'Isla Verde Village Homeowners Association';
  ws.getCell(`${textCol}1`).font = { bold: true, size: 14 };
  ws.getCell(`${textCol}2`).value = title;
  ws.getCell(`${textCol}2`).font = { bold: true, size: 12 };
  ws.getCell(`${textCol}3`).value = `Generated ${new Date().toLocaleString()}`;
  ws.getCell(`${textCol}3`).font = { size: 9, color: { argb: 'FF64593F' } };

  return { startRow: 5, startCol }; // one blank row after the timestamp, then the data table
}

// Writes a report's header/body rows starting at `startRow`/`startCol`,
// with a dark shaded, bold, white-text header row to match the PDF/docx
// tables, and auto-sized columns. `startCol` (1-based) lets callers keep
// the table out of any columns reserved for the letterhead logo/gap, so
// this function's autosizing never fights with addLetterheadToWorksheet's
// narrow spacer columns.
function writeReportTable(ws, table, startRow, startCol = 1) {
  const headerRow = ws.getRow(startRow);
  table.header_.forEach((h, i) => {
    const cell = headerRow.getCell(startCol + i);
    cell.value = h;
    cell.font = { bold: true, color: { argb: 'FFE4E3E0' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF241F17' } };
  });
  headerRow.commit();

  table.body.forEach((row, r) => {
    const sheetRow = ws.getRow(startRow + 1 + r);
    row.forEach((v, i) => { sheetRow.getCell(startCol + i).value = v; });
    sheetRow.commit();
  });

  table.header_.forEach((h, i) => {
    const col = ws.getColumn(startCol + i);
    col.width = Math.max(
      col.width || 0,
      h.length,
      ...table.body.map((r) => String(r[i] ?? '').length),
    ) + 2;
  });
}

/* ---------- single-report Excel (.xlsx) ---------- */
async function downloadReportAsXlsx(url, { title, filename }) {
  const text = await fetchCsvText(url);
  const table = buildTableFromCsv(text);
  if (!table) throw new Error('Report returned no data.');

  const wb = new ExcelJS.Workbook();
  // Excel sheet names are capped at 31 characters and can't contain: \ / ? * [ ]
  const sheetName = title.replace(/[\\/?*[\]]/g, '').slice(0, 31);
  const ws = wb.addWorksheet(sheetName);

  const { startRow, startCol } = await addLetterheadToWorksheet(wb, ws, title);
  writeReportTable(ws, table, startRow, startCol);

  const blob = new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  downloadBlob(blob, filename);
  return blob;
}

/* ---------- combined report Excel (.xlsx) ----------
   Attendance and Penalties as two separate sheets in one workbook, each
   with its own letterhead. */
async function downloadCombinedReportAsXlsx({ attendanceUrl, penaltiesUrl, filename }) {
  const [attText, penText] = await Promise.all([
    fetchCsvText(attendanceUrl).catch(() => null),
    fetchCsvText(penaltiesUrl).catch(() => null),
  ]);
  const attTable = attText ? buildTableFromCsv(attText) : null;
  const penTable = penText ? buildTableFromCsv(penText) : null;
  if (!attTable && !penTable) throw new Error('No data found for the selected filters.');

  const wb = new ExcelJS.Workbook();
  if (attTable) {
    const ws = wb.addWorksheet('Attendance');
    const { startRow, startCol } = await addLetterheadToWorksheet(wb, ws, 'Attendance Report');
    writeReportTable(ws, attTable, startRow, startCol);
  }
  if (penTable) {
    const ws = wb.addWorksheet('Penalties');
    const { startRow, startCol } = await addLetterheadToWorksheet(wb, ws, 'Penalties Report');
    writeReportTable(ws, penTable, startRow, startCol);
  }

  const blob = new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  downloadBlob(blob, filename);
  return blob;
}

/* ---------- Word (.docx) table section ----------
   Builds one titled table section (heading + generated timestamp + data
   table with a shaded header row) — shared by the single-report and
   combined Word documents below, same as renderReportTable is shared by
   the PDF paths. */
function buildReportDocxSection(title, table) {
  const headerRow = new TableRow({
    tableHeader: true,
    children: table.header_.map((h) => new TableCell({
      shading: { fill: '241F17' },
      children: [new Paragraph({ children: [new TextRun({ text: h, bold: true, color: 'FFFFFF' })] })],
    })),
  });
  const bodyRows = table.body.map((row) => new TableRow({
    children: row.map((v) => new TableCell({ children: [new Paragraph(String(v ?? ''))] })),
  }));

  return [
    new Paragraph({ text: title, heading: HeadingLevel.HEADING_2, spacing: { before: 200, after: 80 } }),
    new Paragraph({ text: `Generated ${new Date().toLocaleString()}`, spacing: { after: 160 } }),
    new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [headerRow, ...bodyRows] }),
  ];
}

function buildContributionsReportDocxSection(title, table, cellColors) {
  const headerRow = new TableRow({
    tableHeader: true,
    children: table.header_.map((h) => new TableCell({
      shading: { fill: '241F17' },
      children: [new Paragraph({ children: [new TextRun({ text: h, bold: true, color: 'FFFFFF' })] })],
    })),
  });
  const bodyRows = table.body.map((row, ri) => {
    const isTotalsRow = row[1] === 'TOTALS';
    return new TableRow({
      children: row.map((v, ci) => {
        const key = `${ri}-${ci}`;
        const color = cellColors.get(key);
        const shading = color ? { fill: color.hex } : isTotalsRow ? { fill: 'F7F5F0' } : undefined;
        return new TableCell({
          ...(shading ? { shading } : {}),
          children: [new Paragraph({
            children: [new TextRun({
              text: String(v ?? ''),
              bold: isTotalsRow || !!color,
              color: color ? 'FFFFFF' : undefined,
            })],
          })],
        });
      }),
    });
  });

  return [
    new Paragraph({ text: title, heading: HeadingLevel.HEADING_2, spacing: { before: 200, after: 80 } }),
    new Paragraph({ text: `Generated ${new Date().toLocaleString()}`, spacing: { after: 160 } }),
    new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: [headerRow, ...bodyRows] }),
  ];
}

/* ---------- Word (.docx) letterhead ----------
   Logo + association name side by side, sized and positioned to exactly
   match the PDF header (drawReportHeader): a 52pt-square logo, a 12pt gap
   before the text, on a page with the PDF's own 40pt margin — not a
   generic 1in Word default — so the text starts at the same 104pt
   (margin + logoSize + gap) from the page edge in both formats. Built as
   a single-row borderless table (docx has no free-floating "logo left of
   heading text" layout outside of a table cell). Falls back to a plain
   heading when the logo couldn't be loaded. */
const NO_BORDER = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const NO_CELL_BORDERS = { top: NO_BORDER, bottom: NO_BORDER, left: NO_BORDER, right: NO_BORDER };

const PT_TO_TWIPS = 20; // Word table/page measurements are twentieths of a point
const DOCX_PAGE_MARGIN_PT = 40; // == the PDF's `margin`
const DOCX_LOGO_SIZE_PT = 52;   // == the PDF's `logoSize`
const DOCX_LOGO_GAP_PT = 12;    // == the PDF's `+ 12` before text

// A4 in twips (210mm x 297mm), the same page size the PDF reports use.
const DOCX_PAGE_WIDTH_TWIPS = 11906;
const DOCX_PAGE_HEIGHT_TWIPS = 16838;
const DOCX_PAGE_PROPERTIES = {
  page: {
    size: { width: DOCX_PAGE_WIDTH_TWIPS, height: DOCX_PAGE_HEIGHT_TWIPS },
    margin: {
      top: DOCX_PAGE_MARGIN_PT * PT_TO_TWIPS,
      right: DOCX_PAGE_MARGIN_PT * PT_TO_TWIPS,
      bottom: DOCX_PAGE_MARGIN_PT * PT_TO_TWIPS,
      left: DOCX_PAGE_MARGIN_PT * PT_TO_TWIPS,
    },
  },
};
const DOCX_CONTENT_WIDTH_TWIPS = DOCX_PAGE_WIDTH_TWIPS - 2 * DOCX_PAGE_MARGIN_PT * PT_TO_TWIPS;
const DOCX_LOGO_COL_TWIPS = DOCX_LOGO_SIZE_PT * PT_TO_TWIPS;

function buildDocxLetterhead(logoBuffer) {
  const nameParagraph = new Paragraph({ text: 'Isla Verde Village Homeowners Association', heading: HeadingLevel.HEADING_1 });
  if (!logoBuffer) return [nameParagraph];

  // docx's ImageRun transformation width/height are in pixels (96 DPI);
  // 52pt = 52/72in = 69.33px, so the rendered logo is the same physical
  // size as the PDF's 52pt-square image.
  const logoPx = Math.round((DOCX_LOGO_SIZE_PT / 72) * 96);

  return [
    new Table({
      width: { size: DOCX_CONTENT_WIDTH_TWIPS, type: WidthType.DXA },
      // Without an explicit fixed layout, Word auto-fits this table's
      // columns to its content/window instead of honoring the exact DXA
      // widths below — which stretched the logo cell far past its
      // intended 52pt and pushed the association name away from it. Fixed
      // layout makes Word respect the widths exactly, matching the PDF.
      layout: TableLayoutType.FIXED,
      borders: NO_CELL_BORDERS,
      rows: [
        new TableRow({
          children: [
            new TableCell({
              width: { size: DOCX_LOGO_COL_TWIPS, type: WidthType.DXA },
              // The 12pt gap lives as right padding on the logo cell, same
              // role as the PDF's `margin + logoSize + 12` text offset.
              margins: { top: 0, bottom: 0, left: 0, right: DOCX_LOGO_GAP_PT * PT_TO_TWIPS },
              borders: NO_CELL_BORDERS,
              verticalAlign: VerticalAlign.CENTER,
              children: [new Paragraph({
                children: [new ImageRun({ data: logoBuffer, transformation: { width: logoPx, height: logoPx } })],
              })],
            }),
            new TableCell({
              width: { size: DOCX_CONTENT_WIDTH_TWIPS - DOCX_LOGO_COL_TWIPS - DOCX_LOGO_GAP_PT * PT_TO_TWIPS, type: WidthType.DXA },
              margins: { top: 0, bottom: 0, left: 0, right: 0 },
              borders: NO_CELL_BORDERS,
              verticalAlign: VerticalAlign.CENTER,
              children: [nameParagraph],
            }),
          ],
        }),
      ],
    }),
  ];
}

/* ---------- single-report Word (.docx) ---------- */
async function downloadReportAsDocx(url, { title, filename }) {
  const [text, logoBuffer] = await Promise.all([fetchCsvText(url), getLogoArrayBuffer()]);
  const table = buildTableFromCsv(text);
  if (!table) throw new Error('Report returned no data.');

  const doc = new Document({
    sections: [{
      properties: DOCX_PAGE_PROPERTIES,
      children: [
        ...buildDocxLetterhead(logoBuffer),
        ...buildReportDocxSection(title, table),
      ],
    }],
  });
  const blob = await Packer.toBlob(doc);
  downloadBlob(blob, filename);
  return blob;
}

/* ---------- combined report Word (.docx) ---------- */
async function downloadCombinedReportAsDocx({ attendanceUrl, penaltiesUrl, filename }) {
  const [attText, penText, logoBuffer] = await Promise.all([
    fetchCsvText(attendanceUrl).catch(() => null),
    fetchCsvText(penaltiesUrl).catch(() => null),
    getLogoArrayBuffer(),
  ]);
  const attTable = attText ? buildTableFromCsv(attText) : null;
  const penTable = penText ? buildTableFromCsv(penText) : null;
  if (!attTable && !penTable) throw new Error('No data found for the selected filters.');

  const children = [...buildDocxLetterhead(logoBuffer)];
  if (attTable) children.push(...buildReportDocxSection('Attendance Report', attTable));
  if (penTable) children.push(...buildReportDocxSection('Penalties Report', penTable));

  const doc = new Document({ sections: [{ properties: DOCX_PAGE_PROPERTIES, children }] });
  const blob = await Packer.toBlob(doc);
  downloadBlob(blob, filename);
  return blob;
}
// ==== END added Excel & Word export helpers ====

/* ---------- shared filter UI ---------- */

// Used for the session/event dropdown (optional — "All sessions").
function OptionSelect({ options, value, onChange, placeholder, getId, getLabel }) {
  return (
    <select
      className="input"
      value={value}
      onChange={(e) => onChange(e.target.value)}
      style={{
        margin: '6px 0 14px',
        width: '100%',
        colorScheme: 'dark',
        backgroundColor: 'var(--ivgva-card, #241b13)',
        color: 'var(--ivgva-text, #f1e7d8)'
      }}
    >
      <option value="" style={{ backgroundColor: 'var(--ivgva-card, #241b13)', color: 'var(--ivgva-text, #f1e7d8)' }}>
        {placeholder}
      </option>
      {options.map((o) => (
        <option
          key={getId(o)}
          value={getId(o)}
          style={{ backgroundColor: 'var(--ivgva-card, #241b13)', color: 'var(--ivgva-text, #f1e7d8)' }}
        >
          {getLabel(o)}
        </option>
      ))}
    </select>
  );
}

function DateRangeFields({ from, to, onFromChange, onToChange }) {
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
      <div style={{ flex: '1 1 150px', minWidth: 0 }}>
        <label style={{ fontSize: 13, fontWeight: 600 }}>From</label>
        <input type="date" className="input" value={from} onChange={(e) => onFromChange(e.target.value)} style={{ marginTop: 6, width: '100%' }} />
      </div>
      <div style={{ flex: '1 1 150px', minWidth: 0 }}>
        <label style={{ fontSize: 13, fontWeight: 600 }}>To</label>
        <input type="date" className="input" value={to} onChange={(e) => onToChange(e.target.value)} style={{ marginTop: 6, width: '100%' }} />
      </div>
    </div>
  );
}

// Appends an end-of-day time to a plain "YYYY-MM-DD" value so filtering by
// "to" includes that whole day, instead of excluding everything from
// midnight onward on the end date (a bare date string sorts before any
// same-day timestamp).
function endOfDay(dateStr) {
  return dateStr && dateStr.length === 10 ? `${dateStr}T23:59:59` : dateStr;
}

function buildFilterParams({ sessionId, memberId, from, to }) {
  const params = {};
  if (sessionId) params.sessionId = sessionId;
  if (memberId) params.memberId = memberId;
  if (from) params.from = from;
  if (to) params.to = endOfDay(to);
  return params;
}

function describeRange(from, to) {
  if (from && to) return `${from} to ${to}`;
  if (from) return `from ${from}`;
  if (to) return `to ${to}`;
  return 'All dates';
}

function buildArchiveLabel(reportType, { sessionName, purpose, from, to } = {}) {
  const scope = sessionName || (purpose ? `Purpose: ${purpose}` : 'All events');
  const when = new Date().toLocaleString();
  return `${reportType} | ${scope} | ${describeRange(from, to)} | auto ${when}`;
}

async function autoSaveReportToArchive(blob, filename, label) {
  if (!blob) return;
  try {
    await api.archiveReportBlob(blob, filename, label);
  } catch (e) {
    console.warn('Auto-archive failed:', e.message);
  }
}

/* ---------- Attendance report card ---------- */
function AttendanceReportCard({ sessions }) {
  const [sessionId, setSessionId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [csvState, setCsvState] = useState('idle');
  const [csvError, setCsvError] = useState('');
  const [pdfState, setPdfState] = useState('idle');
  const [pdfError, setPdfError] = useState('');
  // ==== IVGVA AttendTrack — Added: Excel & Word export state ====
  const [xlsxState, setXlsxState] = useState('idle');
  const [xlsxError, setXlsxError] = useState('');
  const [docxState, setDocxState] = useState('idle');
  const [docxError, setDocxError] = useState('');
  // ==== END added state ====

  const sessionName = sessions.find((s) => s.id === sessionId)?.name;
  const filterParams = buildFilterParams({ sessionId, from, to });
  const url = api.reportAttendanceUrl(filterParams);
  const archiveCtx = { sessionName: sessionName || (sessionId ? sessionId : null), from, to };

  async function handleCsvClick() {
    setCsvState('loading');
    setCsvError('');
    try {
      const blob = await api.downloadAttendanceCsv(filterParams);
      setCsvState('idle');
      await autoSaveReportToArchive(
        blob,
        filterParams.sessionId ? `attendance-report-${filterParams.sessionId}.csv` : 'attendance-report.csv',
        buildArchiveLabel('Attendance', archiveCtx),
      );
    } catch (e) {
      setCsvState('error');
      setCsvError(e.message || 'Could not download CSV.');
    }
  }

  async function handlePdfClick() {
    setPdfState('loading');
    setPdfError('');
    try {
      const filename = sessionId ? `attendance-report-${sessionId}.pdf` : 'attendance-report.pdf';
      const blob = await downloadReportAsPdf(url, {
        title: sessionId ? `Attendance Report — ${sessionName || sessionId}` : 'Attendance Report',
        filename,
      });
      setPdfState('idle');
      await autoSaveReportToArchive(blob, filename, buildArchiveLabel('Attendance', archiveCtx));
    } catch (e) {
      setPdfState('error');
      setPdfError(e.message || 'Could not generate PDF.');
    }
  }

  // ==== IVGVA AttendTrack — Added: Excel & Word download handlers ====
  async function handleXlsxClick() {
    setXlsxState('loading');
    setXlsxError('');
    try {
      const filename = sessionId ? `attendance-report-${sessionId}.xlsx` : 'attendance-report.xlsx';
      const blob = await downloadReportAsXlsx(url, {
        title: sessionId ? `Attendance — ${sessionName || sessionId}` : 'Attendance Report',
        filename,
      });
      setXlsxState('idle');
      await autoSaveReportToArchive(blob, filename, buildArchiveLabel('Attendance', archiveCtx));
    } catch (e) {
      setXlsxState('error');
      setXlsxError(e.message || 'Could not generate Excel file.');
    }
  }

  async function handleDocxClick() {
    setDocxState('loading');
    setDocxError('');
    try {
      const filename = sessionId ? `attendance-report-${sessionId}.docx` : 'attendance-report.docx';
      const blob = await downloadReportAsDocx(url, {
        title: sessionId ? `Attendance Report — ${sessionName || sessionId}` : 'Attendance Report',
        filename,
      });
      setDocxState('idle');
      await autoSaveReportToArchive(blob, filename, buildArchiveLabel('Attendance', archiveCtx));
    } catch (e) {
      setDocxState('error');
      setDocxError(e.message || 'Could not generate Word document.');
    }
  }
  // ==== END added handlers ====

  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <h3 style={{ marginTop: 0 }}>Attendance Report</h3>
      <p style={{ fontSize: 13, color: 'var(--ivgva-muted)', marginTop: 6 }}>
        Downloads are automatically saved to Archive with Download and Delete.
      </p>
      <label style={{ fontSize: 13, fontWeight: 600 }}>Event</label>
      <OptionSelect
        options={sessions}
        value={sessionId}
        onChange={setSessionId}
        placeholder="All events"
        getId={(s) => s.id}
        getLabel={(s) => s.name}
      />
      <DateRangeFields from={from} to={to} onFromChange={setFrom} onToChange={setTo} />
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button className="btn" onClick={handleCsvClick} disabled={csvState === 'loading'} style={{ minWidth: 140 }}>
          {csvState === 'loading' ? 'Downloading…' : 'Download CSV'}
        </button>
        <button className="btn-outline" onClick={handlePdfClick} disabled={pdfState === 'loading'} style={{ minWidth: 140 }}>
          {pdfState === 'loading' ? 'Generating…' : 'Download PDF'}
        </button>
        {/* ==== IVGVA AttendTrack — Added: Excel & Word buttons ==== */}
        <button className="btn-outline" onClick={handleXlsxClick} disabled={xlsxState === 'loading'} style={{ minWidth: 140 }}>
          {xlsxState === 'loading' ? 'Generating…' : 'Download Excel'}
        </button>
        <button className="btn-outline" onClick={handleDocxClick} disabled={docxState === 'loading'} style={{ minWidth: 140 }}>
          {docxState === 'loading' ? 'Generating…' : 'Download Word'}
        </button>
        {/* ==== END added buttons ==== */}
      </div>
      {(csvState === 'error' || pdfState === 'error' || xlsxState === 'error' || docxState === 'error') && (
        <p style={{ fontSize: 12, color: 'var(--ivgva-danger)', margin: '10px 0 0' }}>
          {csvState === 'error' ? csvError : pdfState === 'error' ? pdfError : xlsxState === 'error' ? xlsxError : docxError}
        </p>
      )}
    </div>
  );
}

/* ---------- Penalties report card ---------- */
function PenaltiesReportCard({ sessions }) {
  const [sessionId, setSessionId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [csvState, setCsvState] = useState('idle');
  const [csvError, setCsvError] = useState('');
  const [pdfState, setPdfState] = useState('idle');
  const [pdfError, setPdfError] = useState('');
  // ==== IVGVA AttendTrack — Added: Excel & Word export state ====
  const [xlsxState, setXlsxState] = useState('idle');
  const [xlsxError, setXlsxError] = useState('');
  const [docxState, setDocxState] = useState('idle');
  const [docxError, setDocxError] = useState('');
  // ==== END added state ====

  const sessionName = sessions.find((s) => s.id === sessionId)?.name;
  const filterParams = buildFilterParams({ sessionId, from, to });
  const url = api.reportPenaltiesUrl(filterParams);
  const archiveCtx = { sessionName: sessionName || (sessionId ? sessionId : null), from, to };

  async function handleCsvClick() {
    setCsvState('loading');
    setCsvError('');
    try {
      const blob = await api.downloadPenaltiesCsv(filterParams);
      setCsvState('idle');
      await autoSaveReportToArchive(
        blob,
        filterParams.sessionId ? `penalties-report-${filterParams.sessionId}.csv` : 'penalties-report.csv',
        buildArchiveLabel('Penalties', archiveCtx),
      );
    } catch (e) {
      setCsvState('error');
      setCsvError(e.message || 'Could not download CSV.');
    }
  }

  async function handlePdfClick() {
    setPdfState('loading');
    setPdfError('');
    try {
      const filename = sessionId ? `penalties-report-${sessionId}.pdf` : 'penalties-report.pdf';
      const blob = await downloadReportAsPdf(url, {
        title: sessionId ? `Penalties Report — ${sessionName || sessionId}` : 'Penalties Report',
        filename,
      });
      setPdfState('idle');
      await autoSaveReportToArchive(blob, filename, buildArchiveLabel('Penalties', archiveCtx));
    } catch (e) {
      setPdfState('error');
      setPdfError(e.message || 'Could not generate PDF.');
    }
  }

  // ==== IVGVA AttendTrack — Added: Excel & Word download handlers ====
  async function handleXlsxClick() {
    setXlsxState('loading');
    setXlsxError('');
    try {
      const filename = sessionId ? `penalties-report-${sessionId}.xlsx` : 'penalties-report.xlsx';
      const blob = await downloadReportAsXlsx(url, {
        title: sessionId ? `Penalties — ${sessionName || sessionId}` : 'Penalties Report',
        filename,
      });
      setXlsxState('idle');
      await autoSaveReportToArchive(blob, filename, buildArchiveLabel('Penalties', archiveCtx));
    } catch (e) {
      setXlsxState('error');
      setXlsxError(e.message || 'Could not generate Excel file.');
    }
  }

  async function handleDocxClick() {
    setDocxState('loading');
    setDocxError('');
    try {
      const filename = sessionId ? `penalties-report-${sessionId}.docx` : 'penalties-report.docx';
      const blob = await downloadReportAsDocx(url, {
        title: sessionId ? `Penalties Report — ${sessionName || sessionId}` : 'Penalties Report',
        filename,
      });
      setDocxState('idle');
      await autoSaveReportToArchive(blob, filename, buildArchiveLabel('Penalties', archiveCtx));
    } catch (e) {
      setDocxState('error');
      setDocxError(e.message || 'Could not generate Word document.');
    }
  }
  // ==== END added handlers ====

  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <h3 style={{ marginTop: 0 }}>Penalties Report</h3>
      <p style={{ fontSize: 13, color: 'var(--ivgva-muted)', marginTop: 6 }}>
        Full log of all penalties charged, including paid/unpaid status. Downloads are automatically saved to Archive with Download and Delete.
      </p>
      <label style={{ fontSize: 13, fontWeight: 600 }}>Event</label>
      <OptionSelect
        options={sessions}
        value={sessionId}
        onChange={setSessionId}
        placeholder="All events"
        getId={(s) => s.id}
        getLabel={(s) => s.name}
      />
      <DateRangeFields from={from} to={to} onFromChange={setFrom} onToChange={setTo} />
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button className="btn" onClick={handleCsvClick} disabled={csvState === 'loading'} style={{ minWidth: 140 }}>
          {csvState === 'loading' ? 'Downloading…' : 'Download CSV'}
        </button>
        <button className="btn-outline" onClick={handlePdfClick} disabled={pdfState === 'loading'} style={{ minWidth: 140 }}>
          {pdfState === 'loading' ? 'Generating…' : 'Download PDF'}
        </button>
        {/* ==== IVGVA AttendTrack — Added: Excel & Word buttons ==== */}
        <button className="btn-outline" onClick={handleXlsxClick} disabled={xlsxState === 'loading'} style={{ minWidth: 140 }}>
          {xlsxState === 'loading' ? 'Generating…' : 'Download Excel'}
        </button>
        <button className="btn-outline" onClick={handleDocxClick} disabled={docxState === 'loading'} style={{ minWidth: 140 }}>
          {docxState === 'loading' ? 'Generating…' : 'Download Word'}
        </button>
        {/* ==== END added buttons ==== */}
      </div>
      {(csvState === 'error' || pdfState === 'error' || xlsxState === 'error' || docxState === 'error') && (
        <p style={{ fontSize: 12, color: 'var(--ivgva-danger)', margin: '10px 0 0' }}>
          {csvState === 'error' ? csvError : pdfState === 'error' ? pdfError : xlsxState === 'error' ? xlsxError : docxError}
        </p>
      )}
    </div>
  );
}

/* ---------- Contributions matrix export helpers ---------- */

function purposeCellText(purposeDetail, expectedAmount, currency = '\u20B1') {
  if (!purposeDetail || purposeDetail.paid === 0) return 'Unpaid';
  if (purposeDetail.remaining === 0) return `Paid ${currency}${purposeDetail.paid}`;
  return `${currency}${purposeDetail.paid} / ${currency}${expectedAmount}`;
}

const CONTRIB_COLORS = {
  paid:   { r: 34, g: 197, b: 94,  hex: '22c55e' },
  unpaid: { r: 239, g: 68, b: 68,  hex: 'ef4444' },
  partial:{ r: 245, g: 158, b: 11, hex: 'f59e0b' },
};

function buildContributionCellColors(matrixData, activePurposes) {
  const map = new Map();
  matrixData.rows.forEach((row, ri) => {
    activePurposes.forEach((p, ci) => {
      const d = row.purposeDetails[p.name];
      const paid = d?.paid || 0;
      const remaining = d?.remaining ?? p.amount;
      let status;
      if (paid === 0) status = 'unpaid';
      else if (remaining === 0) status = 'paid';
      else status = 'partial';
      map.set(`${ri}-${ci + 2}`, CONTRIB_COLORS[status]);
    });
  });
  return map;
}

function buildContributionsMatrixTable(matrixData, activePurposes, currency = '\u20B1') {
  const header_ = ['#', 'Member', ...activePurposes.map((p) => p.name), 'Total Unpaid', 'Total Paid', 'All Total'];
  const body = matrixData.rows.map((row, i) => {
    const purposeCells = activePurposes.map((p) => {
      const d = row.purposeDetails[p.name];
      return purposeCellText(d, p.amount, currency);
    });
    return [
      String(i + 1),
      row.fullName,
      ...purposeCells,
      `${currency}${row.totalUnpaid.toLocaleString()}`,
      `${currency}${row.totalPaid.toLocaleString()}`,
      `${currency}${row.allTotal.toLocaleString()}`,
    ];
  });
  const totalsRow = [
    '',
    'TOTALS',
    ...activePurposes.map((p) => {
      const t = matrixData.totals.purposes[p.name];
      return `${currency}${t.paid.toLocaleString()}`;
    }),
    `${currency}${matrixData.totals.totalUnpaid.toLocaleString()}`,
    `${currency}${matrixData.totals.totalPaid.toLocaleString()}`,
    `${currency}${matrixData.totals.allTotal.toLocaleString()}`,
  ];
  body.push(totalsRow);

  const colCount = header_.length;
  const columnStyles = { 0: { halign: 'right', cellWidth: 28 } };
  for (let c = 1; c < colCount; c += 1) {
    columnStyles[c] = { halign: c >= 2 && c < colCount - 3 ? 'center' : 'right' };
  }
  return { header_, body, columnStyles, colCount };
}

function buildContributionsMatrixCsv(matrixData, activePurposes) {
  const headers = ['Member', ...activePurposes.map((p) => p.name), 'Total Unpaid', 'Total Paid', 'All Total Amount'];
  const rows = matrixData.rows.map((row) => {
    const purposeCells = activePurposes.map((p) => {
      const d = row.purposeDetails[p.name];
      return purposeCellText(d, p.amount);
    });
    return [
      row.fullName,
      ...purposeCells,
      row.totalUnpaid,
      row.totalPaid,
      row.allTotal,
    ];
  });
  return [headers, ...rows];
}

async function downloadContributionsReportAsCsv({ matrixData, activePurposes, filename }) {
  const csvRows = buildContributionsMatrixCsv(matrixData, activePurposes);
  const csvContent = csvRows.map((row) =>
    row.map((v) => {
      const s = String(v ?? '');
      return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
    }).join(',')
  ).join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  downloadBlob(blob, filename);
  return blob;
}

async function downloadContributionsReportAsPdf({ matrixData, activePurposes, title, filename }) {
  if (matrixData.rows.length === 0) throw new Error('No data found for the selected filters.');
  const table = buildContributionsMatrixTable(matrixData, activePurposes, '');
  const cellColors = buildContributionCellColors(matrixData, activePurposes);
  const orientation = table.colCount > 6 ? 'landscape' : 'portrait';
  const doc = new jsPDF({ orientation, unit: 'pt', format: 'a4' });
  const logoDataUrl = await getLogoDataUrl();
  renderReportTable(doc, {
    title,
    table,
    logoDataUrl,
    showPageOfTotal: true,
    didParseCell(data) {
      if (data.section !== 'body') return;
      const key = `${data.row.index}-${data.column.index}`;
      const color = cellColors.get(key);
      if (color) {
        data.cell.styles.fillColor = [color.r, color.g, color.b];
        data.cell.styles.textColor = [255, 255, 255];
      }
    },
  });
  doc.save(filename);
  return doc.output('blob');
}

async function downloadContributionsReportAsXlsx({ matrixData, activePurposes, title, filename }) {
  if (matrixData.rows.length === 0) throw new Error('No data found for the selected filters.');
  const table = buildContributionsMatrixTable(matrixData, activePurposes);
  const cellColors = buildContributionCellColors(matrixData, activePurposes);
  const wb = new ExcelJS.Workbook();
  const sheetName = title.replace(/[\\/?*[\]]/g, '').slice(0, 31);
  const ws = wb.addWorksheet(sheetName);
  const { startRow, startCol } = await addLetterheadToWorksheet(wb, ws, title);
  writeReportTable(ws, table, startRow, startCol);
  table.body.forEach((row, ri) => {
    const isTotalsRow = row[1] === 'TOTALS';
    if (isTotalsRow) return;
    row.forEach((_, ci) => {
      const key = `${ri}-${ci}`;
      const color = cellColors.get(key);
      if (color) {
        const cell = ws.getRow(startRow + 1 + ri).getCell(startCol + ci);
        cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: `FF${color.hex}` } };
        cell.font = { color: { argb: 'FFFFFFFF' }, bold: true };
      }
    });
  });
  const blob = new Blob([await wb.xlsx.writeBuffer()], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
  downloadBlob(blob, filename);
  return blob;
}

async function downloadContributionsReportAsDocx({ matrixData, activePurposes, title, filename }) {
  if (matrixData.rows.length === 0) throw new Error('No data found for the selected filters.');
  const table = buildContributionsMatrixTable(matrixData, activePurposes);
  const cellColors = buildContributionCellColors(matrixData, activePurposes);
  const logoBuffer = await getLogoArrayBuffer();
  const doc = new Document({
    sections: [{
      properties: DOCX_PAGE_PROPERTIES,
      children: [
        ...buildDocxLetterhead(logoBuffer),
        ...buildContributionsReportDocxSection(title, table, cellColors),
      ],
    }],
  });
  const blob = await Packer.toBlob(doc);
  downloadBlob(blob, filename);
  return blob;
}

/* ---------- Contributions report card ---------- */
function ContributionsReportCard() {
  const [contributions, setContributions] = useState([]);
  const [purposes, setPurposes] = useState([]);
  const [loadError, setLoadError] = useState('');
  const [purpose, setPurpose] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [csvState, setCsvState] = useState('idle');
  const [csvError, setCsvError] = useState('');
  const [pdfState, setPdfState] = useState('idle');
  const [pdfError, setPdfError] = useState('');
  const [xlsxState, setXlsxState] = useState('idle');
  const [xlsxError, setXlsxError] = useState('');
  const [docxState, setDocxState] = useState('idle');
  const [docxError, setDocxError] = useState('');

  useEffect(() => {
    Promise.all([api.listContributions(), api.listPurposes()])
      .then(([cData, pData]) => {
        setContributions(cData.contributions || []);
        setPurposes(pData.purposes || []);
      })
      .catch((e) => setLoadError(e.message || 'Could not load contributions data.'));
  }, []);

  const filtered = contributions.filter((c) => {
    if (from && c.created_at < from) return false;
    if (to && c.created_at > endOfDay(to)) return false;
    if (purpose && c.purpose !== purpose) return false;
    return true;
  });

  const activePurposes = purpose
    ? purposes.filter((p) => p.name === purpose)
    : purposes.filter((p) => !p.archived);

  const matrixData = (() => {
    const memberMap = new Map();
    for (const c of filtered) {
      if (!memberMap.has(c.member_id)) {
        memberMap.set(c.member_id, { memberId: c.member_id, fullName: c.full_name, purposes: {}, totalPaid: 0 });
      }
      const entry = memberMap.get(c.member_id);
      entry.purposes[c.purpose] = (entry.purposes[c.purpose] || 0) + c.amount;
      entry.totalPaid += c.amount;
    }

    const rows = [];
    for (const [, entry] of memberMap) {
      const purposeDetails = {};
      let totalUnpaid = 0;
      let totalPaid = 0;
      for (const p of activePurposes) {
        const paid = entry.purposes[p.name] || 0;
        const remaining = Math.max(0, p.amount - paid);
        purposeDetails[p.name] = { paid, remaining };
        totalPaid += paid;
        totalUnpaid += remaining;
      }
      rows.push({ ...entry, purposeDetails, totalPaid, totalUnpaid, allTotal: totalPaid + totalUnpaid });
    }

    rows.sort((a, b) => (a.fullName || '').localeCompare(b.fullName || ''));

    const totals = { totalUnpaid: 0, totalPaid: 0, allTotal: 0, purposes: {} };
    for (const p of activePurposes) {
      totals.purposes[p.name] = { paid: 0, remaining: 0 };
    }
    for (const row of rows) {
      totals.totalUnpaid += row.totalUnpaid;
      totals.totalPaid += row.totalPaid;
      totals.allTotal += row.allTotal;
      for (const p of activePurposes) {
        const d = row.purposeDetails[p.name];
        if (d) {
          totals.purposes[p.name].paid += d.paid;
          totals.purposes[p.name].remaining += d.remaining;
        }
      }
    }

    return { rows, totals };
  })();

  const archiveCtx = { purpose: purpose || null, from, to };

  async function handleCsvClick() {
    setCsvState('loading');
    setCsvError('');
    try {
      const filename = purpose ? `contributions-report-${purpose}.csv` : 'contributions-report.csv';
      const blob = await downloadContributionsReportAsCsv({ matrixData, activePurposes, filename });
      setCsvState('idle');
      await autoSaveReportToArchive(blob, filename, buildArchiveLabel('Contributions', archiveCtx));
    } catch (e) {
      setCsvState('error');
      setCsvError(e.message || 'Could not download CSV.');
    }
  }

  async function handlePdfClick() {
    setPdfState('loading');
    setPdfError('');
    try {
      const filename = purpose ? `contributions-report-${purpose}.pdf` : 'contributions-report.pdf';
      const blob = await downloadContributionsReportAsPdf({
        matrixData,
        activePurposes,
        title: purpose ? `Contributions Report — ${purpose}` : 'Contributions Report',
        filename,
      });
      setPdfState('idle');
      await autoSaveReportToArchive(blob, filename, buildArchiveLabel('Contributions', archiveCtx));
    } catch (e) {
      setPdfState('error');
      setPdfError(e.message || 'Could not generate PDF.');
    }
  }

  async function handleXlsxClick() {
    setXlsxState('loading');
    setXlsxError('');
    try {
      const filename = purpose ? `contributions-report-${purpose}.xlsx` : 'contributions-report.xlsx';
      const blob = await downloadContributionsReportAsXlsx({
        matrixData,
        activePurposes,
        title: purpose ? `Contributions — ${purpose}` : 'Contributions Report',
        filename,
      });
      setXlsxState('idle');
      await autoSaveReportToArchive(blob, filename, buildArchiveLabel('Contributions', archiveCtx));
    } catch (e) {
      setXlsxState('error');
      setXlsxError(e.message || 'Could not generate Excel file.');
    }
  }

  async function handleDocxClick() {
    setDocxState('loading');
    setDocxError('');
    try {
      const filename = purpose ? `contributions-report-${purpose}.docx` : 'contributions-report.docx';
      const blob = await downloadContributionsReportAsDocx({
        matrixData,
        activePurposes,
        title: purpose ? `Contributions Report — ${purpose}` : 'Contributions Report',
        filename,
      });
      setDocxState('idle');
      await autoSaveReportToArchive(blob, filename, buildArchiveLabel('Contributions', archiveCtx));
    } catch (e) {
      setDocxState('error');
      setDocxError(e.message || 'Could not generate Word document.');
    }
  }

  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <h3 style={{ marginTop: 0 }}>Contributions Report</h3>
      <p style={{ fontSize: 13, color: 'var(--ivgva-muted)', marginTop: 6 }}>
        Contribution records with payment status per purpose. Downloads are automatically saved to Archive with Download and Delete.
      </p>

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
        <div style={{ flex: 1, minWidth: 180 }}>
          <label style={{ fontSize: 13, fontWeight: 600 }}>Purpose</label>
          <select
            className="input"
            value={purpose}
            onChange={(e) => setPurpose(e.target.value)}
            style={{ marginTop: 6, width: '100%', colorScheme: 'dark', backgroundColor: 'var(--ivgva-card, #241b13)', color: 'var(--ivgva-text, #f1e7d8)' }}
          >
            <option value="" style={{ backgroundColor: 'var(--ivgva-card, #241b13)', color: 'var(--ivgva-text, #f1e7d8)' }}>All purposes</option>
            {purposes.filter((p) => !p.archived).map((p) => (
              <option key={p.id} value={p.name} style={{ backgroundColor: 'var(--ivgva-card, #241b13)', color: 'var(--ivgva-text, #f1e7d8)' }}>
                {p.name}
              </option>
            ))}
          </select>
        </div>
        <div style={{ flex: 1 }}>
          <label style={{ fontSize: 13, fontWeight: 600 }}>From</label>
          <input type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} style={{ marginTop: 6, width: '100%' }} />
        </div>
        <div style={{ flex: 1 }}>
          <label style={{ fontSize: 13, fontWeight: 600 }}>To</label>
          <input type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} style={{ marginTop: 6, width: '100%' }} />
        </div>
      </div>

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
        <button className="btn" onClick={handleCsvClick} disabled={csvState === 'loading'} style={{ minWidth: 140 }}>
          {csvState === 'loading' ? 'Downloading…' : 'Download CSV'}
        </button>
        <button className="btn-outline" onClick={handlePdfClick} disabled={pdfState === 'loading'} style={{ minWidth: 140 }}>
          {pdfState === 'loading' ? 'Generating…' : 'Download PDF'}
        </button>
        <button className="btn-outline" onClick={handleXlsxClick} disabled={xlsxState === 'loading'} style={{ minWidth: 140 }}>
          {xlsxState === 'loading' ? 'Generating…' : 'Download Excel'}
        </button>
        <button className="btn-outline" onClick={handleDocxClick} disabled={docxState === 'loading'} style={{ minWidth: 140 }}>
          {docxState === 'loading' ? 'Generating…' : 'Download Word'}
        </button>
      </div>

      {loadError && <p style={{ fontSize: 12, color: 'var(--ivgva-danger)', margin: '10px 0' }}>{loadError}</p>}

      {matrixData.rows.length === 0 && (
        <p style={{ fontSize: 13, color: 'var(--ivgva-muted)' }}>No contributions found for the selected filters.</p>
      )}

      {(csvState === 'error' || pdfState === 'error' || xlsxState === 'error' || docxState === 'error') && (
        <p style={{ fontSize: 12, color: 'var(--ivgva-danger)', margin: '10px 0 0' }}>
          {csvState === 'error' ? csvError : pdfState === 'error' ? pdfError : xlsxState === 'error' ? xlsxError : docxError}
        </p>
      )}
    </div>
  );
}

/* ---------- Combined report card ---------- */
function CombinedReportCard({ sessions }) {
  const [sessionId, setSessionId] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [state, setState] = useState('idle');
  const [error, setError] = useState('');
  // ==== IVGVA AttendTrack — Added: Excel & Word export state ====
  const [xlsxState, setXlsxState] = useState('idle');
  const [xlsxError, setXlsxError] = useState('');
  const [docxState, setDocxState] = useState('idle');
  const [docxError, setDocxError] = useState('');
  // ==== END added state ====

  const sessionName = sessions.find((s) => s.id === sessionId)?.name;
  const archiveCtx = { sessionName: sessionName || (sessionId ? sessionId : null), from, to };

  async function handleClick() {
    setState('loading');
    setError('');
    try {
      const filterParams = buildFilterParams({ sessionId, from, to });
      const attendanceUrl = api.reportAttendanceUrl(filterParams);
      const penaltiesUrl = api.reportPenaltiesUrl(filterParams);
      const filename = sessionId ? `combined-report-${sessionId}.pdf` : 'combined-report.pdf';
      const blob = await downloadCombinedReportAsPdf({ attendanceUrl, penaltiesUrl, filename });
      setState('idle');
      await autoSaveReportToArchive(blob, filename, buildArchiveLabel('Combined', archiveCtx));
    } catch (e) {
      setState('error');
      setError(e.message || 'Could not generate the combined report.');
    }
  }

  // ==== IVGVA AttendTrack — Added: Excel & Word download handlers ====
  async function handleXlsxClick() {
    setXlsxState('loading');
    setXlsxError('');
    try {
      const filterParams = buildFilterParams({ sessionId, from, to });
      const filename = sessionId ? `combined-report-${sessionId}.xlsx` : 'combined-report.xlsx';
      const blob = await downloadCombinedReportAsXlsx({
        attendanceUrl: api.reportAttendanceUrl(filterParams),
        penaltiesUrl: api.reportPenaltiesUrl(filterParams),
        filename,
      });
      setXlsxState('idle');
      await autoSaveReportToArchive(blob, filename, buildArchiveLabel('Combined', archiveCtx));
    } catch (e) {
      setXlsxState('error');
      setXlsxError(e.message || 'Could not generate Excel file.');
    }
  }

  async function handleDocxClick() {
    setDocxState('loading');
    setDocxError('');
    try {
      const filterParams = buildFilterParams({ sessionId, from, to });
      const filename = sessionId ? `combined-report-${sessionId}.docx` : 'combined-report.docx';
      const blob = await downloadCombinedReportAsDocx({
        attendanceUrl: api.reportAttendanceUrl(filterParams),
        penaltiesUrl: api.reportPenaltiesUrl(filterParams),
        filename,
      });
      setDocxState('idle');
      await autoSaveReportToArchive(blob, filename, buildArchiveLabel('Combined', archiveCtx));
    } catch (e) {
      setDocxState('error');
      setDocxError(e.message || 'Could not generate Word document.');
    }
  }
  // ==== END added handlers ====

  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <h3 style={{ marginTop: 0 }}>Combined Report</h3>
      <p style={{ fontSize: 13, color: 'var(--ivgva-muted)', marginTop: 6 }}>
        Attendance and Penalties together in a single file, filtered the same way. Downloads are automatically saved to Archive with Download and Delete.
      </p>
      <label style={{ fontSize: 13, fontWeight: 600 }}>Event</label>
      <OptionSelect
        options={sessions}
        value={sessionId}
        onChange={setSessionId}
        placeholder="All events"
        getId={(s) => s.id}
        getLabel={(s) => s.name}
      />
      <DateRangeFields from={from} to={to} onFromChange={setFrom} onToChange={setTo} />
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button className="btn" onClick={handleClick} disabled={state === 'loading'} style={{ minWidth: 220 }}>
          {state === 'loading' ? 'Generating…' : 'Download Combined PDF'}
        </button>
        {/* ==== IVGVA AttendTrack — Added: Excel & Word buttons ==== */}
        <button className="btn-outline" onClick={handleXlsxClick} disabled={xlsxState === 'loading'} style={{ minWidth: 180 }}>
          {xlsxState === 'loading' ? 'Generating…' : 'Download Combined Excel'}
        </button>
        <button className="btn-outline" onClick={handleDocxClick} disabled={docxState === 'loading'} style={{ minWidth: 180 }}>
          {docxState === 'loading' ? 'Generating…' : 'Download Combined Word'}
        </button>
        {/* ==== END added buttons ==== */}
      </div>
      {(state === 'error' || xlsxState === 'error' || docxState === 'error') && (
        <p style={{ fontSize: 12, color: 'var(--ivgva-danger)', margin: '10px 0 0' }}>
          {state === 'error' ? error : xlsxState === 'error' ? xlsxError : docxError}
        </p>
      )}
    </div>
  );
}

/* ---------- Backup: Export / Import ----------
   Export downloads the live database file directly. Import restores from
   a previously exported file — after a successful import the backend
   process needs to reopen the database, so this triggers an automatic
   Electron backend restart when available, or asks for a manual app
   restart otherwise (e.g. running as a plain web deployment). */
function BackupCard() {
  const fileInputRef = React.useRef(null);
  const [exportState, setExportState] = useState('idle'); // idle | loading | error
  const [exportError, setExportError] = useState('');
  const [importState, setImportState] = useState('idle'); // idle | loading | restarting | done | error
  const [importError, setImportError] = useState('');
  const [pendingFile, setPendingFile] = useState(null);

  async function handleExportClick() {
    setExportState('loading');
    setExportError('');
    try {
      await api.exportBackup();
      setExportState('idle');
    } catch (e) {
      setExportState('error');
      setExportError(e.message || 'Could not export backup.');
    }
  }

  function handleImportButtonClick() {
    fileInputRef.current?.click();
  }

  async function handleFileSelected(e) {
    const file = e.target.files?.[0];
    e.target.value = ''; // allow re-selecting the same file later
    if (!file) return;

    // ==== IVGVA AttendTrack — the backend's /export and /import routes
    // both work with a single .xlsx workbook (one sheet per table), not
    // a raw .db/.sqlite file — see backup.js buildWorkbookBuffer() and
    // the /import handler, which parses the upload with XLSX.readFile().
    // Anything else gets a clear message here instead of being sent to
    // the restore endpoint, where it would just fail to parse. ====
    const restorable = /\.xlsx$/i.test(file.name);
    if (!restorable) {
      setImportState('error');
      setImportError(`"${file.name}" isn't a valid backup file — restore needs the .xlsx file from "Export Backup".`);
      return;
    }
    // ==== END validation ====

    setPendingFile(file);
  }

  async function handleImportConfirm() {
    if (!pendingFile) return;
    const file = pendingFile;
    setPendingFile(null);
    setImportState('loading');
    setImportError('');
    try {
      const result = await api.importBackup(file);

      if (window.electronAPI?.restartBackend) {
        setImportState('restarting');
        await window.electronAPI.restartBackend();
        // Give the freshly-spawned backend a moment to bind its port
        // before the page tries to talk to it again.
        setTimeout(() => window.location.reload(), 1500);
      } else {
        setImportState('done');
      }
    } catch (e) {
      setImportState('error');
      setImportError(e.message || 'Could not import backup.');
    }
  }

  return (
    <div className="card" style={{ marginBottom: 16 }}>
      <h3 style={{ marginTop: 0 }}>Backup — Export / Import</h3>
      <p style={{ fontSize: 13, color: 'var(--ivgva-muted)', marginTop: 6 }}>
        Export saves the full database as a single .xlsx file you can store anywhere. Import restores from a
        previously exported .xlsx file — a safety copy of your current data is made automatically first.
      </p>

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
        <button className="btn" onClick={handleExportClick} disabled={exportState === 'loading'} style={{ minWidth: 160 }}>
          {exportState === 'loading' ? 'Exporting…' : 'Export Backup'}
        </button>

        <button
          className="btn-outline"
          onClick={handleImportButtonClick}
          disabled={importState === 'loading' || importState === 'restarting'}
          style={{ minWidth: 160 }}
        >
          {importState === 'loading' ? 'Uploading…'
            : importState === 'restarting' ? 'Restarting app…'
            : 'Import Backup'}
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".xlsx"
          onChange={handleFileSelected}
          style={{ display: 'none' }}
        />
      </div>

      <DeleteConfirmationModal
        isOpen={pendingFile !== null}
        onClose={() => setPendingFile(null)}
        onConfirm={handleImportConfirm}
        title="Restore Database"
        message={pendingFile ? `Restore the database from "${pendingFile.name}"? Your current data will be safety-backed-up first, but everything since that backup was made will be replaced. This cannot be undone.` : ''}
        confirmText="Restore"
        cancelText="Cancel"
      />

      {exportState === 'error' && (
        <p style={{ fontSize: 12, color: 'var(--ivgva-danger)', margin: '10px 0 0' }}>{exportError}</p>
      )}
      {importState === 'error' && (
        <p style={{ fontSize: 12, color: 'var(--ivgva-danger)', margin: '10px 0 0' }}>{importError}</p>
      )}
      {importState === 'done' && (
        <p style={{ fontSize: 12, color: 'var(--ivgva-success)', margin: '10px 0 0' }}>
          Backup imported. Please close and reopen the app for the restored data to load.
        </p>
      )}
    </div>
  );
}

const REPORT_TABS = [
  { id: 'attendance', label: 'Attendance' },
  { id: 'penalties', label: 'Penalties' },
  { id: 'contributions', label: 'Contributions' },
  { id: 'backup', label: 'Backup' },
];

function TabBar({ activeTab, onTabChange }) {
  return (
    <div className="tab-bar" style={{ marginBottom: 20, borderBottom: '1px solid var(--ivgva-border, #3a2f22)', paddingBottom: 12 }}>
      {REPORT_TABS.map((tab) => {
        const active = tab.id === activeTab;
        return (
          <button
            key={tab.id}
            className={active ? 'btn' : 'btn-outline'}
            onClick={() => onTabChange(tab.id)}
            style={{
              minWidth: 120,
              ...(active ? {} : { color: 'var(--ivgva-muted)' }),
            }}
          >
            {tab.label}
          </button>
        );
      })}
    </div>
  );
}

export default function Reports() {
  const { user } = useAuth();
  const admin = isAdmin(user);
  const [activeTab, setActiveTab] = useState('attendance');
  const [sessions, setSessions] = useState([]);
  const [sessionsError, setSessionsError] = useState('');

  useEffect(() => {
    api.listSessions()
      .then((d) => setSessions(d.sessions || []))
      .catch((e) => setSessionsError(e.message || 'Could not load the session list.'));
  }, []);

  return (
    <div className="page page-mid">
      <h1>Reports</h1>
      {sessionsError && <p style={{ fontSize: 12, color: 'var(--ivgva-danger)' }}>{sessionsError}</p>}

      <TabBar activeTab={activeTab} onTabChange={setActiveTab} />

      {activeTab === 'attendance' && (
        <>
          <AttendanceReportCard sessions={sessions} />
          <CombinedReportCard sessions={sessions} />
        </>
      )}
      {activeTab === 'penalties' && (
        <PenaltiesReportCard sessions={sessions} />
      )}
      {activeTab === 'contributions' && (
        <ContributionsReportCard />
      )}
      {activeTab === 'backup' && admin && (
        <BackupCard />
      )}
    </div>
  );
}