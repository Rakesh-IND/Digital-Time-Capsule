import { Loader2, TimerReset } from "lucide-react";
import { FormEvent, useState } from "react";
import { Link, Navigate, useLocation, useNavigate } from "react-router-dom";

import { useAuth } from "../App";
import { hasSupabaseEnv, supabase } from "../lib/supabase";

type AuthMode = "login" | "signup";

export default function AuthPage() {
  const { session } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [mode, setMode] = useState<AuthMode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  if (session) {
    const from = (location.state as { from?: string } | null)?.from ?? "/dashboard";
    return <Navigate to={from} replace />;
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!hasSupabaseEnv) {
      setError("Supabase is not configured for this deployment yet. Add the Vercel environment variables, then redeploy.");
      return;
    }

    setBusy(true);
    setError("");
    setStatus("");

    const result =
      mode === "signup"
        ? await supabase.auth.signUp({
            email,
            password,
            options: { data: { display_name: name, app: "digital-time-capsule" } },
          })
        : await supabase.auth.signInWithPassword({ email, password });

    setBusy(false);
    if (result.error) {
      setError(result.error.message);
      return;
    }

    if (mode === "signup" && !result.data.session) {
      const signInResult = await supabase.auth.signInWithPassword({ email, password });
      if (signInResult.error) {
        setStatus("Check your email to confirm the account, then come back to sign in.");
        return;
      }
    }

    navigate("/dashboard");
  };

  return (
    <main className="grid min-h-screen place-items-center bg-[var(--page)] px-4 py-10 text-[var(--text)]">
      <div className="auth-panel">
        <Link className="mb-8 inline-flex items-center gap-2 font-semibold" to="/">
          <span className="brand-mark"><TimerReset size={18} /></span>
          Time Capsule
        </Link>
        <div className="mb-8">
          <p className="eyebrow">{mode === "signup" ? "Begin" : "Welcome back"}</p>
          <h1 className="text-3xl font-semibold">
            {mode === "signup" ? "Create your private capsule space." : "Open your capsule shelf."}
          </h1>
        </div>

        <div className="segmented mb-6">
          <button className={mode === "login" ? "active" : ""} type="button" onClick={() => setMode("login")}>
            Log in
          </button>
          <button className={mode === "signup" ? "active" : ""} type="button" onClick={() => setMode("signup")}>
            Sign up
          </button>
        </div>

        <form className="space-y-4" onSubmit={submit}>
          {mode === "signup" && (
            <label className="field">
              <span>Name</span>
              <input value={name} onChange={(event) => setName(event.target.value)} placeholder="Riya" />
            </label>
          )}
          <label className="field">
            <span>Email</span>
            <input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" />
          </label>
          <label className="field">
            <span>Password</span>
            <input required minLength={6} type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="At least 6 characters" />
          </label>

          {error && <p className="form-error">{error}</p>}
          {status && <p className="form-success">{status}</p>}

          <button className="primary-button w-full justify-center" disabled={busy} type="submit">
            {busy && <Loader2 className="animate-spin" size={18} />}
            {mode === "signup" ? "Create account" : "Log in"}
          </button>
        </form>
      </div>
    </main>
  );
}
