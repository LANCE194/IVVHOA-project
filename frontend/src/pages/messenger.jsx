import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useDraft } from '../hooks/useDraft.js';
import { api, messengerFileUrl, downloadMessengerFile } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { setMessengerState } from '../hooks/useMessengerUnread.js';
import DeleteConfirmationModal from '../components/DeleteConfirmationModal.jsx';
import {
  avatarColor, buildRows, formatBytes, initials, isAudio, isImage, isVideo, listTime, mergeMessages,
  ROLE_LABELS, seenBy, timeLabel, validateFiles
} from '../utils/messenger.js';
import './messenger.css';

// ─────────────────────────────────────────────────────────────────────────────
// Messenger: replaces SMS. Works the same on the officers' desktop app and the
// member website; messages travel between them through cloud sync.
// ─────────────────────────────────────────────────────────────────────────────

const QUICK_EMOJIS = ['😀', '😂', '😊', '😍', '👍', '🙏', '🎉', '👏', '❤️', '🔥', '✅', '📌', '📢', '🏠', '📅', '💰'];

function Icon({ name, size = 18 }) {
  const p = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 2, strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true };
  switch (name) {
    case 'send': return <svg {...p}><path d="M22 2 11 13" /><path d="M22 2 15 22l-4-9-9-4 20-7z" /></svg>;
    case 'clip': return <svg {...p}><path d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48" /></svg>;
    case 'smile': return <svg {...p}><circle cx="12" cy="12" r="10" /><path d="M8 14s1.5 2 4 2 4-2 4-2" /><line x1="9" y1="9" x2="9.01" y2="9" /><line x1="15" y1="9" x2="15.01" y2="9" /></svg>;
    case 'reply': return <svg {...p}><polyline points="9 17 4 12 9 7" /><path d="M20 18v-2a4 4 0 0 0-4-4H4" /></svg>;
    case 'more': return <svg {...p}><circle cx="12" cy="5" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="12" cy="19" r="1" /></svg>;
    case 'pin': return <svg {...p}><line x1="12" y1="17" x2="12" y2="22" /><path d="M5 17h14v-1.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V6h1a2 2 0 0 0 0-4H8a2 2 0 0 0 0 4h1v4.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24Z" /></svg>;
    case 'info': return <svg {...p}><circle cx="12" cy="12" r="10" /><line x1="12" y1="16" x2="12" y2="12" /><line x1="12" y1="8" x2="12.01" y2="8" /></svg>;
    case 'search': return <svg {...p}><circle cx="11" cy="11" r="8" /><line x1="21" y1="21" x2="16.65" y2="16.65" /></svg>;
    case 'plus': return <svg {...p}><line x1="12" y1="5" x2="12" y2="19" /><line x1="5" y1="12" x2="19" y2="12" /></svg>;
    case 'users': return <svg {...p}><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" /><circle cx="9" cy="7" r="4" /><path d="M23 21v-2a4 4 0 0 0-3-3.87" /><path d="M16 3.13a4 4 0 0 1 0 7.75" /></svg>;
    case 'back': return <svg {...p}><polyline points="15 18 9 12 15 6" /></svg>;
    case 'x': return <svg {...p}><line x1="18" y1="6" x2="6" y2="18" /><line x1="6" y1="6" x2="18" y2="18" /></svg>;
    case 'file': return <svg {...p}><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" /><polyline points="14 2 14 8 20 8" /></svg>;
    case 'download': return <svg {...p}><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" /><polyline points="7 10 12 15 17 10" /><line x1="12" y1="15" x2="12" y2="3" /></svg>;
    case 'megaphone': return <svg {...p}><path d="m3 11 18-5v12L3 14v-3z" /><path d="M11.6 16.8a3 3 0 1 1-5.8-1.6" /></svg>;
    case 'bell-off': return <svg {...p}><path d="M13.73 21a2 2 0 0 1-3.46 0" /><path d="M18.63 13A17.89 17.89 0 0 1 18 8" /><path d="M6.26 6.26A5.86 5.86 0 0 0 6 8c0 7-3 9-3 9h14" /><path d="M18 8a6 6 0 0 0-9.33-5" /><line x1="1" y1="1" x2="23" y2="23" /></svg>;
    case 'chat': return <svg {...p}><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" /></svg>;
    default: return null;
  }
}

function Avatar({ conv, person, size = 40 }) {
  if (conv?.type === 'everyone') {
    return <div className="msgr-avatar" style={{ width: size, height: size, background: 'var(--ivgva-gradient-brand)' }}><Icon name="megaphone" size={size * 0.45} /></div>;
  }
  if (conv?.type === 'group') {
    return <div className="msgr-avatar" style={{ width: size, height: size, background: avatarColor(conv.id) }}><Icon name="users" size={size * 0.45} /></div>;
  }
  const who = person || conv?.otherUser;
  return (
    <div className="msgr-avatar" style={{ width: size, height: size, background: avatarColor(who?.id), fontSize: size * 0.38 }} title={who?.name}>
      {initials(who?.name)}
    </div>
  );
}

function RoleTag({ role }) {
  if (!role || role === 'member') return null;
  return <span className="msgr-role-tag">{ROLE_LABELS[role] || role}</span>;
}

// ── attachments ──────────────────────────────────────────────────────────────
function useFileUrl(fileId, enabled = true) {
  const [url, setUrl] = useState(null);
  const [error, setError] = useState(null);
  useEffect(() => {
    if (!enabled) return undefined;
    let alive = true;
    messengerFileUrl(fileId).then((u) => alive && setUrl(u)).catch((e) => alive && setError(e.message));
    return () => { alive = false; };
  }, [fileId, enabled]);
  return { url, error };
}

