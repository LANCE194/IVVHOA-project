import React, { useEffect, useState } from "react";
import { api } from "../api/client.js";
import { filterPenaltiesByQuery } from "../utils/penaltyList.js";
import PaymentModal from "../components/PaymentModal.jsx";
import PaginationBar from "../components/PaginationBar.jsx";
import DeleteConfirmationModal from "../components/DeleteConfirmationModal.jsx";
import {
  mapAbsenceToPenaltyRow,
  mapPenaltyToRow,
  getAbsenceRowActions,
} from "../utils/absenceRow.js";

const PAGE_SIZE = 10;

const PALETTE = {
  fieldBg: "#241b13",
  fieldBorder: "1px solid rgba(255, 190, 120, 0.18)",
  fieldBorderFocus: "1px solid var(--ivgva-border)",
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

const PENALTY_STATUS = {
  unpaid: {
    label: "Unpaid",
    color: "#f87171",
    bg: "rgba(248, 113, 113, 0.14)",
    border: "#dc2626",
  },
  partial: {
    label: "Partial",
    color: "#fbbf24",
    bg: "rgba(251, 191, 36, 0.14)",
    border: "#d97706",
  },
  paid: {
    label: "Paid",
    color: "#4ade80",
    bg: "rgba(74, 222, 128, 0.14)",
    border: "#15803d",
  },
};

function PenaltyStatusBadge({ status }) {
  const s = PENALTY_STATUS[status] || PENALTY_STATUS.unpaid;
  const flatClass =
    status === "paid"
      ? "badge-flat badge-flat-success"
      : status === "partial"
        ? "badge-flat badge-flat-warning"
        : "badge-flat badge-flat-danger";
  return <span className={flatClass}>{s.label}</span>;
}

export default function Penalties() {
  const [penalties, setPenalties] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [filter, setFilter] = useState("");
  const [selectedSessionId, setSelectedSessionId] = useState("");
  const [error, setError] = useState(null);
  const [activePenalty, setActivePenalty] = useState(null);
  const [confirmRemovePenalty, setConfirmRemovePenalty] = useState(null);
  const [waiving, setWaiving] = useState(null);
  const [waiveReason, setWaiveReason] = useState("");
  const [waiveBusy, setWaiveBusy] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [showingAbsences, setShowingAbsences] = useState(false);
  const [query, setQuery] = useState("");

  async function load() {
    try {
      if (selectedSessionId) {
        const { absences } = await api.sessionAbsences(selectedSessionId);
        const normalized = absences.map(mapAbsenceToPenaltyRow);
        setPenalties(normalized);
        setShowingAbsences(true);
      } else {
        const { penalties } = await api.listPenalties({
          status: filter || undefined,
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
    load();
  }, [filter, selectedSessionId]);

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

  const penaltyGroups = [];
  const groupByMember = new Map();
  for (const p of pagePenalties) {
    let group = groupByMember.get(p.member_id);
    if (!group) {
      group = { memberId: p.member_id, fullName: p.fullName, items: [] };
      groupByMember.set(p.member_id, group);
      penaltyGroups.push(group);
    }
    group.items.push(p);
  }

  const sessionName = selectedSessionId
    ? sessions.find((s) => s.id === selectedSessionId)?.name
    : undefined;

  return (
    <div style={{ padding: 24, maxWidth: 1000, margin: "0 auto",}}>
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
          <StyledSelect
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            style={{ width: 140 }}
          >
            <option value="">All statuses</option>
            <option value="unpaid">Unpaid</option>
            <option value="partial">Partial</option>
            <option value="paid">Paid</option>
            <option value="waived">Waived</option>
          </StyledSelect>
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
              <th>Amount</th>
              <th>Paid</th>
              <th>Status</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {penaltyGroups.map((group) => {
              return group.items.map((p, i) => {
                const actions = getAbsenceRowActions(p);
                return (
                  <tr key={p.id}>
                    {i === 0 && (
                      <td
                        rowSpan={group.items.length}
                        style={{
                          fontWeight: 600,
                          whiteSpace: "nowrap",
                          verticalAlign: "top",
                        }}
                        title={group.fullName}
                      >
                        {group.fullName}
                      </td>
                    )}
                    <td>₱{p.amount}</td>
                    <td>₱{p.amount_paid}</td>
                    <td>
                      <PenaltyStatusBadge status={p.status} />
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: 6, flexWrap: "nowrap" }}>
                        {actions.canPay && (
                          <button
                            className="btn"
                            style={{ padding: "0.2em 0.7em", fontSize: "0.857em", flexShrink: 0 }}
                            onClick={() => setActivePenalty(p)}
                          >
                            Pay
                          </button>
                        )}
                        {actions.canPay && p.status === "unpaid" && (
                          <button
                            className="btn-outline"
                            style={{ padding: "0.2em 0.7em", fontSize: "0.857em", flexShrink: 0 }}
                            onClick={() => { setWaiving(p); setWaiveReason(""); }}
                            title="Excuse this penalty (e.g. approved absence)"
                          >
                            Waive
                          </button>
                        )}
                        {actions.canRemove && (
                          <button
                            className="btn-outline"
                            style={{ padding: "0.2em 0.7em", fontSize: "0.857em", flexShrink: 0, color: "var(--ivgva-red)", borderColor: "var(--ivgva-red)" }}
                            onClick={() => setConfirmRemovePenalty(p)}
                          >
                            Remove
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              });
            })}
            {penalties.length === 0 && (
              <tr>
                <td colSpan={5} className="table-empty">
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

      {activePenalty && (
        <PaymentModal
          penalty={activePenalty}
          onClose={() => setActivePenalty(null)}
          onSubmit={async (payment) => {
            await api.recordPayment(payment);
            await load();
          }}
        />
      )}

      {confirmRemovePenalty && (
        <DeleteConfirmationModal
          isOpen
          title="Remove Penalty"
          message={`Remove this ₱${confirmRemovePenalty.amount} penalty for ${confirmRemovePenalty.fullName} from this list? It will still appear in ${confirmRemovePenalty.fullName}'s own record and balance.`}
          confirmText="Remove"
          cancelText="Cancel"
          onClose={() => setConfirmRemovePenalty(null)}
          onConfirm={async () => {
            setError(null);
            try {
              await api.deletePenalty(confirmRemovePenalty.id);
              await load();
            } catch (err) {
              setError(err.message);
            } finally {
              setConfirmRemovePenalty(null);
            }
          }}
        />
      )}

      {waiving && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 100, padding: 16 }}
          onMouseDown={(e) => e.target === e.currentTarget && !waiveBusy && setWaiving(null)}>
          <form
            className="card"
            style={{ width: "min(440px, 100%)", margin: 0 }}
            onSubmit={async (e) => {
              e.preventDefault();
              if (!waiveReason.trim()) return;
              setWaiveBusy(true);
              setError(null);
              try {
                await api.waivePenalty(waiving.id, waiveReason.trim());
                setWaiving(null);
                await load();
              } catch (err) {
                setError(err.message);
              } finally {
                setWaiveBusy(false);
              }
            }}
          >
            <h3 style={{ marginTop: 0 }}>Waive penalty</h3>
            <p style={{ fontSize: 13, color: "var(--ivgva-muted)" }}>
              Excuse the ₱{waiving.amount} penalty for {waiving.fullName}. The reason is saved in the audit log.
            </p>
            <textarea className="input" rows={3} autoFocus maxLength={500} placeholder="Reason (e.g. approved leave, medical certificate)"
              value={waiveReason} onChange={(e) => setWaiveReason(e.target.value)} style={{ width: "100%", resize: "vertical" }} />
            <div style={{ display: "flex", gap: 8, justifyContent: "flex-end", marginTop: 12 }}>
              <button type="button" className="btn-outline" onClick={() => setWaiving(null)} disabled={waiveBusy}>Cancel</button>
              <button type="submit" className="btn" disabled={waiveBusy || !waiveReason.trim()}>{waiveBusy ? "Saving…" : "Waive penalty"}</button>
            </div>
          </form>
        </div>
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