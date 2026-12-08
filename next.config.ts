import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // create-next-app defaults for Next 16 (see docs/DECISIONS.md).
  cacheComponents: true,
  partialPrefetching: true,
  // Pin the project root: a stray package-lock.json in the user folder otherwise
  // makes Next guess the wrong root.
  turbopack: { root: __dirname },
};

export default nextConfig;
