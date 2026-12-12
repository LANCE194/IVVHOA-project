import React, { useEffect, useState } from 'react';
import { api } from '../api/client.js';
import { useAuth } from '../context/AuthContext.jsx';
import { isAdmin } from '../utils/permissions.js';
import { filterMembersByQuery } from '../utils/memberList.js';
import { mapMemberToForm, mapMemberFormToApiPayload } from '../utils/memberForm.js';
import PaginationBar from '../components/PaginationBar.jsx';
import { PrintAllView } from '../components/PrintAllQr.jsx';
import DeleteConfirmationModal from '../components/DeleteConfirmationModal.jsx';
import AddMemberModal from '../components/AddMemberModal.jsx';
import QrViewModal from '../components/QrViewModal.jsx';
import MemberProfileModal from '../components/MemberProfileModal.jsx';
import ImportMembersModal from '../components/ImportMembersModal.jsx';

const PAGE_SIZE = 10;

export default function MembersList() {
  const { user } = useAuth();
  const admin = isAdmin(user);
  const [members, setMembers] = useState([]);
  const [error, setError] = useState(null);
  const [creating, setCreating] = useState(false);
  const [deletingId, setDeletingId] = useState(null);
  const [deletingAll, setDeletingAll] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [printAllEntries, setPrintAllEntries] = useState(null);
  const [loadingAll, setLoadingAll] = useState(false);
  const [showAddMember, setShowAddMember] = useState(false);
  const [showDeleteAllConfirm, setShowDeleteAllConfirm] = useState(false);
  const [showDeleteAllConfirm2, setShowDeleteAllConfirm2] = useState(false);
  const [viewQrMember, setViewQrMember] = useState(null);
  const [viewQrData, setViewQrData] = useState(null);
  const [viewProfileId, setViewProfileId] = useState(null);
  const [editingMember, setEditingMember] = useState(null);
  const [query, setQuery] = useState('');
  const [showImport, setShowImport] = useState(false);
  const [notice, setNotice] = useState(null);
  const [emailingQr, setEmailingQr] = useState(false);

  async function handleEmailAllQr() {
    const withEmail = members.filter((m) => m.status === 'active' && m.email).length;
    if (!withEmail) {
      setNotice('No active members have an email address on file.');
      return;
    }
    if (!window.confirm(`Email QR passes to ${withEmail} member(s) with an email address?`)) return;
    setEmailingQr(true);
    setError(null);
    setNotice(null);
    try {
      const r = await api.emailAllQr();
      setNotice(`Sent ${r.sent} of ${r.eligible} QR pass email(s).${r.failures.length ? ` ${r.failures[0].reason}` : ''}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setEmailingQr(false);
    }
  }

  async function handleMessengerAllQr() {
    if (!window.confirm('Send every member who has a member login their QR pass as a Messenger chat message?')) return;
    setEmailingQr(true);
    setError(null);
    setNotice(null);
    try {
      const r = await api.messengerQrAll();
      setNotice(`Sent ${r.sent} of ${r.eligible} QR pass(es) through Messenger.${r.failures.length ? ` ${r.failures[0].reason}` : ''}${r.eligible === 0 ? ' Create member logins first (User Accounts).' : ''}`);
    } catch (err) {
      setError(err.message);
    } finally {
      setEmailingQr(false);
    }
  }

  async function load() {
    try {
      const { members } = await api.listMembers();
      setMembers(members);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => { load(); }, []);

  async function handleCreate(formData) {
    setCreating(true);
    setError(null);
    try {
      await api.createMember(formData);
      setCurrentPage(1);
      await load();
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setCreating(false);
    }
  }

  async function handleUpdate(formData) {
    if (!editingMember) return;
    setCreating(true);
    setError(null);
    try {
      await api.updateMember(editingMember.id, mapMemberFormToApiPayload(formData));
      await load();
    } catch (err) {
      setError(err.message);
      throw err;
    } finally {
      setCreating(false);
    }
  }

  async function handleViewQr(member) {
    setViewQrMember(member);
    setViewQrData(null);
    try {
      const { qrCode } = await api.getQr(member.id);
      setViewQrData(qrCode);
    } catch {
      setViewQrData(null);
    }
  }

  async function handleDeletePermanently(memberId) {
    setDeletingId(memberId);
    setError(null);
    try {
      await api.deleteMember(memberId);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setDeletingId(null);
    }
  }

  async function handlePrintAllQr() {
    setLoadingAll(true);
    setError(null);
    try {
      const results = await Promise.all(
        members.map(async (m) => {
          try {
            const d = await api.getQr(m.id);
            return { member: m, qr: d.qrCode };
          } catch {
            return { member: m, qr: null };
          }
        })
      );
      setPrintAllEntries(results);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoadingAll(false);
    }
  }

  async function handleDeleteAll() {
    setDeletingAll(true);
    setError(null);
    try {
      await api.deleteAllMembers();
      setCurrentPage(1);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setDeletingAll(false);
    }
  }

  if (printAllEntries) {
    return (
      <div className="page page-wide">
        <h1 className="qr-print-hide-on-print">Members</h1>
        {error && <p className="qr-print-hide-on-print" style={{ color: 'var(--ivgva-red)' }}>{error}</p>}
        <PrintAllView entries={printAllEntries} onClose={() => setPrintAllEntries(null)} />
      </div>
    );
  }

  const filteredMembers = filterMembersByQuery(members, query);
  const totalPages = Math.max(1, Math.ceil(filteredMembers.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * PAGE_SIZE;
  const visibleMembers = filteredMembers.slice(startIndex, startIndex + PAGE_SIZE);

  return (
    <div className="page page-wide">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20 }}>
        <h1 style={{ margin: 0 }}>Members</h1>
      </div>

      {error && <p style={{ color: 'var(--ivgva-red)' }}>{error}</p>}

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 16, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flex: '1 1 260px', minWidth: 0 }}>
          <input
            className="input"
            placeholder="Search members…"
            value={query}
            onChange={(e) => { setQuery(e.target.value); setCurrentPage(1); }}
            style={{ maxWidth: 320, minWidth: 0 }}
          />
         <span style={{fontSize: 13, color: 'var(--ivgva-muted)', whiteSpace: 'nowrap' }}>{filteredMembers.length} member(s)</span>
        </div>
        <div className="action-bar" style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          {admin && members.length > 0 && (
            <button
              className="btn-outline"
              onClick={handlePrintAllQr}
              disabled={loadingAll}
            >
              {loadingAll ? 'Loading…' : 'Print All QR Codes'}
            </button>
          )}
          {admin && members.length > 0 && (
            <button
              className="btn-outline"
              style={{ color: 'var(--ivgva-red)', borderColor: 'var(--ivgva-red)' }}
              onClick={() => setShowDeleteAllConfirm(true)}
              disabled={deletingAll}
            >
              {deletingAll ? 'Deleting all…' : `Delete All Members (${members.length})`}
            </button>
          )}
          {admin && members.length > 0 && (
            <button className="btn-outline" onClick={handleEmailAllQr} disabled={emailingQr}>
              {emailingQr ? 'Sending…' : 'Email QR Passes'}
            </button>
          )}
          {admin && members.length > 0 && (
            <button className="btn-outline" onClick={handleMessengerAllQr} disabled={emailingQr}>
              {emailingQr ? 'Sending…' : 'Send QR Passes via Messenger'}
            </button>
          )}
          {admin && (
            <button className="btn-outline" onClick={() => setShowImport(true)}>
              Import from Excel/CSV
            </button>
          )}
          {admin && (
            <button className="btn" onClick={() => setShowAddMember(true)}>
              + Add Member
            </button>
          )}
        </div>
      </div>

      {notice && <p style={{ fontSize: 13, color: 'var(--ivgva-success)' }}>{notice}</p>}

      <ImportMembersModal
        isOpen={showImport}
        onClose={() => setShowImport(false)}
        onImported={() => { setCurrentPage(1); load(); }}
      />

      <AddMemberModal
        isOpen={showAddMember}
        onClose={() => setShowAddMember(false)}
        onConfirm={handleCreate}
      />

      <AddMemberModal
        isOpen={editingMember !== null}
        onClose={() => setEditingMember(null)}
        onConfirm={handleUpdate}
        memberId={editingMember?.id}
        initialValues={editingMember ? mapMemberToForm(editingMember) : undefined}
      />

      <MemberProfileModal
        isOpen={viewProfileId !== null}
        onClose={() => setViewProfileId(null)}
        memberId={viewProfileId}
      />

      <QrViewModal
        isOpen={viewQrMember !== null}
        onClose={() => {
          setViewQrMember(null);
          setViewQrData(null);
        }}
        member={viewQrMember}
        qr={viewQrData}
      />

      <DeleteConfirmationModal
        isOpen={showDeleteAllConfirm}
        onClose={() => setShowDeleteAllConfirm(false)}
        onConfirm={() => {
          setShowDeleteAllConfirm(false);
          setShowDeleteAllConfirm2(true);
        }}
        title="Delete All Members"
        message={`Permanently delete ALL ${members.length} member(s)? This also deletes their attendance, penalties, and QR codes. This cannot be undone.`}
        confirmText="Continue"
      />

      <DeleteConfirmationModal
        isOpen={showDeleteAllConfirm2}
        onClose={() => setShowDeleteAllConfirm2(false)}
        onConfirm={handleDeleteAll}
        title="Are You Absolutely Sure?"
        message="This really cannot be undone."
        confirmText="Delete All"
      />

      <div className="table-wrapper">
        <table className="table table-stack">
          <thead>
            <tr>
              <th>Member</th>
              <th>Phone</th>
              <th>Email</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {visibleMembers.map((m) => (
              <tr key={m.id}>
                <td>
                  <strong>{m.full_name}</strong>
                  <p style={{ margin: '2px 0 0', fontSize: 13, color: 'var(--ivgva-muted)' }}>{m.address || '—'}</p>
                </td>
                <td>{m.phone || '—'}</td>
                <td>{m.email || '—'}</td>
                <td>
                  <span className={m.status === 'active' ? 'badge-flat badge-flat-success' : 'badge-flat badge-flat-default'}>
                    {m.status || 'active'}
                  </span>
                </td>
                <td>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {admin && (
                      <button className="btn-outline" style={{ padding: '0.2em 0.7em', fontSize: '0.857em', flexShrink: 0 }} onClick={() => handleViewQr(m)}>
                        QR View
                      </button>
                    )}
                    <button className="btn-outline" style={{ padding: '0.2em 0.7em', fontSize: '0.857em', flexShrink: 0 }} onClick={() => setViewProfileId(m.id)}>
                      View Profile
                    </button>
                    {admin && (
                      <button className="btn-outline" style={{ padding: '0.2em 0.7em', fontSize: '0.857em', flexShrink: 0 }} onClick={() => setEditingMember(m)}>
                        Edit
                      </button>
                    )}
                    {admin && (
                      <button
                        className="btn-outline"
                        style={{ padding: '0.2em 0.7em', fontSize: '0.857em', flexShrink: 0, color: 'var(--ivgva-red)', borderColor: 'var(--ivgva-red)' }}
                        onClick={() => setDeletingId(m.id)}
                        disabled={deletingId === m.id}
                      >
                        {deletingId === m.id ? 'Deleting…' : 'Delete'}
                      </button>
                    )}
                    <DeleteConfirmationModal
                      isOpen={deletingId === m.id}
                      onClose={() => setDeletingId(null)}
                      onConfirm={() => handleDeletePermanently(m.id)}
                      title="Delete Member"
                      message={`Permanently delete "${m.full_name}"? This also deletes their attendance, penalties, and QR codes. This cannot be undone.`}
                    />
                  </div>
                </td>
              </tr>
            ))}
            {visibleMembers.length === 0 && (
              <tr><td colSpan={5} className="table-empty">No members yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <PaginationBar
        currentPage={safePage}
        totalPages={totalPages}
        onPageChange={setCurrentPage}
      />
    </div>
  );
}