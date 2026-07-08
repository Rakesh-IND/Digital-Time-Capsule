import { LogOut, Plus, Settings, TimerReset } from "lucide-react";
import type { Session } from "@supabase/supabase-js";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";

import { supabase } from "../lib/supabase";

type LayoutProps = {
  session: Session;
};

export function Layout({ session }: LayoutProps) {
  const navigate = useNavigate();
  const signOut = async () => {
    await supabase.auth.signOut();
    navigate("/");
  };

  return (
    <div className="min-h-screen bg-[var(--page)] text-[var(--text)]">
      <header className="sticky top-0 z-30 border-b border-white/10 bg-[rgba(12,19,17,0.82)] backdrop-blur-xl">
        <nav className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <Link className="flex items-center gap-2 font-semibold tracking-wide" to="/dashboard">
            <span className="brand-mark"><TimerReset size={19} /></span>
            Time Capsule
          </Link>
          <div className="flex items-center gap-2">
            <NavLink className="nav-link hidden sm:inline-flex" to="/dashboard">
              My Capsules
            </NavLink>
            <NavLink className="icon-link" to="/capsules/new" title="Create capsule">
              <Plus size={18} />
            </NavLink>
            <NavLink className="icon-link" to="/settings" title="Settings">
              <Settings size={18} />
            </NavLink>
            <button className="icon-link" type="button" onClick={signOut} title={`Sign out ${session.user.email ?? ""}`}>
              <LogOut size={18} />
            </button>
          </div>
        </nav>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8">
        <Outlet />
      </main>
    </div>
  );
}

