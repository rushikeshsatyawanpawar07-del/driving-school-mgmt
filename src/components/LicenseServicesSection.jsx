import { useState, useEffect } from "react";
import {
  subscribeLicenseServices, addLicenseService,
  updateLicenseService, deleteLicenseService, searchLicenseServices,
  getLicenseService
} from "../services/licenseService";
import { collection, query, where, getDocs } from "firebase/firestore";
import { db } from "../firebase";
import { generateLicenseServiceInvoice, shareInvoiceWhatsApp } from "../services/invoiceService";
import { getInvoiceSchoolName } from "../config/schoolConfig";
import { Eye, Pencil, Trash2, Search, Plus, ArrowLeft, Car, Phone, CreditCard, Wallet, BadgeAlert, User, Calendar, MapPin, MessageCircle, Check } from "lucide-react";

const emptyForm = {
  name: "", phone: "", email: "", dob: "",
  temporaryAddress: "", permanentAddress: "",
  work: "",
  llNumber: "", llIssueDate: "", llExpiryDate: "",
  dlNumber: "", dlIssueDate: "", dlExpiryDate: "",
  studentRef: "",
  fees: 0, totalFees: 0,
  discountType: "", discountValue: 0,
  feesPaid: 0, pendingFees: 0, remainingFees: 0,
  followUpDate: "", followUpNote: "",
};

function calcLlExpiry(issueDate) {
  if (!issueDate) return "";
  const d = new Date(issueDate);
  d.setMonth(d.getMonth() + 6);
  return d.toISOString().split("T")[0];
}

function calcLlFollowUps(issueDate) {
  if (!issueDate) return [];
  const d1 = new Date(issueDate); d1.setMonth(d1.getMonth() + 1);
  const d2 = new Date(issueDate); d2.setMonth(d2.getMonth() + 5);
  const d3 = new Date(issueDate); d3.setMonth(d3.getMonth() + 6);
  return [
    { label: "1 Month After Issue", date: d1.toISOString().split("T")[0] },
    { label: "1 Month Before Expiry", date: d2.toISOString().split("T")[0] },
    { label: "Expiry Date", date: d3.toISOString().split("T")[0] },
  ];
}

function calcDlFollowUps(expiryDate) {
  if (!expiryDate) return [];
  const d1 = new Date(expiryDate); d1.setMonth(d1.getMonth() - 1);
  return [
    { label: "1 Month Before Expiry", date: d1.toISOString().split("T")[0] },
    { label: "Expiry Date", date: expiryDate },
  ];
}

function calcFees(form) {
  const fees = Number(form.fees) || 0;
  let finalFee = fees;
  if (form.discountType === "percentage") {
    finalFee = fees - (fees * (Number(form.discountValue) || 0) / 100);
  } else if (form.discountType === "flat") {
    finalFee = Math.max(0, fees - (Number(form.discountValue) || 0));
  }
  const fp = Number(form.feesPaid) || 0;
  return {
    totalFees: Math.round(finalFee),
    pendingFees: Math.max(0, Math.round(finalFee - fp)),
    remainingFees: Math.max(0, Math.round(finalFee - fp)),
  };
}

