import { Inter } from 'next/font/google';
import './globals.css';

const inter = Inter({ subsets: ['latin'], display: 'swap' });

export const metadata = {
  title: 'PactPal',
  description: 'Stay on track with a study partner who is working toward the same goal.',
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#121214',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body className={inter.className}>{children}</body>
    </html>
  );
}
