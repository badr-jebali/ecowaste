import type { NextConfig } from 'next';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  reactStrictMode: true,
  eslint: { ignoreDuringBuilds: true },
  // Pin the tracing root to this app so a lockfile in a parent directory does not confuse Next.js.
  outputFileTracingRoot: projectRoot,
};

export default nextConfig;
