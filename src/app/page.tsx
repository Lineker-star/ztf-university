import { redirect } from 'next/navigation';

/** The site lives under /[locale]; the proxy normally handles this, this is a safety net. */
export default function RootPage() {
  redirect('/en');
}
