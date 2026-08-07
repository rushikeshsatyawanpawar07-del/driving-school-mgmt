import { useState } from "react";
import { Plus, Pencil, Trash2, CreditCard, Banknote, Smartphone } from "lucide-react";

const PAYMENT_METHODS = ["Cash", "UPI", "Card"];

function fmtMoney(n) {
  return "₹" + (Number(n) || 0).toLocaleString("en-IN");
}

function todayStr() {
  return new Date().toISOString().split("T")[0];
}

function MethodIcon({ method }) {
  if (method === "UPI") return <Smartphone size={14} style={{ verticalAlign: "middle", marginRight: 4 }} />;
  if (method === "Card") return <CreditCard size={14} style={{ verticalAlign: "middle", marginRight: 4 }} />;
  return <Banknote size={14} style={{ verticalAlign: "middle", marginRight: 4 }} />;
}

export default function InstallmentsEditor({ payments = [], finalFee = 0, onChange, disabled }) {
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [amount, setAmount] = useState("");
  const [method, setMethod] = useState("Cash");
  const [date, setDate] = useState(todayStr());
  const [note, setNote] = useState("");
  const [error, setError] = useState("");

  const list = payments || [];
  const totalPaid = list.reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const limit = Number(finalFee) || 0;
  const remaining = Math.max(0, limit - totalPaid);
  const sorted = list
    .map((p, i) => ({ ...p, _i: i }))
    .sort((a, b) => (a.date || "").localeCompare(b.date || "") || a._i - b._i);

  const openAdd = () => {
    if (disabled) return;
    setEditingId(null);
    setAmount("");
    setMethod("Cash");
    setDate(todayStr());
    setNote("");
    setError("");
    setOpen(true);
  };

  const openEdit = (p) => {
    if (disabled) return;
    setEditingId(p.id);
    setAmount(String(p.amount));
    setMethod(p.method && PAYMENT_METHODS.includes(p.method) ? p.method : "Cash");
    setDate(p.date || todayStr());
    setNote(p.note || "");
    setError("");
    setOpen(true);
  };

  const handleSave = () => {
    const amt = Math.round(Number(amount));
    if (!amount || isNaN(amt) || amt <= 0) { setError("Enter a valid amount"); return; }
    if (!method) { setError("Select a payment method"); return; }
    if (!date) { setError("Select a payment date"); return; }
    const others = list.filter((p) => p.id !== editingId).reduce((s, p) => s + (Number(p.amount) || 0), 0);
    if (limit > 0 && others + amt > limit) { setError(`Total payments cannot exceed ${fmtMoney(limit)}`); return; }
    const next = [...list];
    if (editingId) {
      const i = next.findIndex((p) => p.id === editingId);
      if (i >= 0) next[i] = { ...next[i], amount: amt, method, date, note };
    } else {
      next.push({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 7), amount: amt, method, date, note });
    }
    onChange(next);
    setOpen(false);
  };

  const handleDelete = (p) => {
    if (disabled) return;
    if (!window.confirm(`Delete this installment of ${fmtMoney(p.amount)}?`)) return;
    onChange(list.filter((x) => x.id !== p.id));
  };

  return (
    <div style={{ gridColumn: "1 / -1" }}>
      <label style={{ display: "block", fontSize: 13, fontWeight: 600, marginBottom: 6 }}>Installments / Payments</label>
      <div style={{ border: "1px solid var(--gray-200)", borderRadius: 10, padding: 12, background: "var(--gray-50)" }}>
        {sorted.length === 0 ? (
          <p style={{ margin: 0, fontSize: 13, color: "var(--gray-500)", padding: "6px 2px 10px" }}>
            No payments recorded yet.
          </p>
        ) : (
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
            <thead>
              <tr style={{ textAlign: "left", color: "var(--gray-500)", fontSize: 12 }}>
                <th style={{ padding: "4px 6px", borderBottom: "1px solid var(--gray-200)" }}>#</th>
                <th style={{ padding: "4px 6px", borderBottom: "1px solid var(--gray-200)" }}>Date</th>
                <th style={{ padding: "4px 6px", borderBottom: "1px solid var(--gray-200)" }}>Amount</th>
                <th style={{ padding: "4px 6px", borderBottom: "1px solid var(--gray-200)" }}>Method</th>
                <th style={{ padding: "4px 6px", borderBottom: "1px solid var(--gray-200)" }}>Balance</th>
                <th style={{ padding: "4px 6px", borderBottom: "1px solid var(--gray-200)", width: 70 }}></th>
              </tr>
            </thead>
            <tbody>
              {(() => {
                let run = 0;
                return sorted.map((p, i) => {
                  run += Number(p.amount) || 0;
                  return (
                    <tr key={p.id} style={{ borderBottom: "1px solid var(--gray-100)" }}>
                      <td style={{ padding: "6px", color: "var(--gray-500)" }}>{i + 1}</td>
                      <td style={{ padding: "6px" }} title={p.note || ""}>{p.date || "—"}</td>
                      <td style={{ padding: "6px", fontWeight: 600 }}>{fmtMoney(p.amount)}</td>
                      <td style={{ padding: "6px" }}>
                        <span className="badge" style={{ background: methodBg(p.method), color: methodFg(p.method) }}>
                          <MethodIcon method={p.method || "Cash"} />{p.method || "Cash"}
                        </span>
                      </td>
                      <td style={{ padding: "6px", color: run >= limit ? "var(--success)" : "var(--gray-600)" }}>{fmtMoney(run)}</td>
                      <td style={{ padding: "6px", textAlign: "right", whiteSpace: "nowrap" }}>
                        <button type="button" className="btn-icon btn-edit" title="Edit installment" onClick={() => openEdit(p)}><Pencil size={15} /></button>
                        <button type="button" className="btn-icon" title="Delete installment" onClick={() => handleDelete(p)} style={{ color: "var(--danger)" }}><Trash2 size={15} /></button>
                      </td>
                    </tr>
                  );
                });
              })()}
            </tbody>
          </table>
        )}

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", marginTop: sorted.length ? 10 : 0 }}>
          <div style={{ display: "flex", gap: 18, flexWrap: "wrap", fontSize: 13 }}>
            <span style={{ color: "var(--gray-600)" }}>
              Total Paid: <strong style={{ color: "var(--success)" }}>{fmtMoney(totalPaid)}</strong>
            </span>
            <span style={{ color: "var(--gray-600)" }}>
              Remaining Balance: <strong style={{ color: remaining > 0 ? "var(--danger)" : "var(--success)" }}>{fmtMoney(remaining)}</strong>
            </span>
          </div>
          <button type="button" className="btn btn-sm btn-primary" onClick={openAdd} disabled={disabled || limit <= 0} title={limit <= 0 ? "Set course fees first" : "Add installment"}>
            <Plus size={15} style={{ verticalAlign: "middle", marginRight: 4 }} /> Add Installment
          </button>
        </div>
        {limit <= 0 && (
          <p style={{ margin: "6px 0 0", fontSize: 12, color: "var(--gray-500)" }}>Enter course fees above to enable installments.</p>
        )}
      </div>

      {open && (
        <div className="modal-overlay" onClick={() => setOpen(false)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 420 }}>
            <h3 style={{ margin: "0 0 14px", fontSize: 16 }}>{editingId ? "Edit Installment" : "Add Installment"}</h3>
            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div className="form-group">
                <label className="form-label">Amount (₹) *</label>
                <input className="form-input" type="number" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="e.g. 5000" min="0" autoFocus />
              </div>
              <div className="form-group">
                <label className="form-label">Payment Method *</label>
                <select className="form-input" value={method} onChange={(e) => setMethod(e.target.value)}>
                  {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Payment Date *</label>
                <input className="form-input" type="date" value={date} onChange={(e) => setDate(e.target.value)} />
              </div>
              <div className="form-group">
                <label className="form-label">Note (optional)</label>
                <input className="form-input" type="text" value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. 1st installment" />
              </div>
              {error && <p style={{ margin: 0, fontSize: 13, color: "var(--danger)" }}>{error}</p>}
              <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 4 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setOpen(false)}>Cancel</button>
                <button type="button" className="btn btn-primary" onClick={handleSave}>{editingId ? "Save Changes" : "Add Payment"}</button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function methodBg(m) {
  if (m === "UPI") return "#ede9fe";
  if (m === "Card") return "#e0f2fe";
  return "#d1fae5";
}

function methodFg(m) {
  if (m === "UPI") return "#6d28d9";
  if (m === "Card") return "#0369a1";
  return "#047857";
}
