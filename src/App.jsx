import { useState, useEffect } from "react";
import { Routes, Route, Navigate } from "react-router-dom";
import { enableNetwork, disableNetwork } from "firebase/firestore";
import { AuthProvider } from "./context/AuthContext";
import { BranchProvider } from "./context/BranchContext";
import { NotificationProvider } from "./context/NotificationContext";
import ErrorBoundary from "./components/ErrorBoundary";
import ProtectedRoute from "./components/ProtectedRoute";
import LoginPage from "./components/LoginPage";
import MaintenanceScreen from "./components/MaintenanceScreen";
import OwnerDashboard from "./components/OwnerDashboard";
import TeacherDashboard from "./components/TeacherDashboard";
import ReceptionDashboard from "./components/ReceptionDashboard";
import ClientDashboard from "./components/ClientDashboard";
import { db } from "./firebase";
import { SCHOOL } from "./config/schoolConfig";

function ConnectivityBanner() {
  const [offline, setOffline] = useState(!navigator.onLine);
  const [reconnecting, setReconnecting] = useState(false);

  useEffect(() => {
    const onOffline = () => setOffline(true);
    const onOnline = async () => {
      setReconnecting(true);
      try {
        await disableNetwork(db);
        await enableNetwork(db);
      } catch { /* ignore */ }
      setOffline(false);
      setReconnecting(false);
    };
    window.addEventListener("offline", onOffline);
    window.addEventListener("online", onOnline);
    const retry = setInterval(async () => {
      if (navigator.onLine && offline) {
        try {
          await disableNetwork(db);
          await enableNetwork(db);
          setOffline(false);
        } catch { /* ignore */ }
      }
    }, 5000);
    return () => {
      window.removeEventListener("offline", onOffline);
      window.removeEventListener("online", onOnline);
      clearInterval(retry);
    };
  }, [offline]);

  if (!offline && !reconnecting) return null;

  return (
    <div className="connectivity-banner">
      {reconnecting
        ? "Reconnecting..."
        : "No internet connection. Check your connection and disable any ad blockers for this site."}
    </div>
  );
}

export default function App() {
  // 🔒 Maintenance lock — shows the maintenance screen instead of the whole app.
  if (SCHOOL.maintenance?.enabled) {
    return (
      <ErrorBoundary>
        <MaintenanceScreen />
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
    <AuthProvider>
      <BranchProvider>
      <NotificationProvider>
        <ConnectivityBanner />
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route
            path="/owner-dashboard"
            element={
              <ProtectedRoute allowedRole="owner">
                <OwnerDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/teacher-dashboard"
            element={
              <ProtectedRoute allowedRole="teacher">
                <TeacherDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/reception-dashboard"
            element={
              <ProtectedRoute allowedRole="reception">
                <ReceptionDashboard />
              </ProtectedRoute>
            }
          />
          <Route
            path="/client-dashboard"
            element={
              <ProtectedRoute allowedRole="client">
                <ClientDashboard />
              </ProtectedRoute>
            }
          />
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </NotificationProvider>
      </BranchProvider>
    </AuthProvider>
    </ErrorBoundary>
  );
}
