/** @type {import('next').NextConfig} */
const reportOnlyCsp = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' 'unsafe-eval' 'wasm-unsafe-eval' https://*.clerk.accounts.dev https://*.clerk.com https://challenges.cloudflare.com",
  "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  "font-src 'self' data: https://fonts.gstatic.com",
  "img-src 'self' data: blob: https://img.clerk.com https://*.clerk.com",
  "media-src 'self' data: blob:",
  "connect-src 'self' https://*.clerk.accounts.dev https://*.clerk.com https://clerk-telemetry.com",
  "frame-src 'self' https://*.clerk.accounts.dev https://*.clerk.com https://challenges.cloudflare.com",
  "worker-src 'self' blob:",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
].join('; ')

const nextConfig = {
  poweredByHeader: false,
  images: {
    unoptimized: true,
  },
  // Document generators and PDF parsing rely on Node-only internals; keeping
  // them external avoids bundling font/worker assets incorrectly.
  serverExternalPackages: ['pdfkit', 'mammoth', 'unpdf', 'docx'],
  // The PDF renderer reads embedded Indic fonts at runtime from this folder.
  outputFileTracingIncludes: {
    '/api/missions': ['./lib/deliverables/fonts/**/*'],
    '/api/missions/[id]': ['./lib/deliverables/fonts/**/*'],
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000; includeSubDomains' },
          // Non-breaking baseline CSP that blocks clickjacking, base-tag hijacking, and plugins
          // while remaining fully compatible with Clerk Auth, Three.js WebGL, Google Fonts, and TTS audio.
          { key: 'Content-Security-Policy', value: "frame-ancestors 'none'; base-uri 'self'; object-src 'none'" },
          // Stricter CSP rolled out in Report-Only mode first so Clerk, WebGL, fonts, and TTS are never disrupted.
          { key: 'Content-Security-Policy-Report-Only', value: reportOnlyCsp },
          // Voice capture uses the microphone on this origin; everything else stays off.
          { key: 'Permissions-Policy', value: 'camera=(), geolocation=(), microphone=(self)' },
        ],
      },
    ]
  },
}

export default nextConfig
