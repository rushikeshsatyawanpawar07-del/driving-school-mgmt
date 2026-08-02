import { useState } from "react";
import { addVehicleService, updateVehicleService } from "../services/vehicleService";
import { generateHypothicationInvoice } from "../services/invoiceService";
import { ArrowLeft, User, Car, Wallet, StickyNote, FileSignature } from "lucide-react";

function emptyForm() {
  return {
    name: "", phone: "",
    vehicleNumber: "",
    fees: 0, totalFees: 0,
    discountType: "", discountValue: 0,
    feesPaid: 0, pendingFees: 0, remainingFees: 0,
    note: "",
  };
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

export default function HypothicationSection({ branchId, branchName, onBack, initialData, editingId }) {
  const [form, setForm] = useState(() => ({
    ...emptyForm(),
    ...(initialData || {}),
  }));
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const computedFees = calcFees(form);

  const resetForm = () => {
    setForm({ ...emptyForm() });
    setFormError("");
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError("");
    if (!form.name.trim()) {
      setFormError("Name is required.");
      return;
    }
    if (!form.phone.trim()) {
      setFormError("Phone number is required.");
      return;
    }
    if (!form.vehicleNumber.trim()) {
      setFormError("Vehicle number is required.");
      return;
    }
    const feeCalc = calcFees(form);
    const payload = {
      ...form,
      ...feeCalc,
      serviceType: "hypothication",
      branchId,
    };
    setSaving(true);
    try {
      if (editingId) {
        await updateVehicleService(editingId, payload);
      } else {
        await addVehicleService(payload);
      }
      resetForm();
      onBack();
      generateHypothicationInvoice(payload, branchName).catch((err) => {
        console.error("Failed to generate hypothication invoice", err);
      });
    } catch (err) {
      setFormError(err.message || "Failed to save. Check console.");
      console.error("Failed to save hypothication record", err);
    } finally {
      setSaving(false);
    }
  };

  if (!branchId) {
    return <div className="card"><p style={{ color: "var(--gray-500)", textAlign: "center", padding: 24 }}>Select a branch to use Vehicle Services.</p></div>;
  }

  return (
    <div className="card">
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 16 }}>
        <button className="btn btn-sm" onClick={() => { resetForm(); onBack(); }}>
          <ArrowLeft size={16} />
        </button>
        <h3 style={{ margin: 0 }}>{editingId ? "Edit" : "New"} Vehicle Hypothication</h3>
      </div>

      <form onSubmit={handleSubmit}>
        {/* Customer Info */}
        <h4 style={{ margin: "16px 0 12px", display: "flex", alignItems: "center", gap: 6 }}>
          <User size={16} /> Customer Information
        </h4>
        <div className="form-grid">
          <div className="form-group">
            <label className="form-label">Name *</label>
            <input className="form-input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Customer's full name" />
          </div>
          <div className="form-group">
            <label className="form-label">Phone *</label>
            <input className="form-input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="Phone number" />
          </div>
          <div className="form-group">
            <label className="form-label">Vehicle Number *</label>
            <input className="form-input" value={form.vehicleNumber} onChange={(e) => setForm({ ...form, vehicleNumber: e.target.value })} placeholder="e.g. MH 12 AB 1234" />
          </div>
        </div>

        {/* Fees */}
        <h4 style={{ margin: "20px 0 12px", display: "flex", alignItems: "center", gap: 6 }}>
          <Wallet size={16} /> Fees
        </h4>
        <div className="form-grid">
          <div className="form-group">
            <label className="form-label">Service Fees (₹)</label>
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

        {/* Note */}
        <h4 style={{ margin: "20px 0 12px", display: "flex", alignItems: "center", gap: 6 }}>
          <StickyNote size={16} /> Note
        </h4>
        <div className="form-group">
          <textarea className="form-input" rows={3} value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Any remarks, documents collected, next steps..." />
        </div>

        {formError && <div className="error-message" style={{ marginBottom: 8 }}>{formError}</div>}
        <div style={{ display: "flex", gap: 12 }}>
          <button type="submit" className="btn btn-primary" disabled={saving}>
            <FileSignature size={16} style={{ marginRight: 4 }} />{saving ? "Saving..." : (editingId ? "Update" : "Save & Create Invoice")}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => { resetForm(); onBack(); }}>
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
