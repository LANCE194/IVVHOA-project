import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import net from 'net';
import { startTestServer } from './helpers.js';

// Minimal SMTP server that records every message it receives.
function startSmtp() {
  const messages = [];
  const server = net.createServer((sock) => {
    let data = false;
    let buf = '';
    let current = { to: [], body: '' };
    sock.write('220 test ESMTP\r\n');
    sock.on('data', (chunk) => {
      buf += chunk.toString('utf8');
      let i;
      while ((i = buf.indexOf('\r\n')) >= 0) {
        const line = buf.slice(0, i);
        buf = buf.slice(i + 2);
        if (data) {
          if (line === '.') {
            data = false;
            messages.push(current);
            current = { to: [], body: '' };
            sock.write('250 OK\r\n');
          } else current.body += `${line}\n`;
          continue;
        }
        const cmd = line.slice(0, 4).toUpperCase();
        if (cmd === 'EHLO' || cmd === 'HELO') sock.write('250-test\r\n250 OK\r\n');
        else if (cmd === 'RCPT') { current.to.push(line.match(/<(.+)>/)?.[1]); sock.write('250 OK\r\n'); }
        else if (cmd === 'DATA') { data = true; sock.write('354 go\r\n'); }
        else if (cmd === 'QUIT') { sock.write('221 bye\r\n'); sock.end(); }
        else sock.write('250 OK\r\n');
      }
    });
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve({ server, messages, port: server.address().port })));
}

let t;
let smtp;
let token;

beforeAll(async () => {
  smtp = await startSmtp();
  t = await startTestServer();
  token = (await t.call('POST', '/setup', { body: { fullName: 'Admin', email: 'admin@x.ph', password: 'Strong123pass' } })).data.token;
  await t.call('PUT', '/settings', {
    token,
    body: { email_enabled: 'true', email_host: '127.0.0.1', email_port: String(smtp.port), email_from: 'HOA <hoa@x.ph>', app_public_url: 'https://hoa.example.com/' }
  });
});
afterAll(() => { t.close(); smtp.server.close(); });

describe('email delivery (SMTP)', () => {
  it('reports email as configured', async () => {
    expect((await t.call('GET', '/notifications/status', { token })).data.email).toBe(true);
  });

  it('sends a test email', async () => {
    const r = await t.call('POST', '/notifications/test-email', { token, body: { to: 'me@x.ph' } });
    expect(r.status).toBe(200);
    expect(smtp.messages.at(-1).to).toEqual(['me@x.ph']);
  });

  it('emails a working password-reset link using the public URL', async () => {
    const r = await t.call('POST', '/password/forgot', { body: { email: 'admin@x.ph' } });
    expect(r.data.emailConfigured).toBe(true);
    const msg = smtp.messages.at(-1);
    expect(msg.to).toEqual(['admin@x.ph']);
    const flat = msg.body.replace(/=\n/g, '').replace(/=3D/g, '=');
    const resetToken = flat.match(/https:\/\/hoa\.example\.com\/reset-password\?token=([A-Za-z0-9%_-]+)/)[1];
    const reset = await t.call('POST', '/password/reset', { body: { token: decodeURIComponent(resetToken), newPassword: 'Newpass123' } });
    expect(reset.status).toBe(200);
    expect((await t.call('POST', '/auth/login', { body: { email: 'admin@x.ph', password: 'Newpass123' } })).status).toBe(200);
  });

  it('emails QR passes with the image attached', async () => {
    token = (await t.call('POST', '/auth/login', { body: { email: 'admin@x.ph', password: 'Newpass123' } })).data.token;
    await t.call('POST', '/members', { token, body: { fullName: 'Juan Dela Cruz', email: 'juan@x.ph' } });
    await t.call('POST', '/members', { token, body: { fullName: 'No Email' } });
    const r = await t.call('POST', '/qr-delivery/all', { token });
    expect(r.data).toMatchObject({ eligible: 1, sent: 1 });
    const msg = smtp.messages.at(-1);
    expect(msg.to).toEqual(['juan@x.ph']);
    expect(msg.body).toMatch(/qr-pass\.png/);
  });
});
