import { describe, it, expect } from 'vitest';
import { loginSlipsCsv, loginSlipsHtml } from './loginSlips.js';

const rows = [
  { name: 'Santos, Ramon M. Jr.', address: 'Zone 4-A, Isla Verde Village', username: 'ramon.santos', password: 'abcDEF2345' },
  { name: '=HYPERLINK("x")', address: '', username: 'evil.name', password: 'abcDEF2345' }
];

describe('login slips', () => {
  it('builds a CSV with quoting and formula protection', () => {
    const csv = loginSlipsCsv(rows, 'https://hoa.example.com');
    const lines = csv.split('\r\n');
    expect(lines[0]).toBe('"Name","Address","Username","Temporary password","Website"');
    expect(lines[1]).toContain('"Santos, Ramon M. Jr."');
    expect(lines[2].startsWith(`"'=HYPERLINK(""x"")"`)).toBe(true);
  });

  it('escapes names in the printable slips', () => {
    const html = loginSlipsHtml([{ ...rows[0], name: '<b>x</b>' }], 'https://hoa.example.com');
    expect(html).toContain('&lt;b&gt;x&lt;/b&gt;');
    expect(html).toContain('ramon.santos');
  });
});
