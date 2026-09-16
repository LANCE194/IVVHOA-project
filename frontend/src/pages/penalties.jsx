import React, { useEffect, useState } from "react";
import { api } from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import { isAdmin, canManagePayments } from "../utils/permissions.js";
import { filterPenaltiesByQuery, buildPenaltyGroups, getMemberStatus } from "../utils/penaltyList.js";

import PaginationBar from "../components/PaginationBar.jsx";
import DeleteConfirmationModal from "../components/DeleteConfirmationModal.jsx";
import RecordPaymentModal from "../components/RecordPaymentModal.jsx";
import {
  mapAbsenceToPenaltyRow,
  mapPenaltyToRow,
} from "../utils/absenceRow.js";

const PAGE_SIZE = 10;

const PALETTE = {
  fieldBg: "#241b13",
  fieldBorder: "1px solid rgba(255, 190, 120, 0.18)",
  text: "#f1e7d8",
  placeholder: "rgba(241, 231, 216, 0.45)",
};

function StyledSelect({ value, onChange, children, style }) {
  return (
    <div style={{ position: "relative", ...style }}>
      <select
        value={value}
        onChange={onChange}
        style={{
          appearance: "none",
          WebkitAppearance: "none",
          MozAppearance: "none",
          width: "100%",
          background: PALETTE.fieldBg,
          border: PALETTE.fieldBorder,
          borderRadius: 10,
          color: PALETTE.text,
          padding: "10px 34px 10px 14px",
          fontSize: 14,
          cursor: "pointer",
        }}
      >
        {children}
      </select>
      <span
        style={{
          position: "absolute",
          right: 14,
          top: "50%",
          transform: "translateY(-50%)",
          pointerEvents: "none",
          color: PALETTE.placeholder,
          fontSize: 11,
        }}
      >
        ▾
      </span>
    </div>
  );
}



function PaymentRow({ payment, penaltyAmount, cumulativePaid, onVoid }) {
  const canPay = canManagePayments(useAuth().user);
  const isPaid = cumulativePaid >= penaltyAmount;
  return (
    <tr>
      <td></td>
      <td style={{ paddingLeft: 56, fontSize: 13 }}>
        <span style={{ fontWeight: 600 }}>₱{Number(payment.amount).toFixed(2)}</span>
      </td>
      <td>
        {isPaid
          ? <span style={{ fontSize: 12, fontWeight: 600, color: "var(--ivgva-success, #22c55e)" }}>Paid</span>
          : <span style={{ fontSize: 12, color: "var(--ivgva-amber, #f59e0b)" }}>Partially Paid</span>
        }
      </td>
      <td style={{ textTransform: "capitalize", fontSize: 13 }}>{payment.method ? payment.method.replace("_", " ") : "—"}</td>
      <td style={{ fontSize: 12, color: "var(--ivgva-muted)" }}>{payment.created_at ? new Date(payment.created_at).toLocaleDateString() : "—"}</td>
      <td>
        {canPay && (
          <button
            className="btn-outline"
            style={{ padding: "0.2em 0.7em", fontSize: "0.857em", color: "var(--ivgva-red)", borderColor: "var(--ivgva-red)" }}
            onClick={() => onVoid(payment)}
          >
            Void
          </button>
        )}
      </td>
    </tr>
  );
}

