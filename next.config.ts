import type { NextConfig } from "next";

// `npm run build:static` sets COURSE_TARGET=static to build the browser-only version:
// plain files in out/ that any static host can serve. Only *.static.tsx files under
// src/app are routes then, so the API routes and the password proxy, which need a
// server, are left out.
const isStatic = process.env.COURSE_TARGET === "static";
// Serve the static build from a sub-path, such as "/course" (set in netlify.toml).
const basePath = process.env.COURSE_BASE_PATH?.replace(/\/+$/, "") || undefined;

const nextConfig: NextConfig = isStatic
  ? {
      output: "export",
      pageExtensions: ["static.tsx"],
      basePath,
    }
  : {
      // The Dockerfile sets NEXT_OUTPUT=standalone to build a self-contained server in
      // .next/standalone. Regular builds keep the default so `npm start` works.
      output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
    };

export default nextConfig;
