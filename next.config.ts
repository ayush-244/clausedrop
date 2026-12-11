import type { NextConfig } from "next";
import path from "node:path";

const nextConfig: NextConfig = {
  // Pin tracing root to this project (a stray lockfile in a parent folder confuses inference).
  outputFileTracingRoot: path.join(__dirname),
};

export default nextConfig;
