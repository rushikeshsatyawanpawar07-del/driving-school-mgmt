import { useState } from "react";
import { addVehicleService, updateVehicleService } from "../services/vehicleService";
import { generateTransferInvoice } from "../services/invoiceService";
import { ArrowLeft, User, Car, Wallet, StickyNote, BadgeCheck } from "lucide-react";

function emptyForm() {
  return {
    buyerName: "", sellerName: "",
    buyerPhone: "", sellerPhone: "",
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

export default function TransferOfOwnershipSection({ branchId, branchName, onBack, initialData, editingId }) {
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
    if (!form.buyerName.trim() || !form.sellerName.trim()) {
      setFormError("Buyer and Seller names are required.");
      return;
    }
    if (!form.buyerPhone.trim() || !form.sellerPhone.trim()) {
      setFormError("Both buyer and seller phone numbers are required.");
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
      serviceType: "transfer",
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
      generateTransferInvoice(payload, branchName).catch((err) => {
        console.error("Failed to generate transfer invoice", err);
      });
    } catch (err) {
      setFormError(err.message || "Failed to save. Check console.");
      console.error("Failed to save transfer of ownership", err);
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
        <h3 style={{ margin: 0 }}>{editingId ? "Edit" : "New"} Transfer of Ownership</h3>
      </div>

      <form onSubmit={handleSubmit}>
        {/* Parties */}
        <h4 style={{ margin: "16px 0 12px", display: "flex", alignItems: "center", gap: 6 }}>
          <User size={16} /> Parties
        </h4>
        <div className="form-grid">
          <div className="form-group">
            <label className="form-label">Buyer Name *</label>
            <input className="form-input" value={form.buyerName} onChange={(e) => setForm({ ...form, buyerName: e.target.value })} placeholder="Buyer's full name" />
          </div>
          <div className="form-group">
            <label className="form-label">Buyer Phone *</label>
            <input className="form-input" value={form.buyerPhone} onChange={(e) => setForm({ ...form, buyerPhone: e.target.value })} placeholder="Buyer's phone number" />
          </div>
          <div className="form-group">
            <label className="form-label">Seller Name *</label>
            <input className="form-input" value={form.sellerName} onChange={(e) => setForm({ ...form, sellerName: e.target.value })} placeholder="Seller's full name" />
          </div>
          <div className="form-group">
            <label className="form-label">Seller Phone *</label>
            <input className="form-input" value={form.sellerPhone} onChange={(e) => setForm({ ...form, sellerPhone: e.target.value })} placeholder="Seller's phone number" />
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
            <BadgeCheck size={16} style={{ marginRight: 4 }} />{saving ? "Saving..." : (editingId ? "Update" : "Save & Create Invoice")}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => { resetForm(); onBack(); }}>
            Cancel
          </button>
        </div>
      </form>
    </div>
  );
}
