import { useState, useEffect } from "react";
import { subscribeCompletedStudents, restoreStudent } from "../services/studentService";
import { Search, Eye, ArrowLeft, Phone, CheckCircle, ChevronRight, RefreshCw, Undo2 } from "lucide-react";

function fmtDate(ts) {
  if (!ts) return "—";
  if (ts?.toDate) return ts.toDate().toLocaleDateString();
  if (ts?.seconds) return new Date(ts.seconds * 1000).toLocaleDateString();
  return String(ts);
}

export default function CompletedStudentsSection({ branchId, branchName }) {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState(null);
  const [confirmRestore, setConfirmRestore] = useState(null);
  const [restoring, setRestoring] = useState(false);

  useEffect(() => {
    setLoading(true);
    setError("");
    const unsubscribe = subscribeCompletedStudents(
      branchId,
      (data) => {
        setRecords(data);
        setLoading(false);
      },
      (err) => {
        setError(err?.message || "Failed to load completed students.");
        setLoading(false);
      }
    );
    return unsubscribe;
  }, [branchId, reloadKey]);

  const filtered = records.filter((s) =>
    s.name?.toLowerCase().includes(search.toLowerCase()) ||
    s.phone?.includes(search) ||
    (s.studentId || "").toLowerCase().includes(search.toLowerCase())
  );

  const handleRestore = async () => {
    if (!confirmRestore) return;
    setRestoring(true);
    try {
      await restoreStudent(confirmRestore.id);
      setConfirmRestore(null);
    } catch (e) {
      alert("Failed to restore student: " + (e?.message || e));
    } finally {
      setRestoring(false);
    }
  };

  if (selected) {
    const s = selected;
    return (
      <div className="card">
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
          <button className="btn btn-sm" onClick={() => setSelected(null)}>
            <ArrowLeft size={16} />
          </button>
          <h3 style={{ margin: 0 }}>Completed Student Details</h3>
        </div>
        <div className="detail-grid">
          <div className="detail-item"><span className="detail-label">Student ID</span><span className="detail-value" style={{ fontFamily: "monospace" }}>{s.studentId || "—"}</span></div>
          <div className="detail-item"><span className="detail-label">Name</span><span className="detail-value">{s.name}</span></div>
          <div className="detail-item"><span className="detail-label">Phone</span><span className="detail-value">{s.phone || "—"}</span></div>
          <div className="detail-item"><span className="detail-label">Alt Phone</span><span className="detail-value">{s.altPhone || "—"}</span></div>
          <div className="detail-item"><span className="detail-label">Email</span><span className="detail-value">{s.email || "—"}</span></div>
          <div className="detail-item"><span className="detail-label">Course</span><span className="detail-value">{s.course || "—"}</span></div>
          <div className="detail-item"><span className="detail-label">Joining Date</span><span className="detail-value">{s.joiningDate || "—"}</span></div>
          <div className="detail-item"><span className="detail-label">Course End Date</span><span className="detail-value">{s.courseCompletionDate || "—"}</span></div>
          <div className="detail-item"><span className="detail-label">Completed On</span><span className="detail-value">{fmtDate(s.completedAt)}</span></div>
          <div className="detail-item"><span className="detail-label">Assigned Teacher</span><span className="detail-value">{s.teacherName || "—"}</span></div>
          <div className="detail-item"><span className="detail-label">Training Progress</span><span className="detail-value">{s.trainingProgress || 0}/{s.totalClasses || "—"} days</span></div>
          <div className="detail-item"><span className="detail-label">Training Status</span><span className="detail-value"><span className="badge badge-success">Completed</span></span></div>
          <div className="detail-item"><span className="detail-label">Total Fees</span><span className="detail-value">₹{(s.totalFees || s.finalFee || 0).toLocaleString()}</span></div>
          <div className="detail-item"><span className="detail-label">Fees Paid</span><span className="detail-value">₹{(s.feesPaid || 0).toLocaleString()}</span></div>
          <div className="detail-item"><span className="detail-label">Remaining Fees</span><span className={`detail-value ${(s.remainingFees || 0) <= 0 ? "text-success" : "text-danger"}`}>₹{(s.remainingFees || 0).toLocaleString()}</span></div>
          <div className="detail-item"><span className="detail-label">Batch</span><span className="detail-value">{s.batch || "—"}</span></div>
          <div className="detail-item"><span className="detail-label">Batch Time</span><span className="detail-value">{s.batchTime || "—"}</span></div>
          <div className="detail-item"><span className="detail-label">Vehicle Type</span><span className="detail-value">{s.vehicleType || "—"}</span></div>
          {s.address && <div className="detail-item" style={{ gridColumn: "1 / -1" }}><span className="detail-label">Address</span><span className="detail-value">{s.address}</span></div>}
          {s.selectedVehicles?.length > 0 && (
            <div className="detail-item" style={{ gridColumn: "1 / -1" }}><span className="detail-label">Vehicles</span><span className="detail-value">{s.selectedVehicles.map((v) => v.name || v).join(", ")}</span></div>
          )}
        </div>
        <div style={{ display: "flex", gap: 12, marginTop: 16 }}>
          <button className="btn btn-secondary" onClick={() => setSelected(null)}>Back</button>
        </div>
      </div>
    );
  }

  return (
    <div className="card">
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
        <CheckCircle size={20} style={{ color: "var(--success)" }} />
        <h3 style={{ margin: 0 }}>Completed Students</h3>
        {branchName && <span className="badge badge-primary" style={{ marginLeft: 8 }}>{branchName}</span>}
      </div>

      <div className="search-bar" style={{ marginBottom: 16 }}>
        <Search size={16} style={{ color: "var(--gray-400)" }} />
        <input
          type="text"
          placeholder="Search by name, phone or student ID..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {error ? (
        <div style={{ textAlign: "center", padding: "24px 0" }}>
          <p style={{ color: "var(--danger)", marginBottom: 12 }}>{error}</p>
          <button className="btn btn-sm" onClick={() => setReloadKey((k) => k + 1)}>
            <RefreshCw size={16} /> Retry
          </button>
        </div>
      ) : loading ? (
        <div className="table-loader"><div className="spinner" /></div>
      ) : filtered.length === 0 ? (
        <p style={{ color: "var(--gray-500)", textAlign: "center", padding: "24px 0" }}>
          {search ? "No completed students match your search." : "No completed students yet. Mark a student as Complete from the Students section."}
        </p>
      ) : (
        <>
          <div className="table-wrapper desktop-table">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Student ID</th>
                  <th>Name</th>
                  <th>Phone</th>
                  <th>Course</th>
                  <th>Fees Paid</th>
                  <th>Remaining</th>
                  <th>Completed On</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((s) => (
                  <tr key={s.id}>
                    <td><span className="badge badge-course" style={{ fontFamily: "monospace" }}>{s.studentId || "—"}</span></td>
                    <td className="td-name">{s.name}</td>
                    <td>{s.phone}</td>
                    <td><span className="badge badge-course">{s.course}</span></td>
                    <td>₹{(s.feesPaid || 0).toLocaleString()}</td>
                    <td>
                      <span className={`badge ${(s.remainingFees || 0) <= 0 ? "badge-success" : "badge-danger"}`}>
                        ₹{(s.remainingFees || 0).toLocaleString()}
                      </span>
                    </td>
                    <td>{fmtDate(s.completedAt)}</td>
                    <td>
                      <button className="btn btn-icon btn-view" title="View" onClick={() => setSelected(s)}><Eye size={18} /></button>
                      <button className="btn btn-icon btn-danger" title="Restore to Active" onClick={() => setConfirmRestore(s)}><Undo2 size={18} /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mobile-cards" style={{ marginTop: 4 }}>
            {filtered.map((s) => (
              <div key={s.id} className="services-list-row" onClick={() => setSelected(s)}>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="services-list-name">{s.name}</div>
                  <div className="services-list-sub">
                    <Phone size={12} style={{ marginRight: 4, verticalAlign: "middle" }} />
                    {s.phone || "—"} · {s.course || "—"}
                  </div>
                </div>
                <button
                  className="btn btn-icon btn-danger"
                  style={{ flexShrink: 0 }}
                  title="Restore to Active"
                  onClick={(e) => { e.stopPropagation(); setConfirmRestore(s); }}
                >
                  <Undo2 size={16} />
                </button>
                <span className="badge badge-success" style={{ flexShrink: 0 }}>Done</span>
                <ChevronRight size={16} style={{ color: "var(--gray-400)", flexShrink: 0 }} />
              </div>
            ))}
          </div>
        </>
      )}

      {confirmRestore && (
        <div className="modal-overlay" onClick={() => setConfirmRestore(null)}>
          <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 420 }}>
            <h3>Restore Student?</h3>
            <p style={{ fontSize: 14, color: "var(--gray-600)", marginTop: 8 }}>
              Restore <strong>{confirmRestore.name}</strong> ({confirmRestore.studentId || "—"}) to the Active Students
              list? Their attendance, progress and fee records will come back exactly as before.
            </p>
            <div className="form-actions" style={{ marginTop: 16 }}>
              <button className="btn btn-primary" disabled={restoring} onClick={handleRestore}>
                {restoring ? "Restoring..." : "Yes, Restore"}
              </button>
              <button className="btn btn-secondary" onClick={() => setConfirmRestore(null)}>Cancel</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
