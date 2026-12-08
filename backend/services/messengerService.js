import { randomUUID as uuid } from 'crypto';
import path from 'path';
import { db } from '../database/db.js';
import { OFFICER_ROLES } from './portal.js';

// ─────────────────────────────────────────────────────────────────────────────
// In-app messenger. Replaces SMS: officers (desktop app) and members (website)
// chat with each other; conversations replicate through Turso.
//
// Who may do what
//   • Everyone channel  – every active account reads it. Anyone may post unless
//                          the president turns on "only officers can post".
//                          Officers pin; president + secretary moderate.
//   • Direct chat       – the two people only. Either may pin.
//   • Group chat        – its members. Owner/admins rename, add/remove people,
//                          moderate, and may limit posting to admins.
//   • Unsend            – only the sender, for everyone.
//   • Remove            – a moderator removes someone else's message for everyone.
//   • Delete for me     – anyone, for their own view only.
//   • The president cannot read other people's private chats.
// ─────────────────────────────────────────────────────────────────────────────

export const MAX_FILE_BYTES = 10 * 1024 * 1024;
export const MAX_FILES_PER_MESSAGE = 10;
export const MAX_BODY_LENGTH = 4000;
const CHUNK_BYTES = 256 * 1024;
export const REACTIONS = ['👍', '❤️', '😂', '😮', '😢', '🙏', '🎉', '👏'];

// Programs and scripts are refused: a chat is not a way to pass malware around.
const BLOCKED_EXTENSIONS = new Set([
  'exe', 'msi', 'bat', 'cmd', 'com', 'scr', 'pif', 'cpl', 'vbs', 'vbe', 'js', 'jse', 'mjs', 'wsf', 'wsh',
  'ps1', 'psm1', 'hta', 'jar', 'lnk', 'reg', 'dll', 'sys', 'msc', 'gadget', 'application', 'appref-ms',
  'sh', 'apk', 'app', 'deb', 'rpm', 'dmg', 'iso', 'html', 'htm', 'xhtml', 'svg', 'php', 'asp', 'aspx'
]);

// Shown in the browser (images, audio, video, PDF); everything else downloads.
const INLINE_TYPES = /^(image\/(png|jpe?g|gif|webp|bmp)|audio\/(mpeg|mp3|ogg|wav|webm|aac|mp4|x-m4a)|video\/(mp4|webm|ogg|quicktime)|application\/pdf)$/;

const now = () => new Date().toISOString();
const isOfficer = (user) => OFFICER_ROLES.includes(user.role);

export class MessengerError extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
}
const fail = (message, status) => { throw new MessengerError(message, status); };

// ── change counter (drives polling in open chat windows) ─────────────────────
export function currentSeq() {
  return db.prepare("SELECT value FROM _messenger_state WHERE key = 'seq'").get()?.value ?? 0;
}

// ── people ───────────────────────────────────────────────────────────────────
const USER_SELECT = `
  SELECT u.id, u.role, u.is_active, u.created_at,
         COALESCE(NULLIF(u.full_name, ''), m.full_name, u.username, u.email) AS name
  FROM users u LEFT JOIN members m ON m.id = u.member_id`;

function person(userId) {
  if (!userId) return null;
  const u = db.prepare(`${USER_SELECT} WHERE u.id = ?`).get(userId);
  return u ? { id: u.id, name: u.name || 'Unknown', role: u.role } : { id: userId, name: 'Former user', role: null };
}

export function listContacts(me) {
  return db.prepare(`${USER_SELECT} WHERE u.is_active = 1 AND u.id != ?
    ORDER BY CASE u.role WHEN 'admin' THEN 0 WHEN 'secretary' THEN 1 WHEN 'treasurer' THEN 2 ELSE 3 END, name COLLATE NOCASE`)
    .all(me.id)
    .map((u) => ({ id: u.id, name: u.name || 'Unknown', role: u.role }));
}

function activeUser(userId) {
  return db.prepare('SELECT id, role, is_active, created_at FROM users WHERE id = ?').get(userId);
}

// ── conversations ────────────────────────────────────────────────────────────
const memberId = (conversationId, userId) => `${conversationId}:${userId}`;

function membership(conversationId, userId) {
  return db.prepare('SELECT * FROM conversation_members WHERE id = ?').get(memberId(conversationId, userId));
}

