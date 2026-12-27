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
              colorPrimary: '#7f6df2',
              colorBackground: '#0b0e18',
              colorInput: '#111626',
              colorInputForeground: '#f6f8fd',
              colorForeground: '#f6f8fd',
              colorMutedForeground: '#a6b1c8',
              colorNeutral: '#f6f8fd',
              borderRadius: '0.9rem',
            },
            elements: {
              card: 'border border-white/10 bg-[#0b0e18]/92 shadow-[0_32px_90px_-30px_rgba(0,0,0,0.95)] backdrop-blur-2xl',
              headerTitle: 'text-[#f6f8fd] tracking-tight font-medium',
              headerSubtitle: 'text-[#a6b1c8]',
              socialButtonsBlockButton:
                'border border-white/10 bg-white/[0.04] text-[#f6f8fd] hover:border-[#6ee7f2]/35 hover:bg-white/[0.08] transition-colors',
              formFieldInput:
                'border border-white/10 bg-[#111626] text-[#f6f8fd] focus:border-[#6ee7f2]/50 focus:ring-2 focus:ring-[#6ee7f2]/20',
              footerActionLink: 'text-[#6ee7f2] hover:text-[#a2f3fa]',
              userButtonPopoverCard: 'border border-white/10 bg-[#0b0e18]/96 text-[#f6f8fd] shadow-2xl backdrop-blur-xl',
              avatarBox: 'ring-1 ring-white/15',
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
