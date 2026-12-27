import { ClerkProvider } from '@clerk/nextjs'
import { Analytics } from '@vercel/analytics/next'
import type { Metadata, Viewport } from 'next'
import { Geist_Mono, Inter } from 'next/font/google'
import './globals.css'

const inter = Inter({
  subsets: ['latin'],
  variable: '--font-inter',
  display: 'swap',
})

const geistMono = Geist_Mono({
  subsets: ['latin'],
  variable: '--font-geist-mono',
  display: 'swap',
})

export const metadata: Metadata = {
  title: {
    default: 'MissionZero — Stop procrastinating. Get it done.',
    template: '%s · MissionZero',
  },
  description:
    'MissionZero is an AI anti-procrastination and autonomous execution OS powered by Sarvam AI and Google Gemini. Break down avoided tasks, run Neon-synced focus sprints, and generate finished PDF, DOCX, and animated PPTX deliverables.',
  applicationName: 'MissionZero',
  keywords: ['stop procrastinating', 'AI agents', 'Sarvam AI', 'focus sprint', 'multilingual AI', 'productivity'],
  openGraph: {
    title: 'MissionZero — Stop procrastinating. Get it done.',
    description: 'Break down avoided tasks, run focus sprints, and ship verified deliverables with Sarvam AI.',
    type: 'website',
  },
  icons: {
    icon: [{ url: '/icon.svg', type: 'image/svg+xml' }],
  },
}

export const viewport: Viewport = {
  colorScheme: 'dark',
  themeColor: '#09090b',
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`dark ${inter.variable} ${geistMono.variable} bg-background`}>
      <body className="min-h-svh font-sans antialiased">
        <ClerkProvider
          signInUrl="/sign-in"
          signUpUrl="/sign-up"
          signInFallbackRedirectUrl="/"
          signUpFallbackRedirectUrl="/"
          appearance={{
            variables: {
              colorPrimary: '#fafafa',
              colorBackground: '#0f0f12',
              colorInput: '#09090c',
              colorInputForeground: '#fafafa',
              colorForeground: '#fafafa',
              colorMutedForeground: '#a1a1aa',
              colorNeutral: '#fafafa',
              borderRadius: '0.625rem',
            },
            elements: {
              card: 'border border-white/10 bg-[#0f0f12] shadow-2xl',
              headerTitle: 'text-[#fafafa] tracking-tight font-semibold',
              headerSubtitle: 'text-[#a1a1aa]',
              formButtonPrimary: 'bg-[#fafafa] text-[#09090b] hover:bg-zinc-200 font-medium',
              socialButtonsBlockButton:
                'border border-white/12 bg-[#16161a] text-[#fafafa] hover:border-white/25 hover:bg-[#1e1e23] transition-colors',
              formFieldInput:
                'border border-white/12 bg-[#09090c] text-[#fafafa] focus:border-white/35 focus:ring-1 focus:ring-white/20',
              footerActionLink: 'text-[#34d399] hover:text-[#6ee7b7]',
              userButtonPopoverCard: 'border border-white/10 bg-[#0f0f12] text-[#fafafa] shadow-2xl',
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
