import { useEffect, useMemo, useRef, useState } from "react";

type CountdownProps = {
  unlockAt: string;
  compact?: boolean;
  onExpired?: () => void;
};

function partsFromMs(ms: number) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { days, hours, minutes, seconds };
}

export function Countdown({ unlockAt, compact = false, onExpired }: CountdownProps) {
  const target = useMemo(() => new Date(unlockAt).getTime(), [unlockAt]);
  const [remaining, setRemaining] = useState(() => Math.max(0, target - Date.now()));
  const firedRef = useRef(false);

  useEffect(() => {
    firedRef.current = false;
  }, [unlockAt]);

  useEffect(() => {
    const tick = () => {
      const ms = Math.max(0, target - Date.now());
      setRemaining(ms);
      if (ms === 0 && !firedRef.current) {
        firedRef.current = true;
        onExpired?.();
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [target, onExpired]);

  const parts = partsFromMs(remaining);
  const labels = compact
    ? [
        ["d", parts.days],
        ["h", parts.hours],
        ["m", parts.minutes],
      ]
    : [
        ["Days", parts.days],
        ["Hours", parts.hours],
        ["Minutes", parts.minutes],
        ["Seconds", parts.seconds],
      ];

  return (
    <div className={compact ? "flex gap-2" : "grid grid-cols-2 gap-3 sm:grid-cols-4"}>
      {labels.map(([label, value]) => (
        <div key={label} className={compact ? "count-chip compact" : "count-chip"}>
          <strong>{String(value).padStart(2, "0")}</strong>
          <span>{label}</span>
        </div>
      ))}
    </div>
  );
}
