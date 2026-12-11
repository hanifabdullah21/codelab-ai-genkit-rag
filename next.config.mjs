/** @type {import('next').NextConfig} */
const nextConfig = {
  experimental: {
    serverActions: {
      bodySizeLimit: '5mb',
    },
  },
  images: {
    /**
     * Next.js allows max 50 remotePatterns; legacy data uses 140+ image hosts.
     * Picomatch `**` matches any hostname (https only for our JSON imageUrls).
     */
    remotePatterns: [
      {
        protocol: 'https',
        hostname: '**',
        pathname: '/**',
      },
    ],
  },
};

export default nextConfig;