function Attachment({ file, onOpenImage }) {
  const media = isImage(file) || isVideo(file) || isAudio(file);
  const { url, error } = useFileUrl(file.id, media);
  const download = (e) => {
    e.stopPropagation();
    downloadMessengerFile(file.id, file.filename).catch((err) => alert(err.message));
  };
  if (isImage(file)) {
    return (
      <button type="button" className="msgr-image" onClick={() => url && onOpenImage({ url, file })} title={file.filename}>
        {url ? <img src={url} alt={file.filename} loading="lazy" /> : <span className="msgr-image-ph">{error ? 'Image unavailable' : 'Loading…'}</span>}
      </button>
    );
  }
  if (isVideo(file) && url) return <video className="msgr-video" src={url} controls preload="metadata" />;
  if (isAudio(file) && url) return <audio className="msgr-audio" src={url} controls preload="metadata" />;
  return (
    <button type="button" className="msgr-file" onClick={download} title={`Download ${file.filename}`}>
      <span className="msgr-file-icon"><Icon name="file" size={20} /></span>
      <span className="msgr-file-meta">
        <span className="msgr-file-name">{file.filename}</span>
        <span className="msgr-file-size">{formatBytes(file.size)}</span>
      </span>
      <Icon name="download" size={16} />
    </button>
  );
}

// ── one message ──────────────────────────────────────────────────────────────
function MessageBubble({ row, conv, me, reactions, onAction, onOpenImage, highlight, showSeen }) {
  const m = row.message;
  const [menu, setMenu] = useState(false);
  const [picker, setPicker] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!menu && !picker) return undefined;
    const close = (e) => { if (ref.current && !ref.current.contains(e.target)) { setMenu(false); setPicker(false); } };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, [menu, picker]);

  if (m.kind === 'system') {
    return <div className="msgr-system" id={`msg-${m.id}`}>{m.body}</div>;
  }

  const gone = m.unsent || m.removed;
  const act = (type) => { setMenu(false); setPicker(false); onAction(type, m); };

  return (
    <div ref={ref} id={`msg-${m.id}`} className={`msgr-row ${m.mine ? 'mine' : 'theirs'}${row.startsRun ? ' run-start' : ''}${highlight ? ' highlight' : ''}`}>
      {!m.mine && (
        <div className="msgr-row-avatar">{row.startsRun ? <Avatar person={m.sender} size={30} /> : null}</div>
      )}
      <div className="msgr-col">
        {!m.mine && row.startsRun && conv.type !== 'direct' && (
          <div className="msgr-sender">{m.sender?.name} <RoleTag role={m.sender?.role} /></div>
        )}
        {m.forwarded && !gone && <div className="msgr-forwarded">↪ Forwarded</div>}
        {m.replyTo && (
          <button type="button" className="msgr-replyref" onClick={() => onAction('jump', { id: m.replyTo.id })}>
            <span className="msgr-replyref-name">{m.replyTo.senderName || 'Message'}</span>
            <span className="msgr-replyref-text">{m.replyTo.preview || 'Attachment'}</span>
          </button>
        )}
        <div className="msgr-bubble-wrap">
          <div className={`msgr-bubble${gone ? ' gone' : ''}${m.pinned ? ' pinned' : ''}`} title={new Date(m.createdAt).toLocaleString()}>
            {m.pinned && <span className="msgr-pin-flag" title={`Pinned by ${m.pinnedBy || 'someone'}`}><Icon name="pin" size={12} /></span>}
            {gone ? (
              <em>{m.unsent ? (m.mine ? 'You unsent a message' : `${m.sender?.name || 'Someone'} unsent a message`) : `Message removed${m.removedBy ? ` by ${m.removedBy}` : ''}`}</em>
            ) : (
              <>
                {m.files.length > 0 && (
                  <div className={`msgr-attachments${m.files.filter(isImage).length > 1 ? ' grid' : ''}`}>
                    {m.files.map((f) => <Attachment key={f.id} file={f} onOpenImage={onOpenImage} />)}
                  </div>
                )}
                {m.body && <div className="msgr-text">{m.body}</div>}
              </>
            )}
            <div className="msgr-meta">
              {m.editedAt && !gone && <span>edited · </span>}
              {timeLabel(m.createdAt)}
            </div>
          </div>

          {!gone && (
            <div className="msgr-actions">
              <button type="button" className="msgr-icon-btn" title="React" onClick={() => { setPicker((v) => !v); setMenu(false); }}><Icon name="smile" size={16} /></button>
              <button type="button" className="msgr-icon-btn" title="Reply" onClick={() => act('reply')} disabled={!conv.canPost}><Icon name="reply" size={16} /></button>
              <button type="button" className="msgr-icon-btn" title="More" onClick={() => { setMenu((v) => !v); setPicker(false); }}><Icon name="more" size={16} /></button>
            </div>
          )}
          {gone && (
            <div className="msgr-actions">
              <button type="button" className="msgr-icon-btn" title="Delete for me" onClick={() => act('hide')}><Icon name="x" size={16} /></button>
            </div>
          )}

          {picker && (
            <div className="msgr-popover msgr-reaction-picker">
              {reactions.map((e) => (
                <button key={e} type="button" onClick={() => act(`react:${e}`)} className={m.reactions.some((r) => r.emoji === e && r.mine) ? 'on' : ''}>{e}</button>
              ))}
            </div>
          )}
          {menu && (
            <div className="msgr-popover msgr-menu" role="menu">
              {m.body && <button type="button" onClick={() => act('copy')}>Copy text</button>}
              {m.mine && m.body && <button type="button" onClick={() => act('edit')}>Edit</button>}
              {conv.canPin && <button type="button" onClick={() => act(m.pinned ? 'unpin' : 'pin')}>{m.pinned ? 'Unpin' : 'Pin'}</button>}
              <button type="button" onClick={() => act('forward')}>Forward</button>
              {m.mine && <button type="button" className="danger" onClick={() => act('unsend')}>Unsend for everyone</button>}
              {!m.mine && conv.canModerate && <button type="button" className="danger" onClick={() => act('remove')}>Remove for everyone</button>}
              <button type="button" className="danger" onClick={() => act('hide')}>Delete for me</button>
            </div>
          )}
        </div>

        {m.reactions.length > 0 && !gone && (
          <div className="msgr-reactions">
            {m.reactions.map((r) => (
              <button key={r.emoji} type="button" className={r.mine ? 'mine' : ''} title={r.users.join(', ')} onClick={() => act(`react:${r.emoji}`)}>
                {r.emoji} {r.count > 1 ? r.count : ''}
              </button>
            ))}
          </div>
        )}
        {showSeen && <div className="msgr-seen">Seen</div>}
      </div>
    </div>
  );
}

