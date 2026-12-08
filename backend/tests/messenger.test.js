import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { db } from '../database/db.js';
import { startTestServer } from './helpers.js';

let t;
const tokens = {};
const ids = {};

async function login(login, password) {
  const r = await t.call('POST', '/auth/login', { body: { login, password } });
  if (r.data.user?.mustChangePassword) {
    const c = await t.call('POST', '/auth/change-password', { token: r.data.token, body: { currentPassword: password, newPassword: 'Changed123' } });
    return { token: c.data.token, user: c.data.user };
  }
  return { token: r.data.token, user: r.data.user };
}

async function upload(path, token, { body, files = [], replyToId } = {}) {
  const form = new FormData();
  if (body !== undefined) form.append('body', body);
  if (replyToId) form.append('replyToId', replyToId);
  for (const f of files) form.append('files', new Blob([f.data], { type: f.type }), f.name);
  const res = await fetch(`http://127.0.0.1:${t.server.address().port}/api${path}`, {
    method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: form
  });
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

async function raw(path, token) {
  const res = await fetch(`http://127.0.0.1:${t.server.address().port}/api${path}`, { headers: { Authorization: `Bearer ${token}` } });
  return { status: res.status, headers: res.headers, buf: Buffer.from(await res.arrayBuffer()) };
}

beforeAll(async () => {
  t = await startTestServer();
  const setup = await t.call('POST', '/setup', { body: { fullName: 'Pres Ident', email: 'pres@example.com', password: 'Strong123pass' } });
  tokens.admin = setup.data.token;
  ids.admin = setup.data.user.id;

  for (const [key, role, name] of [['sec', 'secretary', 'Sec Retary'], ['tre', 'treasurer', 'Trea Surer']]) {
    const r = await t.call('POST', '/users', { token: tokens.admin, body: { email: `${key}@example.com`, password: 'Temp1234', role, fullName: name } });
    ids[key] = r.data.user.id;
    tokens[key] = (await login(`${key}@example.com`, 'Temp1234')).token;
  }
  for (const [key, name] of [['m1', 'Maria Member'], ['m2', 'Pedro Member']]) {
    const m = await t.call('POST', '/members', { token: tokens.admin, body: { fullName: name } });
    const u = await t.call('POST', '/users', { token: tokens.admin, body: { username: `${key}user`, password: 'Temp1234', role: 'member', memberId: m.data.member.id } });
    ids[key] = u.data.user.id;
    ids[`${key}Member`] = m.data.member.id;
    tokens[key] = (await login(`${key}user`, 'Temp1234')).token;
  }
});
afterAll(async () => { await t.close(); });

describe('messenger: everyone channel', () => {
  it('every account sees the association-wide chat', async () => {
    for (const k of ['admin', 'sec', 'tre', 'm1', 'm2']) {
      const r = await t.call('GET', '/messenger/conversations', { token: tokens[k] });
      expect(r.status).toBe(200);
      expect(r.data.conversations.find((c) => c.id === 'everyone')).toBeTruthy();
    }
  });

  it('anyone can post, unread counts and read receipts work', async () => {
    const sent = await upload('/messenger/conversations/everyone/messages', tokens.admin, { body: 'General assembly on Sunday 9 AM.' });
    expect(sent.status).toBe(201);
    const m1Unread = await t.call('GET', '/messenger/unread', { token: tokens.m1 });
    expect(m1Unread.data.unread).toBe(1);
    await t.call('POST', '/messenger/conversations/everyone/read', { token: tokens.m1 });
    expect((await t.call('GET', '/messenger/unread', { token: tokens.m1 })).data.unread).toBe(0);
    expect((await upload('/messenger/conversations/everyone/messages', tokens.m1, { body: 'Noted, thank you!' })).status).toBe(201);
  });

  it('only the president can switch to "officers only", which then blocks members', async () => {
    expect((await t.call('PATCH', '/messenger/conversations/everyone', { token: tokens.sec, body: { onlyAdminsPost: true } })).status).toBe(403);
    expect((await t.call('PATCH', '/messenger/conversations/everyone', { token: tokens.admin, body: { onlyAdminsPost: true } })).status).toBe(200);
    expect((await upload('/messenger/conversations/everyone/messages', tokens.m2, { body: 'hello?' })).status).toBe(403);
    expect((await upload('/messenger/conversations/everyone/messages', tokens.tre, { body: 'Dues are due on the 15th.' })).status).toBe(201);
    await t.call('PATCH', '/messenger/conversations/everyone', { token: tokens.admin, body: { onlyAdminsPost: false } });
  });

  it('officers pin; members cannot. Secretary moderates; treasurer cannot remove others', async () => {
    const msgs = (await t.call('GET', '/messenger/conversations/everyone/messages', { token: tokens.admin })).data.messages;
    const announcement = msgs.find((m) => m.body === 'General assembly on Sunday 9 AM.');
    const memberMsg = msgs.find((m) => m.body === 'Noted, thank you!');
    expect((await t.call('POST', `/messenger/messages/${announcement.id}/pin`, { token: tokens.m1 })).status).toBe(403);
    const pin = await t.call('POST', `/messenger/messages/${announcement.id}/pin`, { token: tokens.sec });
    expect(pin.data.message.pinned).toBe(true);
    const pinned = await t.call('GET', '/messenger/conversations/everyone/pinned', { token: tokens.m2 });
    expect(pinned.data.messages.map((m) => m.id)).toContain(announcement.id);

    expect((await t.call('POST', `/messenger/messages/${memberMsg.id}/remove`, { token: tokens.tre })).status).toBe(403);
    const removed = await t.call('POST', `/messenger/messages/${memberMsg.id}/remove`, { token: tokens.sec });
    expect(removed.data.message).toMatchObject({ removed: true, body: null });
  });
});

describe('messenger: direct chats, files and message actions', () => {
  let convId;
  let msgId;
  let fileId;

  it('a member can message an officer; the chat id is the same from both sides', async () => {
    const a = await t.call('POST', '/messenger/conversations', { token: tokens.m1, body: { type: 'direct', userId: ids.tre } });
    const b = await t.call('POST', '/messenger/conversations', { token: tokens.tre, body: { type: 'direct', userId: ids.m1 } });
    expect(a.data.conversation.id).toBe(b.data.conversation.id);
    expect(a.data.conversation.title).toBe('Trea Surer');
    convId = a.data.conversation.id;
  });

  it('members can message each other directly', async () => {
    const chat = await t.call('POST', '/messenger/conversations', { token: tokens.m1, body: { type: 'direct', userId: ids.m2 } });
    expect(chat.status).toBe(200);
    const id = chat.data.conversation.id;
    const sent = await upload(`/messenger/conversations/${id}/messages`, tokens.m1, { body: 'Hi Pedro, see you at the assembly!' });
    expect(sent.status).toBe(201);
    const reply = await upload(`/messenger/conversations/${id}/messages`, tokens.m2, { body: 'See you, Maria!' });
    expect(reply.status).toBe(201);
    const seen = (await t.call('GET', `/messenger/conversations/${id}/messages`, { token: tokens.m1 })).data.messages.map((m) => m.body);
    expect(seen).toEqual(expect.arrayContaining(['Hi Pedro, see you at the assembly!', 'See you, Maria!']));
  });

  it('sends text with photos and documents, and serves them back', async () => {
    const png = Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex');
    const pdf = Buffer.from('%PDF-1.4 receipt');
    const big = Buffer.alloc(600 * 1024, 7); // spans several chunks
    const r = await upload(`/messenger/conversations/${convId}/messages`, tokens.m1, {
      body: 'Here is my payment receipt.',
      files: [
        { name: 'receipt.png', type: 'image/png', data: png },
        { name: 'receipt.pdf', type: 'application/pdf', data: pdf },
        { name: 'records.zip', type: 'application/zip', data: big }
      ]
    });
    expect(r.status).toBe(201);
    expect(r.data.message.files).toHaveLength(3);
    msgId = r.data.message.id;
    fileId = r.data.message.files[2].id;

    const got = await raw(`/messenger/files/${fileId}`, tokens.tre);
    expect(got.status).toBe(200);
    expect(got.buf.equals(big)).toBe(true);
    expect(got.headers.get('content-disposition')).toMatch(/^attachment/);
    expect(got.headers.get('content-security-policy')).toContain('sandbox');
    const img = await raw(`/messenger/files/${r.data.message.files[0].id}`, tokens.tre);
    expect(img.headers.get('content-type')).toBe('image/png');
    expect(img.headers.get('content-disposition')).toMatch(/^inline/);

    // Someone outside the chat cannot download it.
    expect((await raw(`/messenger/files/${fileId}`, tokens.m2)).status).toBe(404);
    expect((await raw(`/messenger/files/${fileId}`, tokens.admin)).status).toBe(404); // the president can't read private chats
    expect((await t.call('GET', `/messenger/conversations/${convId}/messages`, { token: tokens.admin })).status).toBe(404);

    const shared = await t.call('GET', `/messenger/conversations/${convId}/files`, { token: tokens.tre });
    expect(shared.data.files).toHaveLength(3);
  });

  it('blocks programs, scripts and web pages', async () => {
    for (const name of ['virus.exe', 'run.bat', 'page.html', 'icon.svg', 'script.js']) {
      const r = await upload(`/messenger/conversations/${convId}/messages`, tokens.m1, { files: [{ name, type: 'application/octet-stream', data: Buffer.from('x') }] });
      expect(r.status).toBe(400);
    }
  });

  it('reply, react, edit, search', async () => {
    const reply = await upload(`/messenger/conversations/${convId}/messages`, tokens.tre, { body: 'Received, thanks Maria!', replyToId: msgId });
    expect(reply.data.message.replyTo.id).toBe(msgId);
    const reacted = await t.call('POST', `/messenger/messages/${msgId}/react`, { token: tokens.tre, body: { emoji: '👍' } });
    expect(reacted.data.message.reactions[0]).toMatchObject({ emoji: '👍', count: 1 });
    expect((await t.call('POST', `/messenger/messages/${msgId}/react`, { token: tokens.tre, body: { emoji: '<script>' } })).status).toBe(400);

    expect((await t.call('PATCH', `/messenger/messages/${msgId}`, { token: tokens.tre, body: { body: 'hacked' } })).status).toBe(403);
    const edited = await t.call('PATCH', `/messenger/messages/${msgId}`, { token: tokens.m1, body: { body: 'Here is my payment receipt for June.' } });
    expect(edited.data.message.editedAt).toBeTruthy();
    const found = await t.call('GET', `/messenger/conversations/${convId}/search?q=june`, { token: tokens.tre });
    expect(found.data.messages.map((m) => m.id)).toContain(msgId);
  });

  it('pin and unpin in a direct chat', async () => {
    expect((await t.call('POST', `/messenger/messages/${msgId}/pin`, { token: tokens.m1 })).data.message.pinned).toBe(true);
    expect((await t.call('POST', `/messenger/messages/${msgId}/unpin`, { token: tokens.tre })).data.message.pinned).toBe(false);
  });

  it('delete for me hides only my copy', async () => {
    const r = await upload(`/messenger/conversations/${convId}/messages`, tokens.tre, { body: 'temporary note' });
    await t.call('POST', `/messenger/messages/${r.data.message.id}/hide`, { token: tokens.m1 });
    const mine = (await t.call('GET', `/messenger/conversations/${convId}/messages`, { token: tokens.m1 })).data.messages;
    const theirs = (await t.call('GET', `/messenger/conversations/${convId}/messages`, { token: tokens.tre })).data.messages;
    expect(mine.find((m) => m.id === r.data.message.id)).toBeUndefined();
    expect(theirs.find((m) => m.id === r.data.message.id)).toBeTruthy();
  });

  it('only the sender can unsend; files are erased for everyone', async () => {
    expect((await t.call('POST', `/messenger/messages/${msgId}/unsend`, { token: tokens.tre })).status).toBe(403);
    expect((await t.call('POST', `/messenger/messages/${msgId}/remove`, { token: tokens.tre })).status).toBe(403); // no moderators in DMs
    const r = await t.call('POST', `/messenger/messages/${msgId}/unsend`, { token: tokens.m1 });
    expect(r.data.message).toMatchObject({ unsent: true, body: null, files: [] });
    expect(db.prepare('SELECT COUNT(*) c FROM message_file_chunks WHERE file_id = ?').get(fileId).c).toBe(0);
    expect((await raw(`/messenger/files/${fileId}`, tokens.tre)).status).toBe(404);
  });

  it('forwarding copies a message into another chat', async () => {
    const msg = await upload(`/messenger/conversations/${convId}/messages`, tokens.tre, { body: 'Office hours: 8–5.' });
    const dm = await t.call('POST', '/messenger/conversations', { token: tokens.tre, body: { type: 'direct', userId: ids.m2 } });
    const fwd = await t.call('POST', `/messenger/messages/${msg.data.message.id}/forward`, { token: tokens.tre, body: { conversationIds: [dm.data.conversation.id] } });
    expect(fwd.status).toBe(200);
    const m2msgs = (await t.call('GET', `/messenger/conversations/${dm.data.conversation.id}/messages`, { token: tokens.m2 })).data.messages;
    expect(m2msgs.at(-1)).toMatchObject({ body: 'Office hours: 8–5.', forwarded: true });
  });

  it('delete chat clears it for me only', async () => {
    await t.call('POST', `/messenger/conversations/${convId}/clear`, { token: tokens.m1 });
    expect((await t.call('GET', '/messenger/conversations', { token: tokens.m1 })).data.conversations.find((c) => c.id === convId)).toBeUndefined();
    expect((await t.call('GET', `/messenger/conversations/${convId}/messages`, { token: tokens.tre })).data.messages.length).toBeGreaterThan(0);
    // A new message brings the chat back, without the old history.
    await upload(`/messenger/conversations/${convId}/messages`, tokens.tre, { body: 'Are you there?' });
    const back = (await t.call('GET', `/messenger/conversations/${convId}/messages`, { token: tokens.m1 })).data.messages;
    expect(back.map((m) => m.body)).toEqual(['Are you there?']);
  });
});

describe('messenger: groups', () => {
  let groupId;

  it('creates a group, admins manage it, members cannot', async () => {
    const g = await t.call('POST', '/messenger/conversations', { token: tokens.sec, body: { type: 'group', name: 'Phase 2 Officers', userIds: [ids.tre, ids.m1] } });
    expect(g.status).toBe(200);
    groupId = g.data.conversation.id;
    expect(g.data.conversation.participants).toHaveLength(3);
    expect((await t.call('POST', `/messenger/conversations/${groupId}/members`, { token: tokens.m1, body: { userIds: [ids.m2] } })).status).toBe(403);
    expect((await t.call('POST', `/messenger/conversations/${groupId}/members`, { token: tokens.sec, body: { userIds: [ids.m2] } })).data.conversation.participants).toHaveLength(4);
    expect((await t.call('PATCH', `/messenger/conversations/${groupId}`, { token: tokens.m1, body: { name: 'Mine' } })).status).toBe(403);
    expect((await t.call('PATCH', `/messenger/conversations/${groupId}`, { token: tokens.sec, body: { name: 'Phase 2 Team' } })).data.conversation.title).toBe('Phase 2 Team');
  });

  it('group admins moderate; people outside see nothing', async () => {
    const r = await upload(`/messenger/conversations/${groupId}/messages`, tokens.m2, { body: 'spam spam' });
    expect((await t.call('POST', `/messenger/messages/${r.data.message.id}/remove`, { token: tokens.m1 })).status).toBe(403);
    expect((await t.call('POST', `/messenger/messages/${r.data.message.id}/remove`, { token: tokens.sec })).data.message.removed).toBe(true);
    expect((await t.call('GET', `/messenger/conversations/${groupId}`, { token: tokens.admin })).status).toBe(404);
  });

  it('leave, remove and delete group', async () => {
    expect((await t.call('DELETE', `/messenger/conversations/${groupId}/members/${ids.m1}`, { token: tokens.m1 })).data.left).toBe(true);
    expect((await t.call('GET', `/messenger/conversations/${groupId}`, { token: tokens.m1 })).status).toBe(404);
    expect((await t.call('DELETE', `/messenger/conversations/${groupId}/members/${ids.sec}`, { token: tokens.m2 })).status).toBe(403);
    expect((await t.call('DELETE', `/messenger/conversations/${groupId}`, { token: tokens.tre })).status).toBe(403);
    expect((await t.call('DELETE', `/messenger/conversations/${groupId}`, { token: tokens.sec })).status).toBe(200);
    expect((await t.call('GET', `/messenger/conversations/${groupId}`, { token: tokens.tre })).status).toBe(404);
  });

  it('the poll endpoint reports changes', async () => {
    const a = await t.call('GET', '/messenger/poll', { token: tokens.m2 });
    const same = await t.call('GET', `/messenger/poll?since=${a.data.seq}`, { token: tokens.m2 });
    expect(same.data.changed).toBe(false);
    await upload('/messenger/conversations/everyone/messages', tokens.admin, { body: 'ping' });
    const after = await t.call('GET', `/messenger/poll?since=${a.data.seq}`, { token: tokens.m2 });
    expect(after.data.changed).toBe(true);
  });
});

describe('QR pass delivery through the messenger (replaces SMS)', () => {
  it('sends the QR image to the member as a chat message', async () => {
    const r = await t.call('POST', `/qr-delivery/member/${ids.m1Member}`, { token: tokens.admin, body: { channel: 'messenger' } });
    expect(r.status).toBe(200);
    const convs = (await t.call('GET', '/messenger/conversations', { token: tokens.m1 })).data.conversations;
    const dm = convs.find((c) => c.type === 'direct' && c.otherUser?.id === ids.admin);
    const msgs = (await t.call('GET', `/messenger/conversations/${dm.id}/messages`, { token: tokens.m1 })).data.messages;
    expect(msgs.at(-1).files[0].mime).toBe('image/png');
    expect((await t.call('POST', `/qr-delivery/member/${ids.m1Member}`, { token: tokens.admin, body: { channel: 'sms' } })).status).toBe(400);
  });

  it('SMS endpoints are gone', async () => {
    expect((await t.call('POST', '/notifications/sms', { token: tokens.admin, body: { memberIds: 'all', message: 'x' } })).status).toBe(404);
    expect((await t.call('GET', '/notifications/status', { token: tokens.admin })).data).toEqual({ email: false, messenger: true });
  });
});
