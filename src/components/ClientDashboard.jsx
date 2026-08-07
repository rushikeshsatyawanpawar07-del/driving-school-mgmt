import { useState, useEffect } from "react";
import { signOut } from "firebase/auth";
import { useNavigate } from "react-router-dom";
import { collection, query, where, onSnapshot } from "firebase/firestore";
import { auth, db } from "../firebase";
import { useAuth } from "../context/AuthContext";
import { getStudentByAuthUid } from "../services/studentService";
import { addComplaint, subscribeClientComplaints, markReplyRead } from "../services/complaintService";
import { getSchedulesForStudent } from "../services/scheduleService";
import { Car, LayoutDashboard, Calendar, ClipboardList, Wallet, BadgeAlert, CreditCard, GraduationCap, Phone, MessageCircle, Clock, CalendarCheck, CheckCircle, ChevronLeft, ChevronRight } from "lucide-react";
import { SCHOOL, TRAINING_DAYS, getCourseTotalClasses } from "../config/schoolConfig";
import { getPendingConfirmations, confirmAttendance, autoConfirmPending, computeStatus, syncProgress } from "../services/attendanceService";
import RefreshButton from "./RefreshButton";

const MONTH_NAMES = ["January","February","March","April","May","June","July","August","September","October","November","December"];

