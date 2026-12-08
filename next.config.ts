import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // cacheComponents is off: every signed-in page is personal (permissions, school), so
  // there is nothing to prerender, and it would force a <Suspense> around every cookie read.
  // See docs/DECISIONS.md.
  // Pin the project root: a stray package-lock.json in the user folder otherwise
  // makes Next guess the wrong root.
  turbopack: { root: __dirname },
  experimental: {
    // School logos may be up to 2 MB (Figma A03.1); the default limit for a server action
    // request is 1 MB. 3 MB leaves room for the form around the file.
    serverActions: { bodySizeLimit: "3mb" },
  },
};

export default nextConfig;
