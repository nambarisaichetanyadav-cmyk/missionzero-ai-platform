/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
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
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000' },
          // Voice capture uses the microphone on this origin; everything else stays off.
          { key: 'Permissions-Policy', value: 'camera=(), geolocation=(), microphone=(self)' },
        ],
      },
    ]
  },
}

export default nextConfig
