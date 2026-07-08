import { ImagePlus, Loader2, LockKeyhole, X } from "lucide-react";
import { ChangeEvent, FormEvent, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";

import { createCapsule } from "../lib/api";
import { toDateTimeLocalValue } from "../lib/datetime";
import type { Visibility } from "../types";

type Preview = {
  file: File;
  url: string;
};

export default function CreateCapsulePage() {
  const navigate = useNavigate();
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const [unlockAt, setUnlockAt] = useState("");
  const [visibility, setVisibility] = useState<Visibility>("private");
  const [previews, setPreviews] = useState<Preview[]>([]);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");

  const minDateTime = useMemo(() => {
    const date = new Date(Date.now() + 60_000);
    date.setSeconds(0, 0);
    return toDateTimeLocalValue(date);
  }, []);

  const chooseFiles = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    const next = files.map((file) => ({ file, url: URL.createObjectURL(file) }));
    setPreviews((current) => [...current, ...next].slice(0, 6));
    event.target.value = "";
  };

  const removePreview = (url: string) => {
    setPreviews((current) => {
      const match = current.find((preview) => preview.url === url);
      if (match) URL.revokeObjectURL(match.url);
      return current.filter((preview) => preview.url !== url);
    });
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setError("");

    if (!confirming) {
      setConfirming(true);
      return;
    }

    const selectedUnlock = new Date(unlockAt);
    if (!unlockAt || selectedUnlock.getTime() <= Date.now()) {
      setError("Choose an unlock date in the future.");
      setConfirming(false);
      return;
    }

    const formData = new FormData();
    formData.set("title", title);
    formData.set("message", message);
    formData.set("unlock_at", selectedUnlock.toISOString());
    formData.set("visibility", visibility);
    previews.forEach((preview) => formData.append("files", preview.file));

    setBusy(true);
    try {
      const capsule = await createCapsule(formData, setProgress);
      navigate(`/capsules/${capsule.id}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Capsule could not be sealed.");
      setConfirming(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="mx-auto max-w-3xl space-y-8" onSubmit={submit}>
      <div>
        <p className="eyebrow">Create Capsule</p>
        <h1 className="text-4xl font-semibold">Write a letter to a later version of you.</h1>
      </div>

      <section className="form-panel space-y-5">
        <label className="field">
          <span>Title</span>
          <input required maxLength={120} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="Open on graduation day" />
        </label>

        <label className="field">
          <span>Message</span>
          <textarea required maxLength={10000} rows={9} value={message} onChange={(event) => setMessage(event.target.value)} placeholder="Dear future me..." />
        </label>

        <label className="field">
          <span>Unlock date and time</span>
          <input required min={minDateTime} type="datetime-local" value={unlockAt} onChange={(event) => setUnlockAt(event.target.value)} />
        </label>

        <div>
          <span className="mb-2 block text-sm font-medium text-[var(--muted)]">Visibility</span>
          <div className="segmented">
            <button className={visibility === "private" ? "active" : ""} type="button" onClick={() => setVisibility("private")}>
              Private
            </button>
            <button className={visibility === "public_link" ? "active" : ""} type="button" onClick={() => setVisibility("public_link")}>
              Public via link
            </button>
          </div>
        </div>

        <div>
          <span className="mb-2 block text-sm font-medium text-[var(--muted)]">Images</span>
          <label className="upload-box">
            <ImagePlus size={24} />
            <span>Add images</span>
            <small>JPEG, PNG, WebP, or GIF. Up to 5 MB each.</small>
            <input accept="image/jpeg,image/png,image/webp,image/gif" multiple type="file" onChange={chooseFiles} />
          </label>
          {previews.length > 0 && (
            <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {previews.map((preview) => (
                <div className="preview-thumb" key={preview.url}>
                  <img src={preview.url} alt="" />
                  <button type="button" onClick={() => removePreview(preview.url)} title="Remove image">
                    <X size={16} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {confirming && (
        <section className="seal-confirm">
          <div className="seal pulse">
            <LockKeyhole size={24} />
          </div>
          <div>
            <h2 className="text-xl font-semibold">Ready to seal it?</h2>
            <p className="text-sm text-[var(--muted)]">
              After sealing, the message and images will not be returned by the API until the unlock time.
            </p>
          </div>
        </section>
      )}

      {busy && (
        <div className="progress-track">
          <span style={{ width: `${progress}%` }} />
        </div>
      )}
      {error && <p className="form-error">{error}</p>}

      <div className="flex flex-wrap gap-3">
        <button className="primary-button" disabled={busy} type="submit">
          {busy ? <Loader2 className="animate-spin" size={18} /> : <LockKeyhole size={18} />}
          {confirming ? "Seal Capsule" : "Review and seal"}
        </button>
        {confirming && (
          <button className="secondary-button" disabled={busy} type="button" onClick={() => setConfirming(false)}>
            Keep editing
          </button>
        )}
      </div>
    </form>
  );
}
