import type { Metadata, Viewport } from 'next'
import localFont from 'next/font/local'
import { ThemeProvider, themeInitScript } from '@/components/providers/theme-provider'
import { Toaster } from '@/components/ui/toaster'
import './globals.css'

/*
 * Fonts are served from the repo (src/app/fonts, Latin subset) instead of
 * being fetched from Google Fonts at build time, so a slow or failed request
 * to Google can no longer break the build.
 */

const inter = localFont({
  src: './fonts/inter.woff2',
  weight: '100 900',
  variable: '--font-inter',
  display: 'swap',
})

/** The dashboard's text face: rounded, open and soft at small sizes. */
const figtree = localFont({
  src: './fonts/figtree.woff2',
  weight: '300 900',
  variable: '--font-figtree',
  display: 'swap',
})

/** The dashboard sidebar's face. */
const poppins = localFont({
  src: [
    { path: './fonts/poppins-400.woff2', weight: '400', style: 'normal' },
    { path: './fonts/poppins-500.woff2', weight: '500', style: 'normal' },
    { path: './fonts/poppins-600.woff2', weight: '600', style: 'normal' },
  ],
  variable: '--font-poppins',
  display: 'swap',
})

const geist = localFont({
  src: './fonts/geist.woff2',
  weight: '100 900',
  variable: '--font-geist',
  display: 'swap',
})

const sora = localFont({
  src: './fonts/sora.woff2',
  weight: '100 800',
  variable: '--font-sora',
  display: 'swap',
})

/**
 * One editorial voice for the marketing site — pull quotes and a single
 * italic word in a headline. Loaded in its two real styles only.
 */
const instrumentSerif = localFont({
  src: [
    { path: './fonts/instrument-serif.woff2', weight: '400', style: 'normal' },
    { path: './fonts/instrument-serif-italic.woff2', weight: '400', style: 'italic' },
  ],
  variable: '--font-instrument-serif',
  display: 'swap',
})

export const metadata: Metadata = {
  metadataBase: new URL('https://ezrapro.com'),
  title: {
    default: 'EZRA Pro — Booking software for experiences that sell out',
    template: '%s · EZRA Pro',
  },
  description:
    'The booking and revenue platform for watersports, tours, adventure and hospitality operators. Live availability, zero-friction checkout, and analytics that actually tell you what to do next.',
  keywords: [
    'booking software',
    'tour operator software',
    'watersports booking',
    'activity booking platform',
    'reservation system',
  ],
  openGraph: {
    type: 'website',
    siteName: 'EZRA Pro',
    title: 'EZRA Pro — Booking software for experiences that sell out',
    description:
      'Live availability, zero-friction checkout, and analytics that tell you what to do next. Built for tours, watersports, adventure and hospitality.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'EZRA Pro — Booking software for experiences that sell out',
    description: 'The booking and revenue platform for experience operators.',
  },
  robots: { index: true, follow: true },
}

export const viewport: Viewport = {
  themeColor: [
    { media: '(prefers-color-scheme: light)', color: '#fbfcfd' },
    { media: '(prefers-color-scheme: dark)', color: '#0b1519' },
  ],
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning className={`${inter.variable} ${figtree.variable} ${poppins.variable} ${geist.variable} ${sora.variable} ${instrumentSerif.variable}`}>
      <head>
        {/* Applies the stored theme before first paint — prevents a flash of the wrong scheme. */}
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="min-h-dvh bg-background text-foreground antialiased">
        <ThemeProvider>
          {children}
          <Toaster />
        </ThemeProvider>
      </body>
    </html>
  )
}
