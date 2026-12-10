import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // cacheComponents is off: every signed-in page is personal (permissions, school), so
  // there is nothing to prerender, and it would force a <Suspense> around every cookie read.
  // See docs/DECISIONS.md.
  // Pin the project root: a stray package-lock.json in the user folder otherwise
  // makes Next guess the wrong root.
  turbopack: { root: __dirname },
  // S17 security review. Sent with every response:
  // - Referrer-Policy: result links (/r/<token>) and sign-in links carry a token in the address;
  //   other sites must never receive it in the Referer header.
  // - X-Frame-Options / frame-ancestors: no other site may show Edupilot inside a frame
  //   (clickjacking on approval and payment buttons).
  // - Permissions-Policy: only the gate scanner page uses the camera, and only from this site.
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "Referrer-Policy", value: "no-referrer" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
          { key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" },
        ],
      },
    ];
  },
  experimental: {
    // School logos may be up to 2 MB (Figma A03.1); the default limit for a server action
    // request is 1 MB. 3 MB leaves room for the form around the file.
    serverActions: { bodySizeLimit: "3mb" },
  },
};

export default nextConfig;
