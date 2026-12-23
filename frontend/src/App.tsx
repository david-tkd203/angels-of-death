import { LoadingModal } from "./components/LoadingModal";
import { useAuth } from "./context/AuthContext";
import { DashboardPage } from "./pages/DashboardPage";
import { LoginPage } from "./pages/LoginPage";

export default function App() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <LoadingModal
        open
        title="Verificando acceso..."
        subtitle="Validando sesión en Angels of Death MC"
      />
    );
  }

  return user ? <DashboardPage /> : <LoginPage />;
}
