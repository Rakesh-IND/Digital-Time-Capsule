import { LockKeyhole, MailOpen, Share2 } from "lucide-react";
import { Link } from "react-router-dom";

import { Countdown } from "./Countdown";
import type { Capsule } from "../types";

type CapsuleCardProps = {
  capsule: Capsule;
  onExpired?: () => void;
};

export function CapsuleCard({ capsule, onExpired }: CapsuleCardProps) {
  return (
    <Link className="capsule-card group" to={`/capsules/${capsule.id}`}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="eyebrow">{capsule.is_unlocked ? "Unlocked" : "Sealed"}</p>
          <h3>{capsule.title}</h3>
        </div>
        <div className={capsule.is_unlocked ? "seal open" : "seal"}>
          {capsule.is_unlocked ? <MailOpen size={22} /> : <LockKeyhole size={22} />}
        </div>
      </div>

      {capsule.is_unlocked ? (
        <div className="mt-6 space-y-4">
          {capsule.thumbnail_url ? (
            <img className="h-36 w-full rounded-lg object-cover" src={capsule.thumbnail_url} alt="" />
          ) : (
            <div className="preview-blank">Opened memory</div>
          )}
          <p className="line-clamp-3 text-sm text-(--muted)">
            {capsule.message_snippet || "This capsule is ready to revisit."}
          </p>
        </div>
      ) : (
        <div className="mt-8">
          <Countdown unlockAt={capsule.unlock_at} compact onExpired={onExpired} />
        </div>
      )}

      <div className="mt-5 flex items-center justify-between text-xs text-(--muted)">
        <span>{new Date(capsule.unlock_at).toLocaleString()}</span>
        {capsule.visibility === "public_link" && (
          <span className="inline-flex items-center gap-1">
            <Share2 size={13} /> Link
          </span>
        )}
      </div>
    </Link>
  );
}
