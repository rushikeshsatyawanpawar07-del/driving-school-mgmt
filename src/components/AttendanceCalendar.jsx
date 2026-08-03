import { useState, useEffect } from "react";
import { ArrowLeft } from "lucide-react";
import { db } from "../firebase";
import { collection, query, where, getDocs } from "firebase/firestore";
import { getCourseTotalClasses, VALIDITY_DAYS } from "../config/schoolConfig";
import { computeStatus } from "../services/attendanceService";

export default function AttendanceCalendar({ student, onBack }) {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [notePopup, setNotePopup] = useState(null);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const snap = await getDocs(query(
          collection(db, "attendance"),
          where("studentId", "==", student.id)
        ));
        setRecords(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      } catch { setRecords([]); }
      setLoading(false);
    };
    load();
  }, [student.id]);

  const totalClasses = getCourseTotalClasses(student.course, student.totalClasses);

  const renderCalendar = () => {
    const todayStr = new Date().toISOString().split("T")[0];
    const start = student.trainingStartDate;
    const end = student.maximumValidDate || (() => { const d = new Date(start + "T00:00:00"); d.setDate(d.getDate() + VALIDITY_DAYS); return d.toISOString().split("T")[0]; })();
    const dates = [];
    let cursor = new Date(start + "T00:00:00");
    const last = new Date(end + "T00:00:00");
    while (cursor <= last) {
      dates.push(cursor.toISOString().split("T")[0]);
      cursor.setDate(cursor.getDate() + 1);
    }
    const leading = new Date(start + "T00:00:00").getDay();
    const cells = [];
    for (let i = 0; i < leading; i++) cells.push(<div key={`empty-${i}`} />);
    dates.forEach((dateStr) => {
      const day = new Date(dateStr + "T00:00:00").getDay();
      const isMonday = day === 1;
      const record = records.find((r) => r.date === dateStr);
      const isToday = dateStr === todayStr;
      const isFuture = dateStr > todayStr;
      let bg = "#fff";
      let color = "#1F2937";
      if (isMonday) { bg = "#1F2937"; color = "#fff"; }
      else if (record?.present === true) { bg = "#059669"; color = "#fff"; }
      else if (record?.present === false) { bg = "#DC2626"; color = "#fff"; }
      else if (isFuture) { bg = "#fff"; color = "#9CA3AF"; }
      if (isToday && !isMonday && !record) { bg = "#EFF6FF"; color = "#2563EB"; }
      cells.push(
        <div key={dateStr} style={{
          aspectRatio: "1", display: "flex", alignItems: "center", justifyContent: "center",
          borderRadius: 8, fontSize: 13, fontWeight: isToday ? 700 : 400,
          background: bg, color, border: isToday ? "2px solid #2563EB" : "1px solid #E5E7EB",
          cursor: record?.kmNote ? "pointer" : "default", transition: "all 0.15s",
          position: "relative",
        }}
        title={isMonday ? "Holiday (Monday)" : record ? (record.present ? "Present" : "Absent") : ""}
        onClick={() => { if (record?.kmNote) setNotePopup({ date: dateStr, note: record.kmNote, km: record.km }); }}
        >
          {Number(dateStr.slice(8))}
          {record?.km > 5 && (
            <span style={{
              position: "absolute", top: 1, right: 1,
              fontSize: 8, fontWeight: 700, lineHeight: 1,
              background: "rgba(255,255,255,0.9)", color: "#059669",
              borderRadius: 4, padding: "1px 3px",
            }}>
              +{record.km / 5 - 1}
            </span>
          )}
          {record?.kmNote && (
            <span
              style={{
                position: "absolute", bottom: 1, right: 1,
                fontSize: 7, lineHeight: 1, cursor: "pointer",
              }}
              title={record.kmNote}
            >
              💬
            </span>
          )}
        </div>
      );
    });
    return (
      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 4 }}>
        {["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map((n) => (
          <div key={n} style={{ textAlign: "center", fontSize: 11, color: "#6B7280", fontWeight: 600, padding: "4px 0" }}>{n}</div>
        ))}
        {cells}
      </div>
    );
  };

  return (
    <div className="card">
      <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 20 }}>
        <button
          className="btn btn-secondary"
          onClick={onBack}
          style={{ padding: "6px 12px", display: "flex", alignItems: "center", gap: 4 }}
        >
          <ArrowLeft size={16} />Back
        </button>
        <h2 style={{ margin: 0 }}>
          {student.name}
        </h2>
      </div>

      {loading ? (
        <div className="table-loader"><div className="spinner" /></div>
      ) : (
        <>
          {!student.trainingStartDate ? (
            <div className="empty-state">Training has not started yet.</div>
          ) : (
            <div style={{ marginBottom: 16, fontSize: 13, color: "var(--gray-600)" }}>
              Training window: <strong>{student.trainingStartDate}</strong> → <strong>{student.maximumValidDate || (() => { const d = new Date(student.trainingStartDate + "T00:00:00"); d.setDate(d.getDate() + VALIDITY_DAYS); return d.toISOString().split("T")[0]; })()}</strong> ({VALIDITY_DAYS} days)
            </div>
          )}

          {student.trainingStartDate && renderCalendar()}

          <div style={{ display: "flex", gap: 16, marginTop: 12, flexWrap: "wrap" }}>
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}><div style={{ width: 14, height: 14, borderRadius: 4, background: "#059669" }} /> Present</div>
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}><div style={{ width: 14, height: 14, borderRadius: 4, background: "#DC2626" }} /> Absent</div>
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}><div style={{ width: 14, height: 14, borderRadius: 4, background: "#1F2937" }} /> Holiday (Mon)</div>
            <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}><div style={{ width: 14, height: 14, borderRadius: 4, border: "1px solid #E5E7EB", background: "#fff" }} /> Future</div>
          </div>

          {student.trainingStartDate && (
            <div style={{ marginTop: 12, padding: 12, background: "#F9FAFB", borderRadius: 8, fontSize: 13, lineHeight: 1.6 }}>
              <strong>Training started:</strong> {student.trainingStartDate} &nbsp;|&nbsp;
              <strong>Valid until:</strong> {student.maximumValidDate || "—"} &nbsp;|&nbsp;
              <strong>Progress:</strong> {student.trainingProgress || 0}/{totalClasses} &nbsp;|&nbsp;
              <strong>Status:</strong>{" "}
              <span className={`badge ${
                computeStatus(student) === "active" ? "badge-success" :
                computeStatus(student) === "completed" ? "badge-primary" :
                computeStatus(student) === "expired" ? "badge-danger" : "badge-warning"
              }`}>{computeStatus(student).replace("_", " ")}</span>
            </div>
          )}

          {notePopup && (
            <div style={{
              marginTop: 12, padding: 12, background: "#EEF2FF", borderRadius: 8,
              fontSize: 13, lineHeight: 1.6, border: "1px solid #C7D2FE", position: "relative",
            }}>
              <button onClick={() => setNotePopup(null)} style={{
                position: "absolute", top: 6, right: 8, background: "none",
                border: "none", fontSize: 16, cursor: "pointer", color: "#6B7280",
              }}>×</button>
              <strong>📝 {notePopup.date}</strong> — {notePopup.km}km<br />
              <span style={{ color: "#4338CA" }}>{notePopup.note}</span>
            </div>
          )}
        </>
      )}
    </div>
  );
}
