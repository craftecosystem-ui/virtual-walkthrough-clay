import type { Metadata, Viewport } from 'next'
import type { ReactNode } from 'react'
import '@fontsource/cormorant-garamond/300.css'
import '@fontsource/cormorant-garamond/400.css'
import '@fontsource/cormorant-garamond/500.css'
import '@fontsource/cormorant-garamond/600.css'
import '@fontsource/cormorant-garamond/400-italic.css'
import '@fontsource/inter/400.css'
import '@fontsource/inter/500.css'
import '@fontsource/inter/600.css'
import '../src/styles.css'
import '../src/museum/a11y/a11y.css'
import { linkCard } from './linkCard'
import { ServiceWorkerRegistration } from '../src/museum/pwa/ServiceWorkerRegistration'

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'),
  title: 'Clay Traditions — Virtual Pavilion',
  description: 'Clay Traditions — a virtual walk through a pavilion of Bankura terracotta, Molela plaques and Longpi black pottery.',
  icons: { icon: '/favicon.svg', apple: '/brand/icon-512.png' },
  manifest: '/manifest.webmanifest',
  ...linkCard(),
}

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  viewportFit: 'cover',
  themeColor: '#f3e7dc',
}

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <ServiceWorkerRegistration />
      </body>
    </html>
  )
}
