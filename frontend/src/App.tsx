import { useAuth } from "./context/AuthContext";
import { DashboardPage } from "./pages/DashboardPage";
import { LoginPage } from "./pages/LoginPage";

export default function App() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="login-wrapper">
        <div className="card" style={{ padding: "32px 42px", textAlign: "center" }}>
          <div className="brand-mark" style={{ margin: "0 auto 14px" }}>
            AOD
          </div>
          <div style={{ fontWeight: 700 }}>Verificando sesión con Angels of Death...</div>
        </div>
      </div>
    );
  }

  return user ? <DashboardPage /> : <LoginPage />;
}
