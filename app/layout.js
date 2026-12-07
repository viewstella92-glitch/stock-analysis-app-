import { Prompt } from 'next/font/google';
import './globals.css';

const prompt = Prompt({ subsets: ['thai', 'latin'], weight: ['400', '500', '600', '700', '800'], display: 'swap' });

export const metadata = {
  title: 'แอพวิเคราะห์หุ้น',
  description: 'วิเคราะห์หุ้นเมกา ดูโซนซื้อ และแจ้งเตือนเมื่อราคาเข้าโซน',
  manifest: '/manifest.webmanifest',
  icons: { icon: [{ url: '/icon-192.png', sizes: '192x192', type: 'image/png' }], apple: '/apple-touch-icon.png' },
  appleWebApp: { capable: true, title: 'หุ้นโซนซื้อ', statusBarStyle: 'default' },
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#F5F3FF',
};

export default function RootLayout({ children }) {
  return (
    <html lang="th">
      <body className={prompt.className}>{children}</body>
    </html>
  );
}
