import { Copy, Loader2, LockKeyhole, MailOpen, Trash2 } from "lucide-react";
import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";

import { Countdown } from "../components/Countdown";
import { deleteCapsule, getCapsule, updateUnlockDate } from "../lib/api";
import { toDateTimeLocalValue } from "../lib/datetime";
import type { Capsule } from "../types";

export default function CapsuleDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [capsule, setCapsule] = useState<Capsule | null>(null);
  const [unlockAt, setUnlockAt] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const fetchCapsule = useCallback(() => {
    if (!id) return;
    getCapsule(id)
      .then((data) => {
        setCapsule(data);
        setUnlockAt(toDateTimeLocalValue(data.unlock_at));
      })
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(() => {
    fetchCapsule();
  }, [fetchCapsule]);

  const revealKey = capsule ? `revealed:${capsule.id}` : "";
  const shouldAnimate = useMemo(() => {
    if (!capsule?.is_unlocked) return false;
    return localStorage.getItem(revealKey) !== "true";
  }, [capsule, revealKey]);

  useEffect(() => {
    if (capsule?.is_unlocked) {
      const timer = window.setTimeout(() => localStorage.setItem(revealKey, "true"), 1200);
      return () => window.clearTimeout(timer);
    }
  }, [capsule, revealKey]);

  const minDateTime = useMemo(() => {
    const date = new Date(Date.now() + 60_000);
    date.setSeconds(0, 0);
    return toDateTimeLocalValue(date);
  }, []);

  const saveUnlockDate = async (event: FormEvent) => {
    event.preventDefault();
    if (!id) return;
    setBusy(true);
    setError("");
    try {
      const updated = await updateUnlockDate(id, new Date(unlockAt).toISOString());
      setCapsule(updated);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update unlock date");
    } finally {
      setBusy(false);
    }
  };

  const removeCapsule = async () => {
    if (!id || !confirm("Delete this capsule forever?")) return;
    setBusy(true);
    try {
      await deleteCapsule(id);
      navigate("/dashboard");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not delete capsule");
    } finally {
      setBusy(false);
    }
  };

  const copyShareLink = async () => {
    if (!capsule?.share_token) return;
    await navigator.clipboard.writeText(`${window.location.origin}/capsule/${capsule.share_token}`);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1600);
  };

  if (loading) return <div className="skeleton h-96" />;
  if (error && !capsule) return <div className="state-panel">{error}</div>;
  if (!capsule) return <div className="state-panel">Capsule not found.</div>;

  return (
    <article className="mx-auto max-w-4xl space-y-8">
      <header className="detail-header">
        <div>
          <p className="eyebrow">{capsule.is_unlocked ? "Unlocked" : "Sealed"}</p>
          <h1 className="text-4xl font-semibold">{capsule.title}</h1>
          <p className="mt-2 text-(--muted)">Unlock date: {new Date(capsule.unlock_at).toLocaleString()}</p>
        </div>
        <div className={capsule.is_unlocked ? "seal open" : "seal"}>
          {capsule.is_unlocked ? <MailOpen size={28} /> : <LockKeyhole size={28} />}
        </div>
      </header>

      {!capsule.is_unlocked ? (
        <section className="locked-panel">
          <LockKeyhole className="mx-auto text-(--accent)" size={42} />
          <h2 className="text-center text-2xl font-semibold">Still sealed</h2>
          <Countdown unlockAt={capsule.unlock_at} onExpired={fetchCapsule} />
          <p className="mx-auto max-w-lg text-center text-sm text-(--muted)">
            The backend response for this capsule does not include the message or media URLs yet.
          </p>
        </section>
      ) : (
        <section className={shouldAnimate ? "reveal-panel animate-reveal" : "reveal-panel"}>
          <MailOpen className="text-(--accent)" size={34} />
          <p className="whitespace-pre-wrap text-lg leading-8">{capsule.message}</p>
          {capsule.media && capsule.media.length > 0 && (
            <div className="grid gap-4 sm:grid-cols-2">
              {capsule.media.map((media) => (
                <img className="rounded-xl object-cover" src={media.signed_url} alt="" key={media.id} />
              ))}
            </div>
          )}
        </section>
      )}

      <section className="owner-actions">
        {!capsule.is_unlocked && (
          <form className="flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={saveUnlockDate}>
            <label className="field grow">
              <span>Edit unlock date</span>
              <input required min={minDateTime} type="datetime-local" value={unlockAt} onChange={(event) => setUnlockAt(event.target.value)} />
            </label>
            <button className="secondary-button justify-center" disabled={busy} type="submit">
              {busy && <Loader2 className="animate-spin" size={16} />}
              Save
            </button>
          </form>
        )}

        <div className="flex flex-wrap gap-3">
          {capsule.share_token && (
            <button className="secondary-button" type="button" onClick={copyShareLink}>
              <Copy size={16} />
              {copied ? "Copied" : "Copy public link"}
            </button>
          )}
          <button className="danger-button" disabled={busy} type="button" onClick={removeCapsule}>
            <Trash2 size={16} />
            Delete
          </button>
        </div>
      </section>

      {error && <p className="form-error">{error}</p>}
    </article>
  );
}
