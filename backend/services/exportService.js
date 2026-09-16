// Converts records to Excel- and CSV-compatible output.
// Keeping this dependency-free: a CSV file opens cleanly in Excel/Sheets,
// which covers the "Export to Excel or CSV" requirement without needing
// a binary .xlsx writer.

function escapeCsvValue(value) {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export const exportService = {
  toCsv(rows, columns) {
    // columns: [{ key, label }]
    const header = columns.map((c) => escapeCsvValue(c.label)).join(',');
    const lines = rows.map((row) =>
      columns.map((c) => escapeCsvValue(row[c.key])).join(',')
    );
    return [header, ...lines].join('\n');
  }
};
