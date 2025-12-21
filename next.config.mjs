/** @type {import('next').NextConfig} */
const nextConfig = {
  // Containerized self-hosting wants the standalone server bundle; Cloudflare
  // Pages (and plain `next start`) want the default output — stay conditional.
  output: process.env.STANDALONE_BUILD ? "standalone" : undefined,
  // Cloudflare Pages runs the App Router inside a worker (@cloudflare/next-on-pages).
  experimental: {
    appDirInWorker: true,
  },
  eslint: {
    // Lint runs separately (`bun run lint`); don't block prod builds.
    ignoreDuringBuilds: true,
  },
};

export default nextConfig;