function upsertMembership(conversationId, userId, fields = {}) {
  const id = memberId(conversationId, userId);
  const existing = db.prepare('SELECT * FROM conversation_members WHERE id = ?').get(id);
  const t = now();
  if (!existing) {
    db.prepare(`INSERT INTO conversation_members (id, conversation_id, user_id, role, last_read_at, cleared_at, hidden, left_at, joined_at, updated_at)
      VALUES (@id, @conversationId, @userId, @role, @lastReadAt, @clearedAt, @hidden, NULL, @t, @t)`).run({
      id, conversationId, userId, t,
      role: fields.role || 'member',
      lastReadAt: fields.last_read_at ?? null,
      clearedAt: fields.cleared_at ?? null,
      hidden: fields.hidden ?? 0
    });
  } else {
    const sets = Object.keys(fields).map((k) => `${k} = @${k}`);
    if (sets.length) db.prepare(`UPDATE conversation_members SET ${sets.join(', ')}, updated_at = @t WHERE id = @id`).run({ ...fields, id, t });
  }
  return db.prepare('SELECT * FROM conversation_members WHERE id = ?').get(id);
}

function getConversation(id) {
  return db.prepare('SELECT * FROM conversations WHERE id = ?').get(id);
}

// Loads a conversation the user may open, with their membership row.
function access(conversationId, me) {
  const conv = getConversation(conversationId);
  if (!conv || conv.deleted_at) fail('Conversation not found.', 404);
  let mine = membership(conv.id, me.id);
  if (conv.type === 'everyone') {
    // Implicit membership; history before the account existed counts as read.
    if (!mine) mine = { role: 'member', last_read_at: activeUser(me.id)?.created_at || null, cleared_at: null, hidden: 0, virtual: true };
  } else if (!mine || mine.left_at) {
    fail('Conversation not found.', 404);
  }
  return { conv, mine };
}

function participants(conv) {
  if (conv.type === 'everyone') {
    return db.prepare(`${USER_SELECT} WHERE u.is_active = 1 ORDER BY name COLLATE NOCASE`).all()
      .map((u) => ({ id: u.id, name: u.name || 'Unknown', role: u.role, chatRole: u.role === 'admin' ? 'owner' : 'member', lastReadAt: null }));
  }
  return db.prepare(`SELECT cm.user_id, cm.role AS chat_role, cm.last_read_at FROM conversation_members cm
    WHERE cm.conversation_id = ? AND cm.left_at IS NULL ORDER BY cm.joined_at`).all(conv.id)
    .map((r) => {
      const p = person(r.user_id);
      return { ...p, chatRole: r.chat_role, lastReadAt: r.last_read_at };
    });
}

const isGroupAdmin = (mine) => mine && (mine.role === 'owner' || mine.role === 'admin');

function canPost(conv, mine, me) {
  if (!conv.only_admins_post) return true;
  if (conv.type === 'everyone') return isOfficer(me);
  if (conv.type === 'group') return isGroupAdmin(mine);
  return true;
}
function canModerate(conv, mine, me) {
  if (conv.type === 'everyone') return me.role === 'admin' || me.role === 'secretary';
  if (conv.type === 'group') return isGroupAdmin(mine) || me.role === 'admin';
  return false;
}
function canPin(conv, mine, me) {
  if (conv.type === 'everyone') return isOfficer(me);
  return true;
}
function canManage(conv, mine, me) {
  if (conv.type === 'everyone') return me.role === 'admin';
  if (conv.type === 'group') return isGroupAdmin(mine);
  return false;
}

function conversationTitle(conv, me, people) {
  if (conv.type === 'direct') {
    const other = people.find((p) => p.id !== me.id);
    return other?.name || 'Direct chat';
  }
  return conv.name || (conv.type === 'everyone' ? 'IVVHOA Everyone' : 'Group chat');
}

// Messages this user can see in this conversation.
function visibleWhere(alias = 'm') {
  return `${alias}.conversation_id = @conversationId
    AND (@clearedAt IS NULL OR ${alias}.created_at > @clearedAt)
    AND NOT EXISTS (SELECT 1 FROM message_hides h WHERE h.message_id = ${alias}.id AND h.user_id = @userId)`;
}

function unreadCount(conv, mine, me) {
  return db.prepare(`SELECT COUNT(*) AS c FROM messages m WHERE ${visibleWhere()}
      AND m.kind = 'text' AND m.sender_id IS NOT @userId AND m.unsent_at IS NULL AND m.removed_by IS NULL
      AND (@lastRead IS NULL OR m.created_at > @lastRead)`)
    .get({ conversationId: conv.id, clearedAt: mine.cleared_at || null, userId: me.id, lastRead: mine.last_read_at || null }).c;
}