// ── composer ─────────────────────────────────────────────────────────────────
const CHAT_DRAFT_EMPTY = { body: '' };

function Composer({ conv, meta, replyTo, editing, onCancelReply, onCancelEdit, onSend, onSaveEdit, droppedFiles, onFilesConsumed }) {
  const [text, setText] = useState('');
  const [files, setFiles] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [emoji, setEmoji] = useState(false);
  const inputRef = useRef(null);
  const fileRef = useRef(null);

  const wasEditing = useRef(false);
  useEffect(() => { setText(''); setFiles([]); setError(null); }, [conv.id]);
  useEffect(() => {
    if (editing) { setText(editing.body || ''); setFiles([]); inputRef.current?.focus(); }
    else if (wasEditing.current) setText('');
    wasEditing.current = !!editing;
  }, [editing]);

  // The unsent text of each chat is kept through refresh, logout and crashes
  // (not while editing a sent message). Attachments must be re-added.
  const draftValue = useMemo(() => ({ body: text }), [text]);
  const setDraftValue = useCallback((u) => {
    setText((prev) => {
      const next = typeof u === 'function' ? u({ body: prev }) : u;
      return typeof next?.body === 'string' ? next.body : prev;
    });
  }, []);
  const draft = useDraft(`chat-${conv.id}`, draftValue, setDraftValue, { enabled: !editing, baseline: CHAT_DRAFT_EMPTY });
  useEffect(() => { if (replyTo) inputRef.current?.focus(); }, [replyTo]);
  useEffect(() => {
    if (droppedFiles?.length) {
      addFiles(droppedFiles);
      onFilesConsumed();
    }
  }, [droppedFiles]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight + 2, 160)}px`;
    el.style.overflowY = el.scrollHeight > 160 ? 'auto' : 'hidden';
  }, [text]);

  function addFiles(list) {
    const next = [...files, ...Array.from(list)];
    const problem = validateFiles(next, { maxFiles: meta.maxFiles, maxMb: meta.maxFileMb });
    if (problem) { setError(problem); return; }
    setError(null);
    setFiles(next);
  }

  async function submit(e) {
    e?.preventDefault();
    if (busy) return;
    const body = text.trim();
    setError(null);
    if (editing) {
      if (!body) return;
      setBusy(true);
      try { await onSaveEdit(editing, body); setText(''); } catch (err) { setError(err.message); } finally { setBusy(false); }
      return;
    }
    if (!body && !files.length) return;
    setBusy(true);
    try {
      await onSend({ body, files, replyToId: replyTo?.id });
      draft.clear();
      setText('');
      setFiles([]);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
      inputRef.current?.focus();
    }
  }

  if (!conv.canPost) {
    return <div className="msgr-composer-locked">{conv.type === 'everyone' ? 'Only officers can send messages in this chat right now.' : 'Only group admins can send messages in this chat right now.'}</div>;
  }

  return (
    <form className="msgr-composer" onSubmit={submit}>
      {(replyTo || editing) && (
        <div className="msgr-composer-context">
          <div>
            <strong>{editing ? 'Editing message' : `Replying to ${replyTo.sender?.name || 'message'}`}</strong>
            <div className="msgr-composer-context-text">{(editing || replyTo).body || 'Attachment'}</div>
          </div>
          <button type="button" className="msgr-icon-btn" onClick={editing ? () => { onCancelEdit(); setText(''); } : onCancelReply} title="Cancel"><Icon name="x" size={16} /></button>
        </div>
      )}
      {files.length > 0 && (
        <div className="msgr-chips">
          {files.map((f, i) => (
            <span key={`${f.name}-${i}`} className="msgr-chip">
              <Icon name={isImage(f) ? 'smile' : 'file'} size={14} /> {f.name} <small>{formatBytes(f.size)}</small>
              <button type="button" onClick={() => setFiles(files.filter((_, j) => j !== i))} title="Remove"><Icon name="x" size={12} /></button>
            </span>
          ))}
        </div>
      )}
      {error && <div className="msgr-error">{error}</div>}
      <div className="msgr-composer-row">
        {!editing && (
          <>
            <input ref={fileRef} type="file" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
            <button type="button" className="msgr-icon-btn" title={`Attach files (up to ${meta.maxFiles}, ${meta.maxFileMb} MB each)`} onClick={() => fileRef.current?.click()}><Icon name="clip" /></button>
          </>
        )}
        <div className="msgr-emoji-wrap">
          <button type="button" className="msgr-icon-btn" title="Emoji" onClick={() => setEmoji((v) => !v)}><Icon name="smile" /></button>
          {emoji && (
            <div className="msgr-popover msgr-emoji-picker">
              {QUICK_EMOJIS.map((em) => <button key={em} type="button" onClick={() => { setText((t) => t + em); setEmoji(false); inputRef.current?.focus(); }}>{em}</button>)}
            </div>
          )}
        </div>
        <textarea
          ref={inputRef}
          className="msgr-input"
          rows={1}
          maxLength={4000}
          placeholder={editing ? 'Edit your message' : 'Type a message…'}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onPaste={(e) => {
            if (editing) return;
            const pasted = Array.from(e.clipboardData?.files || []);
            if (pasted.length) { e.preventDefault(); addFiles(pasted); }
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) submit(e);
            if (e.key === 'Escape') { if (editing) { onCancelEdit(); setText(''); } else if (replyTo) onCancelReply(); }
          }}
        />
        <button type="submit" className="msgr-send" disabled={busy || (!text.trim() && !files.length)} title={editing ? 'Save' : 'Send'}>
          {busy ? '…' : <Icon name="send" />}
        </button>
      </div>
    </form>
  );
}

// ── side panel: info / pinned / files / search ───────────────────────────────
function SidePanel({ conv, me, tab, setTab, onClose, onJump, onChanged, onLeft, contacts, loadContacts, onOpenImage }) {
  const [pinned, setPinned] = useState([]);
  const [files, setFiles] = useState([]);
  const [q, setQ] = useState('');
  const [results, setResults] = useState(null);
  const [error, setError] = useState(null);
  const [rename, setRename] = useState(conv.title);
  const [adding, setAdding] = useState(false);
  const [addSel, setAddSel] = useState([]);
  const [confirm, setConfirm] = useState(null);

  useEffect(() => { setRename(conv.title); }, [conv.title]);
  useEffect(() => {
    setError(null);
    if (tab === 'pinned') api.messenger.pinned(conv.id).then((r) => setPinned(r.messages)).catch((e) => setError(e.message));
    if (tab === 'files') api.messenger.files(conv.id).then((r) => setFiles(r.files)).catch((e) => setError(e.message));
  }, [tab, conv.id, conv.lastMessage?.id]);

  const run = async (fn) => {
    setError(null);
    try { await fn(); await onChanged(); } catch (e) { setError(e.message); }
  };

  const doSearch = async (e) => {
    e.preventDefault();
    if (q.trim().length < 2) return;
    try { setResults((await api.messenger.search(conv.id, q.trim())).messages); } catch (err) { setError(err.message); }
  };

  const memberIds = new Set((conv.participants || []).map((p) => p.id));

  return (
    <aside className="msgr-side">
      <div className="msgr-side-head">
        <div className="msgr-tabs">
          {['info', 'pinned', 'files', 'search'].map((t) => (
            <button key={t} type="button" className={tab === t ? 'on' : ''} onClick={() => setTab(t)}>{t === 'info' ? 'Info' : t[0].toUpperCase() + t.slice(1)}</button>
          ))}
        </div>
        <button type="button" className="msgr-icon-btn" onClick={onClose} title="Close"><Icon name="x" size={16} /></button>
      </div>
      {error && <div className="msgr-error" style={{ margin: 12 }}>{error}</div>}

      <div className="msgr-side-body">
        {tab === 'info' && (
          <>
            <div className="msgr-side-hero">
              <Avatar conv={conv} size={64} />
              <h3>{conv.title}</h3>
              <div className="msgr-muted">
                {conv.type === 'everyone' ? `Everyone in IVVHOA · ${conv.memberCount} people` : conv.type === 'group' ? `Group · ${conv.memberCount} people` : ROLE_LABELS[conv.otherUser?.role] || 'Direct chat'}
              </div>
            </div>

            <label className="msgr-toggle">
              <input type="checkbox" checked={conv.muted} onChange={(e) => run(() => api.messenger.updateConversation(conv.id, { muted: e.target.checked }))} />
              Mute notifications (no unread badge)
            </label>

            {conv.canManage && (
              <div className="msgr-side-section">
                <h4>Chat settings</h4>
                {conv.type === 'group' && (
                  <form onSubmit={(e) => { e.preventDefault(); run(() => api.messenger.updateConversation(conv.id, { name: rename })); }} className="msgr-inline-form">
                    <input className="input" value={rename} maxLength={80} onChange={(e) => setRename(e.target.value)} aria-label="Group name" />
                    <button className="btn-outline" type="submit" disabled={!rename.trim() || rename === conv.title}>Rename</button>
                  </form>
                )}
                <label className="msgr-toggle">
                  <input type="checkbox" checked={conv.onlyAdminsPost} onChange={(e) => run(() => api.messenger.updateConversation(conv.id, { onlyAdminsPost: e.target.checked }))} />
                  Only {conv.type === 'everyone' ? 'officers' : 'group admins'} can send messages
                </label>
              </div>
            )}

            {conv.type !== 'direct' && (
              <div className="msgr-side-section">
                <div className="msgr-side-section-head">
                  <h4>People ({conv.participants?.length || 0})</h4>
                  {conv.type === 'group' && conv.canManage && (
                    <button type="button" className="btn-outline msgr-small" onClick={() => { setAdding((v) => !v); loadContacts(); setAddSel([]); }}>{adding ? 'Cancel' : 'Add people'}</button>
                  )}
                </div>
                {adding && (
                  <div className="msgr-add-box">
                    <ContactPicker contacts={(contacts || []).filter((c) => !memberIds.has(c.id))} selected={addSel} onChange={setAddSel} multi />
                    <button type="button" className="btn" disabled={!addSel.length} onClick={() => run(async () => { await api.messenger.addMembers(conv.id, addSel); setAdding(false); })}>
                      Add {addSel.length || ''}
                    </button>
                  </div>
                )}
                <ul className="msgr-people">
                  {(conv.participants || []).map((p) => (
                    <li key={p.id}>
                      <Avatar person={p} size={32} />
                      <div className="msgr-people-name">
                        {p.name}{p.id === me.id ? ' (you)' : ''}
                        <div className="msgr-muted">{ROLE_LABELS[p.role]}{conv.type === 'group' && p.chatRole !== 'member' ? ` · Group ${p.chatRole}` : ''}</div>
                      </div>
                      {conv.type === 'group' && p.id !== me.id && p.chatRole !== 'owner' && (conv.myRole === 'owner' || me.role === 'admin') && (
                        <button type="button" className="msgr-link" onClick={() => run(() => api.messenger.setMemberRole(conv.id, p.id, p.chatRole === 'admin' ? 'member' : 'admin'))}>
                          {p.chatRole === 'admin' ? 'Remove admin' : 'Make admin'}
                        </button>
                      )}
                      {conv.type === 'group' && conv.canManage && p.id !== me.id && (p.chatRole !== 'owner' || me.role === 'admin') && (
                        <button type="button" className="msgr-link danger" onClick={() => setConfirm({ title: 'Remove from group', message: `Remove ${p.name} from "${conv.title}"?`, confirmText: 'Remove', action: () => run(() => api.messenger.removeMember(conv.id, p.id)) })}>Remove</button>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            )}

            <div className="msgr-side-section msgr-danger-zone">
              <button type="button" className="btn-outline" onClick={() => setConfirm({
                title: 'Delete chat', confirmText: 'Delete',
                message: 'Delete this chat for you? Its messages disappear from your view only; other people keep them.',
                action: () => run(async () => { await api.messenger.clear(conv.id); onLeft(); })
              })}>Delete chat (for me)</button>
              {conv.type === 'group' && (
                <button type="button" className="btn-outline" onClick={() => setConfirm({
                  title: 'Leave group', confirmText: 'Leave', message: `Leave "${conv.title}"? You will stop receiving its messages.`,
                  action: () => run(async () => { await api.messenger.removeMember(conv.id, me.id); onLeft(); })
                })}>Leave group</button>
              )}
              {conv.type === 'group' && (conv.myRole === 'owner' || me.role === 'admin') && (
                <button type="button" className="btn-outline danger" onClick={() => setConfirm({
                  title: 'Delete group for everyone', confirmText: 'Delete group',
                  message: `Delete "${conv.title}" for every member? This cannot be undone.`,
                  action: () => run(async () => { await api.messenger.deleteGroup(conv.id); onLeft(); })
                })}>Delete group for everyone</button>
              )}
            </div>
          </>
        )}

        {tab === 'pinned' && (
          pinned.length ? (
            <ul className="msgr-result-list">
              {pinned.map((m) => (
                <li key={m.id}><button type="button" onClick={() => onJump(m.id)}>
                  <strong>{m.sender?.name}</strong> <span className="msgr-muted">· pinned by {m.pinnedBy}</span>
                  <div>{m.body || (m.files.length ? `📎 ${m.files.map((f) => f.filename).join(', ')}` : '')}</div>
                </button></li>
              ))}
            </ul>
          ) : <p className="msgr-muted msgr-pad">No pinned messages yet. Use ⋮ → Pin on a message to keep it here.</p>
        )}

        {tab === 'files' && (
          files.length ? (
            <div className="msgr-files-grid">
              {files.map((f) => (
                <div key={f.id} className="msgr-files-item">
                  <Attachment file={f} onOpenImage={onOpenImage} />
                  <div className="msgr-muted msgr-files-caption">{f.uploader} · {listTime(f.createdAt)}</div>
                </div>
              ))}
            </div>
          ) : <p className="msgr-muted msgr-pad">Photos and files shared in this chat appear here.</p>
        )}

        {tab === 'search' && (
          <>
            <form onSubmit={doSearch} className="msgr-inline-form msgr-pad">
              <input className="input" autoFocus placeholder="Search this chat…" value={q} onChange={(e) => setQ(e.target.value)} />
              <button className="btn-outline" type="submit">Search</button>
            </form>
            {results && (results.length ? (
              <ul className="msgr-result-list">
                {results.map((m) => (
                  <li key={m.id}><button type="button" onClick={() => onJump(m.id)}>
                    <strong>{m.sender?.name}</strong> <span className="msgr-muted">· {listTime(m.createdAt)}</span>
                    <div>{m.body}</div>
                  </button></li>
                ))}
              </ul>
            ) : <p className="msgr-muted msgr-pad">No messages found.</p>)}
          </>
        )}
      </div>

      <DeleteConfirmationModal
        isOpen={!!confirm}
        title={confirm?.title}
        message={confirm?.message}
        confirmText={confirm?.confirmText}
        onClose={() => setConfirm(null)}
        onConfirm={() => confirm?.action()}
      />
    </aside>
  );
}

function ContactPicker({ contacts, selected, onChange, multi }) {
  const [q, setQ] = useState('');
  const shown = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (contacts || []).filter((c) => !term || c.name.toLowerCase().includes(term) || (ROLE_LABELS[c.role] || '').toLowerCase().includes(term));
  }, [contacts, q]);
  const toggle = (id) => {
    if (!multi) return onChange([id]);
    onChange(selected.includes(id) ? selected.filter((x) => x !== id) : [...selected, id]);
  };
  return (
    <div className="msgr-picker">
      <input className="input" placeholder="Search people…" value={q} onChange={(e) => setQ(e.target.value)} autoFocus />
      <ul>
        {contacts == null && <li className="msgr-muted">Loading…</li>}
        {contacts && !shown.length && <li className="msgr-muted">Nobody found.</li>}
        {shown.map((c) => (
          <li key={c.id}>
            <label>
              <input type={multi ? 'checkbox' : 'radio'} name="contact" checked={selected.includes(c.id)} onChange={() => toggle(c.id)} />
              <Avatar person={c} size={30} />
              <span>{c.name}</span>
              <RoleTag role={c.role} />
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Modal({ title, onClose, children }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="msgr-modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="msgr-modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="msgr-modal-head">
          <h3>{title}</h3>
          <button type="button" className="msgr-icon-btn" onClick={onClose} title="Close"><Icon name="x" size={16} /></button>
        </div>
        {children}
      </div>
    </div>
  );
}

function NewChatModal({ contacts, onClose, onOpened }) {
  const [mode, setMode] = useState('direct');
  const [selected, setSelected] = useState([]);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const create = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = mode === 'direct'
        ? await api.messenger.openDirect(selected[0])
        : await api.messenger.createGroup(name.trim(), selected);
      onOpened(r.conversation);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  };
  return (
    <Modal title="New message" onClose={onClose}>
      <div className="msgr-tabs msgr-pad">
        <button type="button" className={mode === 'direct' ? 'on' : ''} onClick={() => { setMode('direct'); setSelected(selected.slice(0, 1)); }}>Person</button>
        <button type="button" className={mode === 'group' ? 'on' : ''} onClick={() => setMode('group')}>Group</button>
      </div>
      {mode === 'group' && (
        <div className="msgr-pad"><input className="input" placeholder="Group name (e.g. Phase 2 Neighbors)" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} /></div>
      )}
      <div className="msgr-pad"><ContactPicker contacts={contacts} selected={selected} onChange={setSelected} multi={mode === 'group'} /></div>
      {error && <div className="msgr-error msgr-pad">{error}</div>}
      <div className="msgr-modal-foot">
        <button type="button" className="btn-outline" onClick={onClose}>Cancel</button>
        <button type="button" className="btn" disabled={busy || !selected.length || (mode === 'group' && !name.trim())} onClick={create}>
          {mode === 'direct' ? 'Open chat' : `Create group${selected.length ? ` (${selected.length + 1})` : ''}`}
        </button>
      </div>
    </Modal>
  );
}

function ForwardModal({ message, conversations, onClose, onDone }) {
  const [selected, setSelected] = useState([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const targets = conversations.filter((c) => c.canPost);
  return (
    <Modal title="Forward message" onClose={onClose}>
      <div className="msgr-pad msgr-forward-preview">{message.body || `📎 ${message.files.map((f) => f.filename).join(', ')}`}</div>
      <ul className="msgr-picker-list msgr-pad">
        {targets.map((c) => (
          <li key={c.id}>
            <label>
              <input type="checkbox" checked={selected.includes(c.id)} onChange={() => setSelected(selected.includes(c.id) ? selected.filter((x) => x !== c.id) : [...selected, c.id])} />
              <Avatar conv={c} size={30} /> <span>{c.title}</span>
            </label>
          </li>
        ))}
      </ul>
      {error && <div className="msgr-error msgr-pad">{error}</div>}
      <div className="msgr-modal-foot">
        <button type="button" className="btn-outline" onClick={onClose}>Cancel</button>
        <button type="button" className="btn" disabled={busy || !selected.length} onClick={async () => {
          setBusy(true);
          try { await api.messenger.forward(message.id, selected); onDone(); } catch (e) { setError(e.message); setBusy(false); }
        }}>Send to {selected.length || ''}</button>
      </div>
    </Modal>
  );
}

// ── page ─────────────────────────────────────────────────────────────────────
export default function Messenger() {
  const { user: me } = useAuth();
  const [params, setParams] = useSearchParams();
  const activeId = params.get('c');
  const [conversations, setConversations] = useState(null);
  const [details, setDetails] = useState(null);
  const [messages, setMessages] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [meta, setMeta] = useState({ reactions: ['👍', '❤️', '😂', '😮', '😢', '🙏'], maxFiles: 10, maxFileMb: 10 });
  const [contacts, setContacts] = useState(null);
  const [filter, setFilter] = useState('');
  const [error, setError] = useState(null);
  const [replyTo, setReplyTo] = useState(null);
  const [editing, setEditing] = useState(null);
  const [side, setSide] = useState(null);
  const [newChat, setNewChat] = useState(false);
  const [forwarding, setForwarding] = useState(null);
  const [lightbox, setLightbox] = useState(null);
  const [confirm, setConfirm] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [dropped, setDropped] = useState(null);
  const [highlight, setHighlight] = useState(null);
  const [toast, setToast] = useState(null);

  const listRef = useRef(null);
  const seqRef = useRef(null);
  const activeRef = useRef(activeId);
  const stickToBottom = useRef(true);
  const olderLoaded = useRef(false);
  activeRef.current = activeId;

  const open = useCallback((id) => {
    const next = new URLSearchParams(params);
    if (id) next.set('c', id); else next.delete('c');
    setParams(next, { replace: false });
  }, [params, setParams]);

  const showToast = (text) => {
    setToast(text);
    setTimeout(() => setToast(null), 2500);
  };

  const loadContacts = useCallback(() => {
    if (contacts) return;
    api.messenger.contacts().then((r) => setContacts(r.contacts)).catch((e) => setError(e.message));
  }, [contacts]);

  const refreshList = useCallback(async () => {
    const r = await api.messenger.conversations();
    setConversations(r.conversations);
    setMessengerState({ unread: r.conversations.reduce((s, c) => s + (c.muted ? 0 : c.unread), 0) });
    return r.conversations;
  }, []);

  const refreshActive = useCallback(async (id = activeRef.current) => {
    if (!id) return;
    const [d, m] = await Promise.all([api.messenger.conversation(id), api.messenger.messages(id)]);
    if (activeRef.current !== id) return;
    setDetails(d.conversation);
    setMessages((prev) => (prev.length && prev[0]?.conversationId === id ? mergeMessages(prev, m.messages) : m.messages));
    if (!olderLoaded.current) setHasMore(m.hasMore);
    if (d.conversation.unread > 0 && document.visibilityState === 'visible') {
      api.messenger.markRead(id).then(refreshList).catch(() => {});
    }
  }, [refreshList]);

  // Initial load.
  useEffect(() => {
    api.messenger.meta().then(setMeta).catch(() => {});
    refreshList().catch((e) => setError(e.message));
  }, [refreshList]);

  // Switching chats.
  useEffect(() => {
    setMessages([]);
    setDetails(null);
    setReplyTo(null);
    setEditing(null);
    setHasMore(false);
    stickToBottom.current = true;
    olderLoaded.current = false;
    if (!activeId) return;
    refreshActive(activeId).catch((e) => { setError(e.message); open(null); });
  }, [activeId]); // eslint-disable-line react-hooks/exhaustive-deps

  // Live updates: a cheap poll; reload only when something changed.
  useEffect(() => {
    let alive = true;
    let timer;
    const loop = async () => {
      try {
        const r = await api.messenger.poll(seqRef.current);
        if (!alive) return;
        if (r.changed) {
          const first = seqRef.current == null;
          seqRef.current = r.seq;
          setMessengerState({ seq: r.seq, unread: r.unread });
          if (!first) {
            await refreshList();
            await refreshActive();
          }
        }
      } catch { /* offline: keep trying */ }
      if (alive) timer = setTimeout(loop, document.visibilityState === 'visible' ? 2500 : 10000);
    };
    loop();
    return () => { alive = false; clearTimeout(timer); };
  }, [refreshList, refreshActive]);

  // Keep the view pinned to the newest message unless the user scrolled up.
  useEffect(() => {
    const el = listRef.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages]);

  const onScroll = async (e) => {
    const el = e.currentTarget;
    stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
    if (el.scrollTop < 60 && hasMore && !loadingOlder && messages.length) {
      setLoadingOlder(true);
      const before = el.scrollHeight;
      try {
        const r = await api.messenger.messages(activeId, messages[0].createdAt);
        olderLoaded.current = true;
        setMessages((prev) => [...r.messages.filter((m) => !prev.some((p) => p.id === m.id)), ...prev]);
        setHasMore(r.hasMore);
        requestAnimationFrame(() => { el.scrollTop = el.scrollHeight - before; });
      } catch (err) { setError(err.message); } finally { setLoadingOlder(false); }
    }
  };

  const replace = (msg) => setMessages((prev) => prev.map((m) => (m.id === msg.id ? msg : m)));

  const jumpTo = async (id) => {
    let el = document.getElementById(`msg-${id}`);
    if (!el) {
      // Load older pages until the message is on screen (max ~1000 messages).
      let list = messages;
      for (let i = 0; i < 20 && !list.some((m) => m.id === id) && list.length; i++) {
        const r = await api.messenger.messages(activeId, list[0].createdAt);
        if (!r.messages.length) break;
        list = [...r.messages, ...list];
        olderLoaded.current = true;
        setHasMore(r.hasMore);
      }
      stickToBottom.current = false;
      setMessages(list);
      await new Promise((r) => setTimeout(r, 50));
      el = document.getElementById(`msg-${id}`);
    }
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      setHighlight(id);
      setTimeout(() => setHighlight(null), 1800);
    } else showToast('That message is no longer available.');
    if (window.matchMedia('(max-width: 1100px)').matches) setSide(null);
  };

  const onAction = async (type, m) => {
    setError(null);
    try {
      if (type === 'jump') return jumpTo(m.id);
      if (type === 'reply') return setReplyTo(m);
      if (type === 'edit') { setReplyTo(null); return setEditing(m); }
      if (type === 'copy') { await navigator.clipboard.writeText(m.body || ''); return showToast('Copied'); }
      if (type === 'forward') return setForwarding(m);
      if (type.startsWith('react:')) return replace((await api.messenger.react(m.id, type.slice(6))).message);
      if (type === 'pin') { replace((await api.messenger.pin(m.id)).message); return showToast('Message pinned'); }
      if (type === 'unpin') { replace((await api.messenger.unpin(m.id)).message); return showToast('Message unpinned'); }
      if (type === 'unsend') {
        return setConfirm({ title: 'Unsend message', confirmText: 'Unsend', message: 'Unsend this message for everyone? Its text and attachments will be deleted.', action: async () => { replace((await api.messenger.unsend(m.id)).message); refreshList(); } });
      }
      if (type === 'remove') {
        return setConfirm({ title: 'Remove message', confirmText: 'Remove', message: `Remove ${m.sender?.name || 'this person'}'s message for everyone?`, action: async () => { replace((await api.messenger.remove(m.id)).message); refreshList(); } });
      }
      if (type === 'hide') {
        await api.messenger.hide(m.id);
        setMessages((prev) => prev.filter((x) => x.id !== m.id));
        refreshList();
      }
    } catch (err) {
      setError(err.message);
    }
  };

  const send = async ({ body, files, replyToId }) => {
    stickToBottom.current = true;
    const r = await api.messenger.send(activeId, { body, files, replyToId });
    setMessages((prev) => [...prev.filter((m) => m.id !== r.message.id), r.message]);
    setReplyTo(null);
    refreshList();
  };

  const saveEdit = async (m, body) => {
    replace((await api.messenger.edit(m.id, body)).message);
    setEditing(null);
  };

  const shownConversations = useMemo(() => {
    const term = filter.trim().toLowerCase();
    return (conversations || []).filter((c) => !term || c.title.toLowerCase().includes(term));
  }, [conversations, filter]);

  const active = details || conversations?.find((c) => c.id === activeId) || null;
  const rows = useMemo(() => buildRows(messages), [messages]);
  const participants = details?.participants || [];
  // Like other messengers: "Seen" only under my latest message the other person has read.
  const lastSeenId = useMemo(() => {
    if (active?.type !== 'direct') return null;
    for (let i = messages.length - 1; i >= 0; i--) {
      const m = messages[i];
      if (m.mine && m.kind === 'text' && seenBy(m, participants, me.id).length) return m.id;
    }
    return null;
  }, [messages, participants, active?.type, me.id]);

  // Images load after the text: keep the newest message in view meanwhile.
  useEffect(() => {
    const el = listRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => { if (stickToBottom.current) el.scrollTop = el.scrollHeight; });
    Array.from(el.children).forEach((c) => ro.observe(c));
    return () => ro.disconnect();
  }, [rows]);

  return (
    <div className={`msgr${activeId ? ' has-active' : ''}${side ? ' has-side' : ''}`}>
      {/* Conversation list */}
      <section className="msgr-list">
        <div className="msgr-list-head">
          <h2>Chats</h2>
          <button type="button" className="msgr-icon-btn accent" title="New message or group" onClick={() => { setNewChat(true); loadContacts(); }}><Icon name="plus" /></button>
        </div>
        <div className="msgr-list-search">
          <Icon name="search" size={15} />
          <input placeholder="Search chats" value={filter} onChange={(e) => setFilter(e.target.value)} />
        </div>
        <div className="msgr-list-items">
          {conversations == null && <p className="msgr-muted msgr-pad">Loading chats…</p>}
          {conversations && !shownConversations.length && <p className="msgr-muted msgr-pad">No chats found. Tap + to message someone.</p>}
          {shownConversations.map((c) => (
            <button key={c.id} type="button" className={`msgr-conv${c.id === activeId ? ' active' : ''}${c.unread && !c.muted ? ' unread' : ''}`} onClick={() => open(c.id)}>
              <Avatar conv={c} />
              <div className="msgr-conv-body">
                <div className="msgr-conv-top">
                  <span className="msgr-conv-title">{c.title}</span>
                  <span className="msgr-conv-time">{c.lastMessage ? listTime(c.lastMessage.createdAt) : ''}</span>
                </div>
                <div className="msgr-conv-bottom">
                  <span className="msgr-conv-preview">
                    {c.lastMessage
                      ? `${c.lastMessage.kind === 'system' ? '' : c.lastMessage.senderId === me.id ? 'You: ' : c.type !== 'direct' && c.lastMessage.senderName ? `${c.lastMessage.senderName.split(' ')[0]}: ` : ''}${c.lastMessage.preview}`
                      : c.type === 'everyone' ? 'Announcements and chat for all members' : 'No messages yet'}
                  </span>
                  {c.muted && <Icon name="bell-off" size={13} />}
                  {c.unread > 0 && !c.muted && <span className="msgr-badge">{c.unread > 99 ? '99+' : c.unread}</span>}
                </div>
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Chat */}
      <section
        className="msgr-chat"
        onDragOver={(e) => { if (active?.canPost && e.dataTransfer?.types?.includes('Files')) { e.preventDefault(); setDragging(true); } }}
        onDragLeave={(e) => { if (e.currentTarget === e.target) setDragging(false); }}
        onDrop={(e) => { e.preventDefault(); setDragging(false); if (active?.canPost && e.dataTransfer.files.length) setDropped(Array.from(e.dataTransfer.files)); }}
      >
        {!activeId && (
          <div className="msgr-empty">
            <Icon name="chat" size={48} />
            <h3>IVVHOA Messenger</h3>
            <p>Chat with officers and members, share photos and files, and pin important announcements. Messages reach both the officers' desktop app and the member website.</p>
            <button type="button" className="btn" onClick={() => { setNewChat(true); loadContacts(); }}>Start a conversation</button>
          </div>
        )}

        {activeId && active && (
          <>
            <header className="msgr-chat-head">
              <button type="button" className="msgr-icon-btn msgr-back" onClick={() => open(null)} title="Back to chats"><Icon name="back" /></button>
              <Avatar conv={active} size={38} />
              <div className="msgr-chat-title">
                <div>{active.title} {active.type === 'direct' && <RoleTag role={active.otherUser?.role} />}</div>
                <div className="msgr-muted">
                  {active.type === 'direct' ? ROLE_LABELS[active.otherUser?.role] : `${active.memberCount} people`}
                  {active.onlyAdminsPost ? ' · announcements only' : ''}
                </div>
              </div>
              <button type="button" className={`msgr-icon-btn${side === 'pinned' ? ' on' : ''}`} title="Pinned messages" onClick={() => setSide(side === 'pinned' ? null : 'pinned')}><Icon name="pin" /></button>
              <button type="button" className={`msgr-icon-btn${side === 'search' ? ' on' : ''}`} title="Search in chat" onClick={() => setSide(side === 'search' ? null : 'search')}><Icon name="search" /></button>
              <button type="button" className={`msgr-icon-btn${side === 'info' || side === 'files' ? ' on' : ''}`} title="Chat info, people and files" onClick={() => setSide(side === 'info' ? null : 'info')}><Icon name="info" /></button>
            </header>

            {error && <div className="msgr-error msgr-banner">{error} <button type="button" onClick={() => setError(null)}>×</button></div>}

            <div className="msgr-messages" ref={listRef} onScroll={onScroll}>
              {loadingOlder && <div className="msgr-system">Loading older messages…</div>}
              {!hasMore && messages.length > 0 && <div className="msgr-system">Beginning of the conversation</div>}
              {details && !messages.length && <div className="msgr-system">No messages yet. Say hello 👋</div>}
              {rows.map((row) => (row.type === 'day'
                ? <div key={row.key} className="msgr-day"><span>{row.label}</span></div>
                : (
                  <MessageBubble
                    key={row.key}
                    row={row}
                    conv={active}
                    showSeen={row.message.id === lastSeenId}
                    me={me}
                    reactions={meta.reactions}
                    onAction={onAction}
                    onOpenImage={setLightbox}
                    highlight={highlight === row.message.id}
                  />
                )))}
            </div>

            {dragging && <div className="msgr-drop">Drop files to attach</div>}

            <Composer
              conv={active}
              meta={meta}
              replyTo={replyTo}
              editing={editing}
              onCancelReply={() => setReplyTo(null)}
              onCancelEdit={() => setEditing(null)}
              onSend={send}
              onSaveEdit={saveEdit}
              droppedFiles={dropped}
              onFilesConsumed={() => setDropped(null)}
            />
          </>
        )}
      </section>

      {side && details && (
        <SidePanel
          conv={details}
          me={me}
          tab={side}
          setTab={setSide}
          onClose={() => setSide(null)}
          onJump={jumpTo}
          onOpenImage={setLightbox}
          contacts={contacts}
          loadContacts={loadContacts}
          onChanged={async () => { await refreshList(); await refreshActive(); }}
          onLeft={async () => { setSide(null); open(null); await refreshList(); }}
        />
      )}

      {newChat && (
        <NewChatModal
          contacts={contacts}
          onClose={() => setNewChat(false)}
          onOpened={async (conv) => { setNewChat(false); await refreshList(); open(conv.id); }}
        />
      )}
      {forwarding && (
        <ForwardModal
          message={forwarding}
          conversations={conversations || []}
          onClose={() => setForwarding(null)}
          onDone={() => { setForwarding(null); showToast('Message forwarded'); refreshList(); }}
        />
      )}
      {lightbox && (
        <div className="msgr-lightbox" onClick={() => setLightbox(null)} role="dialog" aria-label={lightbox.file.filename}>
          <img src={lightbox.url} alt={lightbox.file.filename} onClick={(e) => e.stopPropagation()} />
          <div className="msgr-lightbox-bar" onClick={(e) => e.stopPropagation()}>
            <span>{lightbox.file.filename}</span>
            <button type="button" className="btn-outline" onClick={() => downloadMessengerFile(lightbox.file.id, lightbox.file.filename)}>Download</button>
            <button type="button" className="btn-outline" onClick={() => setLightbox(null)}>Close</button>
          </div>
        </div>
      )}
      <DeleteConfirmationModal
        isOpen={!!confirm}
        title={confirm?.title}
        message={confirm?.message}
        confirmText={confirm?.confirmText}
        onClose={() => setConfirm(null)}
        onConfirm={() => confirm?.action().catch((e) => setError(e.message))}
      />
      {toast && <div className="msgr-toast">{toast}</div>}
    </div>
  );
}
