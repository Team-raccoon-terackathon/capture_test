import type { Metadata } from 'next'

export const metadata: Metadata = {
  title: 'Screen Recorder',
  description: 'Periodic screen capture tool',
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ja">
      <body style={{ margin: 0, background: '#f8fafc', minHeight: '100vh' }}>
        {children}
      </body>
    </html>
  )
}
