import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Mission Control · DENDRITE",
  description:
    "Every live scan on one board — open a room, put the code up, watch the class map itself.",
};

/**
 * The /app shell — minimal on purpose: the deep-space backdrop lives in the
 * root layout; this adds the film-grain overlay and crisp type default the
 * ops surfaces sit on.
 */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative min-h-screen antialiased noise">{children}</div>
  );
}