function preview(msg) {
  if (!msg) return null;
  if (msg.unsent_at) return 'Message unsent';
  if (msg.removed_by) return 'Message removed';
  if (msg.body) return msg.body.length > 80 ? `${msg.body.slice(0, 80)}…` : msg.body;
  const files = db.prepare('SELECT mime FROM message_files WHERE message_id = ?').all(msg.id);
  if (!files.length) return '';
  if (files.every((f) => f.mime.startsWith('image/'))) return files.length > 1 ? `📷 ${files.length} photos` : '📷 Photo';
  return files.length > 1 ? `📎 ${files.length} files` : '📎 File';
}

function summarize(conv, mine, me) {
  const people = participants(conv);
  const last = db.prepare(`SELECT * FROM messages m WHERE ${visibleWhere()} ORDER BY m.created_at DESC LIMIT 1`)
    .get({ conversationId: conv.id, clearedAt: mine.cleared_at || null, userId: me.id });
  const lastSender = last?.sender_id ? person(last.sender_id) : null;
  const other = conv.type === 'direct' ? people.find((p) => p.id !== me.id) : null;
  return {
    id: conv.id,
    type: conv.type,
    title: conversationTitle(conv, me, people),
    otherUser: other || null,
    memberCount: people.length,
    myRole: mine.role,
    onlyAdminsPost: !!conv.only_admins_post,
    muted: !!mine.muted,
    canPost: canPost(conv, mine, me),
    canPin: canPin(conv, mine, me),
    canModerate: canModerate(conv, mine, me),
    canManage: canManage(conv, mine, me),
    unread: unreadCount(conv, mine, me),
    lastMessage: last ? {
      id: last.id,
      preview: preview(last),
      kind: last.kind,
      senderId: last.sender_id,
      senderName: lastSender?.name || null,
      createdAt: last.created_at
    } : null,
    activityAt: last?.created_at || conv.created_at,
    createdAt: conv.created_at
  };
}

export function listConversations(me) {
  const rows = db.prepare(`SELECT c.* FROM conversations c
    LEFT JOIN conversation_members cm ON cm.conversation_id = c.id AND cm.user_id = @userId
    WHERE c.deleted_at IS NULL
      AND (c.type = 'everyone' OR (cm.id IS NOT NULL AND cm.left_at IS NULL AND cm.hidden = 0))`).all({ userId: me.id });
  return rows
    .map((conv) => summarize(conv, access(conv.id, me).mine, me))
    .sort((a, b) => (a.type === 'everyone') - (b.type === 'everyone') || String(b.activityAt).localeCompare(String(a.activityAt)))
    // Direct chats appear once a message exists (or the user opened them).
    .filter((c) => c.type !== 'direct' || c.lastMessage);
}

export function totalUnread(me) {
  return listConversations(me).reduce((sum, c) => sum + (c.muted ? 0 : c.unread), 0);
}

export function conversationDetails(conversationId, me) {
  const { conv, mine } = access(conversationId, me);
  return { ...summarize(conv, mine, me), participants: participants(conv) };
}

function systemMessage(conversationId, body, actorId) {
  const t = now();
  db.prepare(`INSERT INTO messages (id, conversation_id, sender_id, kind, body, created_at, updated_at)
    VALUES (?, ?, ?, 'system', ?, ?, ?)`).run(uuid(), conversationId, actorId, body, t, t);
  db.prepare('UPDATE conversations SET last_message_at = ?, updated_at = ? WHERE id = ?').run(t, t, conversationId);
}

export function openDirect(me, otherUserId) {
  const other = activeUser(otherUserId);
  if (!other || !other.is_active) fail('That person is not available.', 404);
  if (other.id === me.id) fail('You cannot start a chat with yourself.');
  const id = `dm:${[me.id, other.id].sort().join(':')}`;
  db.transaction(() => {
    const t = now();
    db.prepare(`INSERT OR IGNORE INTO conversations (id, type, created_by, created_at, updated_at) VALUES (?, 'direct', ?, ?, ?)`)
      .run(id, me.id, t, t);
    const conv = getConversation(id);
    if (conv.deleted_at) db.prepare('UPDATE conversations SET deleted_at = NULL, updated_at = ? WHERE id = ?').run(t, id);
    for (const uid of [me.id, other.id]) {
      const m = membership(id, uid);
      if (!m) upsertMembership(id, uid, { role: 'member' });
      else if (m.left_at) upsertMembership(id, uid, { left_at: null });
    }
    upsertMembership(id, me.id, { hidden: 0 });
  })();
  return conversationDetails(id, me);
}

