import { LockKeyhole, MailOpen } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";

import { Countdown } from "../components/Countdown";
import { getPublicCapsule } from "../lib/api";
import type { Capsule } from "../types";

export default function PublicCapsulePage() {
  const { shareToken } = useParams();
  const [capsule, setCapsule] = useState<Capsule | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchCapsule = useCallback(() => {
    if (!shareToken) return;
    getPublicCapsule(shareToken)
      .then(setCapsule)
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, [shareToken]);

  useEffect(() => {
    fetchCapsule();
  }, [fetchCapsule]);

  return (
    <main className="min-h-screen bg-[var(--page)] px-4 py-10 text-[var(--text)]">
      <div className="mx-auto max-w-4xl">
        <Link className="mb-8 inline-flex text-sm text-[var(--muted)] hover:text-[var(--text)]" to="/">
          Digital Time Capsule
        </Link>
        {loading && <div className="skeleton h-96" />}
        {error && <div className="state-panel">{error}</div>}
        {capsule && (
          <article className="space-y-8">
            <header className="detail-header">
              <div>
                <p className="eyebrow">Shared capsule</p>
                <h1 className="text-4xl font-semibold">{capsule.title}</h1>
                <p className="mt-2 text-[var(--muted)]">Unlocks {new Date(capsule.unlock_at).toLocaleString()}</p>
              </div>
              <div className={capsule.is_unlocked ? "seal open" : "seal"}>
                {capsule.is_unlocked ? <MailOpen size={28} /> : <LockKeyhole size={28} />}
              </div>
            </header>

            {capsule.is_unlocked ? (
              <section className="reveal-panel animate-reveal">
                <MailOpen className="text-[var(--accent)]" size={34} />
                <p className="whitespace-pre-wrap text-lg leading-8">{capsule.message}</p>
                {capsule.media && capsule.media.length > 0 && (
                  <div className="grid gap-4 sm:grid-cols-2">
                    {capsule.media.map((media) => (
                      <img className="rounded-xl object-cover" src={media.signed_url} alt="" key={media.id} />
                    ))}
                  </div>
                )}
              </section>
            ) : (
              <section className="locked-panel">
                <LockKeyhole className="mx-auto text-[var(--accent)]" size={42} />
                <h2 className="text-center text-2xl font-semibold">This capsule is still sealed.</h2>
                <Countdown unlockAt={capsule.unlock_at} onExpired={fetchCapsule} />
              </section>
            )}
          </article>
        )}
      </div>
    </main>
  );
}
