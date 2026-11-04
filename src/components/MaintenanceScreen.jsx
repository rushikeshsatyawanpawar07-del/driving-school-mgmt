import { SCHOOL } from "../config/schoolConfig";

const hasUsablePhone = (p) => (p || "").replace(/[^\d]/g, "").length >= 10;

export default function MaintenanceScreen() {
  const m = SCHOOL.maintenance || {};
  const phone = m.supportPhone || "";
  const telHref = "tel:" + phone.replace(/[^\d+]/g, "");

  return (
    <div className="maintenance-page">
      <div className="maintenance-card">
        <div className="maintenance-logo">
          <img src="/logo.jpeg" alt={SCHOOL.name} />
        </div>

        <span className="maintenance-badge">
          <span className="maintenance-badge-dot" />
          Scheduled Maintenance
        </span>

        <h1>{m.title || "We'll be right back"}</h1>
        <p className="maintenance-message">{m.message}</p>

        <div className="maintenance-contact">
          <p className="maintenance-contact-label">Need access urgently? Contact support</p>

          {hasUsablePhone(phone) && (
            <a className="maintenance-phone" href={telHref}>
              {phone}
            </a>
          )}

          {m.supportEmail && (
            <a className="maintenance-email" href={`mailto:${m.supportEmail}`}>
              {m.supportEmail}
            </a>
          )}
        </div>

        <button type="button" className="maintenance-refresh" onClick={() => window.location.reload()}>
          Refresh
        </button>

        <p className="maintenance-school">{SCHOOL.name}</p>
      </div>
    </div>
  );
}
