import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The Dockerfile sets NEXT_OUTPUT=standalone to build a self-contained server in
  // .next/standalone. Regular builds keep the default so `npm start` works.
  output: process.env.NEXT_OUTPUT === "standalone" ? "standalone" : undefined,
};

export default nextConfig;