export default function Penalties() {
  const { user } = useAuth();
  const admin = isAdmin(user);
  const canPay = canManagePayments(user);
  const [penalties, setPenalties] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [selectedSessionId, setSelectedSessionId] = useState("");
  const [error, setError] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [showingAbsences, setShowingAbsences] = useState(false);
  const [query, setQuery] = useState("");
  const [expandedMembers, setExpandedMembers] = useState(new Set());
  const [expandedSessions, setExpandedSessions] = useState(new Set());
  const [payments, setPayments] = useState({});
  const [voidModal, setVoidModal] = useState(null);
  const [voidPaymentModal, setVoidPaymentModal] = useState(null);
  const [showAddModal, setShowAddModal] = useState(false);
  const [showRecordPaymentModal, setShowRecordPaymentModal] = useState(false);

  async function load() {
    try {
      if (selectedSessionId) {
        const sess = sessions.find((s) => s.id === selectedSessionId);
        const { absences } = await api.sessionAbsences(selectedSessionId);
        const normalized = absences.map((a) => mapAbsenceToPenaltyRow(a, sess?.name));
        setPenalties(normalized);
        setShowingAbsences(true);
      } else {
        const { penalties } = await api.listPenalties({
          sessionId: selectedSessionId || undefined,
        });
        const normalized = penalties.map(mapPenaltyToRow);
        setPenalties(normalized);
        setShowingAbsences(false);
      }
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    setCurrentPage(1);
    setExpandedMembers(new Set());
    setExpandedSessions(new Set());
    setPayments({});
    load();
  }, [selectedSessionId]);

  useEffect(() => {
    api
      .listSessions()
      .then((d) => setSessions(d.sessions || []))
      .catch((err) => setError(err.message));
  }, []);

  const filteredPenalties = filterPenaltiesByQuery(penalties, query);
  const totalPages = Math.max(1, Math.ceil(filteredPenalties.length / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const startIndex = (safePage - 1) * PAGE_SIZE;
  const pagePenalties = filteredPenalties.slice(startIndex, startIndex + PAGE_SIZE);

  const penaltyGroups = buildPenaltyGroups(pagePenalties);

  const toggleMember = (memberId) => {
    setExpandedMembers((prev) => {
      const next = new Set(prev);
      if (next.has(memberId)) {
        next.delete(memberId);
      } else {
        next.add(memberId);
      }
      return next;
    });
  };

  const toggleSession = (key) => {
    setExpandedSessions((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  };

  async function fetchPaymentsForVisiblePenalties() {
    const allPenaltyIds = [];
    penaltyGroups.forEach((group) => {
      if (expandedMembers.has(group.memberId)) {
        group.sessions.forEach((session) => {
          const sessionKey = `${group.memberId}:${session.sessionKey}`;
          if (expandedSessions.has(sessionKey)) {
            session.items.forEach((p) => {
              if (p.id && !p.isAbsenceWithoutPenalty) {
                allPenaltyIds.push(p.id);
              }
            });
          }
        });
      }
    });
    if (!allPenaltyIds.length) return;
    try {
      const { payments: data } = await api.penaltyPayments(allPenaltyIds);
      const map = {};
      data.forEach((pm) => {
        if (!map[pm.penalty_id]) map[pm.penalty_id] = [];
        map[pm.penalty_id].push(pm);
      });
      setPayments((prev) => ({ ...prev, ...map }));
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    fetchPaymentsForVisiblePenalties();
  }, [expandedSessions]);

  const handleVoid = async (penalty) => {
    setError(null);
    try {
      await api.deletePenalty(penalty.id);
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setVoidModal(null);
    }
  };

  const handleVoidPayment = async (payment) => {
    setError(null);
    try {
      await api.voidPenaltyPayment(payment.id);
      await load();
      await fetchPaymentsForVisiblePenalties();
    } catch (err) {
      setError(err.message);
    } finally {
      setVoidPaymentModal(null);
    }
  };

  const sessionName = selectedSessionId
    ? sessions.find((s) => s.id === selectedSessionId)?.name
    : undefined;

  return (
    <div style={{ padding: 24, maxWidth: 1000, margin: "0 auto" }}>
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        <h1 style={{ margin: 0, fontSize: 18 }}>
          {selectedSessionId ? `Penalties — ${sessionName}` : "Penalties"}
        </h1>
        <div
          style={{
            display: "flex",
            gap: 10,
            alignItems: "center",
            flexWrap: "wrap",
          }}
        >
          <StyledSelect
            value={selectedSessionId}
            onChange={(e) => {
              setSelectedSessionId(e.target.value);
              setCurrentPage(1);
            }}
            style={{ width: 200 }}
          >
            <option value="">All events</option>
            {sessions.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </StyledSelect>
          {canPay && (
            <button className="btn" onClick={() => setShowRecordPaymentModal(true)}>
              Record Payment
            </button>
          )}
        </div>
      </div>

      {error && <p style={{ color: "var(--ivgva-red)" }}>{error}</p>}

      <div style={{ display: "flex", gap: 10, marginBottom: 16, alignItems: "center", flexWrap: "wrap" }}>
        <input
          className="input"
          placeholder="Search by member name…"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setCurrentPage(1); }}
          style={{ maxWidth: 320 }}
        />
        <span style={{ fontSize: 13, color: "var(--ivgva-muted)" }}>{filteredPenalties.length} penalty(ies)</span>
      </div>

      <div className="table-wrapper" style={{ marginTop: 24 }}>
        <table className="table" style={{ minWidth: 800 }}>
          <thead>
            <tr>
              <th>Member</th>
              <th>Summary</th>
              <th>Status</th>
              <th>Method</th>
              <th>Date</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {penaltyGroups.map((group) => {
              const isExpanded = expandedMembers.has(group.memberId);
              return (
                <React.Fragment key={group.memberId}>
                  <tr
                    style={{ cursor: "pointer", backgroundColor: "var(--ivgva-surface-muted)" }}
                    onClick={() => toggleMember(group.memberId)}
                  >
                    <td style={{ fontWeight: 700, whiteSpace: "nowrap" }}>
                      <span style={{ display: "inline-block", width: 18, fontSize: 11, color: "var(--ivgva-muted)", textAlign: "center" }}>
                        {isExpanded ? "▼" : "▶"}
                      </span>
                      {group.fullName}
                    </td>
                    <td style={{ fontSize: 13, color: "var(--ivgva-muted)" }}>
                      ₱{group.totalPaid.toFixed(2)} paid / ₱{group.totalAmount.toFixed(2)} total
                    </td>
                    <td>
                      {(() => {
                        const remaining = group.totalAmount - group.totalPaid;
                        if (remaining <= 0) {
                          return <span style={{ fontSize: 12, fontWeight: 600, color: "var(--ivgva-success, #22c55e)" }}>Paid</span>;
                        }
                        const statusKey = getMemberStatus(group.totalPaid, group.totalAmount);
                        const color = statusKey === "unpaid" ? "#f87171" : "#fbbf24";
                        return <span style={{ fontSize: 12, fontWeight: 600, color }}>₱{remaining.toFixed(2)} left</span>;
                      })()}
                    </td>
                    <td></td>
                    <td></td>
                    <td></td>
                  </tr>
                  {isExpanded && group.sessions.map((session) => {
                    const sessionKey = `${group.memberId}:${session.sessionKey}`;
                    const isSessionExpanded = expandedSessions.has(sessionKey);
                    const sessionRemaining = session.totalAmount - session.totalPaid;
                    return (
                      <React.Fragment key={sessionKey}>
                        <tr
                          style={{ cursor: "pointer", backgroundColor: "var(--ivgva-surface, rgba(0,0,0,0.1))" }}
                          onClick={() => toggleSession(sessionKey)}
                        >
                          <td style={{ paddingLeft: 36, fontWeight: 600, fontSize: 13 }}>
                            <span style={{ display: "inline-block", width: 18, fontSize: 11, color: "var(--ivgva-muted)", textAlign: "center" }}>
                              {isSessionExpanded ? "▼" : "▶"}
                            </span>
                            {session.sessionName}
                          </td>
                          <td style={{ fontSize: 13 }}>
                            ₱{session.totalPaid.toLocaleString()} / ₱{session.totalAmount.toLocaleString()}
                          </td>
                          <td>
                            {sessionRemaining <= 0
                              ? <span style={{ fontSize: 12, fontWeight: 600, color: "var(--ivgva-success, #22c55e)" }}>Paid</span>
                              : <span style={{ fontSize: 12, fontWeight: 600, color: "var(--ivgva-amber, #f59e0b)" }}>₱{sessionRemaining.toLocaleString()} left</span>
                            }
                          </td>
                          <td></td>
                          <td></td>
                          <td></td>
                        </tr>
                        {isSessionExpanded && (() => {
                          const penaltyPayments = session.items.flatMap((p) => payments[p.id] || []);
                          let cumulativePaid = 0;
                          return session.items.map((p) => {
                            const itemPayments = payments[p.id] || [];
                            return itemPayments.map((pm) => {
                              cumulativePaid += Number(pm.amount);
                              return (
                                <PaymentRow
                                  key={pm.id}
                                  payment={pm}
                                  penaltyAmount={p.amount}
                                  cumulativePaid={cumulativePaid}
                                  onVoid={(pay) => setVoidPaymentModal(pay)}
                                />
                              );
                            });
                          });
                        })()}
                      </React.Fragment>
                    );
                  })}
                </React.Fragment>
              );
            })}
            {penalties.length === 0 && (
              <tr>
                <td colSpan={6} className="table-empty">
                  No penalties found.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <PaginationBar
        currentPage={safePage}
        totalPages={totalPages}
        onPageChange={setCurrentPage}
      />

      {showRecordPaymentModal && (
        <RecordPaymentModal
          onClose={() => setShowRecordPaymentModal(false)}
          onSubmit={async (penaltyId, paymentData) => {
            await api.payPenalty(penaltyId, paymentData);
            await load();
          }}
        />
      )}

      {voidModal && (
        <DeleteConfirmationModal
          isOpen
          title="Void Penalty"
          message={`Are you sure you want to void this ₱${voidModal.amount.toFixed(2)} penalty for ${voidModal.fullName}? This penalty will be excluded from all totals and reports.`}
          confirmText="Void Penalty"
          cancelText="Cancel"
          onClose={() => setVoidModal(null)}
          onConfirm={() => handleVoid(voidModal)}
        />
      )}

      {voidPaymentModal && (
        <DeleteConfirmationModal
          isOpen
          title="Void Payment"
          message={`Are you sure you want to void this ₱${Number(voidPaymentModal.amount).toFixed(2)} payment? The penalty balance will be updated.`}
          confirmText="Void Payment"
          cancelText="Cancel"
          onClose={() => setVoidPaymentModal(null)}
          onConfirm={() => handleVoidPayment(voidPaymentModal)}
        />
      )}

      {showingAbsences && (
        <div
          style={{
            marginTop: 24,
            padding: 16,
            background: "rgba(251,191,36,0.1)",
            borderRadius: 8,
            border: "1px solid #d97706",
          }}
        >
          <p style={{ margin: 0, fontSize: 13, color: "#d97706" }}>
            {penalties.length} absent member(s) shown for{" "}
            {sessionName || "this event"}
          </p>
        </div>
      )}
    </div>
  );
}
