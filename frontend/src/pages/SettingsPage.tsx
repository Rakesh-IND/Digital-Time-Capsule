import { Loader2, Trash2 } from "lucide-react";
import { FormEvent, useState } from "react";
import { useNavigate } from "react-router-dom";

import { useAuth } from "../App";
import { deleteAccount } from "../lib/api";
import { supabase } from "../lib/supabase";

export default function SettingsPage() {
  const { session } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState((session?.user.user_metadata.display_name as string | undefined) ?? "");
  const [email, setEmail] = useState(session?.user.email ?? "");
  const [password, setPassword] = useState("");
  const [confirmDelete, setConfirmDelete] = useState("");
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [error, setError] = useState("");

  const updateProfile = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    setStatus("");
    const { error: updateError } = await supabase.auth.updateUser({
      email,
      password: password || undefined,
      data: { display_name: name },
    });
    setBusy(false);
    if (updateError) {
      setError(updateError.message);
      return;
    }
    setPassword("");
    setStatus("Profile updated. Email changes may require confirmation.");
  };

  const removeAccount = async () => {
    if (confirmDelete !== "DELETE") {
      setError("Type DELETE to confirm account deletion.");
      return;
    }
    setBusy(true);
    try {
      await deleteAccount();
      await supabase.auth.signOut();
      navigate("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete account");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl space-y-8">
      <div>
        <p className="eyebrow">Settings</p>
        <h1 className="text-4xl font-semibold">Account and profile</h1>
      </div>

      <form className="form-panel space-y-4" onSubmit={updateProfile}>
        <label className="field">
          <span>Name</span>
          <input value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <label className="field">
          <span>Email</span>
          <input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} />
        </label>
        <label className="field">
          <span>New password</span>
          <input minLength={6} type="password" value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Leave blank to keep current password" />
        </label>
        <button className="primary-button" disabled={busy} type="submit">
          {busy && <Loader2 className="animate-spin" size={18} />}
          Save changes
        </button>
      </form>

      <section className="danger-panel">
        <h2 className="text-2xl font-semibold">Delete account</h2>
        <p className="mt-2 text-[var(--muted)]">
          This permanently deletes your account, capsules, database rows, and stored media.
        </p>
        <label className="field mt-4">
          <span>Type DELETE to confirm</span>
          <input value={confirmDelete} onChange={(event) => setConfirmDelete(event.target.value)} />
        </label>
        <button className="danger-button mt-4" disabled={busy} type="button" onClick={removeAccount}>
          <Trash2 size={16} />
          Delete account
        </button>
      </section>

      {status && <p className="form-success">{status}</p>}
      {error && <p className="form-error">{error}</p>}
    </div>
  );
}

