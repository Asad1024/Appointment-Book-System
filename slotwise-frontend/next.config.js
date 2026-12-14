/**
 * Same-origin API proxy. When API_PROXY_TARGET is set (for example
 * https://sparkappointmentai-backend.onrender.com), requests to
 * /api/backend/* are forwarded to the API. Point NEXT_PUBLIC_API_URL at
 * /api/backend and the API's auth cookies are set on this site's own domain,
 * so browsers that block third-party cookies (Safari, Brave, incognito)
 * keep you signed in instead of bouncing back to the login page.
 */
const apiProxyTarget = (process.env.API_PROXY_TARGET ?? '').trim().replace(/\/+$/, '');

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  transpilePackages: ['@pkg/shared-types'],
  experimental: {
    missingSuspenseWithCSRBailout: false,
  },
  async rewrites() {
    if (!apiProxyTarget) return [];
    return [
      {
        source: '/api/backend/:path*',
        destination: `${apiProxyTarget}/:path*`,
      },
    ];
  },
};
module.exports = nextConfig;
