import { useState } from "react";
import { FileText, ShieldCheck, CreditCard, FileSignature, ArrowLeft } from "lucide-react";
import TransferOfOwnershipSection from "./TransferOfOwnershipSection";
import PucSection from "./PucSection";
import InsuranceSection from "./InsuranceSection";
import HypothicationSection from "./HypothicationSection";
import VehicleServicesList from "./VehicleServicesList";

const OPTIONS = [
  { key: "transfer", label: "Transfer of Ownership", icon: FileText },
  { key: "puc", label: "PUC", icon: ShieldCheck },
  { key: "insurance", label: "Insurance", icon: CreditCard },
  { key: "hypothication", label: "Vehicle Hypothication", icon: FileSignature },
];

export default function VehicleServicesSection({ branchId, branchName }) {
  const [vehicleOption, setVehicleOption] = useState(null);

  return (
    <div className="card">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 }}>
        <h2 style={{ margin: 0 }}>Vehicle Services</h2>
        {vehicleOption && (
          <button className="btn btn-sm btn-secondary" onClick={() => setVehicleOption(null)}>
            <ArrowLeft size={16} style={{ marginRight: 4 }} />Back
          </button>
        )}
      </div>
      {!vehicleOption ? (
        <div className="stats-grid">
          {OPTIONS.map((opt) => (
            <button
              key={opt.key}
              className="stat-card"
              style={{ textAlign: "left", cursor: "pointer", border: "1px solid var(--border, #e2e8f0)", background: "#fff" }}
              onClick={() => setVehicleOption(opt.key)}
            >
              <div className="stat-icon" style={{ background: "var(--primary)", color: "#fff" }}>
                <opt.icon size={24} />
              </div>
              <div className="stat-body">
                <h3 style={{ fontSize: 15, marginBottom: 4 }}>{opt.label}</h3>
                <p className="stat-number" style={{ fontSize: 13 }}>Click to open</p>
              </div>
            </button>
          ))}
        </div>
      ) : vehicleOption === "transfer" ? (
        <TransferOfOwnershipSection
          branchId={branchId}
          branchName={branchName}
          onBack={() => setVehicleOption(null)}
        />
      ) : vehicleOption === "puc" ? (
        <PucSection
          branchId={branchId}
          branchName={branchName}
          onBack={() => setVehicleOption(null)}
        />
      ) : vehicleOption === "insurance" ? (
        <InsuranceSection
          branchId={branchId}
          branchName={branchName}
          onBack={() => setVehicleOption(null)}
        />
      ) : vehicleOption === "hypothication" ? (
        <HypothicationSection
          branchId={branchId}
          branchName={branchName}
          onBack={() => setVehicleOption(null)}
        />
      ) : null}

      <div style={{ marginTop: 24 }}>
        <VehicleServicesList branchId={branchId} branchName={branchName} />
      </div>
    </div>
  );
}
