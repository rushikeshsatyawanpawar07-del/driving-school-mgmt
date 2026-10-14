import { useState, useEffect, useCallback } from "react";
import { signOut } from "firebase/auth";
import { useNavigate } from "react-router-dom";
import { doc, getDoc, getDocs, collection, query, where } from "firebase/firestore";
import { auth, db } from "../firebase";
import { useAuth } from "../context/AuthContext";
import { useNotification } from "../context/NotificationContext";
import { useBranch } from "../context/BranchContext";
import { getStudentsByTeacher, getCompletedStudentsByTeacher } from "../services/studentService";
import { markAttendance, startTraining, isMonday, computeStatus, autoConfirmPending, syncProgress } from "../services/attendanceService";
import { LayoutDashboard, Users, ClipboardList, Calendar, CalendarClock, Clock, Car, Phone, User, BookOpen, Wallet, Play, AlertTriangle, X, CheckCircle, ArrowLeft } from "lucide-react";
import { getSchedulesForStudents } from "../services/scheduleService";
import { SCHOOL, getCourseTotalClasses } from "../config/schoolConfig";
import StudentTrainingCalendar from "./StudentTrainingCalendar";
import RefreshButton from "./RefreshButton";

export default function TeacherDashboard() {
  const { user } = useAuth();
  const { addNotification } = useNotification();
  const { branches } = useBranch();
  const navigate = useNavigate();
  const [view, setView] = useState("dashboard");
  const [students, setStudents] = useState([]);
  const [loading, setLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const todayStr = new Date().toISOString().split("T")[0];
  const [attendanceMap, setAttendanceMap] = useState({});
  const [markingId, setMarkingId] = useState(null);
  const [search, setSearch] = useState("");
  const [attSearch, setAttSearch] = useState("");
  const [teacherData, setTeacherData] = useState(null);
  const [startTrainingStudent, setStartTrainingStudent] = useState(null);
  const [trainingStartDate, setTrainingStartDate] = useState(new Date().toISOString().split("T")[0]);
  const [calStudent, setCalStudent] = useState(null);
  const [kmValues, setKmValues] = useState({});
  const [kmNotes, setKmNotes] = useState({});
  const [showCompleted, setShowCompleted] = useState(false);
  const [completedList, setCompletedList] = useState([]);
  const [completedLoading, setCompletedLoading] = useState(false);
  const [completedError, setCompletedError] = useState("");
  const [allSchedules, setAllSchedules] = useState([]);
  const [scheduleStudent, setScheduleStudent] = useState(null);
  const [branchMap, setBranchMap] = useState({});
  const KM_OPTIONS = [5, 10, 15, 20, 25, 30, 35, 40, 45, 50];

  useEffect(() => {
    let active = true;
    getDocs(collection(db, "branches"))
      .then((snap) => {
        if (!active) return;
        const map = {};
        snap.forEach((d) => { map[d.id] = d.data().name; });
        setBranchMap(map);
      })
      .catch(() => {});
    return () => { active = false; };
  }, []);

  const loadStudents = useCallback(async () => {
    setLoading(true);
      try {
        const data = user?.uid ? await getStudentsByTeacher(user.uid) : [];
        setStudents(data);
        await Promise.all(data.map((s) => syncProgress(s.id).catch(() => {})));
        const fresh = user?.uid ? await getStudentsByTeacher(user.uid) : [];
        setStudents(fresh);
      } catch { addNotification("Failed to load students", "error"); }
    setLoading(false);
  }, [addNotification, user]);

  useEffect(() => { loadStudents(); }, [loadStudents]);

  useEffect(() => {
    let active = true;
    const ids = students.map((s) => s.id);
    if (!ids.length) { setAllSchedules([]); return; }
    getSchedulesForStudents(ids).then((data) => {
      if (active) setAllSchedules(data);
    }).catch(() => {});
    return () => { active = false; };
  }, [students]);

  useEffect(() => {
    if (user?.uid) {
      getDoc(doc(db, "teachers", user.uid)).then((snap) => {
        if (snap.exists()) setTeacherData(snap.data());
      }).catch(() => {});
    }
  }, [user]);

  const filtered = students.filter((s) =>
    s.name?.toLowerCase().includes(search.toLowerCase()) ||
    s.phone?.includes(search)
  );

  const filteredAttendance = students.filter((s) =>
    s.name?.toLowerCase().includes(attSearch.toLowerCase()) ||
    s.phone?.includes(attSearch)
  );

  const schedByStudent = {};
  allSchedules.forEach((s) => {
    (schedByStudent[s.studentId] = schedByStudent[s.studentId] || []).push(s);
  });
  Object.values(schedByStudent).forEach((list) => list.sort((a, b) => (a.date || "").localeCompare(b.date || "")));
  const hasUpcomingSchedules = allSchedules.some((s) => s.date && s.date >= todayStr);

  const scheduleRows = students.map((s) => {
    const scheds = schedByStudent[s.id] || [];
    const upcoming = scheds.filter((x) => x.date >= todayStr).sort((a, b) => (a.date || "").localeCompare(b.date || ""));
    const past = scheds.filter((x) => x.date < todayStr).sort((a, b) => (b.date || "").localeCompare(a.date || ""));
    return { student: s, scheds, upcoming, past, next: upcoming[0] || null, last: past[0] || null };
  });
  const sortedScheduleRows = [...scheduleRows].sort((a, b) => {
    if (a.next && b.next) return a.next.date.localeCompare(b.next.date);
    if (a.next) return -1;
    if (b.next) return 1;
    if (a.last && b.last) return b.last.date.localeCompare(a.last.date);
    if (a.last) return -1;
    if (b.last) return 1;
    return (a.student.name || "").localeCompare(b.student.name || "");
  });

  useEffect(() => {
    const loadAttendance = async () => {
      if (!students.length) return;
      try {
        await autoConfirmPending().catch(() => {});
        const q = query(
          collection(db, "attendance"),
          where("date", "==", todayStr)
        );
        const snap = await getDocs(q);
        const map = {};
        snap.docs.forEach((d) => {
          const data = d.data();
          map[data.studentId] = { present: data.present, status: data.status || "confirmed", km: data.km || 5 };
        });
        setAttendanceMap(map);
      } catch { setAttendanceMap({}); }
    };
    loadAttendance();
  }, [todayStr, students, teacherData]);

  const handleStartTraining = async () => {
    if (!startTrainingStudent || !trainingStartDate) return;
    try {
      await startTraining(startTrainingStudent.id, trainingStartDate);
      setStartTrainingStudent(null);
      await loadStudents();
      addNotification("Training started successfully!");
    } catch { addNotification("Failed to start training", "error"); }
  };

  const branchName = (id) => branchMap[id] || branches.find((b) => b.id === id)?.name || "—";

  const handleAttendance = async (studentId, present) => {
    setMarkingId(studentId);
    const km = kmValues[studentId] || 5;
    const kmNote = kmNotes[studentId] || "";
    const stu = students.find((x) => x.id === studentId);
    try {
      await markAttendance(studentId, todayStr, present, stu?.branchId || teacherData?.branchId, km, kmNote);
      setAttendanceMap((prev) => ({ ...prev, [studentId]: { present, status: "pending", km } }));
      addNotification(`Attendance sent for confirmation (${km}km)`);
    } catch { addNotification("Failed to mark attendance", "error"); }
    setMarkingId(null);
  };

  const openCompleted = async () => {
    setShowCompleted(true);
    setCompletedLoading(true);
    setCompletedError("");
    try {
      const data = user?.uid ? await getCompletedStudentsByTeacher(user.uid) : [];
      setCompletedList(data);
    } catch (e) {
      setCompletedError(e?.message || "Failed to load completed students.");
    }
    setCompletedLoading(false);
  };

  const fmtCompletedDate = (ts) => {
    if (!ts) return "—";
    if (ts?.toDate) return ts.toDate().toLocaleDateString();
    if (ts?.seconds) return new Date(ts.seconds * 1000).toLocaleDateString();
    return String(ts);
  };

  const handleLogout = async () => {
    await signOut(auth);
    navigate("/login", { replace: true });
  };

  const navItems = [
    { key: "dashboard", label: "Dashboard", icon: LayoutDashboard },
    { key: "schedule", label: "Schedule", icon: CalendarClock },
    { key: "students", label: "Students", icon: Users },
    { key: "attendance", label: "Attendance", icon: ClipboardList },
    { key: "salary", label: "Salary", icon: Wallet },
  ];

  return (
    <div className="app-layout">
      <aside className={`sidebar ${sidebarOpen ? "open" : ""}`}>
        <div className="sidebar-brand">
          <span className="sidebar-logo"><Car size={28} /></span>
          <span>{SCHOOL.name}</span>
        </div>
        <nav className="sidebar-nav">
          {navItems.map((item) => (
            <button
              key={item.key}
              className={`sidebar-link ${view === item.key ? "active" : ""}`}
              onClick={() => { setView(item.key); setSidebarOpen(false); }}
            >
              <item.icon size={18} />
              {item.label}
              {item.key === "schedule" && hasUpcomingSchedules && <span className="sidebar-notify-dot" />}
            </button>
          ))}
        </nav>
        <div className="sidebar-footer">
          <div className="sidebar-user">
            <span className="user-badge teacher-badge">Teacher</span>
            <span className="sidebar-user-name">{user?.name || user?.email}</span>
          </div>
          <button className="logout-btn sidebar-logout" onClick={handleLogout}>
            Logout
          </button>
          <div style={{ fontSize: 13, color: "#000", textAlign: "center", marginTop: 10, lineHeight: 1.5, fontWeight: 600 }}>
            📞 For any queries or support, call:<br /><strong style={{ color: "#000", fontSize: 14 }}>9579252561</strong>
          </div>
        </div>
      </aside>

      {sidebarOpen && <div className="sidebar-overlay" onClick={() => setSidebarOpen(false)} />}

      <div className="main-area">
        <header className="topbar">
          <button className="hamburger" onClick={() => setSidebarOpen(true)}>
            <span /><span /><span />
          </button>
          <h1>
            {view === "dashboard" && "Teacher Dashboard"}
            {view === "schedule" && "My Schedule"}
            {view === "students" && "My Students"}
            {view === "attendance" && "Mark Attendance"}
            {view === "salary" && "My Salary"}
          </h1>
          <div className="topbar-right">
            <span className="user-badge teacher-badge">Teacher</span>
          </div>
        </header>

        <main className="main-content">
          {view === "dashboard" && (
            <>
                <div className="stats-grid">
                <div className="stat-card">
                  <div className="stat-icon stat-icon-blue"><Users size={24} /></div>
                  <div className="stat-body">
                    <h3>Total Students</h3>
                    <p className="stat-number">{students.length}</p>
                  </div>
                </div>
                <div className="stat-card">
                  <div className="stat-icon stat-icon-green"><ClipboardList size={24} /></div>
                  <div className="stat-body">
                    <h3>Active Training</h3>
                    <p className="stat-number">{students.filter((s) => (computeStatus(s)) === "active").length}</p>
                  </div>
                </div>
                <div className="stat-card" style={{ cursor: "pointer" }} onClick={openCompleted} title="View completed students">
                  <div className="stat-icon stat-icon-purple"><CheckCircle size={24} /></div>
                  <div className="stat-body">
                    <h3>Completed</h3>
                    <p className="stat-number">{students.filter((s) => (computeStatus(s)) === "completed").length}</p>
                  </div>
                </div>
                <div className="stat-card">
                  <div className="stat-icon stat-icon-red"><LayoutDashboard size={24} /></div>
                  <div className="stat-body">
                    <h3>Not Started</h3>
                    <p className="stat-number">{students.filter((s) => (computeStatus(s)) === "not_started").length}</p>
                  </div>
                </div>
              </div>
              <div className="card">
                <h2>Welcome, {user?.name || "Teacher"}!</h2>
                <p>View your students and mark attendance.</p>
              </div>
            </>
          )}

          {view === "schedule" && (
            scheduleStudent ? (
              <div className="card">
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
                  <button className="btn btn-sm" onClick={() => setScheduleStudent(null)}>
                    <ArrowLeft size={16} />
                  </button>
                  <h3 style={{ margin: 0 }}>{scheduleStudent.name}'s Schedule</h3>
                </div>
                <p style={{ color: "var(--gray-500)", marginBottom: 16 }}>
                  <Phone size={12} style={{ marginRight: 4, verticalAlign: "middle" }} /> {scheduleStudent.phone || "—"}
                </p>
                {(() => {
                  const scheds = schedByStudent[scheduleStudent.id] || [];
                  const upcoming = scheds.filter((x) => x.date >= todayStr).sort((a, b) => (a.date || "").localeCompare(b.date || ""));
                  const next = upcoming[0] || null;
                  const past = scheds.filter((x) => x.date < todayStr).sort((a, b) => (b.date || "").localeCompare(a.date || ""));
                  return (
                    <>
                      <div className="schedule-next-card">
                        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
                          <CalendarClock size={18} style={{ color: "var(--primary)" }} />
                          <strong>Next Session</strong>
                        </div>
                        {next ? (
                          <div>
                            <strong style={{ fontSize: 18 }}>{next.date}</strong>
                            <div style={{ marginTop: 6 }}>
                              <span className="badge badge-primary" style={{ marginRight: 8 }}>
                                <Clock size={12} style={{ marginRight: 4, verticalAlign: "middle" }} /> {next.time || "—"}
                              </span>
                              {next.session && <span className="badge badge-course">{next.session}</span>}
                            </div>
                          </div>
                        ) : (
                          <p style={{ color: "var(--gray-500)", margin: 0 }}>No upcoming session scheduled.</p>
                        )}
                      </div>
                      <h4 style={{ margin: "20px 0 12px" }}>Previous Sessions ({past.length})</h4>
                      {past.length === 0 ? (
                        <p style={{ color: "var(--gray-500)" }}>No previous sessions.</p>
                      ) : (
                        <div className="table-wrapper">
                          <table className="data-table">
                            <thead>
                              <tr><th>Date</th><th>Time</th><th>Session</th></tr>
                            </thead>
                            <tbody>
                              {past.map((s) => (
                                <tr key={s.id}>
                                  <td style={{ fontWeight: 600 }}>{s.date}</td>
                                  <td>{s.time || "—"}</td>
                                  <td>{s.session || "—"}</td>
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            ) : (
              <div className="card">
                <div className="card-header">
                  <h2>My Schedule</h2>
                  {hasUpcomingSchedules && <span className="badge badge-danger">Upcoming sessions</span>}
                </div>
                {loading ? (
                  <div className="table-loader"><div className="spinner" /></div>
                ) : students.length === 0 ? (
                  <div className="empty-state">No students assigned to you.</div>
                ) : (
                  <div className="responsive-table-container">
                    <div className="desktop-table">
                      <div className="table-wrapper">
                        <table className="data-table">
                          <thead>
                            <tr><th>Student</th><th>Next Session</th><th>Status</th></tr>
                          </thead>
                          <tbody>
                            {sortedScheduleRows.map((row) => (
                              <tr key={row.student.id} style={{ cursor: "pointer" }} onClick={() => setScheduleStudent(row.student)}>
                                <td className="td-name">
                                  {row.student.name}
                                  <div style={{ fontSize: 12, color: "var(--gray-500)" }}>{row.student.phone}</div>
                                </td>
                                <td>
                                  {row.next ? (
                                    <span className="badge badge-primary">{row.next.date} · {row.next.time || "—"}</span>
                                  ) : row.last ? (
                                    <span style={{ color: "var(--gray-500)", fontSize: 13 }}>Last: {row.last.date} · {row.last.time || "—"}</span>
                                  ) : (
                                    <span style={{ color: "var(--gray-400)" }}>—</span>
                                  )}
                                </td>
                                <td className="td-status">
                                  {row.next ? (
                                    <span className="badge badge-danger">Upcoming</span>
                                  ) : row.past.length > 0 ? (
                                    <span className="badge badge-warning">Past</span>
                                  ) : (
                                    <span className="badge">No Schedule</span>
                                  )}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                    <div className="mobile-cards">
                      {sortedScheduleRows.map((row) => (
                        <div key={row.student.id} className="data-card" style={{ cursor: "pointer" }} onClick={() => setScheduleStudent(row.student)}>
                          <div className="data-card-row"><span className="data-card-label"><User size={14} /></span><span className="data-card-value">{row.student.name}</span></div>
                          <div className="data-card-row"><span className="data-card-label"><Phone size={14} /></span><span className="data-card-value">{row.student.phone || "—"}</span></div>
                          <div className="data-card-row">
                            <span className="data-card-label"><CalendarClock size={14} /></span>
                            {row.next ? (
                              <span className="data-card-value">{row.next.date} · {row.next.time || "—"}</span>
                            ) : row.last ? (
                              <span style={{ color: "var(--gray-500)" }}>Last: {row.last.date} · {row.last.time || "—"}</span>
                            ) : (
                              <span style={{ color: "var(--gray-400)" }}>No schedule</span>
                            )}
                          </div>
                          <div className="data-card-row">
                            <span className="data-card-label">Status</span>
                            {row.next ? (
                              <span className="badge badge-danger">Upcoming</span>
                            ) : row.past.length > 0 ? (
                              <span className="badge badge-warning">Past</span>
                            ) : (
                              <span className="badge">No Schedule</span>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )
          )}

          {view === "students" && (
            <div className="card">
              <div className="card-header">
                <h2>Student Roster</h2>
              </div>

              <div className="search-bar">
                <input
                  type="text"
                  placeholder="Search by name or phone..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </div>

              {loading ? (
                <div className="table-loader"><div className="spinner" /></div>
              ) : filtered.length === 0 ? (
                <div className="empty-state">No students found.</div>
              ) : (
                  <div className="responsive-table-container">
                    <div className="desktop-table">
                      <div className="table-wrapper">
                        <table className="data-table">
                          <thead>
                            <tr>
                              <th>Name</th>
                              <th>Phone</th>
                              <th>Course</th>
                              <th>Branch</th>
                              <th>Attendance</th>
                              <th>Pending Fees</th>
                              <th>Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {filtered.map((s) => {
                              const tStatus = computeStatus(s);
                              const tProgress = Number(s.trainingProgress) || 0;
                              const pending = s.pendingFees ?? (s.courseFees || 0) - (s.feesPaid || 0);
                              return (
                              <tr key={s.id}>
                                <td className="td-name">{s.name}</td>
                                <td className="td-phone">{s.phone}</td>
                                <td><span className="badge badge-course td-course" title={s.course}>{s.course}</span></td>
                                <td>{branchName(s.branchId)}</td>
<td className="td-attendance">{tProgress}/{getCourseTotalClasses(s.course, s.totalClasses)}</td>
                                <td className="td-fees">
                                  <span style={{ color: pending > 0 ? "#DC2626" : "#059669", fontWeight: 600 }}>
                                    ₹{pending.toLocaleString()}
                                  </span>
                                </td>
                                <td className="td-status">
                                  <span className={`badge ${tStatus === "active" ? "badge-success" : tStatus === "completed" ? "badge-success" : tStatus === "expired" ? "badge-danger" : "badge-warning"}`}>
                                    {tStatus === "not_started" ? "Not Started" : tStatus === "active" ? "Active" : tStatus === "completed" ? "Completed" : "Expired"}
                                  </span>
                                </td>
                              </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                    <div className="mobile-cards">
                      {filtered.map((s) => {
                        const tStatus = computeStatus(s);
                        const tProgress = Number(s.trainingProgress) || 0;
                        const pending = s.pendingFees ?? (s.courseFees || 0) - (s.feesPaid || 0);
                        return (
                        <div key={s.id} className="data-card">
                          <div className="data-card-row"><span className="data-card-label"><User size={14} /></span><span className="data-card-value">{s.name}</span></div>
                          <div className="data-card-row"><span className="data-card-label"><Phone size={14} /></span><span className="data-card-value">{s.phone}</span></div>
                          <div className="data-card-row"><span className="data-card-label"><BookOpen size={14} /></span><span className="data-card-value">{s.course}</span></div>
                          <div className="data-card-row"><span className="data-card-label">Branch</span><span className="data-card-value">{branchName(s.branchId)}</span></div>
                          <div className="data-card-row"><span className="data-card-label"><ClipboardList size={14} /></span><span className="data-card-value">{tProgress}/{getCourseTotalClasses(s.course, s.totalClasses)} days</span></div>
                          <div className="data-card-row"><span className="data-card-label"><Wallet size={14} /> Pending Fees</span><span style={{ color: pending > 0 ? "#DC2626" : "#059669", fontWeight: 600 }}>₹{pending.toLocaleString()}</span></div>
                          <div className="data-card-row"><span className="data-card-label">Status</span><span className={`badge ${tStatus === "active" ? "badge-success" : tStatus === "completed" ? "badge-success" : tStatus === "expired" ? "badge-danger" : "badge-warning"}`}>{tStatus === "not_started" ? "Not Started" : tStatus === "active" ? "Active" : tStatus === "completed" ? "Completed" : "Expired"}</span></div>
                        </div>
                        );
                      })}
                    </div>
                  </div>
              )}
            </div>
          )}

          {view === "attendance" && (
            <div className="card">
              <div className="card-header">
                <h2>Mark Attendance</h2>
                <span className="badge badge-success" style={{ fontSize: 12 }}>{todayStr}</span>
              </div>
              {isMonday(todayStr) && (
                <div className="empty-state" style={{ padding: 12, margin: "0 0 12px", background: "#fef3cd", borderRadius: 8, border: "1px solid #ffc107" }}>
                  <AlertTriangle size={18} style={{ marginRight: 8, color: "#856404" }} />
                  <span style={{ color: "#856404", fontSize: 14 }}>Mondays are holidays. Attendance cannot be marked.</span>
                </div>
              )}
              {loading ? (
                <div className="table-loader"><div className="spinner" /></div>
              ) : students.length === 0 ? (
                <div className="empty-state">No students to mark attendance for.</div>
              ) : (
                <>
                  <div className="search-bar">
                    <input
                      type="text"
                      placeholder="Search by name or phone..."
                      value={attSearch}
                      onChange={(e) => setAttSearch(e.target.value)}
                    />
                  </div>
                  {filteredAttendance.length === 0 ? (
                    <div className="empty-state">No students found.</div>
                  ) : (
                <div className="table-wrapper">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>Branch</th>
                        <th>Course</th>
                        <th>Progress</th>
                        <th>KM</th>
                        <th>Status</th>
                        <th>Calendar</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {filteredAttendance.map((s) => {
                        const tStatus = computeStatus(s);
                        const tProgress = Number(s.trainingProgress) || 0;
                        return (
                        <tr key={s.id}>
                          <td className="td-name">{s.name}</td>
                          <td>{branchName(s.branchId)}</td>
                          <td><span className="badge badge-course td-course" title={s.course}>{s.course}</span></td>
<td className="td-attendance">{tProgress}/{getCourseTotalClasses(s.course, s.totalClasses)}</td>
                          <td style={{ minWidth: 140 }}>
                            {tStatus === "active" && !attendanceMap[s.id]?.status && (
                              <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                                <select
                                  value={kmValues[s.id] || 5}
                                  onChange={(e) => setKmValues((prev) => ({ ...prev, [s.id]: Number(e.target.value) }))}
                                  style={{ padding: "4px 6px", border: "1px solid var(--gray-300)", borderRadius: 6, fontSize: 12, fontFamily: "var(--font)", background: "white" }}
                                >
                                  {KM_OPTIONS.map((k) => (
                                    <option key={k} value={k}>{k}km{k === 5 ? " (1 day)" : ` (+${k / 5 - 1})`}</option>
                                  ))}
                                </select>
                                <input
                                  placeholder="Note..."
                                  value={kmNotes[s.id] || ""}
                                  onChange={(e) => setKmNotes((prev) => ({ ...prev, [s.id]: e.target.value }))}
                                  style={{ padding: "3px 6px", border: "1px solid var(--gray-200)", borderRadius: 4, fontSize: 11, fontFamily: "var(--font)" }}
                                />
                              </div>
                            )}
                            {attendanceMap[s.id]?.km && attendanceMap[s.id]?.km > 5 && (
                              <span className="badge badge-success" style={{ fontSize: 11 }}>{attendanceMap[s.id].km}km</span>
                            )}
                          </td>
                          <td className="td-status">
                            {tStatus === "not_started" ? (
                              <span className="badge badge-warning">Not Started</span>
                            ) : tStatus === "active" ? (
                              <span className="badge badge-success">Active</span>
                            ) : tStatus === "completed" ? (
                              <span className="badge badge-success">Completed</span>
                            ) : (
                              <span className="badge badge-danger">Expired</span>
                            )}
                          </td>
                          <td className="td-actions" style={{ textAlign: "center" }}>
                            {tStatus === "active" ? (
                              <button className="btn btn-sm" title="Open attendance calendar" onClick={() => setCalStudent(s)}>
                                <Calendar size={15} />
                              </button>
                            ) : (
                              <button className="btn btn-sm" title="Start training first" disabled style={{ opacity: 0.4, cursor: "not-allowed" }}>
                                <Calendar size={15} />
                              </button>
                            )}
                          </td>
                          <td className="td-actions">
                            {tStatus === "not_started" ? (
                              <button className="btn btn-sm btn-primary" onClick={() => { setStartTrainingStudent(s); setTrainingStartDate(new Date().toISOString().split("T")[0]); }}>
                                <Play size={14} /> Start Training
                              </button>
                            ) : tStatus === "active" ? (
                              attendanceMap[s.id]?.status === "pending" ? (
                                <span className="badge badge-warning" style={{ fontSize: 12, padding: "4px 10px" }}>
                                  ⏳ Pending Confirmation ({attendanceMap[s.id]?.present ? "Present" : "Absent"})
                                </span>
                              ) : attendanceMap[s.id]?.status === "confirmed" ? (
                                <span className={`badge ${attendanceMap[s.id]?.present ? "badge-success" : "badge-danger"}`} style={{ fontSize: 12, padding: "4px 10px" }}>
                                  {attendanceMap[s.id]?.present ? "✅ Present" : "❌ Absent"}
                                </span>
                              ) : (
                                <div className="action-btns attendance-actions">
                                  <button
                                    className="btn btn-sm btn-success"
                                    disabled={markingId === s.id || isMonday(todayStr)}
                                    onClick={() => handleAttendance(s.id, true)}
                                  >
                                    Present
                                  </button>
                                  <button
                                    className="btn btn-sm btn-danger"
                                    disabled={markingId === s.id || isMonday(todayStr)}
                                    onClick={() => handleAttendance(s.id, false)}
                                  >
                                    Absent
                                  </button>
                                </div>
                              )
                            ) : tStatus === "completed" ? (
                              <span className="badge badge-success">✅ Completed</span>
                            ) : (
                              <span className="badge badge-danger">⛔ Expired</span>
                            )}
                          </td>
                        </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
                  )}
                </>
              )}
            </div>
          )}

          {/* Start Training Modal */}
          {startTrainingStudent && (
            <div className="modal-overlay" onClick={() => setStartTrainingStudent(null)}>
              <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 400 }}>
                <h3>Start Training</h3>
                <p style={{ margin: "8px 0", fontSize: 14, color: "var(--gray-600)" }}>
                  Starting training for <strong>{startTrainingStudent.name}</strong>
                </p>
                <div className="form-group" style={{ marginTop: 12 }}>
                  <label>Training Start Date</label>
                  <input
                    className="form-input"
                    type="date"
                    value={trainingStartDate}
                    onChange={(e) => setTrainingStartDate(e.target.value)}
                  />
                </div>
                <div className="form-actions" style={{ marginTop: 16 }}>
                  <button className="btn btn-primary" onClick={handleStartTraining}>Confirm Start</button>
                  <button className="btn btn-secondary" onClick={() => setStartTrainingStudent(null)}>Cancel</button>
                </div>
              </div>
            </div>
          )}

          {calStudent && (
            <StudentTrainingCalendar
              student={calStudent}
              branchId={calStudent?.branchId || teacherData?.branchId}
              onClose={() => setCalStudent(null)}
            />
          )}

          {showCompleted && (
            <div className="modal-overlay" onClick={() => setShowCompleted(false)}>
              <div className="modal-content" onClick={(e) => e.stopPropagation()} style={{ maxWidth: 560 }}>
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: 12 }}>
                  <h3 style={{ margin: 0, display: "flex", alignItems: "center", gap: 8 }}>
                    <CheckCircle size={18} style={{ color: "var(--success)" }} /> Completed Students
                  </h3>
                  <button className="btn btn-icon" onClick={() => setShowCompleted(false)}><X size={18} /></button>
                </div>
                {completedLoading ? (
                  <div className="table-loader"><div className="spinner" /></div>
                ) : completedError ? (
                  <div style={{ textAlign: "center", padding: "24px 0" }}>
                    <p style={{ color: "var(--danger)", marginBottom: 12 }}>{completedError}</p>
                    <button className="btn btn-sm" onClick={openCompleted}>Retry</button>
                  </div>
                ) : completedList.length === 0 ? (
                  <p style={{ color: "var(--gray-500)", textAlign: "center", padding: "24px 0" }}>
                    No completed students yet.
                  </p>
                ) : (
                  <div style={{ maxHeight: 380, overflowY: "auto" }}>
                    {completedList.map((s) => (
                      <div key={s.id} className="services-list-row" style={{ cursor: "default" }}>
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div className="services-list-name">{s.name}</div>
                          <div className="services-list-sub">
                            {s.phone || "—"} · {s.course || "—"} · Completed {fmtCompletedDate(s.completedAt)}
                          </div>
                        </div>
                        <span className="badge badge-success" style={{ flexShrink: 0 }}>Done</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {view === "salary" && (
            <div className="card">
              <div className="card-header">
                <h2>My Salary</h2>
              </div>
              {!teacherData ? (
                <div className="table-loader"><div className="spinner" /></div>
              ) : teacherData.salary ? (
                <div className="detail-grid" style={{ marginTop: 16 }}>
                  <div className="detail-item">
                    <span className="detail-label">Teacher Name</span>
                    <span className="detail-value">{teacherData.name}</span>
                  </div>
                  <div className="detail-item">
                    <span className="detail-label">Monthly Salary</span>
                    <span className="detail-value" style={{ fontSize: 24, fontWeight: 700, color: "var(--primary)" }}>
                      ₹{Number(teacherData.salary).toLocaleString()}
                    </span>
                  </div>
                </div>
              ) : (
                <p style={{ color: "var(--gray-500)", padding: "32px 0", textAlign: "center" }}>
                  Salary has not been set yet. Contact the owner.
                </p>
              )}
            </div>
          )}

        </main>
      </div>
      <RefreshButton />
    </div>
  );
}
