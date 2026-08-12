import { useState, useEffect } from "react";
import { subscribeAllVehicleServices, deleteVehicleService, updateVehicleService } from "../services/vehicleService";
import {
  generateTransferInvoice, generatePucInvoice, generateInsuranceInvoice, generateHypothicationInvoice, shareInvoiceWhatsApp,
} from "../services/invoiceService";
import { getInvoiceSchoolName } from "../config/schoolConfig";
import TransferOfOwnershipSection from "./TransferOfOwnershipSection";
import PucSection from "./PucSection";
import InsuranceSection from "./InsuranceSection";
import HypothicationSection from "./HypothicationSection";
import { Search, Eye, Pencil, Trash2, ArrowLeft, Phone, Users, ChevronDown, ChevronRight, BadgeAlert, Calendar, MessageCircle, Check } from "lucide-react";

const SERVICE_LABELS = {
  transfer: "Transfer of Ownership",
  puc: "PUC",
  insurance: "Insurance",
  hypothication: "Vehicle Hypothication",
};

export default function VehicleServicesList({ branchId, branchName }) {
  const [records, setRecords] = useState([]);
  const [filtered, setFiltered] = useState([]);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [detailRecord, setDetailRecord] = useState(null);
  const [editRecord, setEditRecord] = useState(null);

  useEffect(() => {
    if (!branchId) return;
    const unsub = subscribeAllVehicleServices(branchId, (data) => {
      setRecords(data);
      setFiltered(data);
    });
    return unsub;
  }, [branchId]);

  useEffect(() => {
    const s = search.toLowerCase().trim();
    let list = records;
    if (filter !== "all") list = list.filter((r) => r.serviceType === filter);
    if (s) {
      list = list.filter((r) =>
        (r.buyerName && r.buyerName.toLowerCase().includes(s)) ||
        (r.name && r.name.toLowerCase().includes(s)) ||
        (r.buyerPhone && r.buyerPhone.includes(s)) ||
        (r.phone && r.phone.includes(s)) ||
        (r.vehicleNumber && r.vehicleNumber.toLowerCase().includes(s))
      );
    }
    setFiltered(list);
  }, [search, filter, records]);

  const displayName = (r) => r.buyerName || r.name || "—";
  const displayPhone = (r) => r.buyerPhone || r.phone || "—";

  const handleDelete = (id, name) => {
    if (window.confirm(`Delete vehicle service record for ${name}?`)) {
      deleteVehicleService(id).catch(console.error);
    }
  };

  const todayStr = new Date().toISOString().split("T")[0];
  const dueFollowUps = [];
  records.forEach((r) => {
    if (r.serviceType === "puc" && r.pucFollowUpDate && r.pucFollowUpDate <= todayStr) {
      dueFollowUps.push({
        key: "puc",
        id: r.id,
        name: displayName(r),
        phone: displayPhone(r),
        date: r.pucFollowUpDate,
        note: "PUC Expiry",
      });
    }
    if (r.serviceType === "insurance" && r.insuranceFollowUpDate && r.insuranceFollowUpDate <= todayStr) {
      dueFollowUps.push({
        key: "insurance",
        id: r.id,
        name: displayName(r),
        phone: displayPhone(r),
        date: r.insuranceFollowUpDate,
        note: "Insurance Expiry",
      });
    }
  });
  dueFollowUps.sort((a, b) => a.date.localeCompare(b.date));

  const clearFollowUp = async (r) => {
    const update = r.key === "puc" ? { pucFollowUpDate: "" } : { insuranceFollowUpDate: "" };
    try {
      await updateVehicleService(r.id, update);
    } catch (e) {
      console.error("Failed to clear follow-up", e);
    }
  };

  const sendWhatsApp = (r) => {
    if (!r.phone) return;
    const phone = r.phone.toString().replace(/\D/g, "");
    const msg = `Hello ${r.name}, this is a follow-up from NEW BHARATIS MOTOR DRIVING SCHOOL. ${r.note} is due on ${r.date}. Please contact us.`;
    window.open(`https://wa.me/${phone}?text=${encodeURIComponent(msg)}`, "_blank", "noopener,noreferrer");
  };

  const handleShareInvoice = async (r) => {
    const phone = r.buyerPhone || r.phone;
    if (!phone) return;
    const genMap = {
      transfer: generateTransferInvoice,
      puc: generatePucInvoice,
      insurance: generateInsuranceInvoice,
      hypothication: generateHypothicationInvoice,
    };
    const gen = genMap[r.serviceType];
    if (!gen) return;
    const name = r.buyerName || r.name || "";
    const caption = `Hello ${name}, your invoice from ${getInvoiceSchoolName(branchName)} is attached.`;
    await shareInvoiceWhatsApp(gen, r, branchName, caption);
  };

  if (!branchId) {
    return <div className="card"><p style={{ color: "var(--gray-500)", textAlign: "center", padding: 24 }}>Select a branch to view Vehicle Services.</p></div>;
  }

  if (editRecord) {
    if (editRecord.serviceType === "puc") {
      return (
        <PucSection
          branchId={branchId}
          branchName={branchName}
          initialData={editRecord}
          editingId={editRecord.id}
          onBack={() => setEditRecord(null)}
        />
      );
    }
    if (editRecord.serviceType === "insurance") {
      return (
        <InsuranceSection
          branchId={branchId}
          branchName={branchName}
          initialData={editRecord}
          editingId={editRecord.id}
          onBack={() => setEditRecord(null)}
        />
      );
    }
    if (editRecord.serviceType === "hypothication") {
      return (
        <HypothicationSection
          branchId={branchId}
          branchName={branchName}
          initialData={editRecord}
          editingId={editRecord.id}
          onBack={() => setEditRecord(null)}
        />
      );
    }
    return (
      <TransferOfOwnershipSection
        branchId={branchId}
        branchName={branchName}
        initialData={editRecord}
        editingId={editRecord.id}
        onBack={() => setEditRecord(null)}
      />
    );
  }

  if (detailRecord) {
    const r = detailRecord;
    return (
      <div className="card">
        <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
          <button className="btn btn-sm" onClick={() => setDetailRecord(null)}>
            <ArrowLeft size={16} />
          </button>
          <h3 style={{ margin: 0 }}>Vehicle Service Details</h3>
        </div>
        <div className="detail-grid">
          <div className="detail-item"><span className="detail-label">Service</span><span className="detail-value">{SERVICE_LABELS[r.serviceType] || r.serviceType || "—"}</span></div>
          <div className="detail-item"><span className="detail-label">Name</span><span className="detail-value">{displayName(r)}</span></div>
          <div className="detail-item"><span className="detail-label">Phone</span><span className="detail-value">{displayPhone(r)}</span></div>
          {r.serviceType === "transfer" && (
            <>
              <div className="detail-item"><span className="detail-label">Seller Name</span><span className="detail-value">{r.sellerName || "—"}</span></div>
              <div className="detail-item"><span className="detail-label">Seller Phone</span><span className="detail-value">{r.sellerPhone || "—"}</span></div>
            </>
          )}
          {r.address && <div className="detail-item" style={{ gridColumn: "1 / -1" }}><span className="detail-label">Address</span><span className="detail-value">{r.address}</span></div>}
          <div className="detail-item"><span className="detail-label">Vehicle Number</span><span className="detail-value">{r.vehicleNumber || "—"}</span></div>
          {r.serviceType === "puc" && (
            <>
              <div className="detail-item"><span className="detail-label">PUC Issue Date</span><span className="detail-value">{r.pucIssueDate || "—"}</span></div>
              <div className="detail-item"><span className="detail-label">PUC Expiry Date</span><span className="detail-value">{r.pucExpiryDate || "—"}</span></div>
            </>
          )}
          {r.serviceType === "insurance" && (
            <>
              <div className="detail-item"><span className="detail-label">Insurance Issue Date</span><span className="detail-value">{r.insuranceIssueDate || "—"}</span></div>
              <div className="detail-item"><span className="detail-label">Insurance Expiry Date</span><span className="detail-value">{r.insuranceExpiryDate || "—"}</span></div>
            </>
          )}
          <div className="detail-item"><span className="detail-label">Total Fees</span><span className="detail-value">₹{(r.totalFees || 0).toLocaleString()}</span></div>
          <div className="detail-item"><span className="detail-label">Fees Paid</span><span className="detail-value">₹{(r.feesPaid || 0).toLocaleString()}</span></div>
          <div className="detail-item"><span className="detail-label">Balance</span><span className={`detail-value ${(r.remainingFees || 0) <= 0 ? "text-success" : "text-danger"}`}>₹{(r.remainingFees || 0).toLocaleString()}</span></div>
          {r.note && <div className="detail-item" style={{ gridColumn: "1 / -1" }}><span className="detail-label">Note</span><span className="detail-value">{r.note}</span></div>}
        </div>
        <div style={{ display: "flex", gap: 12, marginTop: 16 }}>
          {(r.serviceType === "transfer" || r.serviceType === "puc" || r.serviceType === "insurance" || r.serviceType === "hypothication") && (
            <button className="btn btn-primary" onClick={() => { setEditRecord(r); setDetailRecord(null); }}>Edit</button>
          )}
          <button className="btn btn-secondary" onClick={() => setDetailRecord(null)}>Back</button>
        </div>
      </div>
    );
  }

  const filterOptions = [
    { key: "all", label: "All Services" },
    { key: "transfer", label: "Transfer of Ownership" },
    { key: "puc", label: "PUC" },
    { key: "insurance", label: "Insurance" },
    { key: "hypothication", label: "Vehicle Hypothication" },
  ];
  const currentFilterLabel = filterOptions.find((o) => o.key === filter)?.label || "All Services";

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
                      onClick={() => clearFollowUp(r)}>
                      <Check size={14} /> Done
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
        <Users size={20} style={{ color: "var(--primary)" }} />
        <h3 style={{ margin: 0 }}>All Vehicle Service Clients</h3>
      </div>

      <div style={{ display: "flex", gap: 8, marginBottom: 16, flexWrap: "wrap", alignItems: "center" }}>
        <div className="search-bar" style={{ flex: 1, minWidth: 220 }}>
          <Search size={16} style={{ color: "var(--gray-400)" }} />
          <input
            type="text"
            placeholder="Search by name, phone or vehicle number..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>

        <div style={{ position: "relative" }}>
          <button
            className="btn btn-secondary"
            style={{ display: "flex", alignItems: "center", gap: 6 }}
            onClick={() => setDropdownOpen(!dropdownOpen)}
          >
            {currentFilterLabel} <ChevronDown size={14} />
          </button>
          {dropdownOpen && (
            <>
              <div
                style={{ position: "fixed", inset: 0, zIndex: 9 }}
                onClick={() => setDropdownOpen(false)}
              />
              <div className="services-dropdown">
                {filterOptions.map((o) => (
                  <div
                    key={o.key}
                    onClick={() => { setFilter(o.key); setDropdownOpen(false); }}
                    style={{
                      padding: "9px 14px", cursor: "pointer", fontSize: 14,
                      background: filter === o.key ? "#F0F9FF" : "#fff",
                      fontWeight: filter === o.key ? 600 : 400,
                      borderBottom: "1px solid #f0f0f0",
                    }}
                    onMouseOver={(e) => { if (filter !== o.key) e.currentTarget.style.background = "#f8fafc"; }}
                    onMouseOut={(e) => { e.currentTarget.style.background = filter === o.key ? "#F0F9FF" : "#fff"; }}
                  >
                    {o.label}
                    <span style={{ float: "right", color: "var(--gray-500)", fontSize: 12 }}>
                      {o.key === "all" ? records.length : records.filter((r) => r.serviceType === o.key).length}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {filtered.length === 0 ? (
        <p style={{ color: "var(--gray-500)", textAlign: "center", padding: "24px 0" }}>
          No records found. Use the options above to add a new vehicle service client.
        </p>
      ) : (
        <>
          <div className="table-wrapper desktop-table">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Phone</th>
                  <th>Vehicle Service</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((r) => (
                  <tr key={r.id}>
                    <td style={{ fontWeight: 600 }}>{displayName(r)}</td>
                    <td>{displayPhone(r)}</td>
                    <td>
                      <span className="badge badge-primary">{SERVICE_LABELS[r.serviceType] || r.serviceType || "—"}</span>
                    </td>
                    <td>
                      <div className="action-btns">
                        <button className="btn btn-sm btn-whatsapp" title="Share invoice on WhatsApp" disabled={!displayPhone(r)} onClick={() => handleShareInvoice(r)}>
                          <MessageCircle size={15} />
                        </button>
                        <button className="btn btn-sm" title="View" onClick={() => setDetailRecord(r)}>
                          <Eye size={15} />
                        </button>
                        <button
                          className="btn btn-sm"
                          title="Edit"
                          disabled={false}
                          onClick={() => setEditRecord(r)}
                        >
                          <Pencil size={15} />
                        </button>
                        <button className="btn btn-sm" title="Delete" onClick={() => handleDelete(r.id, displayName(r))}>
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mobile-cards" style={{ marginTop: 4 }}>
            {filtered.map((r) => (
              <div
                key={r.id}
                className="services-list-row"
                onClick={() => setDetailRecord(r)}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div className="services-list-name">{displayName(r)}</div>
                  <div className="services-list-sub">
                    <Phone size={12} style={{ marginRight: 4, verticalAlign: "middle" }} />
                    {displayPhone(r)}
                  </div>
                </div>
                <span className="badge badge-primary">{SERVICE_LABELS[r.serviceType] || r.serviceType || "—"}</span>
                <ChevronRight size={16} style={{ color: "var(--gray-400)", flexShrink: 0 }} />
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}