function shiftMonth(ym, delta) {
  const [y, m] = ym.split("-").map(Number);
  const d = new Date(y, m - 1 + delta, 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
}

function monthLabel(ym) {
  const [y, m] = ym.split("-").map(Number);
  return `${MONTH_NAMES[m - 1]} ${y}`;
}

export default function ClientDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [student, setStudent] = useState(null);
  const [loading, setLoading] = useState(true);
  const [attendanceRecords, setAttendanceRecords] = useState([]);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [animated, setAnimated] = useState(false);
  const [view, setView] = useState("dashboard");
  const [complaintForm, setComplaintForm] = useState({ targetType: "Teacher", targetName: "", message: "" });
  const [complaintSent, setComplaintSent] = useState(false);
  const [tomorrowSchedule, setTomorrowSchedule] = useState(null);
  const [pendingConfirmations, setPendingConfirmations] = useState([]);
  const [confirmedIds, setConfirmedIds] = useState([]);
  const [notePopup, setNotePopup] = useState(null);
  const [clientComplaints, setClientComplaints] = useState([]);
  const [unreadReplies, setUnreadReplies] = useState(0);
  const [calMonth, setCalMonth] = useState(() => new Date().toISOString().split("T")[0].slice(0, 7));

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const mine = await getStudentByAuthUid(user?.uid);
        if (mine) {
          await syncProgress(mine.id).catch(() => {});
          const fresh = await getStudentByAuthUid(user?.uid);
          setStudent(fresh || mine);
        } else {
          setStudent(null);
        }
        if (mine) {
          const tomorrow = new Date();
          tomorrow.setDate(tomorrow.getDate() + 1);
          const tomorrowStr = tomorrow.toISOString().split("T")[0];
          try {
            const sched = await getSchedulesForStudent(mine.id, tomorrowStr);
            setTomorrowSchedule(sched);
          } catch { /* no schedule */ }
        }
        if (user?.uid) {
          await autoConfirmPending().catch(() => {});
        }
      } catch (e) { console.error("Failed to load data", e); }
      setLoading(false);
    };
    load();
  }, [user]);

  // Subscribe to client's attendance live (reflects teacher mark/delete instantly)
  useEffect(() => {
    if (!user?.uid) return;
    const qAll = query(collection(db, "attendance"), where("clientAuthUid", "==", user.uid));
    const qPend = query(collection(db, "attendance"), where("clientAuthUid", "==", user.uid), where("status", "==", "pending"));
    const unsubAll = onSnapshot(qAll, (snap) => {
      setAttendanceRecords(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    }, (err) => console.error("Attendance listen failed:", err?.message || err));
    const unsubPend = onSnapshot(qPend, (snap) => {
      setPendingConfirmations(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
    }, (err) => console.error("Pending listen failed:", err?.message || err));
    return () => { unsubAll(); unsubPend(); };
  }, [user?.uid]);

  // Subscribe to client's complaints
  useEffect(() => {
    if (!student?.id && !user?.uid) return;
    const clientId = student?.id || user?.uid;
    const unsub = subscribeClientComplaints(clientId, (data) => {
      setClientComplaints(data);
      setUnreadReplies(data.filter((c) => c.ownerReply && !c.replyRead).length);
    });
    return unsub;
  }, [student?.id, user?.uid]);

  useEffect(() => {
    if (student?.trainingStartDate) setCalMonth(student.trainingStartDate.slice(0, 7));
  }, [student?.trainingStartDate]);

  // Mark replies as read when viewing complaints tab
  useEffect(() => {
    if (view !== "complaint") return;
    const unread = clientComplaints.filter((c) => c.ownerReply && !c.replyRead);
    unread.forEach((c) => markReplyRead(c.id).catch(() => {}));
  }, [view, clientComplaints]);

  const handleLogout = async () => {
    await signOut(auth);
    navigate("/login", { replace: true });
  };

  const handleConfirmAttendance = async (attendanceId) => {
    const record = pendingConfirmations.find((r) => r.id === attendanceId);
    setPendingConfirmations((prev) => prev.filter((r) => r.id !== attendanceId));
    setConfirmedIds((prev) => [...prev, attendanceId]);
    if (record && student) {
      const wasPresent = record.present;
      const kmDays = Math.round((Number(record.km) || 5) / 5);
      const current = Number(student.trainingProgress) || 0;
      setStudent({ ...student, trainingProgress: wasPresent ? current + kmDays : Math.max(current - kmDays, 0) });
    }
    try {
      await confirmAttendance(attendanceId);
    } catch (e) {
      console.error("Confirm failed:", e);
    }
  };

  const handleSubmitComplaint = async (e) => {
    e.preventDefault();
    if (!complaintForm.targetName.trim() || !complaintForm.message.trim()) return;
    try {
      await addComplaint({
        branchId: student?.branchId,
        clientId: student?.id || user?.uid,
        studentName: student?.name || "",
        studentId: student?.studentId || "",
        targetType: complaintForm.targetType,
        targetName: complaintForm.targetName.trim(),
        message: complaintForm.message.trim(),
      });
      setComplaintSent(true);
      setComplaintForm({ targetType: "Teacher", targetName: "", message: "" });
    } catch (e) { console.error("Failed to submit complaint", e); }
  };

  useEffect(() => {
    const timer = setTimeout(() => setAnimated(true), 200);
    return () => clearTimeout(timer);
  }, []);

  const totalClasses = getCourseTotalClasses(student?.course, student?.totalClasses);
  const attendancePct = Math.min(100, Math.round(((student?.trainingProgress || 0) / totalClasses) * 100));
  const totalFees = student?.totalFees || student?.courseFees || 0;
  const feesPaid = student?.feesPaid || 0;
  const pendingFees = student?.remainingFees || student?.pendingFees || 0;
  const feesPct = totalFees > 0 ? Math.min(100, Math.round((feesPaid / totalFees) * 100)) : 0;

  return (
    <div className="app-layout">
      <aside className={`sidebar ${sidebarOpen ? "open" : ""}`}>
        <div className="sidebar-brand">
          <span className="sidebar-logo"><Car size={28} /></span>
          <span>{SCHOOL.name}</span>
        </div>
        <nav className="sidebar-nav">
          <button className={`sidebar-link ${view === "dashboard" ? "active" : ""}`} onClick={() => { setView("dashboard"); }}>
            <LayoutDashboard size={18} />
            Dashboard
          </button>
          <button className={`sidebar-link ${view === "complaint" ? "active" : ""}`} onClick={() => { setView("complaint"); if (unreadReplies > 0) setUnreadReplies(0); }}>
            <MessageCircle size={18} />
            Complaint
            {unreadReplies > 0 && (
              <span style={{
                marginLeft: "auto", background: "#DC2626", color: "#fff",
                fontSize: 10, fontWeight: 700, padding: "2px 6px", borderRadius: 10,
                lineHeight: 1.2,
              }}>{unreadReplies}</span>
            )}
          </button>
        </nav>
        <div className="sidebar-footer">
          <div className="sidebar-user">
            <span className="user-badge client-badge">Client</span>
            <span className="sidebar-user-name">{user?.name || user?.email}</span>
          </div>
          <button className="logout-btn sidebar-logout" onClick={handleLogout}>
            Logout
          </button>
        </div>
      </aside>

      {sidebarOpen && <div className="sidebar-overlay" onClick={() => setSidebarOpen(false)} />}

      <div className="main-area">
        <header className="topbar">
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <button className="hamburger" onClick={() => setSidebarOpen(true)}>
              <span /><span /><span />
            </button>
            <h1>My Dashboard</h1>
          </div>
          <div className="topbar-right">
            <button className="btn btn-sm btn-danger mobile-logout-btn" onClick={handleLogout}>Logout</button>
            <span className="user-badge client-badge">Client</span>
          </div>
        </header>

        <main className="main-content">
          {loading ? (
            <div className="table-loader"><div className="spinner" /></div>
          ) : !student ? (
            <div className="card">
              <div className="empty-state">
                <h2>No student record found</h2>
                <p>Please contact the school to link your account.</p>
              </div>
            </div>
          ) : view === "complaint" ? (
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
                <MessageCircle size={20} style={{ color: "var(--primary)" }} />
                <h3 style={{ margin: 0 }}>My Complaints</h3>
                {unreadReplies > 0 && (
                  <span className="badge badge-danger" style={{ fontSize: 11 }}>{unreadReplies} new {unreadReplies === 1 ? "reply" : "replies"}</span>
                )}
              </div>

              {clientComplaints.length > 0 && (
                <div style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 20 }}>
                  {clientComplaints.map((c) => (
                    <div key={c.id} style={{
                      padding: 14, borderRadius: 8, border: "1px solid var(--gray-200)",
                      background: c.ownerReply && !c.replyRead ? "#F0FDF4" : "#fff",
                      borderLeft: c.ownerReply && !c.replyRead ? "4px solid #059669" : "4px solid var(--gray-300)",
                    }}>
                      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 6 }}>
                        <div>
                          <span className="badge" style={{ background: "#E0E7FF", color: "#4338CA", fontSize: 11 }}>
                            Regarding: {c.targetType} — {c.targetName}
                          </span>
                        </div>
                        <span style={{ fontSize: 11, color: "var(--gray-500)" }}>
                          {c.createdAt?.toDate?.()?.toLocaleDateString() || ""}
                        </span>
                      </div>
                      <p style={{ fontSize: 14, color: "var(--gray-700)", margin: 0, whiteSpace: "pre-wrap" }}>
                        {c.message}
                      </p>
                      {c.ownerReply && (
                        <div style={{
                          marginTop: 10, padding: "10px 12px", background: "#ECFDF5",
                          borderRadius: 6, border: "1px solid #A7F3D0",
                        }}>
                          <div style={{ fontSize: 12, fontWeight: 600, color: "#059669", marginBottom: 2 }}>
                            Owner's Reply:
                          </div>
                          <p style={{ fontSize: 14, color: "var(--gray-700)", margin: 0, whiteSpace: "pre-wrap" }}>
                            {c.ownerReply}
                          </p>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}

              <div className="card">
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
                  <MessageCircle size={20} style={{ color: "var(--primary)" }} />
                  <h3 style={{ margin: 0 }}>Submit a Complaint</h3>
                </div>
                <p style={{ fontSize: 13, color: "var(--gray-500)", marginBottom: 16 }}>
                  If you have any issue with your teacher or receptionist, please let us know.
                </p>
                {complaintSent ? (
                  <div style={{ textAlign: "center", padding: "24px 0" }}>
                    <p style={{ color: "#059669", fontWeight: 600, fontSize: 16 }}>Thank you! Your complaint has been submitted.</p>
                    <p style={{ fontSize: 13, color: "var(--gray-500)" }}>The school management will review it shortly.</p>
                    <button className="btn btn-primary" style={{ marginTop: 12 }} onClick={() => { setComplaintSent(false); setView("dashboard"); }}>
                      Back to Dashboard
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleSubmitComplaint}>
                    <div className="form-group" style={{ marginBottom: 12 }}>
                      <label className="form-label">Regarding</label>
                      <select
                        className="form-input"
                        value={complaintForm.targetType}
                        onChange={(e) => setComplaintForm({ ...complaintForm, targetType: e.target.value })}
                      >
                        <option value="Teacher">Teacher</option>
                        <option value="Receptionist">Receptionist</option>
                      </select>
                    </div>
                    <div className="form-group" style={{ marginBottom: 12 }}>
                      <label className="form-label">{complaintForm.targetType} Name</label>
                      <input
                        className="form-input"
                        placeholder={`Enter ${complaintForm.targetType} name`}
                        value={complaintForm.targetName}
                        onChange={(e) => setComplaintForm({ ...complaintForm, targetName: e.target.value })}
                        required
                      />
                    </div>
                    <div className="form-group" style={{ marginBottom: 16 }}>
                      <label className="form-label">Your Complaint</label>
                      <textarea
                        className="form-input"
                        rows={4}
                        placeholder="Describe your issue..."
                        value={complaintForm.message}
                        onChange={(e) => setComplaintForm({ ...complaintForm, message: e.target.value })}
                        required
                        style={{ resize: "vertical" }}
                      />
                    </div>
                    <div style={{ display: "flex", gap: 12 }}>
                      <button type="submit" className="btn btn-primary">Submit Complaint</button>
                      <button type="button" className="btn btn-secondary" onClick={() => setView("dashboard")}>
                        Cancel
                      </button>
                    </div>
                  </form>
                )}
              </div>
            </div>
          ) : (
            <>
              <div className="card" style={{ background: "linear-gradient(135deg, var(--blue), #1a73e8)", color: "#fff" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: 12 }}>
                  <div>
                    <h2 style={{ margin: "0 0 4px", color: "#090909", fontSize: 26 }}>Welcome, <strong>{student.name}</strong></h2>
                    <p style={{ opacity: 0.85, margin: 0, fontSize: 14 }}>
                      Student ID: <span style={{ fontFamily: "monospace" }}>{student.studentId || "—"}</span>
                    </p>
                  </div>
                  <div style={{ textAlign: "right" }}>
                    <span className="badge" style={{ background: "rgba(255,255,255,0.2)", color: "#1F2937", fontSize: 12 }}>{student.course}</span>
                    <p style={{ margin: "4px 0 0", fontSize: 12, opacity: 0.75 }}>Joined {student.joiningDate}</p>
                  </div>
                </div>
              </div>

              {tomorrowSchedule && (tomorrowSchedule.time || tomorrowSchedule.session) && (
                <div className="card" style={{ background: "linear-gradient(135deg, #059669, #10B981)", color: "#fff" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
                    <CalendarCheck size={22} />
                    <h3 style={{ margin: 0, color: "#fff" }}>Tomorrow's Class</h3>
                  </div>
                  <div style={{ display: "flex", gap: 24, flexWrap: "wrap" }}>
                    {tomorrowSchedule.time && (
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <Clock size={18} style={{ opacity: 0.8 }} />
                        <div>
                          <div style={{ fontSize: 12, opacity: 0.75 }}>Time</div>
                          <div style={{ fontSize: 18, fontWeight: 700 }}>{tomorrowSchedule.time}</div>
                        </div>
                      </div>
                    )}
                    {tomorrowSchedule.session && (
                      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                        <ClipboardList size={18} style={{ opacity: 0.8 }} />
                        <div>
                          <div style={{ fontSize: 12, opacity: 0.75 }}>Session</div>
                          <div style={{ fontSize: 18, fontWeight: 700 }}>{tomorrowSchedule.session}</div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {pendingConfirmations.length > 0 && (
                <div className="card" style={{ borderLeft: "4px solid #F59E0B" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
                    <BadgeAlert size={22} style={{ color: "#F59E0B" }} />
                    <h3 style={{ margin: 0 }}>Attendance Confirmation Required</h3>
                  </div>
                  <p style={{ fontSize: 13, color: "var(--gray-500)", marginBottom: 16 }}>
                    Your teacher has marked your attendance. Please confirm to proceed.
                  </p>
                  {pendingConfirmations.map((rec) => (
                    <div key={rec.id} style={{
                      display: "flex", alignItems: "center", justifyContent: "space-between",
                      padding: "14px 16px", borderRadius: 10, marginBottom: 8,
                      background: "var(--gray-50, #f9fafb)", border: "1px solid var(--gray-200, #e5e7eb)",
                      flexWrap: "wrap", gap: 12,
                    }}>
                      <div>
                        <div style={{ fontWeight: 600, fontSize: 15 }}>
                          {rec.date}
                        </div>
                        <div style={{ fontSize: 13, color: "var(--gray-500)", marginTop: 2 }}>
                          Marked as: <span style={{ fontWeight: 600, color: rec.present ? "#059669" : "#DC2626" }}>
                            {rec.present ? "Present" : "Absent"}
                          </span>
                        </div>
                      </div>
                      <button
                        className="btn btn-primary"
                        style={{ fontSize: 13, padding: "8px 20px" }}
                        onClick={() => handleConfirmAttendance(rec.id)}
                      >
                        Confirm
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {confirmedIds.length > 0 && (
                <div className="card" style={{ borderLeft: "4px solid #059669", background: "#f0fdf4" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <CheckCircle size={20} style={{ color: "#059669" }} />
                    <span style={{ fontWeight: 600, color: "#059669" }}>Thank you! Your attendance has been confirmed.</span>
                  </div>
                </div>
              )}

              <div className="stats-grid">
                <div className="stat-card">
                  <div className="stat-icon stat-icon-blue"><Calendar size={24} /></div>
                  <div className="stat-body">
                    <h3>Joining Date</h3>
                    <p className="stat-number">{student.joiningDate}</p>
                  </div>
                </div>
                <div className="stat-card">
                  <div className="stat-icon stat-icon-purple"><ClipboardList size={24} /></div>
                  <div className="stat-body">
                    <h3>Training Progress</h3>
                    <p className="stat-number">{student.trainingProgress || 0} / {totalClasses}</p>
                  </div>
                </div>
                <div className="stat-card">
                  <div className="stat-icon stat-icon-green"><Wallet size={24} /></div>
                  <div className="stat-body">
                    <h3>Fees Paid</h3>
                    <p className="stat-number">₹{feesPaid.toLocaleString()}</p>
                  </div>
                </div>
                <div className="stat-card">
                  <div className="stat-icon stat-icon-red"><BadgeAlert size={24} /></div>
                  <div className="stat-body">
                    <h3>Pending Fees</h3>
                    <p className="stat-number">₹{pendingFees.toLocaleString()}</p>
                  </div>
                </div>
              </div>

              <div className="card">
                <h3 className="text-base font-semibold text-[#090909] mb-5">Course Progress</h3>

                <div className="group mb-6 hover:scale-[1.02] transition-all duration-300 cursor-default">
                  <div className="flex items-center justify-between mb-2.5">
                    <div className="flex items-center gap-2">
                      <Calendar size={16} className="text-emerald-500" />
                      <span className="text-sm font-semibold text-gray-700">Attendance</span>
                    </div>
                    <span className="text-xs font-medium text-gray-400 tabular-nums">{student.trainingProgress || 0} / {totalClasses}</span>
                  </div>
                  <div className="relative h-3.5 bg-gray-100/80 rounded-full overflow-hidden shadow-[inset_0_1px_3px_rgba(0,0,0,0.08)]">
                    <div
                      className="h-full rounded-full transition-all duration-[1400ms] ease-[cubic-bezier(0.34,1.56,0.64,1)]"
                      style={{
                        width: `${animated ? attendancePct : 0}%`,
                        background: 'linear-gradient(90deg, #059669, #22C55E, #4ADE80)',
                        boxShadow: animated ? '0 0 14px rgba(34,197,94,0.45), 0 0 40px rgba(34,197,94,0.15)' : 'none',
                      }}
                    />
                    <div className={`absolute right-2 top-1/2 -translate-y-1/2 transition-all duration-700 ${animated ? 'opacity-100' : 'opacity-0'}`}>
                      <span className={`text-[11px] font-bold tracking-tight ${attendancePct > 25 ? 'text-white' : 'text-emerald-600'}`}>
                        {attendancePct}%
                      </span>
                    </div>
                  </div>
                </div>

                <div className="group hover:scale-[1.02] transition-all duration-300 cursor-default">
                  <div className="flex items-center justify-between mb-2.5">
                    <div className="flex items-center gap-2">
                      <CreditCard size={16} className="text-blue-500" />
                      <span className="text-sm font-semibold text-gray-700">Fees</span>
                    </div>
                    <span className="text-xs font-medium text-gray-400 tabular-nums">₹{feesPaid.toLocaleString()} / ₹{totalFees.toLocaleString()}</span>
                  </div>
                  <div className="relative h-3.5 bg-gray-100/80 rounded-full overflow-hidden shadow-[inset_0_1px_3px_rgba(0,0,0,0.08)]">
                    <div
                      className="h-full rounded-full transition-all duration-[1400ms] ease-[cubic-bezier(0.34,1.56,0.64,1)]"
                      style={{
                        width: `${animated ? feesPct : 0}%`,
                        background: 'linear-gradient(90deg, #2563EB, #3B82F6, #60A5FA)',
                        boxShadow: animated ? '0 0 14px rgba(59,130,246,0.45), 0 0 40px rgba(59,130,246,0.15)' : 'none',
                      }}
                    />
                    <div className={`absolute right-2 top-1/2 -translate-y-1/2 transition-all duration-700 ${animated ? 'opacity-100' : 'opacity-0'}`}>
                      <span className={`text-[11px] font-bold tracking-tight ${feesPct > 25 ? 'text-white' : 'text-blue-600'}`}>
                        {feesPct}%
                      </span>
                    </div>
                  </div>
                </div>
              </div>

              {/* Training Calendar */}
              <div className="card">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12, flexWrap: "wrap", gap: 8 }}>
                  <h3 style={{ margin: 0 }}>Training Calendar</h3>
                  {student.trainingStartDate && (
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <button className="btn btn-sm" title="Previous month" onClick={() => setCalMonth((p) => shiftMonth(p, -1))}>
                        <ChevronLeft size={18} />
                      </button>
                      <span style={{ fontSize: 14, fontWeight: 700 }}>{monthLabel(calMonth)}</span>
                      <button className="btn btn-sm" title="Next month" onClick={() => setCalMonth((p) => shiftMonth(p, 1))}>
                        <ChevronRight size={18} />
                      </button>
                    </div>
                  )}
                </div>
                {!student.trainingStartDate ? (
                  <div className="empty-state">
                    Training has not started yet. Your attendance calendar will appear here once your training begins.
                  </div>
                ) : (
                  (() => {
                    const todayStr = new Date().toISOString().split("T")[0];
                    const [y, m] = calMonth.split("-").map(Number);
                    const daysInMonth = new Date(y, m, 0).getDate();
                    const leading = new Date(y, m - 1, 1).getDay();
                    const cells = [];
                    for (let i = 0; i < leading; i++) cells.push(<div key={`empty-${i}`} />);
                    for (let day = 1; day <= daysInMonth; day++) {
                      const dateStr = `${calMonth}-${String(day).padStart(2, "0")}`;
                      const dayNum = new Date(dateStr + "T00:00:00").getDay();
                      const isMonday = dayNum === 1;
                      const record = attendanceRecords.find((r) => r.date === dateStr);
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
                          {day}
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
                    }
                    return (
                      <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", gap: 4 }}>
                        {["Sun","Mon","Tue","Wed","Thu","Fri","Sat"].map((n) => (
                          <div key={n} style={{ textAlign: "center", fontSize: 11, color: "#6B7280", fontWeight: 600, padding: "4px 0" }}>{n}</div>
                        ))}
                        {cells}
                      </div>
                    );
                  })()
                )}
                <div style={{ display: "flex", gap: 16, marginTop: 12, flexWrap: "wrap" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}><div style={{ width: 14, height: 14, borderRadius: 4, background: "#059669" }} /> Present</div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}><div style={{ width: 14, height: 14, borderRadius: 4, background: "#DC2626" }} /> Absent</div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}><div style={{ width: 14, height: 14, borderRadius: 4, background: "#1F2937" }} /> Holiday (Mon)</div>
                  <div style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 12 }}><div style={{ width: 14, height: 14, borderRadius: 4, border: "1px solid #E5E7EB", background: "#fff" }} /> Future</div>
                </div>
                {student.trainingStartDate && (
                  <div style={{ marginTop: 12, padding: 12, background: "#F9FAFB", borderRadius: 8, fontSize: 13, lineHeight: 1.6 }}>
                    <strong>Training started:</strong> {student.trainingStartDate} &nbsp;|&nbsp;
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
              </div>

              <div className="card">
                <h3 style={{ margin: "0 0 12px" }}>Student Profile</h3>
                <div className="detail-grid">
                  <div className="detail-item">
                    <span className="detail-label">Student ID</span>
                    <span className="detail-value" style={{ fontFamily: "monospace" }}>{student.studentId || "—"}</span>
                  </div>
                  <div className="detail-item">
                    <span className="detail-label">Course</span>
                    <span className="detail-value"><span className="badge badge-course">{student.course}</span></span>
                  </div>
                  <div className="detail-item">
                    <span className="detail-label">Batch</span>
                    <span className="detail-value">{student.batch || "—"}</span>
                  </div>
                  <div className="detail-item">
                    <span className="detail-label">Vehicle</span>
                    <span className="detail-value">
                      {student.selectedVehicles?.length
                        ? student.selectedVehicles.map((v) => v.name).join(", ")
                        : student.twoWheelerName || student.vehicleType || "—"}
                    </span>
                  </div>
                  <div className="detail-item">
                    <span className="detail-label">Phone</span>
                    <span className="detail-value">{student.phone}</span>
                  </div>
                  <div className="detail-item">
                    <span className="detail-label">Email</span>
                    <span className="detail-value">{student.email || "—"}</span>
                  </div>
                  <div className="detail-item">
                    <span className="detail-label">Status</span>
                    <span className={`badge ${student.status === "active" ? "badge-success" : "badge-danger"}`}>
                      {student.status}
                    </span>
                  </div>
                  <div className="detail-item">
                    <span className="detail-label"><GraduationCap size={14} /> Assigned Teacher</span>
                    <span className="detail-value">{student.teacherName || "—"}</span>
                  </div>
                  <div className="detail-item">
                    <span className="detail-label"><Phone size={14} /> Teacher Phone</span>
                    <span className="detail-value">{student.teacherPhone || "—"}</span>
                  </div>
                </div>
              </div>
            </>
          )}
        </main>
      </div>
      <RefreshButton />
    </div>
  );
}