export function createGroup(me, { name, userIds }) {
  const title = String(name || '').trim();
  if (!title) fail('Give the group a name.');
  if (title.length > 80) fail('Group name is too long (max 80 characters).');
  const ids = [...new Set((Array.isArray(userIds) ? userIds : []).map(String))].filter((id) => id !== me.id);
  if (!ids.length) fail('Add at least one person to the group.');
  if (ids.length > 500) fail('A group can have at most 500 people.');
  const valid = ids.filter((id) => activeUser(id)?.is_active);
  if (valid.length !== ids.length) fail('Some selected people are not available.');

  const id = uuid();
  db.transaction(() => {
    const t = now();
    db.prepare(`INSERT INTO conversations (id, type, name, created_by, created_at, updated_at) VALUES (?, 'group', ?, ?, ?, ?)`)
      .run(id, title, me.id, t, t);
    upsertMembership(id, me.id, { role: 'owner', last_read_at: t });
    for (const uid of valid) upsertMembership(id, uid, { role: 'member' });
    systemMessage(id, `${person(me.id).name} created the group "${title}".`, me.id);
  })();
  return conversationDetails(id, me);
}

export function updateConversation(conversationId, me, { name, onlyAdminsPost, muted }) {
  const { conv, mine } = access(conversationId, me);
  db.transaction(() => {
    if (muted !== undefined) {
      upsertMembership(conv.id, me.id, { muted: muted ? 1 : 0 });
    }
    if (name !== undefined || onlyAdminsPost !== undefined) {
      if (!canManage(conv, mine, me)) fail('Only the group admins can change this.', 403);
      const t = now();
      if (name !== undefined) {
        const title = String(name || '').trim();
        if (!title || title.length > 80) fail('Group name must be 1–80 characters.');
        if (title !== conv.name) {
          db.prepare('UPDATE conversations SET name = ?, updated_at = ? WHERE id = ?').run(title, t, conv.id);
          systemMessage(conv.id, `${person(me.id).name} renamed the chat to "${title}".`, me.id);
        }
      }
      if (onlyAdminsPost !== undefined && !!onlyAdminsPost !== !!conv.only_admins_post) {
        db.prepare('UPDATE conversations SET only_admins_post = ?, updated_at = ? WHERE id = ?').run(onlyAdminsPost ? 1 : 0, t, conv.id);
        const who = conv.type === 'everyone' ? 'officers' : 'admins';
        systemMessage(conv.id, onlyAdminsPost
          ? `${person(me.id).name} set the chat so only ${who} can send messages.`
          : `${person(me.id).name} allowed everyone to send messages.`, me.id);
      }
    }
  })();
  return conversationDetails(conv.id, me);
}

export function addMembers(conversationId, me, userIds) {
  const { conv, mine } = access(conversationId, me);
  if (conv.type !== 'group') fail('People can only be added to group chats.');
  if (!canManage(conv, mine, me)) fail('Only the group admins can add people.', 403);
  const ids = [...new Set((Array.isArray(userIds) ? userIds : []).map(String))];
  const added = [];
  db.transaction(() => {
    for (const uid of ids) {
      const u = activeUser(uid);
      if (!u?.is_active) continue;
      const m = membership(conv.id, uid);
      if (m && !m.left_at) continue;
      upsertMembership(conv.id, uid, { role: 'member', left_at: null, hidden: 0, cleared_at: now() });
      added.push(person(uid).name);
    }
    if (added.length) systemMessage(conv.id, `${person(me.id).name} added ${added.join(', ')}.`, me.id);
  })();
  return conversationDetails(conv.id, me);
}

// Removes someone from a group (admins), or leaves it (anyone, for themselves).
export function removeMember(conversationId, me, userId) {
  const { conv, mine } = access(conversationId, me);
  if (conv.type !== 'group') fail('Only group chats have members to remove.');
  const target = membership(conv.id, userId);
  if (!target || target.left_at) fail('That person is not in this group.', 404);
  const leaving = userId === me.id;
  if (!leaving) {
    if (!canManage(conv, mine, me)) fail('Only the group admins can remove people.', 403);
    if (target.role === 'owner' && me.role !== 'admin') fail('The group owner cannot be removed.', 403);
  }
  db.transaction(() => {
    upsertMembership(conv.id, userId, { left_at: now(), role: 'member' });
    systemMessage(conv.id, leaving
      ? `${person(me.id).name} left the group.`
      : `${person(me.id).name} removed ${person(userId).name}.`, me.id);
    // A group never ends up without an owner.
    if (target.role === 'owner') {
      const next = db.prepare(`SELECT * FROM conversation_members WHERE conversation_id = ? AND left_at IS NULL
        ORDER BY CASE role WHEN 'admin' THEN 0 ELSE 1 END, joined_at LIMIT 1`).get(conv.id);
      if (next) upsertMembership(conv.id, next.user_id, { role: 'owner' });
    }
  })();
  return leaving ? { left: true } : conversationDetails(conv.id, me);
}

