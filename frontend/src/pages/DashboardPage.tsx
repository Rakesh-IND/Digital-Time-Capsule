import { Plus, Sparkles } from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";

import { CapsuleCard } from "../components/CapsuleCard";
import { listCapsules } from "../lib/api";
import type { Capsule } from "../types";

export default function DashboardPage() {
  const [capsules, setCapsules] = useState<Capsule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchCapsules = useCallback(() => {
    setLoading(true);
    listCapsules()
      .then(setCapsules)
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    fetchCapsules();
  }, [fetchCapsules]);

  const { locked, unlocked } = useMemo(
    () => ({
      locked: capsules.filter((capsule) => !capsule.is_unlocked),
      unlocked: capsules.filter((capsule) => capsule.is_unlocked),
    }),
    [capsules],
  );

  if (loading) {
    return (
      <div className="space-y-6">
        <div className="skeleton h-28" />
        <div className="grid gap-4 md:grid-cols-3">
          <div className="skeleton h-64" />
          <div className="skeleton h-64" />
          <div className="skeleton h-64" />
        </div>
      </div>
    );
  }

  if (error) {
    return <div className="state-panel">{error}</div>;
  }

  return (
    <div className="space-y-10">
      <section className="dashboard-hero">
        <div>
          <p className="eyebrow">My Capsules</p>
          <h1 className="text-4xl font-semibold">A shelf of promises to your future self.</h1>
          <p className="mt-3 max-w-2xl text-(--muted)">
            Locked capsules show only their countdown. Opened capsules reveal their note and media from the backend.
          </p>
        </div>
        <Link className="primary-button" to="/capsules/new">
          <Plus size={18} />
          Create Capsule
        </Link>
      </section>

      {capsules.length === 0 ? (
        <section className="state-panel">
          <Sparkles className="mx-auto mb-4 text-(--accent)" size={34} />
          <h2 className="text-2xl font-semibold">Your first capsule is waiting.</h2>
          <p className="mx-auto mt-2 max-w-md text-(--muted)">
            Write a note, add an image, choose a future date, and seal it with a countdown.
          </p>
          <Link className="primary-button mx-auto mt-6 w-fit" to="/capsules/new">
            Create your first capsule
          </Link>
        </section>
      ) : (
        <>
          <CapsuleSection title="Locked" capsules={locked} empty="No sealed capsules right now." onExpired={fetchCapsules} />
          <CapsuleSection title="Unlocked" capsules={unlocked} empty="Nothing has opened yet." />
        </>
      )}
    </div>
  );
}

function CapsuleSection({
  title,
  capsules,
  empty,
  onExpired,
}: {
  title: string;
  capsules: Capsule[];
  empty: string;
  onExpired?: () => void;
}) {
  return (
    <section>
      <div className="mb-4 flex items-center justify-between">
        <h2 className="text-2xl font-semibold">{title}</h2>
        <span className="rounded-full bg-white/8 px-3 py-1 text-sm text-(--muted)">{capsules.length}</span>
      </div>
      {capsules.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/14 p-8 text-center text-(--muted)">{empty}</div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {capsules.map((capsule) => (
            <CapsuleCard capsule={capsule} key={capsule.id} onExpired={onExpired} />
          ))}
        </div>
      )}
    </section>
  );
}
