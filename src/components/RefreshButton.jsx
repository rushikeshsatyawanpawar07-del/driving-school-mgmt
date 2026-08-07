import { RefreshCw } from "lucide-react";

export default function RefreshButton() {
  const handleRefresh = () => {
    window.location.reload();
  };

  return (
    <button
      type="button"
      className="refresh-button"
      title="Refresh this page"
      onClick={handleRefresh}
    >
      <RefreshCw size={18} />
      Refresh
    </button>
  );
}