export function setMemberRole(conversationId, me, userId, role) {
  const { conv, mine } = access(conversationId, me);
  if (conv.type !== 'group') fail('Only group chats have admins.');
  if (!(mine.role === 'owner' || me.role === 'admin')) fail('Only the group owner can change admins.', 403);
  if (!['admin', 'member'].includes(role)) fail('Role must be admin or member.');
  const target = membership(conv.id, userId);
  if (!target || target.left_at) fail('That person is not in this group.', 404);
  if (target.role === 'owner') fail('The owner stays the owner.');
  upsertMembership(conv.id, userId, { role });
  return conversationDetails(conv.id, me);
}

export function markRead(conversationId, me) {
  const { conv } = access(conversationId, me);
  upsertMembership(conv.id, me.id, { last_read_at: now() });
  return { ok: true };
}

// "Delete chat" for me: older messages disappear from my view only.
export function clearForMe(conversationId, me) {
  const { conv } = access(conversationId, me);
  const t = now();
  upsertMembership(conv.id, me.id, { cleared_at: t, last_read_at: t, hidden: conv.type === 'everyone' ? 0 : 1 });
  return { ok: true };
}

// Deletes a group for everybody (owner or president).
export function deleteGroup(conversationId, me) {
  const { conv, mine } = access(conversationId, me);
  if (conv.type !== 'group') fail('Only group chats can be deleted for everyone. Use "Delete chat" to clear it for yourself.');
  if (!(mine.role === 'owner' || me.role === 'admin')) fail('Only the group owner or the president can delete this group.', 403);
  db.prepare('UPDATE conversations SET deleted_at = ?, updated_at = ? WHERE id = ?').run(now(), now(), conv.id);
  return { ok: true };
}

// ── messages ─────────────────────────────────────────────────────────────────
function filesFor(messageIds) {
  if (!messageIds.length) return new Map();
  const rows = db.prepare(`SELECT id, message_id, filename, mime, size FROM message_files
    WHERE message_id IN (${messageIds.map(() => '?').join(',')}) ORDER BY created_at`).all(...messageIds);
  const map = new Map();
  for (const r of rows) {
    if (!map.has(r.message_id)) map.set(r.message_id, []);
    map.get(r.message_id).push({ id: r.id, filename: r.filename, mime: r.mime, size: r.size });
  }
  return map;
}

function reactionsFor(messageIds, me) {
  if (!messageIds.length) return new Map();
  const rows = db.prepare(`SELECT message_id, user_id, emoji FROM message_reactions
    WHERE message_id IN (${messageIds.map(() => '?').join(',')}) ORDER BY created_at`).all(...messageIds);
  const map = new Map();
  for (const r of rows) {
    if (!map.has(r.message_id)) map.set(r.message_id, new Map());
    const byEmoji = map.get(r.message_id);
    if (!byEmoji.has(r.emoji)) byEmoji.set(r.emoji, { emoji: r.emoji, count: 0, mine: false, users: [] });
    const e = byEmoji.get(r.emoji);
    e.count += 1;
    e.users.push(person(r.user_id).name);
    if (r.user_id === me.id) e.mine = true;
  }
  return new Map([...map].map(([k, v]) => [k, [...v.values()]]));
}

function shape(rows, me) {
  const ids = rows.map((r) => r.id);
  const files = filesFor(ids);
  const reactions = reactionsFor(ids, me);
  const people = new Map();
  const who = (id) => {
    if (!id) return null;
    if (!people.has(id)) people.set(id, person(id));
    return people.get(id);
  };
  return rows.map((m) => {
    const hiddenContent = !!(m.unsent_at || m.removed_by);
    let replyTo = null;
    if (m.reply_to_id) {
      const r = db.prepare('SELECT * FROM messages WHERE id = ?').get(m.reply_to_id);
      replyTo = r ? { id: r.id, senderName: who(r.sender_id)?.name || null, preview: preview(r) } : { id: m.reply_to_id, senderName: null, preview: 'Original message is no longer available' };
    }
    return {
      id: m.id,
      conversationId: m.conversation_id,
      kind: m.kind,
      sender: who(m.sender_id),
      mine: m.sender_id === me.id,
      body: hiddenContent ? null : m.body,
      files: hiddenContent ? [] : (files.get(m.id) || []),
      reactions: hiddenContent ? [] : (reactions.get(m.id) || []),
      replyTo: hiddenContent ? null : replyTo,
      forwarded: !!m.forwarded,
      editedAt: m.edited_at,
      unsent: !!m.unsent_at,
      removed: !!m.removed_by,
      removedBy: m.removed_by ? who(m.removed_by)?.name : null,
      pinned: !!m.pinned_at && !hiddenContent,
      pinnedAt: m.pinned_at,
      pinnedBy: m.pinned_by ? who(m.pinned_by)?.name : null,
      createdAt: m.created_at
    };
  });
}

