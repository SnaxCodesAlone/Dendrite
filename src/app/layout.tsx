import type { Metadata, Viewport } from "next";
import localFont from "next/font/local";
import SoundDeck from "@/components/ui/SoundDeck";
import "./globals.css";

// dendrite · a CookieFilled × SnaxCodes build

const geist = localFont({
  src: "./fonts/GeistVF.woff",
  weight: "100 900",
  style: "normal",
  variable: "--font-geist",
  display: "swap",
});
const geistMono = localFont({
  src: "./fonts/GeistMonoVF.woff",
  weight: "100 900",
  style: "normal",
  variable: "--font-geist-mono", // honest name: this is Geist Mono, a legitimate HUD face
  display: "swap",
});

// Instrument Serif is an accent face loaded from Google Fonts at runtime
// (see <head> link + :root override); degrades gracefully to serif fallback.

export const metadata: Metadata = {
  metadataBase: new URL("https://dendrite-forgehacks-tcc8.zai-ai.site"),
  title: "DENDRITE — live class diagnostics",
  description:
    "Quiz apps tell you a student is wrong. DENDRITE tells you why — then writes the cure. Eight coordinated diagnostic agents scan students' written fraction reasoning, diagnose each student's exact misconception, surface class-wide storms of shared misconception live, and write the reteach plan. Built at ForgeHacks December 2026.",
  openGraph: {
    title: "DENDRITE — live class diagnostics",
    description:
      "Eight coordinated diagnostic agents scan students' written reasoning, diagnose exact misconceptions, map the class live, and write the reteach plan.",
    type: "website",
    images: ["/og.png"],
  },
};

export const viewport: Viewport = {
  themeColor: "#05070F",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${geist.variable} ${geistMono.variable}`}>
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="" />
        <link
          href="https://fonts.googleapis.com/css2?family=Instrument+Serif:ital@1&display=swap"
          rel="stylesheet"
        />
      </head>
      {/* `relative` anchors the .noise grain to the body's full box instead of
          the first viewport; bg-space-base restates the floor color locally */}
      <body className="relative bg-space-base antialiased noise">
        {/* the ultra backdrop — deep-space auroras + a fine grid, under every page */}
        <div className="ultra-bg" aria-hidden="true" />
        <div className="ultra-grid" aria-hidden="true" />
        {children}
        <script
          dangerouslySetInnerHTML={{
            __html:
              "console.log('%cdendrite%c CookieFilled × SnaxCodes','background:#E4F222;color:#08090A;padding:1px 6px;border-radius:3px;font-weight:600','color:#6A6C72;padding-left:2px')",
          }}
        />
        {/* the sound deck — last child of the shell so its fixed pill and
            document-level delegation sit above the whole tree */}
        <SoundDeck />
      </body>
    </html>
  );
}
