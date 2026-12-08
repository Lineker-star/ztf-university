import type { MetadataRoute } from 'next';

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://ztf-university.vercel.app';

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [{ userAgent: '*', allow: '/', disallow: ['/iuztf-management', '/api/', '/admin'] }],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