export function listMessages(conversationId, me, { before, limit = 50 } = {}) {
  const { conv, mine } = access(conversationId, me);
  const n = Math.min(Math.max(Number(limit) || 50, 1), 200);
  const rows = db.prepare(`SELECT * FROM messages m WHERE ${visibleWhere()}
      AND (@before IS NULL OR m.created_at < @before)
      ORDER BY m.created_at DESC LIMIT @n`)
    .all({ conversationId: conv.id, clearedAt: mine.cleared_at || null, userId: me.id, before: before || null, n })
    .reverse();
  return { messages: shape(rows, me), hasMore: rows.length === n };
}

export function pinnedMessages(conversationId, me) {
  const { conv, mine } = access(conversationId, me);
  const rows = db.prepare(`SELECT * FROM messages m WHERE ${visibleWhere()}
      AND m.pinned_at IS NOT NULL AND m.unsent_at IS NULL AND m.removed_by IS NULL ORDER BY m.pinned_at DESC`)
    .all({ conversationId: conv.id, clearedAt: mine.cleared_at || null, userId: me.id });
  return shape(rows, me);
}

export function searchMessages(conversationId, me, q) {
  const { conv, mine } = access(conversationId, me);
  const term = String(q || '').trim();
  if (term.length < 2) return [];
  const rows = db.prepare(`SELECT * FROM messages m WHERE ${visibleWhere()}
      AND m.kind = 'text' AND m.unsent_at IS NULL AND m.removed_by IS NULL
      AND m.body LIKE @like ESCAPE '\\' ORDER BY m.created_at DESC LIMIT 50`)
    .all({ conversationId: conv.id, clearedAt: mine.cleared_at || null, userId: me.id, like: `%${term.replace(/[\\%_]/g, '\\$&')}%` });
  return shape(rows, me);
}

export function sharedFiles(conversationId, me) {
  const { conv, mine } = access(conversationId, me);
  return db.prepare(`SELECT f.id, f.filename, f.mime, f.size, f.created_at, f.message_id, f.uploader_id FROM message_files f
      JOIN messages m ON m.id = f.message_id
      WHERE ${visibleWhere()} AND m.unsent_at IS NULL AND m.removed_by IS NULL ORDER BY f.created_at DESC LIMIT 300`)
    .all({ conversationId: conv.id, clearedAt: mine.cleared_at || null, userId: me.id })
    .map((f) => ({ id: f.id, filename: f.filename, mime: f.mime, size: f.size, createdAt: f.created_at, messageId: f.message_id, uploader: person(f.uploader_id)?.name }));
}