export default function LicenseServicesSection({ branchId, branchName }) {
  const [records, setRecords] = useState([]);
  const [view, setView] = useState("list");
  const [editingId, setEditingId] = useState(null);
  const [form, setForm] = useState({ ...emptyForm });
  const [search, setSearch] = useState("");
  const [filtered, setFiltered] = useState([]);
  const [studentSearch, setStudentSearch] = useState("");
  const [studentResults, setStudentResults] = useState([]);
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [showStudentSearch, setShowStudentSearch] = useState(false);
  const [detailRecord, setDetailRecord] = useState(null);
  const [llFollowUps, setLlFollowUps] = useState([]);
  const [formError, setFormError] = useState("");
  const [llExpiryManual, setLlExpiryManual] = useState(false);

  useEffect(() => {
    if (!branchId) return;
    const unsub = subscribeLicenseServices(branchId, (data) => {
      setRecords(data);
      setFiltered(data);
    });
    return unsub;
  }, [branchId]);

  useEffect(() => {
    const s = search.toLowerCase().trim();
    if (!s) { setFiltered(records); return; }
    setFiltered(records.filter((r) =>
      (r.name && r.name.toLowerCase().includes(s)) ||
      (r.phone && r.phone.includes(s))
    ));
  }, [search, records]);

  useEffect(() => {
    const fu = calcLlFollowUps(form.llIssueDate);
    setLlFollowUps(fu);
    if (form.llIssueDate && !llExpiryManual) {
      setForm((prev) => ({ ...prev, llExpiryDate: calcLlExpiry(form.llIssueDate) }));
    }
  }, [form.llIssueDate, llExpiryManual]);

  useEffect(() => {
    if (!studentSearch.trim()) { setStudentResults([]); return; }
    const timer = setTimeout(async () => {
      if (!branchId) return;
      const s = studentSearch.toLowerCase().trim();
      const q = query(collection(db, "students"), where("branchId", "==", branchId));
      try {
        const snap = await getDocs(q);
        const all = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        setStudentResults(all.filter((st) =>
          (st.name && st.name.toLowerCase().includes(s)) ||
          (st.phone && st.phone.includes(s))
        ).slice(0, 10));
      } catch { setStudentResults([]); }
    }, 300);
    return () => clearTimeout(timer);
  }, [studentSearch, branchId]);

  const resetForm = () => {
    setForm({ ...emptyForm });
    setEditingId(null);
    setStudentSearch("");
    setSelectedStudent(null);
    setStudentResults([]);
    setShowStudentSearch(false);
    setLlFollowUps([]);
    setFormError("");
    setLlExpiryManual(false);
  };

  const pickStudent = (st) => {
    setSelectedStudent(st);
    setForm({
      ...emptyForm,
      name: st.name || "",
      phone: st.phone || "",
      email: st.email || "",
      dob: st.dob || "",
      temporaryAddress: st.temporaryAddress || "",
      permanentAddress: st.permanentAddress || "",
      studentRef: st.id,
    });
    setStudentSearch(st.name);
    setStudentResults([]);
    setShowStudentSearch(false);
    setLlExpiryManual(false);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError("");
    if (!form.name || !form.phone) {
      setFormError("Name and Phone are required.");
      return;
    }
    const feeCalc = calcFees(form);
    const fups = calcLlFollowUps(form.llIssueDate);
    const dlFups = calcDlFollowUps(form.dlExpiryDate);
    const payload = {
      ...form,
      ...feeCalc,
      llFollowUp1Date: fups[0]?.date || "",
      llFollowUp2Date: fups[1]?.date || "",
      llFollowUp3Date: fups[2]?.date || "",
      dlFollowUp1Date: dlFups[0]?.date || "",
      dlFollowUp2Date: dlFups[1]?.date || "",
      branchId,
    };
    try {
      if (editingId) {
        await updateLicenseService(editingId, payload);
      } else {
        await addLicenseService(payload);
      }
      generateLicenseServiceInvoice(payload, branchName).catch((err) => {
        console.error("Failed to generate license service invoice", err);
      });
      resetForm();
      setView("list");
    } catch (err) {
      setFormError(err.message || "Failed to save. Check console.");
      console.error("Failed to save license service", err);
    }
  };

  const handleEdit = async (id) => {
    const rec = await getLicenseService(id);
    if (!rec) return;
    setForm({
      name: rec.name || "",
      phone: rec.phone || "",
      email: rec.email || "",
      dob: rec.dob || "",
      temporaryAddress: rec.temporaryAddress || "",
      permanentAddress: rec.permanentAddress || "",
      work: rec.work || "",
      llNumber: rec.llNumber || "",
      llIssueDate: rec.llIssueDate || "",
      llExpiryDate: rec.llExpiryDate || "",
      dlNumber: rec.dlNumber || "",
      dlIssueDate: rec.dlIssueDate || "",
      dlExpiryDate: rec.dlExpiryDate || "",
      studentRef: rec.studentRef || "",
      fees: rec.fees || 0,
      totalFees: rec.totalFees || 0,
      discountType: rec.discountType || "",
      discountValue: rec.discountValue || 0,
      feesPaid: rec.feesPaid || 0,
      pendingFees: rec.pendingFees || 0,
      remainingFees: rec.remainingFees || 0,
      followUpDate: rec.followUpDate || "",
      followUpNote: rec.followUpNote || "",
    });
    setLlExpiryManual(!!rec.llExpiryDate && rec.llExpiryDate !== calcLlExpiry(rec.llIssueDate || ""));
    setEditingId(id);
    setView("form");
  };

  const handleView = async (id) => {
    const rec = await getLicenseService(id);
    if (rec) { setDetailRecord(rec); setView("details"); }
  };

  const handleDelete = (id, name) => {
    if (window.confirm(`Delete license service record for ${name}?`)) {
      deleteLicenseService(id).catch(console.error);
    }
  };

  const todayStr = new Date().toISOString().split("T")[0];
  const dueFollowUps = [];
  records.forEach((r) => {
    const pushIfDue = (key, date, note) => {
      if (date && date <= todayStr) {
        dueFollowUps.push({ key, id: r.id, name: r.name, phone: r.phone, date, note, overdue: date < todayStr });
      }
    };
    pushIfDue("manual", r.followUpDate, r.followUpNote || "Follow-up");
    pushIfDue("ll1", r.llFollowUp1Date, "1 Month After LL Issue");
    pushIfDue("ll2", r.llFollowUp2Date, "1 Month Before LL Expiry");
    pushIfDue("ll3", r.llFollowUp3Date, "LL Expiry Day");
    pushIfDue("dl1", r.dlFollowUp1Date, "1 Month Before DL Expiry");
    pushIfDue("dl2", r.dlFollowUp2Date, "DL Expiry Day");
  });
  dueFollowUps.sort((a, b) => a.date.localeCompare(b.date));
  const clearFollowUp = async (id, key) => {
    const update = {};
    if (key === "manual") { update.followUpDate = ""; update.followUpNote = ""; }
    else if (key === "ll1") update.llFollowUp1Date = "";
    else if (key === "ll2") update.llFollowUp2Date = "";
    else if (key === "ll3") update.llFollowUp3Date = "";
    else if (key === "dl1") update.dlFollowUp1Date = "";
    else if (key === "dl2") update.dlFollowUp2Date = "";
    try {
      await updateLicenseService(id, update);
    } catch (e) { console.error("Failed to clear follow-up", e); }
  };
  const sendWhatsApp = (r) => {
    if (!r.phone) return;
    const phone = r.phone.toString().replace(/\D/g, "");
    const msg = r.note
      ? `Hello ${r.name}, this is a follow-up from NEW BHARATIS MOTOR DRIVING SCHOOL. ${r.note}`
      : `Hello ${r.name}, this is a follow-up from NEW BHARATIS MOTOR DRIVING SCHOOL. Please contact us.`;
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
  };

  const handleShareInvoice = async (r) => {
    if (!r.phone) return;
    const caption = `Hello ${r.name}, your invoice from ${getInvoiceSchoolName(branchName)} is attached.`;
    await shareInvoiceWhatsApp(generateLicenseServiceInvoice, r, branchName, caption);
  };

  if (!branchId) {
    return <div className="card"><p style={{ color: "var(--gray-500)", textAlign: "center", padding: 24 }}>Select a branch to view License Services.</p></div>;
  }

  if (view === "form") {
    const computedFees = calcFees(form);
    return (
      <div className="card">
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
          <button className="btn btn-sm" onClick={() => { resetForm(); setView("list"); }}>
            <ArrowLeft size={16} />
          </button>
          <h3 style={{ margin: 0 }}>{editingId ? "Edit" : "New"} License Service</h3>
        </div>

        <form onSubmit={handleSubmit}>
          {/* Student Search */}
          <div style={{ marginBottom: 16, padding: "12px 16px", background: "#F0F9FF", borderRadius: 8, border: "1px solid #BAE6FD" }}>
            <label style={{ fontSize: 13, fontWeight: 600, marginBottom: 6, display: "block" }}>Link to Existing Student (optional)</label>
            {selectedStudent ? (
              <div style={{ display: "flex", alignItems: "center", gap: 8, fontSize: 14 }}>
                <span style={{ color: "#2563EB", fontWeight: 600 }}>{selectedStudent.name}</span>
                <span style={{ color: "var(--gray-500)", fontSize: 12 }}>({selectedStudent.phone})</span>
                <button type="button" className="btn btn-sm" onClick={() => { setSelectedStudent(null); setStudentSearch(""); setForm((prev) => ({ ...prev, name: "", phone: "", email: "", dob: "", temporaryAddress: "", permanentAddress: "", studentRef: "" })); }}>
                  Remove
                </button>
              </div>
            ) : (
              <div style={{ position: "relative" }}>
                <input
                  className="form-input"
                  type="text"
                  placeholder="Search student by name or phone..."
                  value={studentSearch}
                  onChange={(e) => { setStudentSearch(e.target.value); setShowStudentSearch(true); }}
                  onFocus={() => setShowStudentSearch(true)}
                  onBlur={() => setTimeout(() => setShowStudentSearch(false), 200)}
                  style={{ fontSize: 14 }}
                />
                {showStudentSearch && studentResults.length > 0 && (
                  <div style={{
                    position: "absolute", top: "100%", left: 0, right: 0, zIndex: 10,
                    background: "#fff", border: "1px solid #ddd", borderRadius: 8,
                    maxHeight: 200, overflowY: "auto", boxShadow: "0 4px 12px rgba(0,0,0,0.1)",
                  }}>
                    {studentResults.map((st) => (
                      <div
                        key={st.id}
                        onClick={() => pickStudent(st)}
                        style={{ padding: "8px 12px", cursor: "pointer", fontSize: 14, borderBottom: "1px solid #f0f0f0" }}
                        onMouseOver={(e) => e.currentTarget.style.background = "#f0f9ff"}
                        onMouseOut={(e) => e.currentTarget.style.background = ""}
                      >
                        <strong>{st.name}</strong> <span style={{ color: "var(--gray-500)", fontSize: 12 }}>{st.studentId} — {st.phone}</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Personal Info */}
          <h4 style={{ margin: "16px 0 12px", display: "flex", alignItems: "center", gap: 6 }}>
            <User size={16} /> Personal Information
          </h4>
          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">Name *</label>
              <input className="form-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            </div>
            <div className="form-group">
              <label className="form-label">Phone *</label>
              <input className="form-input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div className="form-group">
              <label className="form-label">Email</label>
              <input className="form-input" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            </div>
            <div className="form-group">
              <label className="form-label">Date of Birth</label>
              <input className="form-input" type="date" value={form.dob} onChange={(e) => setForm({ ...form, dob: e.target.value })} />
            </div>
            <div className="form-group">
              <label className="form-label">Temporary Address</label>
              <input className="form-input" value={form.temporaryAddress} onChange={(e) => setForm({ ...form, temporaryAddress: e.target.value })} />
            </div>
            <div className="form-group">
              <label className="form-label">Permanent Address</label>
              <input className="form-input" value={form.permanentAddress} onChange={(e) => setForm({ ...form, permanentAddress: e.target.value })} />
            </div>
          </div>

          {/* License Info */}
          <h4 style={{ margin: "20px 0 12px", display: "flex", alignItems: "center", gap: 6 }}>
            <Car size={16} /> License Information
          </h4>
          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">Learning License No.</label>
              <input className="form-input" value={form.llNumber} onChange={(e) => setForm({ ...form, llNumber: e.target.value })} />
            </div>
            <div className="form-group">
              <label className="form-label">LL Issue Date</label>
              <input className="form-input" type="date" value={form.llIssueDate} onChange={(e) => { setForm({ ...form, llIssueDate: e.target.value }); setLlExpiryManual(false); }} />
            </div>
            <div className="form-group">
              <label className="form-label">LL Expiry Date <span style={{ fontSize: 11, color: "var(--gray-500)" }}>(auto: +6 months)</span></label>
              <input className="form-input" type="date" value={form.llExpiryDate} onChange={(e) => { setForm({ ...form, llExpiryDate: e.target.value }); setLlExpiryManual(true); }} />
            </div>
          </div>

          {llFollowUps.length > 0 && (
            <div style={{ marginBottom: 16, padding: "10px 14px", background: "#F0FDF4", borderRadius: 8, border: "1px solid #A7F3D0" }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: "#059669", marginBottom: 6 }}>Auto Follow-ups for Learning License:</div>
              {llFollowUps.map((fu, i) => (
                <div key={i} style={{ fontSize: 13, color: "var(--gray-700)", marginBottom: 2 }}>
                  <span style={{ fontWeight: 500 }}>{fu.label}:</span> {fu.date}
                </div>
              ))}
            </div>
          )}

          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">Permanent License No.</label>
              <input className="form-input" value={form.dlNumber} onChange={(e) => setForm({ ...form, dlNumber: e.target.value })} />
            </div>
            <div className="form-group">
              <label className="form-label">DL Issue Date</label>
              <input className="form-input" type="date" value={form.dlIssueDate} onChange={(e) => setForm({ ...form, dlIssueDate: e.target.value })} />
            </div>
            <div className="form-group">
              <label className="form-label">DL Expiry Date</label>
              <input className="form-input" type="date" value={form.dlExpiryDate} onChange={(e) => setForm({ ...form, dlExpiryDate: e.target.value })} />
            </div>
          </div>

          {/* Work */}
          <h4 style={{ margin: "20px 0 12px", display: "flex", alignItems: "center", gap: 6 }}>
            <MapPin size={16} /> Work
          </h4>
          <div className="form-group">
            <label className="form-label">Work</label>
            <input className="form-input" value={form.work} onChange={(e) => setForm({ ...form, work: e.target.value })} placeholder="e.g. Two Wheeler, LMV, etc." />
          </div>

          {/* Fees */}
          <h4 style={{ margin: "20px 0 12px", display: "flex", alignItems: "center", gap: 6 }}>
            <Wallet size={16} /> Fees
          </h4>
          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">Course Fees (₹)</label>
              <input className="form-input" type="number" value={form.fees} onChange={(e) => setForm({ ...form, fees: e.target.value })} />
            </div>
            <div className="form-group">
              <label className="form-label">Discount Type</label>
              <select className="form-input" value={form.discountType} onChange={(e) => setForm({ ...form, discountType: e.target.value, discountValue: 0 })}>
                <option value="">No Discount</option>
                <option value="percentage">Percentage (%)</option>
                <option value="flat">Flat (₹)</option>
              </select>
            </div>
            {form.discountType && (
              <div className="form-group">
                <label className="form-label">{form.discountType === "percentage" ? "Discount %" : "Discount ₹"}</label>
                <input className="form-input" type="number" value={form.discountValue} onChange={(e) => setForm({ ...form, discountValue: e.target.value })} />
              </div>
            )}
            <div className="form-group">
              <label className="form-label">Total Fees</label>
              <input className="form-input" type="number" value={computedFees.totalFees} readOnly tabIndex={-1} style={{ background: "var(--gray-100)", cursor: "not-allowed" }} />
            </div>
            <div className="form-group">
              <label className="form-label">Fees Paid (₹)</label>
              <input className="form-input" type="number" value={form.feesPaid} onChange={(e) => setForm({ ...form, feesPaid: e.target.value })} />
            </div>
            <div className="form-group">
              <label className="form-label">Pending / Balance</label>
              <input className="form-input" type="number" value={computedFees.pendingFees} readOnly tabIndex={-1} style={{ background: "var(--gray-100)", cursor: "not-allowed", color: computedFees.pendingFees > 0 ? "#DC2626" : "#059669" }} />
            </div>
          </div>

          {/* Follow-up */}
          <h4 style={{ margin: "20px 0 12px", display: "flex", alignItems: "center", gap: 6 }}>
            <Calendar size={16} /> Follow-up
          </h4>
          <div className="form-grid">
            <div className="form-group">
              <label className="form-label">Next Follow-up Date</label>
              <input className="form-input" type="date" value={form.followUpDate} onChange={(e) => setForm({ ...form, followUpDate: e.target.value })} />
            </div>
            <div className="form-group">
              <label className="form-label">Follow-up Note</label>
              <input className="form-input" value={form.followUpNote} onChange={(e) => setForm({ ...form, followUpNote: e.target.value })} placeholder="e.g. Call for LL renewal" />
            </div>
          </div>

          {formError && <div className="error-message" style={{ marginBottom: 8 }}>{formError}</div>}
          <div style={{ display: "flex", gap: 12 }}>
            <button type="submit" className="btn btn-primary">
              {editingId ? "Update" : "Submit"}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => { resetForm(); setView("list"); }}>
              Cancel
            </button>
          </div>
        </form>
      </div>
    );
  }

  if (view === "details" && detailRecord) {
    const r = detailRecord;
    return (
      <div className="card">
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
          <button className="btn btn-sm" onClick={() => { setDetailRecord(null); setView("list"); }}>
            <ArrowLeft size={16} />
          </button>
          <h3 style={{ margin: 0 }}>License Service Details</h3>
        </div>
        <div className="detail-grid">
          <div className="detail-item"><span className="detail-label">Name</span><span className="detail-value">{r.name}</span></div>
          <div className="detail-item"><span className="detail-label">Phone</span><span className="detail-value">{r.phone}</span></div>
          <div className="detail-item"><span className="detail-label">Email</span><span className="detail-value">{r.email || "—"}</span></div>
          <div className="detail-item"><span className="detail-label">DOB</span><span className="detail-value">{r.dob || "—"}</span></div>
          <div className="detail-item"><span className="detail-label">Work</span><span className="detail-value">{r.work || "—"}</span></div>
          <div className="detail-item"><span className="detail-label">LL Number</span><span className="detail-value">{r.llNumber || "—"}</span></div>
          <div className="detail-item"><span className="detail-label">LL Issue</span><span className="detail-value">{r.llIssueDate || "—"}</span></div>
          <div className="detail-item"><span className="detail-label">LL Expiry</span><span className="detail-value">{r.llExpiryDate || "—"}</span></div>
          <div className="detail-item"><span className="detail-label">DL Number</span><span className="detail-value">{r.dlNumber || "—"}</span></div>
          <div className="detail-item"><span className="detail-label">DL Issue</span><span className="detail-value">{r.dlIssueDate || "—"}</span></div>
          <div className="detail-item"><span className="detail-label">DL Expiry</span><span className="detail-value">{r.dlExpiryDate || "—"}</span></div>
          <div className="detail-item"><span className="detail-label">Total Fees</span><span className="detail-value">₹{(r.totalFees || 0).toLocaleString()}</span></div>
          <div className="detail-item"><span className="detail-label">Fees Paid</span><span className="detail-value">₹{(r.feesPaid || 0).toLocaleString()}</span></div>
          <div className="detail-item"><span className="detail-label">Balance</span><span className={`detail-value ${(r.remainingFees || 0) <= 0 ? "text-success" : "text-danger"}`}>₹{(r.remainingFees || 0).toLocaleString()}</span></div>
          {r.followUpDate && <div className="detail-item"><span className="detail-label">Next Follow-up</span><span className="detail-value">{r.followUpDate}</span></div>}
          {r.followUpNote && <div className="detail-item"><span className="detail-label">Follow-up Note</span><span className="detail-value">{r.followUpNote}</span></div>}
        </div>
        <div style={{ display: "flex", gap: 12, marginTop: 16 }}>
          <button className="btn btn-primary" onClick={() => { setDetailRecord(null); handleEdit(r.id); }}>Edit</button>
          <button className="btn btn-secondary" onClick={() => setView("list")}>Back</button>
        </div>
      </div>
    );
  }

  // List view
  return (
    <div className="card">
      {dueFollowUps.length > 0 && (
        <div style={{ marginBottom: 16, padding: "14px 16px", borderRadius: 8, border: "1px solid #FECACA", background: "#FFF7ED" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
            <BadgeAlert size={18} style={{ color: "#EA580C" }} />
            <strong style={{ fontSize: 15, color: "#9A3412" }}>
              {dueFollowUps.length} follow-up{dueFollowUps.length > 1 ? "s" : ""} due today / overdue
            </strong>
          </div>
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            {dueFollowUps.map((r) => {
              const overdue = r.date < todayStr;
              return (
                <div key={`${r.key}-${r.id}`} style={{
                  display: "flex", alignItems: "center", justifyContent: "space-between",
                  flexWrap: "wrap", gap: 10, padding: "10px 12px", borderRadius: 8,
                  background: "#fff", border: "1px solid #FED7AA",
                }}>
                  <div style={{ fontSize: 14 }}>
                    <strong>
                      {branchName && <span className="inquiry-badge" style={{ background: "#E0E7FF", color: "#4338CA", marginRight: 6 }}>{branchName}</span>}
                      {r.name}
                    </strong>
                    <span style={{ color: "var(--gray-500)", marginLeft: 8 }}>{r.phone}</span>
                    <div style={{ fontSize: 12, color: "var(--gray-500)", marginTop: 2 }}>
                      <Calendar size={12} style={{ marginRight: 4, verticalAlign: "middle" }} />
                      {r.note}: {r.date}
                      {overdue && <span style={{ color: "#EA580C", fontWeight: 600 }}> (Overdue)</span>}
                    </div>
                  </div>
                  <div style={{ display: "flex", gap: 6 }}>
                    <button className="btn btn-sm btn-whatsapp" style={{ padding: "4px 10px", fontSize: 12 }}
                      onClick={() => sendWhatsApp(r)} disabled={!r.phone}>
                      <MessageCircle size={14} /> WhatsApp
                    </button>
                    <button className="btn btn-sm btn-primary" style={{ padding: "4px 10px", fontSize: 12 }}
                      onClick={() => clearFollowUp(r.id, r.key)}>
                      <Check size={14} /> Done
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16, flexWrap: "wrap", gap: 8 }}>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <Car size={20} style={{ color: "var(--primary)" }} />
          <h3 style={{ margin: 0 }}>License Services</h3>
        </div>
        <button className="btn btn-primary" onClick={() => { resetForm(); setView("form"); }}>
          <Plus size={16} style={{ marginRight: 4 }} /> Fill Form
        </button>
      </div>

      <div className="search-bar" style={{ marginBottom: 16 }}>
        <Search size={16} style={{ color: "var(--gray-400)" }} />
        <input
          type="text"
          placeholder="Search by name or phone..."
          value={search}
          onChange={(e) => setSearch(e.target.value)}
        />
      </div>

      {filtered.length === 0 ? (
        <p style={{ color: "var(--gray-500)", textAlign: "center", padding: "24px 0" }}>No records yet. Click "Fill Form" to add one.</p>
      ) : (
        <div className="table-wrapper">
          <table className="data-table">
            <thead>
              <tr>
                <th>Student Name</th>
                <th>Phone</th>
                <th>Work</th>
                <th>Fees Paid</th>
                <th>Balance</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((r) => (
                <tr key={r.id}>
                  <td style={{ fontWeight: 600 }}>{r.name}</td>
                  <td>{r.phone}</td>
                  <td>{r.work || "—"}</td>
                  <td>₹{(r.feesPaid || 0).toLocaleString()}</td>
                  <td>
                    <span className={`badge ${(r.remainingFees || 0) <= 0 ? "badge-success" : "badge-danger"}`}>
                      ₹{(r.remainingFees || 0).toLocaleString()}
                    </span>
                  </td>
                  <td>
                    <div className="action-btns">
                      <button className="btn btn-sm btn-whatsapp" title="Share invoice on WhatsApp" disabled={!r.phone} onClick={() => handleShareInvoice(r)}>
                        <MessageCircle size={15} />
                      </button>
                      <button className="btn btn-sm" title="View" onClick={() => handleView(r.id)}>
                        <Eye size={15} />
                      </button>
                      <button className="btn btn-sm" title="Edit" onClick={() => handleEdit(r.id)}>
                        <Pencil size={15} />
                      </button>
                      <button className="btn btn-sm" title="Delete" onClick={() => handleDelete(r.id, r.name)}>
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
