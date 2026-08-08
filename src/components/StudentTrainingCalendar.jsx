import { useState, useEffect } from "react";
import { collection, query, where, onSnapshot } from "firebase/firestore";
import { db } from "../firebase";
import { markAttendance, deleteAttendance, isMonday, computeStatus } from "../services/attendanceService";
import { getCourseTotalClasses } from "../config/schoolConfig";
import { X, ChevronLeft, ChevronRight } from "lucide-react";

const KM_OPTIONS = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50];
const MONTH_NAMES = ["January","February","March","April","May","June","July","August","September","October","November","December"];

function shiftMonth(ym, delta) {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

export default function StudentTrainingCalendar({ student, branchId, onClose }) {
  const [records, setRecords] = useState([]);
  const [selectedDate, setSelectedDate] = useState(null);
  const [km, setKm] = useState(5);
  const [kmNote, setKmNote] = useState("");
  const [markingId, setMarkingId] = useState(null);
  const [error, setError] = useState("");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const todayStr = new Date().toISOString().split("T")[0];
  const [viewMonth, setViewMonth] = useState(() => (student.trainingStartDate || todayStr).slice(0, 7));

  useEffect(() => {
    const q = query(collection(db, "attendance"), where("studentId", "==", student.id));
    const unsub = onSnapshot(
      q,
      (snap) => setRecords(snap.docs.map((d) => ({ id: d.id, ...d.data() }))),
      (err) => console.error("Attendance listen failed:", err?.message || err)
    );
    return unsub;
  }, [student.id]);

  const totalClasses = getCourseTotalClasses(student.course, student.totalClasses);
  const recordFor = (dateStr) => records.find((r) => r.date === dateStr);
  const selectedRecord = selectedDate ? recordFor(selectedDate) : null;

  const handleMark = async (present) => {
    if (!selectedDate) return;
    setError("");
    setMarkingId(selectedDate);
    try {
      await markAttendance(student.id, selectedDate, present, branchId, km, kmNote);
      setSelectedDate(null);
      setKm(5);
      setKmNote("");
    } catch (err) {
      setError(err.message || "Failed to mark attendance");
    } finally {
      setMarkingId(null);
    }
  };

  const handleDelete = async () => {
    if (!selectedRecord) return;
    setError("");
    setMarkingId(selectedDate);
    try {
      await deleteAttendance(selectedRecord.id);
      setSelectedDate(null);
      setConfirmDelete(false);
      setKm(5);
      setKmNote("");
    } catch (err) {
      setError(err.message || "Failed to delete attendance");
    } finally {
      setMarkingId(null);
    }
  };

  const [y, m] = viewMonth.split("-").map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const leading = new Date(y, m - 1, 1).getDay();
  const monthLabel = `${MONTH_NAMES[m - 1]} ${y}`;

  const cells = [];
  for (let i = 0; i < leading; i++) cells.push(<div key={`empty-${i}`} />);
  for (let day = 1; day <= daysInMonth; day++) {
    const dateStr = `${viewMonth}-${String(day).padStart(2, "0")}`;
    const isMon = isMonday(dateStr);
    const record = recordFor(dateStr);
    const isToday = dateStr === todayStr;
    const isSelected = dateStr === selectedDate;
    const clickable = !isMon;
    let bg = "#fff";
    let color = "#1F2937";
    let border = "1px solid #E5E7EB";
    if (isMon) { bg = "#1F2937"; color = "#fff"; }
    else if (record?.present === true) { bg = "#059669"; color = "#fff"; }
    else if (record?.present === false) { bg = "#DC2626"; color = "#fff"; }
    if (isToday) border = "2px solid #2563EB";
    if (isSelected) border = "2px solid #7C3AED";
    cells.push(
      <div
        key={dateStr}
        onClick={() => { if (clickable) { setSelectedDate(dateStr); setConfirmDelete(false); setError(""); if (!record) { setKm(5); setKmNote(""); } } }}
        style={{
          aspectRatio: "1", display: "flex", alignItems: "center", justifyContent: "center",
          borderRadius: 8, fontSize: 13, fontWeight: isToday || isSelected ? 700 : 400,
          background: bg, color, border,
          cursor: clickable ? "pointer" : "default",
          transition: "all 0.15s", position: "relative",
        }}
        title={isMon ? "Holiday (Monday)" : record ? (record.present ? "Present — click to delete" : "Absent — click to delete") : "Click to mark"}
      >
        {day}
        {record && (record.status === "pending" ? (
          <span style={{ position: "absolute", top: 1, right: 1, fontSize: 9, background: "rgba(255,255,255,0.9)", borderRadius: 4, padding: "0 2px", color: "#B45309" }}>⏳</span>
        ) : record.km > 5 ? (
          <span style={{ position: "absolute", top: 1, right: 1, fontSize: 8, fontWeight: 700, background: "rgba(255,255,255,0.9)", color: "#059669", borderRadius: 4, padding: "1px 3px" }}>+{record.km / 5 - 1}</span>
        ) : null)}
        {record?.kmNote && (
          <span style={{ position: "absolute", bottom: 1, right: 1, fontSize: 8 }} title={record.kmNote}>💬</span>
        )}
      </div>
    );
  }

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560, maxHeight: "90vh", overflowY: "auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 4 }}>
          <h3 style={{ margin: 0 }}>{student.name} — Attendance Calendar</h3>
          <button className="btn btn-sm" onClick={onClose}><X size={16} /></button>
        </div>

        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, marginBottom: 10 }}>
          <button className="btn btn-sm" title="Previous month" onClick={() => setViewMonth((p) => shiftMonth(p, -1))}>
            <ChevronLeft size={18} />
          </button>
          <div style={{ fontSize: 14, fontWeight: 700 }}>{monthLabel}</div>
          <button className="btn btn-sm" title="Next month" onClick={() => setViewMonth((p) => shiftMonth(p, 1))}>
            <ChevronRight size={18} />
          </button>
        </div>

        <div style={{ fontSize: 13, color: "var(--gray-600)", marginBottom: 12 }}>
          Training started: <strong>{student.trainingStartDate || "—"}</strong> &nbsp;|&nbsp;
          Progress: <strong>{student.trainingProgress || 0}/{totalClasses}</strong> &nbsp;|&nbsp;
          <span className={`badge ${computeStatus(student) === "active" ? "badge-success" : computeStatus(student) === "completed" ? "badge-primary" : "badge-warning"}`}>{computeStatus(student).replace("_", " ")}</span>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 4 }}>
          {["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map((n) => (
            <div key={n} style={{ textAlign: "center", fontSize: 11, color: "#6B7280", fontWeight: 600, padding: "4px 0" }}>{n}</div>
          ))}
          {cells}
        </div>

        <div style={{ display: "flex", gap: 16, marginTop: 12, flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}><div style={{ width: 14, height: 14, borderRadius: 4, background: "#059669" }} /> Present</div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}><div style={{ width: 14, height: 14, borderRadius: 4, background: "#DC2626" }} /> Absent</div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}><div style={{ width: 14, height: 14, borderRadius: 4, background: "#1F2937" }} /> Holiday (Mon)</div>
          <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}><div style={{ width: 14, height: 14, borderRadius: 4, border: "2px solid #7C3AED", background: "#fff" }} /> Selected</div>
        </div>

        {selectedDate && selectedRecord ? (
          <div style={{ marginTop: 14, padding: 12, background: "#F9FAFB", borderRadius: 8, border: "1px solid #E5E7EB" }}>
            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>
              Attendance for <span style={{ color: "#7C3AED" }}>{selectedDate}</span>
            </div>
            <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", marginBottom: 10 }}>
              <span className={`badge ${selectedRecord.present ? "badge-success" : "badge-danger"}`}>
                {selectedRecord.present ? "Present" : "Absent"}
              </span>
              <span className="badge badge-course">
                {selectedRecord.status === "pending" ? "⏳ Pending confirmation" : "✅ Confirmed"}
              </span>
              {selectedRecord.km > 5 && <span className="badge badge-success">{selectedRecord.km}km</span>}
              {selectedRecord.kmNote && <span style={{ fontSize: 12, color: "var(--gray-600)" }}>💬 {selectedRecord.kmNote}</span>}
            </div>
            {error && <div className="error-message" style={{ marginBottom: 8 }}>{error}</div>}
            {!confirmDelete ? (
              <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <button className="btn btn-sm btn-danger" onClick={() => setConfirmDelete(true)}>
                  Delete
                </button>
                <button className="btn btn-sm btn-secondary" onClick={() => setSelectedDate(null)}>Cancel</button>
              </div>
            ) : (
              <>
                <div style={{ fontSize: 13, marginBottom: 10 }}>
                  Are you sure you want to delete <strong>{selectedDate}</strong>'s {selectedRecord.present ? "Present" : "Absent"} attendance?
                  <br />
                  <span style={{ color: "var(--gray-500)" }}>This will also remove it from the client's calendar.</span>
                </div>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <button className="btn btn-sm btn-danger" disabled={markingId === selectedDate} onClick={handleDelete}>
                    {markingId === selectedDate ? "Deleting..." : "Yes, Delete"}
                  </button>
                  <button className="btn btn-sm btn-secondary" onClick={() => setConfirmDelete(false)}>No, keep it</button>
                </div>
              </>
            )}
          </div>
        ) : selectedDate ? (
          <div style={{ marginTop: 14, padding: 12, background: "#F9FAFB", borderRadius: 8, border: "1px solid #E5E7EB" }}>
            <div style={{ fontSize: 13, fontWeight: 600, marginBottom: 8 }}>
              Marking attendance for <span style={{ color: "#7C3AED" }}>{selectedDate}</span>{isMonday(selectedDate) && <span style={{ color: "#B45309" }}> (Monday — holiday, cannot mark)</span>}
            </div>
            {!isMonday(selectedDate) && (
              <>
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 10 }}>
                  <select
                    value={km}
                    onChange={(e) => setKm(Number(e.target.value))}
                    style={{ padding: "5px 8px", border: "1px solid var(--gray-300)", borderRadius: 6, fontSize: 13, fontFamily: "var(--font)", background: "white" }}
                  >
                    {KM_OPTIONS.map((k) => (
                      <option key={k} value={k}>{k}km{k === 5 ? " (1 day)" : ` (+${k / 5 - 1})`}</option>
                    ))}
                  </select>
                  <input
                    placeholder="Note..."
                    value={kmNote}
                    onChange={(e) => setKmNote(e.target.value)}
                    style={{ flex: 1, minWidth: 150, padding: "5px 8px", border: "1px solid var(--gray-200)", borderRadius: 6, fontSize: 13, fontFamily: "var(--font)" }}
                  />
                </div>
                {error && <div className="error-message" style={{ marginBottom: 8 }}>{error}</div>}
                <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                  <button className="btn btn-sm btn-success" disabled={markingId === selectedDate} onClick={() => handleMark(true)}>
                    {markingId === selectedDate ? "Saving..." : "Present"}
                  </button>
                  <button className="btn btn-sm btn-danger" disabled={markingId === selectedDate} onClick={() => handleMark(false)}>
                    {markingId === selectedDate ? "Saving..." : "Absent"}
                  </button>
                  <button className="btn btn-sm btn-secondary" onClick={() => setSelectedDate(null)}>Cancel</button>
                </div>
              </>
            )}
          </div>
        ) : (
          <div style={{ marginTop: 12, fontSize: 12, color: "var(--gray-500)" }}>
            Tap an empty day to mark Present / Absent, or a marked day to delete it.
          </div>
        )}
      </div>
    </div>
  );
}