export function safeFilename(name) {
  const base = path.basename(String(name || 'file')).replace(/[\u0000-\u001f<>:"/\\|?*]+/g, '_').trim();
  return (base || 'file').slice(0, 150);
}

export function checkUpload(file) {
  const filename = safeFilename(file.originalname);
  const ext = filename.includes('.') ? filename.split('.').pop().toLowerCase() : '';
  if (BLOCKED_EXTENSIONS.has(ext)) fail(`"${filename}" cannot be sent: programs, scripts and web pages are blocked for safety.`);
  if (file.size > MAX_FILE_BYTES) fail(`"${filename}" is larger than ${MAX_FILE_BYTES / 1024 / 1024} MB.`);
  if (!file.size) fail(`"${filename}" is empty.`);
  let mime = String(file.mimetype || 'application/octet-stream').toLowerCase();
  if (/html|svg|javascript|xml/.test(mime)) mime = 'application/octet-stream';
  return { filename, mime };
}

function storeFile(conversationId, messageId, uploaderId, file) {
  const { filename, mime } = checkUpload(file);
  const id = uuid();
  const buf = file.buffer;
  const count = Math.ceil(buf.length / CHUNK_BYTES);
  db.prepare(`INSERT INTO message_files (id, message_id, conversation_id, uploader_id, filename, mime, size, chunk_count, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(id, messageId, conversationId, uploaderId, filename, mime, buf.length, count, now());
  const insert = db.prepare('INSERT INTO message_file_chunks (id, file_id, idx, data) VALUES (?, ?, ?, ?)');
  for (let i = 0; i < count; i++) insert.run(`${id}:${i}`, id, i, buf.subarray(i * CHUNK_BYTES, (i + 1) * CHUNK_BYTES));
  return id;
}

function touchConversation(conv, t) {
  db.prepare('UPDATE conversations SET last_message_at = ?, updated_at = ? WHERE id = ?').run(t, t, conv.id);
  // Chats someone had deleted for themselves come back with the new message.
  db.prepare('UPDATE conversation_members SET hidden = 0, updated_at = ? WHERE conversation_id = ? AND hidden = 1 AND left_at IS NULL').run(t, conv.id);
}

export function sendMessage(conversationId, me, { body, replyToId, files = [], forwarded = false }) {
  const { conv, mine } = access(conversationId, me);
  if (!canPost(conv, mine, me)) fail(conv.type === 'everyone' ? 'Only officers can send messages here right now.' : 'Only group admins can send messages here right now.', 403);
  const text = typeof body === 'string' ? body.replace(/\r\n/g, '\n').trim() : '';
  if (text.length > MAX_BODY_LENGTH) fail(`Message is too long (max ${MAX_BODY_LENGTH} characters).`);
  if (!text && !files.length) fail('Type a message or attach a file.');
  if (files.length > MAX_FILES_PER_MESSAGE) fail(`You can attach up to ${MAX_FILES_PER_MESSAGE} files at a time.`);
  files.forEach(checkUpload);
  if (replyToId) {
    const r = db.prepare('SELECT conversation_id FROM messages WHERE id = ?').get(replyToId);
    if (!r || r.conversation_id !== conv.id) fail('The message you are replying to is not in this chat.');
  }

  const id = uuid();
  db.transaction(() => {
    const t = now();
    db.prepare(`INSERT INTO messages (id, conversation_id, sender_id, kind, body, reply_to_id, forwarded, created_at, updated_at)
      VALUES (?, ?, ?, 'text', ?, ?, ?, ?, ?)`).run(id, conv.id, me.id, text || null, replyToId || null, forwarded ? 1 : 0, t, t);
    for (const f of files) storeFile(conv.id, id, me.id, f);
    touchConversation(conv, t);
    upsertMembership(conv.id, me.id, { last_read_at: t, hidden: 0 });
  })();
  return shape([db.prepare('SELECT * FROM messages WHERE id = ?').get(id)], me)[0];
}

function loadMessage(messageId, me) {
  const msg = db.prepare('SELECT * FROM messages WHERE id = ?').get(messageId);
  if (!msg) fail('Message not found.', 404);
  const { conv, mine } = access(msg.conversation_id, me);
  if (mine.cleared_at && msg.created_at <= mine.cleared_at) fail('Message not found.', 404);
  return { msg, conv, mine };
}

const result = (messageId, me) => shape([db.prepare('SELECT * FROM messages WHERE id = ?').get(messageId)], me)[0];

export function editMessage(messageId, me, body) {
  const { msg } = loadMessage(messageId, me);
  if (msg.sender_id !== me.id || msg.kind !== 'text') fail('You can only edit your own messages.', 403);
  if (msg.unsent_at || msg.removed_by) fail('This message can no longer be edited.');
  const text = typeof body === 'string' ? body.replace(/\r\n/g, '\n').trim() : '';
  if (!text) fail('A message cannot be empty. Use "Unsend" to take it back.');
  if (text.length > MAX_BODY_LENGTH) fail(`Message is too long (max ${MAX_BODY_LENGTH} characters).`);
  const t = now();
  db.prepare('UPDATE messages SET body = ?, edited_at = ?, updated_at = ? WHERE id = ?').run(text, t, t, msg.id);
  return result(msg.id, me);
}

// Erases a message's content, files and reactions for everyone.
function eraseContent(msgId, column, value) {
  db.transaction(() => {
    const t = now();
    const files = db.prepare('SELECT id FROM message_files WHERE message_id = ?').all(msgId);
    for (const f of files) db.prepare('DELETE FROM message_file_chunks WHERE file_id = ?').run(f.id);
    db.prepare('DELETE FROM message_files WHERE message_id = ?').run(msgId);
    db.prepare('DELETE FROM message_reactions WHERE message_id = ?').run(msgId);
    db.prepare(`UPDATE messages SET body = NULL, pinned_at = NULL, pinned_by = NULL, ${column} = ?, updated_at = ? WHERE id = ?`)
      .run(value ?? t, t, msgId);
  })();
}

export function unsendMessage(messageId, me) {
  const { msg } = loadMessage(messageId, me);
  if (msg.sender_id !== me.id || msg.kind !== 'text') fail('Only the sender can unsend a message.', 403);
  if (!msg.unsent_at && !msg.removed_by) eraseContent(msg.id, 'unsent_at');
  return result(msg.id, me);
}

// A moderator removes someone else's message for everyone.
export function removeMessage(messageId, me) {
  const { msg, conv, mine } = loadMessage(messageId, me);
  if (msg.sender_id === me.id) return unsendMessage(messageId, me);
  if (!canModerate(conv, mine, me)) fail('Only moderators can remove other people\'s messages. You can still "Delete for me".', 403);
  if (!msg.unsent_at && !msg.removed_by) eraseContent(msg.id, 'removed_by', me.id);
  return result(msg.id, me);
}

export function hideMessage(messageId, me) {
  const { msg } = loadMessage(messageId, me);
  db.prepare('INSERT OR IGNORE INTO message_hides (id, message_id, user_id, created_at) VALUES (?, ?, ?, ?)')
    .run(`${msg.id}:${me.id}`, msg.id, me.id, now());
  return { ok: true };
}

export function setPinned(messageId, me, pinned) {
  const { msg, conv, mine } = loadMessage(messageId, me);
  if (!canPin(conv, mine, me)) fail('Only officers can pin messages in this chat.', 403);
  if (msg.kind !== 'text' || msg.unsent_at || msg.removed_by) fail('This message cannot be pinned.');
  const t = now();
  if (pinned) {
    if (msg.pinned_at) return result(msg.id, me);
    const count = db.prepare('SELECT COUNT(*) AS c FROM messages WHERE conversation_id = ? AND pinned_at IS NOT NULL').get(conv.id).c;
    if (count >= 50) fail('A chat can have at most 50 pinned messages. Unpin one first.');
    db.transaction(() => {
      db.prepare('UPDATE messages SET pinned_at = ?, pinned_by = ?, updated_at = ? WHERE id = ?').run(t, me.id, t, msg.id);
      systemMessage(conv.id, `${person(me.id).name} pinned a message.`, me.id);
    })();
  } else {
    db.prepare('UPDATE messages SET pinned_at = NULL, pinned_by = NULL, updated_at = ? WHERE id = ?').run(t, msg.id);
  }
  return result(msg.id, me);
}

export function react(messageId, me, emoji) {
  const { msg } = loadMessage(messageId, me);
  if (msg.kind !== 'text' || msg.unsent_at || msg.removed_by) fail('You cannot react to this message.');
  const id = `${msg.id}:${me.id}`;
  const existing = db.prepare('SELECT emoji FROM message_reactions WHERE id = ?').get(id);
  if (!emoji || (existing && existing.emoji === emoji)) {
    db.prepare('DELETE FROM message_reactions WHERE id = ?').run(id);
  } else {
    if (!REACTIONS.includes(emoji)) fail('Unsupported reaction.');
    db.prepare(`INSERT INTO message_reactions (id, message_id, user_id, emoji, created_at) VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET emoji = excluded.emoji, created_at = excluded.created_at`).run(id, msg.id, me.id, emoji, now());
  }
  return result(msg.id, me);
}

export function forwardMessage(messageId, me, conversationIds) {
  const { msg } = loadMessage(messageId, me);
  if (msg.kind !== 'text' || msg.unsent_at || msg.removed_by) fail('This message cannot be forwarded.');
  const targets = [...new Set((Array.isArray(conversationIds) ? conversationIds : []).map(String))];
  if (!targets.length) fail('Choose at least one chat.');
  if (targets.length > 20) fail('Forward to at most 20 chats at a time.');
  const files = db.prepare('SELECT * FROM message_files WHERE message_id = ?').all(msg.id)
    .map((f) => ({ originalname: f.filename, mimetype: f.mime, size: f.size, buffer: readFile(f.id).buffer }));
  return targets.map((cid) => sendMessage(cid, me, { body: msg.body || '', files, forwarded: true }).id);
}

export function readFile(fileId, me = null) {
  const f = db.prepare('SELECT * FROM message_files WHERE id = ?').get(fileId);
  if (!f) fail('File not found.', 404);
  if (me) {
    const { msg } = loadMessage(f.message_id, me);
    if (msg.unsent_at || msg.removed_by) fail('File not found.', 404);
    const hidden = db.prepare('SELECT 1 FROM message_hides WHERE message_id = ? AND user_id = ?').get(msg.id, me.id);
    if (hidden) fail('File not found.', 404);
  }
  const chunks = db.prepare('SELECT idx, data FROM message_file_chunks WHERE file_id = ? ORDER BY idx').all(f.id);
  if (chunks.length < f.chunk_count) fail('This file is still arriving from the other device. Try again in a moment.', 409);
  return { file: f, buffer: Buffer.concat(chunks.map((c) => c.data)), inline: INLINE_TYPES.test(f.mime) };
}

// Used by "Send QR pass via Messenger": a direct message from an officer.
export function sendDirect(me, toUserId, { body, files = [] }) {
  const conv = openDirect(me, toUserId);
  return sendMessage(conv.id, me, { body, files });
}
