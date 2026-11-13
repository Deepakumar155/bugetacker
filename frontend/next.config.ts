import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  async rewrites() {
    return [{ source: '/backend/:path*', destination: `${process.env.BACKEND_URL}/:path*` }];
  },
};

export default nextConfig;