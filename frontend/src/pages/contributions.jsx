import React, { useEffect, useState } from "react";
import { api } from "../api/client.js";
import { useAuth } from "../context/AuthContext.jsx";
import { isAdmin } from "../utils/permissions.js";
import ManagePurposesModal from "../components/ManagePurposesModal.jsx";
import ContributionModal from "../components/ContributionModal.jsx";
import DeleteConfirmationModal from "../components/DeleteConfirmationModal.jsx";
import PaginationBar from "../components/PaginationBar.jsx";

const PAGE_SIZE = 10;

export default function Contributions() {
  const { user } = useAuth();
  const admin = isAdmin(user);
  const [contributions, setContributions] = useState([]);
  const [summary, setSummary] = useState({ total: 0, count: 0 });
  const [error, setError] = useState(null);
  const [showManagePurposes, setShowManagePurposes] = useState(false);
  const [showModal, setShowModal] = useState(false);
  const [confirmVoid, setConfirmVoid] = useState(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [query, setQuery] = useState("");
  const [expandedMembers, setExpandedMembers] = useState(new Set());
  const [expandedPurposes, setExpandedPurposes] = useState(new Set());

  async function load() {
    try {
      const { contributions: data, summary: s } = await api.listContributions();
      setContributions(data);
      setSummary(s);
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => { load(); }, []);

  function toggleMember(name) {
    setExpandedMembers((prev) => {
      const next = new Set(prev);
      if (next.has(name)) next.delete(name);
      else next.add(name);
      return next;
    });
  }

  function togglePurpose(key) {
    setExpandedPurposes((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  }

  const filtered = query.trim()
    ? contributions.filter((c) => (c.full_name || "").toLowerCase().includes(query.trim().toLowerCase()))
    : contributions;

  const groupedByMember = {};
  const memberOrder = [];
  filtered.forEach((c) => {
    const name = c.full_name || "Unknown";
    const purposeName = c.purpose || "(No Purpose)";
    if (!groupedByMember[name]) {
      memberOrder.push(name);
      groupedByMember[name] = { purposes: {}, totalPaid: 0, count: 0 };
    }
    const member = groupedByMember[name];
    member.count++;
    member.totalPaid += c.amount;
    if (!member.purposes[purposeName]) {
      member.purposes[purposeName] = { expected: null, totalPaid: 0, items: [] };
    }
    const purpose = member.purposes[purposeName];
    purpose.totalPaid += c.amount;
    purpose.items.push(c);
    if (purpose.expected === null && c.expected_amount) {
      purpose.expected = c.expected_amount;
    }
  });

  const sortedMembers = memberOrder.sort((a, b) => a.localeCompare(b));

  const flatRows = [];
  sortedMembers.forEach((name) => {
    const member = groupedByMember[name];
    const purposeNames = Object.keys(member.purposes).sort((a, b) => {
      if (a === "(No Purpose)") return 1;
      if (b === "(No Purpose)") return -1;
      return a.localeCompare(b);
    });
    const totalExpected = purposeNames.reduce((sum, pName) => {
      const expected = member.purposes[pName].expected;
      return sum + (expected || 0);
    }, 0);
    const remaining = totalExpected - member.totalPaid;
    flatRows.push({
      type: "member-header",
      name,
      count: member.count,
      totalPaid: member.totalPaid,
      totalExpected,
      remaining: Math.max(remaining, 0),
    });
    if (expandedMembers.has(name)) {
      purposeNames.forEach((pName) => {
        const purpose = member.purposes[pName];
        const purposeRemaining = (purpose.expected || 0) - purpose.totalPaid;
        const purposeKey = `${name}:${pName}`;
        flatRows.push({
          type: "purpose-header",
          memberName: name,
          purposeName: pName,
          expected: purpose.expected,
          totalPaid: purpose.totalPaid,
          remaining: Math.max(purposeRemaining, 0),
          purposeKey,
        });
        if (expandedPurposes.has(purposeKey)) {
          purpose.items.forEach((item) => {
            flatRows.push({ type: "contribution", item });
          });
        }
      });
    }
  });

  const totalRows = flatRows.length;
  const totalPages = Math.max(1, Math.ceil(totalRows / PAGE_SIZE));
  const safePage = Math.min(currentPage, totalPages);
  const startRowIdx = (safePage - 1) * PAGE_SIZE;
  const pageRows = flatRows.slice(startRowIdx, startRowIdx + PAGE_SIZE);

  return (
    <div style={{ padding: 24, maxWidth: 1000, margin: "0 auto" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12 }}>
        <h1 style={{ margin: 0, fontSize: 18 }}>Contributions</h1>
        {(admin || user?.role === "treasurer") && (
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <button className="btn-outline" onClick={() => setShowManagePurposes(true)}>
              Manage Purposes
            </button>
            <button className="btn" onClick={() => setShowModal(true)}>
              Record Contribution
            </button>
          </div>
        )}
      </div>

      {error && <p style={{ color: "var(--ivgva-red)" }}>{error}</p>}

      {/* Summary cards */}
      <div style={{ display: "flex", gap: 16, marginTop: 20, flexWrap: "wrap" }}>
        <div className="card" style={{ flex: 1, minWidth: 200 }}>
          <p style={{ margin: 0, fontSize: 12, color: "var(--ivgva-muted)", textTransform: "uppercase" }}>Total Raised</p>
          <p style={{ margin: "4px 0 0", fontSize: 28, fontWeight: 700 }}>₱{summary.total.toLocaleString()}</p>
        </div>
        <div className="card" style={{ flex: 1, minWidth: 200 }}>
          <p style={{ margin: 0, fontSize: 12, color: "var(--ivgva-muted)", textTransform: "uppercase" }}>Contributions</p>
          <p style={{ margin: "4px 0 0", fontSize: 28, fontWeight: 700 }}>{summary.count}</p>
        </div>
      </div>

      {/* Search */}
      <div style={{ display: "flex", gap: 10, marginTop: 20, marginBottom: 16, alignItems: "center", flexWrap: "wrap" }}>
        <input
          className="input"
          placeholder="Search by member name…"
          value={query}
          onChange={(e) => { setQuery(e.target.value); setCurrentPage(1); }}
          style={{ maxWidth: 320 }}
        />
        <span style={{ fontSize: 13, color: "var(--ivgva-muted)" }}>{sortedMembers.length} member(s) · {filtered.length} contribution(s)</span>
      </div>

      {/* Table */}
      <div className="table-wrapper">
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
            {pageRows.map((row, idx) => {
              if (row.type === "member-header") {
                const isExpanded = expandedMembers.has(row.name);
                return (
                  <tr
                    key={`member-${row.name}`}
                    onClick={() => toggleMember(row.name)}
                    style={{ cursor: "pointer", backgroundColor: "var(--ivgva-surface-muted)" }}
                  >
                    <td style={{ fontWeight: 700, whiteSpace: "nowrap" }}>
                      <span style={{ display: "inline-block", width: 18, fontSize: 11, color: "var(--ivgva-muted)", textAlign: "center" }}>
                        {isExpanded ? "▼" : "▶"}
                      </span>
                      {row.name}
                    </td>
                    <td style={{ fontSize: 13, color: "var(--ivgva-muted)" }}>
                      ₱{row.totalPaid.toFixed(2)} paid / ₱{row.totalExpected.toFixed(2)} total
                    </td>
                    <td>
                      {row.totalExpected > 0 && (
                        row.totalPaid >= row.totalExpected
                          ? <span style={{ fontSize: 12, fontWeight: 600, color: "var(--ivgva-success, #22c55e)" }}>Paid</span>
                          : <span style={{ fontSize: 12, fontWeight: 600, color: "var(--ivgva-amber, #f59e0b)" }}>₱{row.remaining.toFixed(2)} left</span>
                      )}
                    </td>
                    <td></td>
                    <td></td>
                    <td></td>
                  </tr>
                );
              }

              if (row.type === "purpose-header") {
                const isPurposeExpanded = expandedPurposes.has(row.purposeKey);
                return (
                  <tr
                    key={`purpose-${row.memberName}-${row.purposeName}`}
                    style={{ cursor: "pointer", backgroundColor: "var(--ivgva-surface, rgba(0,0,0,0.1))" }}
                    onClick={() => togglePurpose(row.purposeKey)}
                  >
                    <td style={{ paddingLeft: 36, fontWeight: 600, fontSize: 13 }}>
                      <span style={{ display: "inline-block", width: 18, fontSize: 11, color: "var(--ivgva-muted)", textAlign: "center" }}>
                        {isPurposeExpanded ? "▼" : "▶"}
                      </span>
                      {row.purposeName}
                    </td>
                    <td style={{ fontSize: 13 }}>
                      {row.expected
                        ? <>₱{row.totalPaid.toFixed(2)} / ₱{row.expected.toFixed(2)}</>
                        : <>₱{row.totalPaid.toFixed(2)}</>
                      }
                    </td>
                    <td>
                      {row.expected > 0 && (
                        row.totalPaid >= row.expected
                          ? <span style={{ fontSize: 12, fontWeight: 600, color: "var(--ivgva-success, #22c55e)" }}>Paid</span>
                          : <span style={{ fontSize: 12, fontWeight: 600, color: "var(--ivgva-amber, #f59e0b)" }}>₱{row.remaining.toFixed(2)} left</span>
                      )}
                    </td>
                    <td></td>
                    <td></td>
                    <td></td>
                  </tr>
                );
              }

              const c = row.item;
              const paid = c.amount;
              const expected = c.expected_amount;
              let statusBadge = null;
              if (expected && expected > 0) {
                if (paid >= expected) {
                  statusBadge = <span style={{ fontSize: 12, fontWeight: 600, color: "var(--ivgva-success, #22c55e)" }}>Paid</span>;
                } else {
                  statusBadge = <span style={{ fontSize: 12, color: "var(--ivgva-amber, #f59e0b)" }}>Partially Paid</span>;
                }
              }
              return (
                <tr key={c.id}>
                  <td style={{ paddingLeft: 56 }}></td>
                  <td>
                    <span style={{ fontWeight: 600 }}>₱{paid.toFixed(2)}</span>
                  </td>
                  <td>{statusBadge}</td>
                  <td style={{ textTransform: "capitalize" }}>{c.method.replace("_", " ")}</td>
                  <td style={{ fontSize: 12, color: "var(--ivgva-muted)" }}>{new Date(c.created_at).toLocaleDateString()}</td>
                  <td>
                    {(admin || user?.role === "treasurer") && (
                      <button
                        className="btn-outline"
                        style={{ padding: "0.2em 0.7em", fontSize: "0.857em", color: "var(--ivgva-red)", borderColor: "var(--ivgva-red)" }}
                        onClick={(e) => { e.stopPropagation(); setConfirmVoid(c); }}
                      >
                        Void
                      </button>
                    )}
                  </td>
                </tr>
              );
            })}
            {flatRows.length === 0 && (
              <tr>
                <td colSpan={6} className="table-empty">No contributions found.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      <PaginationBar currentPage={safePage} totalPages={totalPages} onPageChange={setCurrentPage} />

      {showManagePurposes && (
        <ManagePurposesModal
          isOpen={showManagePurposes}
          onClose={() => setShowManagePurposes(false)}
        />
      )}

      {showModal && (
        <ContributionModal
          onClose={() => setShowModal(false)}
          onSubmit={async (data) => {
            await api.createContribution(data);
            await load();
          }}
        />
      )}

      {confirmVoid && (
        <DeleteConfirmationModal
          isOpen
          title="Void Contribution"
          message={`Void this ₱${confirmVoid.amount} contribution from ${confirmVoid.full_name}? This action cannot be undone.`}
          confirmText="Void"
          cancelText="Cancel"
          onClose={() => setConfirmVoid(null)}
          onConfirm={async () => {
            setError(null);
            try {
              await api.voidContribution(confirmVoid.id);
              await load();
            } catch (err) {
              setError(err.message);
            } finally {
              setConfirmVoid(null);
            }
          }}
        />
      )}
    </div>
  );
}
