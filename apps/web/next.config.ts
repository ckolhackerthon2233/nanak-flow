import path from 'node:path';
import type { NextConfig } from 'next';
import { apiProxyRewrites } from './src/lib/api-proxy';

const nextConfig: NextConfig = {
  // Self-contained server bundle for the Docker image (apps/web/Dockerfile).
  output: 'standalone',
  // Monorepo root, so standalone tracing includes workspace packages (@nanak-flow/shared).
  outputFileTracingRoot: path.join(process.cwd(), '../..'),
  cacheComponents: true,
  partialPrefetching: true,
  // Same-origin API proxy for hosted demos; off unless API_PROXY_ORIGIN is set.
  async rewrites() {
    return apiProxyRewrites(process.env.API_PROXY_ORIGIN);
  },
  turbopack: {
    rules: {
      '*.css': {
        loaders: ['@tailwindcss/turbopack'],
        as: '*.css',
      },
    },
  },
};

export default nextConfig;
