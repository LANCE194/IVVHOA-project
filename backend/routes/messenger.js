import { Router } from 'express';
import multer from 'multer';
import { authGuard } from '../middleware/authGuard.js';
import { rateLimit } from '../middleware/security.js';
import { tursoSync } from '../database/sync/tursoSync.js';
import * as messenger from '../services/messengerService.js';

const router = Router();
router.use(authGuard);

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: messenger.MAX_FILE_BYTES, files: messenger.MAX_FILES_PER_MESSAGE, fields: 10, fieldSize: 64 * 1024 }
});
const sendLimit = rateLimit({ windowMs: 60_000, max: 60, message: 'You are sending messages too quickly. Please wait a moment.' });

// Wraps a handler: MessengerError → its status, chat writes reach Turso fast.
const handle = (fn, { write = false } = {}) => (req, res) => {
  try {
    const out = fn(req, res);
    if (write) tursoSync.schedulePush(250);
    if (!res.headersSent) res.json(out);
  } catch (err) {
    if (err instanceof messenger.MessengerError) return res.status(err.status).json({ error: err.message });
    console.error('[messenger]', err);
    res.status(500).json({ error: 'Something went wrong with the messenger.' });
  }
};

// Cheap change check for open chat windows. While someone is chatting, the
// server also pulls from Turso more often so the other side's replies arrive
// within seconds.
router.get('/poll', handle((req) => {
  tursoSync.nudge();
  const since = Number(req.query.since);
  const seq = messenger.currentSeq();
  if (Number.isFinite(since) && since === seq) return { seq, changed: false };
  return { seq, changed: true, unread: messenger.totalUnread(req.user) };
}));

router.get('/unread', handle((req) => ({ unread: messenger.totalUnread(req.user), seq: messenger.currentSeq() })));
router.get('/contacts', handle((req) => ({ contacts: messenger.listContacts(req.user) })));
router.get('/reactions', handle(() => ({ reactions: messenger.REACTIONS, maxFileMb: messenger.MAX_FILE_BYTES / 1024 / 1024, maxFiles: messenger.MAX_FILES_PER_MESSAGE })));

router.get('/conversations', handle((req) => ({ conversations: messenger.listConversations(req.user), seq: messenger.currentSeq() })));

router.post('/conversations', handle((req) => {
  const { type, userId, name, userIds } = req.body || {};
  if (type === 'direct') return { conversation: messenger.openDirect(req.user, String(userId || '')) };
  if (type === 'group') return { conversation: messenger.createGroup(req.user, { name, userIds }) };
  throw new messenger.MessengerError('type must be "direct" or "group".');
}, { write: true }));

router.get('/conversations/:id', handle((req) => ({ conversation: messenger.conversationDetails(req.params.id, req.user) })));

router.patch('/conversations/:id', handle((req) => {
  const { name, onlyAdminsPost, muted } = req.body || {};
  return { conversation: messenger.updateConversation(req.params.id, req.user, { name, onlyAdminsPost, muted }) };
}, { write: true }));

router.delete('/conversations/:id', handle((req) => messenger.deleteGroup(req.params.id, req.user), { write: true }));
router.post('/conversations/:id/clear', handle((req) => messenger.clearForMe(req.params.id, req.user), { write: true }));
router.post('/conversations/:id/read', handle((req) => messenger.markRead(req.params.id, req.user), { write: true }));

router.post('/conversations/:id/members', handle((req) => ({
  conversation: messenger.addMembers(req.params.id, req.user, req.body?.userIds)
}), { write: true }));
router.delete('/conversations/:id/members/:userId', handle((req) => messenger.removeMember(req.params.id, req.user, req.params.userId), { write: true }));
router.put('/conversations/:id/members/:userId/role', handle((req) => ({
  conversation: messenger.setMemberRole(req.params.id, req.user, req.params.userId, req.body?.role)
}), { write: true }));

router.get('/conversations/:id/messages', handle((req) => messenger.listMessages(req.params.id, req.user, {
  before: typeof req.query.before === 'string' ? req.query.before : null,
  limit: req.query.limit
})));
router.get('/conversations/:id/pinned', handle((req) => ({ messages: messenger.pinnedMessages(req.params.id, req.user) })));
router.get('/conversations/:id/search', handle((req) => ({ messages: messenger.searchMessages(req.params.id, req.user, req.query.q) })));
router.get('/conversations/:id/files', handle((req) => ({ files: messenger.sharedFiles(req.params.id, req.user) })));

router.post('/conversations/:id/messages', sendLimit, (req, res, next) => {
  upload.array('files', messenger.MAX_FILES_PER_MESSAGE)(req, res, (err) => {
    if (!err) return next();
    const message = err.code === 'LIMIT_FILE_SIZE'
      ? `Each file must be ${messenger.MAX_FILE_BYTES / 1024 / 1024} MB or smaller.`
      : err.code === 'LIMIT_FILE_COUNT' ? `You can attach up to ${messenger.MAX_FILES_PER_MESSAGE} files at a time.` : 'Upload failed.';
    res.status(400).json({ error: message });
  });
}, handle((req, res) => {
  const message = messenger.sendMessage(req.params.id, req.user, {
    body: req.body?.body,
    replyToId: req.body?.replyToId || null,
    files: req.files || []
  });
  res.status(201);
  return { message };
}, { write: true }));

router.patch('/messages/:id', handle((req) => ({ message: messenger.editMessage(req.params.id, req.user, req.body?.body) }), { write: true }));
router.post('/messages/:id/unsend', handle((req) => ({ message: messenger.unsendMessage(req.params.id, req.user) }), { write: true }));
router.post('/messages/:id/remove', handle((req) => ({ message: messenger.removeMessage(req.params.id, req.user) }), { write: true }));
router.post('/messages/:id/hide', handle((req) => messenger.hideMessage(req.params.id, req.user), { write: true }));
router.post('/messages/:id/pin', handle((req) => ({ message: messenger.setPinned(req.params.id, req.user, true) }), { write: true }));
router.post('/messages/:id/unpin', handle((req) => ({ message: messenger.setPinned(req.params.id, req.user, false) }), { write: true }));
router.post('/messages/:id/react', handle((req) => ({ message: messenger.react(req.params.id, req.user, req.body?.emoji || null) }), { write: true }));
router.post('/messages/:id/forward', sendLimit, handle((req) => ({ forwarded: messenger.forwardMessage(req.params.id, req.user, req.body?.conversationIds) }), { write: true }));

// Files are always sent with nosniff and a sandboxing CSP, so even a renamed
// HTML file can never run as a page on this site.
router.get('/files/:id', (req, res) => {
  try {
    const { file, buffer, inline } = messenger.readFile(req.params.id, req.user);
    const asDownload = req.query.download === '1' || !inline;
    res.setHeader('Content-Type', inline ? file.mime : 'application/octet-stream');
    res.setHeader('Content-Length', buffer.length);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self' data:; media-src 'self'; style-src 'unsafe-inline'; sandbox");
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.setHeader('Content-Disposition', `${asDownload ? 'attachment' : 'inline'}; filename="${file.filename.replace(/[^\x20-\x7e]|"/g, '_')}"; filename*=UTF-8''${encodeURIComponent(file.filename)}`);
    res.end(buffer);
  } catch (err) {
    if (err instanceof messenger.MessengerError) return res.status(err.status).json({ error: err.message });
    console.error('[messenger]', err);
    res.status(500).json({ error: 'Could not load the file.' });
  }
});

export default router;
