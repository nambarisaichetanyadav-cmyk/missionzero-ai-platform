import { ClerkProvider } from '@clerk/nextjs'
import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { Geist_Mono, Space_Grotesk } from 'next/font/google'
import './globals.css'

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  variable: '--font-space-grotesk',
  display: 'swap',
})

const geistMono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-geist-mono',
  display: 'swap',
})

export const metadata: Metadata = {
  title: {
    default: "MissionZero — Don't just plan your day. Get it done.",
    template: '%s · MissionZero',
  },
  description:
    'MissionZero is an autonomous AI productivity operating system. Give an instruction by text or voice, and specialised agents plan, research, create and verify a finished deliverable.',
  applicationName: 'MissionZero',
  generator: 'v0.app',
  keywords: ['AI agents', 'autonomous workflows', 'productivity', 'multilingual AI', 'task execution'],
  openGraph: {
    title: 'MissionZero — Autonomous AI execution workspace',
    description: "Don't just plan your day. Get it done.",
    type: 'website',
  },
  icons: {
    icon: [{ url: '/icon.svg', type: 'image/svg+xml' }],
  },
}

export const viewport: Viewport = {
  colorScheme: 'dark',
  themeColor: '#080a12',
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`dark ${spaceGrotesk.variable} ${geistMono.variable} bg-background`}>
      <body className="min-h-svh font-sans antialiased">
        <ClerkProvider
          signInUrl="/sign-in"
          signUpUrl="/sign-up"
          signInFallbackRedirectUrl="/"
          signUpFallbackRedirectUrl="/"
          appearance={{
            variables: {
              colorPrimary: '#7c6cf0',
              colorBackground: '#0c0f1a',
              colorInput: '#131727',
              colorInputForeground: '#f4f6fb',
              colorForeground: '#f4f6fb',
              colorMutedForeground: '#9aa4ba',
              colorNeutral: '#f4f6fb',
              borderRadius: '0.875rem',
            },
            elements: {
              card: 'border border-white/10 bg-[#0c0f1a]/95 shadow-2xl backdrop-blur-xl',
              headerTitle: 'text-[#f4f6fb]',
              headerSubtitle: 'text-[#9aa4ba]',
              socialButtonsBlockButton: 'border-white/10 bg-white/[0.04] text-[#f4f6fb] hover:bg-white/[0.08]',
              formFieldInput: 'border-white/10 bg-[#131727] text-[#f4f6fb]',
              footerActionLink: 'text-[#6ee7f2] hover:text-[#9ef0f7]',
              userButtonPopoverCard: 'border border-white/10 bg-[#0c0f1a] text-[#f4f6fb]',
            },
          }}
        >
          {children}
        </ClerkProvider>
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}
