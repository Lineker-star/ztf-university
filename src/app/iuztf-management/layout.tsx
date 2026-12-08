import type { Metadata } from 'next';
import '@/app/globals.css';
import AdminLayoutClient from './AdminLayoutClient';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: 'IU-ZTF Management Portal',
  description: 'Authorized Personnel Only',
  robots: { index: false, follow: false },
  icons: {
    icon: '/images/logo.png',
    shortcut: '/images/logo.png',
  },
};

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="bg-gray-100 min-h-screen">
        <AdminLayoutClient>{children}</AdminLayoutClient>
      </body>
    </html>
  );
}
