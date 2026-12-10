import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { headers } from "next/headers";
import { connection } from "next/server";
import { SpeedInsights } from "@/components/layout/SpeedInsights";
import { StandaloneFooter } from "@/components/legal/StandaloneFooter";
import { NonceProvider } from "@/components/security/NonceProvider";
import { JsonLd } from "@/components/seo/JsonLd";
import { NONCE_HEADER } from "@/lib/security/csp";
import { APP_SHORT_NAME } from "@/lib/config/app";
import icons from "@/lib/config/pwa-icons.json";
import { SITE_TITLE_TEMPLATE, socialMetadata } from "@/lib/seo/metadata";
import {
  DEFAULT_DESCRIPTION,
  getSeoSiteUrl,
  SITE_NAME,
} from "@/lib/seo/site";
import "./globals.css";

const inter = Inter({
  // Preload list only: next/font still self-hosts Cyrillic and loads it on demand via unicode-range.
  subsets: ["latin", "latin-ext"],
  display: "swap",
  variable: "--font-inter",
  weight: ["400", "500", "600", "700"],
});

const siteUrl = getSeoSiteUrl();
const defaultTitle = `${SITE_NAME}: kalkulator troška porcije za kuhinju`;

const softwareSchema = {
  "@context": "https://schema.org",
  "@type": "SoftwareApplication",
  name: SITE_NAME,
  url: siteUrl,
  description: DEFAULT_DESCRIPTION,
  applicationCategory: "BusinessApplication",
  operatingSystem: "Web",
  inLanguage: "sr-Latn",
};

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: defaultTitle,
    template: SITE_TITLE_TEMPLATE,
  },
  description: DEFAULT_DESCRIPTION,
  keywords: ["kuhinjski normativi", "cene recepata", "trošak porcije", "trebovanje", "raspored smena"],
  alternates: { canonical: "/" },
  applicationName: SITE_NAME,
  ...socialMetadata(defaultTitle, DEFAULT_DESCRIPTION, "/"),
  robots: {
    index: true,
    follow: true,
  },
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: APP_SHORT_NAME,
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: icons.svg, type: "image/svg+xml" },
      { url: icons.png192, sizes: "192x192", type: "image/png" },
      { url: icons.png512, sizes: "512x512", type: "image/png" },
    ],
    apple: [{ url: icons.png192, sizes: "192x192", type: "image/png" }],
  },
  other: {
    "mobile-web-app-capable": "yes",
  },
};

export const viewport: Viewport = {
  themeColor: "#0B0B0E",
  colorScheme: "dark",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
};

/**
 * Middleware mints a per-request CSP nonce and forwards it on the request;
 * Next applies that nonce to its own inline scripts/styles only on dynamic
 * renders. A static/ISR page ships without it, so the enforcing CSP blocks
 * all of its JS: forms then fall back to native GET submits (a password in
 * the URL on /reset-password). `connection()` opts every page into dynamic
 * rendering so no page can silently become static again. Route handlers
 * (robots, sitemap, OG images) do not use this layout and stay static.
 */
export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  await connection();
  const nonce = (await headers()).get(NONCE_HEADER) ?? undefined;
  return (
    <html lang="sr" className={inter.variable} suppressHydrationWarning>
      <body className={`${inter.className} antialiased`}>
        <JsonLd data={softwareSchema} />
        <NonceProvider nonce={nonce}>{children}</NonceProvider>
        <StandaloneFooter />
        <SpeedInsights />
      </body>
    </html>
  );
}
