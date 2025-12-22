export const runtime = "edge";

/**
 * Pass-through segment layout: marks the dynamic scan dashboard
 * (`/app/[code]`, a client page) for the edge runtime so the whole
 * app runs inside a Cloudflare worker via @cloudflare/next-on-pages.
 */
export default function ScanCodeLayout({ children }: { children: React.ReactNode }) {
  return children;
}
