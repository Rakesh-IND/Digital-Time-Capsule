import type { Session } from "@supabase/supabase-js";
import { Loader2 } from "lucide-react";
import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";

import { Layout } from "./components/Layout";
import { supabase } from "./lib/supabase";
import AuthPage from "./pages/AuthPage";
import CapsuleDetailPage from "./pages/CapsuleDetailPage";
import CreateCapsulePage from "./pages/CreateCapsulePage";
import DashboardPage from "./pages/DashboardPage";
import LandingPage from "./pages/LandingPage";
import PublicCapsulePage from "./pages/PublicCapsulePage";
import SettingsPage from "./pages/SettingsPage";

type AuthContextValue = {
  session: Session | null;
  loading: boolean;
};

const AuthContext = createContext<AuthContextValue>({ session: null, loading: true });

export function useAuth() {
  return useContext(AuthContext);
}

function RequireAuth({ session }: { session: Session | null }) {
  const location = useLocation();
  if (!session) {
    return <Navigate to="/auth" replace state={{ from: location.pathname }} />;
  }
  return <Layout session={session} />;
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setLoading(false);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      setSession(nextSession);
      setLoading(false);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  const value = useMemo(() => ({ session, loading }), [session, loading]);

  if (loading) {
    return (
      <div className="grid min-h-screen place-items-center bg-[var(--page)] text-[var(--text)]">
        <Loader2 className="animate-spin text-[var(--accent)]" />
      </div>
    );
  }

  return (
    <AuthContext.Provider value={value}>
      <Routes>
        <Route path="/" element={<LandingPage session={session} />} />
        <Route path="/auth" element={<AuthPage />} />
        <Route path="/capsule/:shareToken" element={<PublicCapsulePage />} />
        <Route element={<RequireAuth session={session} />}>
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/capsules/new" element={<CreateCapsulePage />} />
          <Route path="/capsules/:id" element={<CapsuleDetailPage />} />
          <Route path="/settings" element={<SettingsPage />} />
        </Route>
        <Route path="*" element={<Navigate to={session ? "/dashboard" : "/"} replace />} />
      </Routes>
    </AuthContext.Provider>
  );
}

