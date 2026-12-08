import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // cacheComponents is off: every signed-in page is personal (permissions, school), so
  // there is nothing to prerender, and it would force a <Suspense> around every cookie read.
  // See docs/DECISIONS.md.
  // Pin the project root: a stray package-lock.json in the user folder otherwise
  // makes Next guess the wrong root.
  turbopack: { root: __dirname },
};

export default nextConfig;
