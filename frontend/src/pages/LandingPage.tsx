import type { Session } from "@supabase/supabase-js";
import { ArrowRight, CalendarClock, LockKeyhole, Mail, MailOpen } from "lucide-react";
import { useMemo } from "react";
import { Link } from "react-router-dom";

type LandingPageProps = {
  session: Session | null;
};

const steps = [
  { icon: Mail, label: "Write", copy: "Add a letter, memory, or image for a later day." },
  { icon: LockKeyhole, label: "Seal", copy: "Pick a future unlock time and make it deliberate." },
  { icon: CalendarClock, label: "Wait", copy: "Countdowns keep the promise without revealing content." },
  { icon: MailOpen, label: "Unlock", copy: "When server time arrives, the capsule finally opens." },
];

export default function LandingPage({ session }: LandingPageProps) {
  const { year, daysAway } = useMemo(() => {
    const futureYear = new Date().getFullYear() + 5;
    const target = new Date(futureYear, 0, 1);
    const days = Math.max(1, Math.ceil((target.getTime() - Date.now()) / 86_400_000));
    return { year: futureYear, daysAway: days };
  }, []);

  return (
    <main className="min-h-screen overflow-hidden bg-(--page) text-(--text)">
      <section className="relative mx-auto grid min-h-screen max-w-6xl items-center gap-12 px-4 py-10 lg:grid-cols-[1.05fr_0.95fr]">
        <div className="space-y-8">
          <div className="inline-flex rounded-full border border-white/12 bg-white/6 px-4 py-2 text-sm text-(--muted)">
            Private memories, opened by server time.
          </div>
          <div className="space-y-5">
            <h1 className="max-w-4xl text-5xl font-semibold leading-tight tracking-normal sm:text-6xl lg:text-7xl">
              Write something today. Open it someday.
            </h1>
            <p className="max-w-2xl text-lg leading-8 text-(--muted)">
              Seal a message, image, or note for your future self. Until the date you choose arrives, the app only shows the promise: title, countdown, and nothing secret.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link className="primary-button" to={session ? "/dashboard" : "/auth"}>
              {session ? "Go to my capsules" : "Start a capsule"}
              <ArrowRight size={18} />
            </Link>
            <a className="secondary-button" href="#flow">
              See how it works
            </a>
          </div>
        </div>

        <div className="hero-capsule" aria-label="Sealed capsule preview">
          <div className="hero-envelope">
            <div className="fold top" />
            <div className="fold left" />
            <div className="fold right" />
            <div className="wax">{year}</div>
          </div>
          <div className="hero-count">
            <span>Unlocks in</span>
            <strong>{daysAway.toLocaleString()} days</strong>
            <small>server protected</small>
          </div>
        </div>
      </section>

      <section id="flow" className="border-t border-white/10 bg-white/3 py-20">
        <div className="mx-auto max-w-6xl px-4">
          <div className="mb-10 max-w-2xl">
            <p className="eyebrow">Flow</p>
            <h2 className="text-3xl font-semibold sm:text-4xl">A small ritual with real access control.</h2>
          </div>
          <div className="grid gap-4 md:grid-cols-4">
            {steps.map((step) => (
              <article className="flow-card" key={step.label}>
                <step.icon size={28} />
                <h3>{step.label}</h3>
                <p>{step.copy}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
