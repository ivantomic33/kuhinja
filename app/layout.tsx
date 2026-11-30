import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { WebVitals } from "@/components/analytics/WebVitals";
import { JsonLd } from "@/components/seo/JsonLd";
import { APP_SHORT_NAME } from "@/lib/config/app";
import icons from "@/lib/config/pwa-icons.json";
import { LEGAL_VERSIONS } from "@/lib/legal/versions";
import { SITE_TITLE_TEMPLATE, socialMetadata } from "@/lib/seo/metadata";
import {
  DEFAULT_DESCRIPTION,
  getSiteUrl,
  SITE_NAME,
} from "@/lib/seo/site";
import "./globals.css";

const inter = Inter({
  subsets: ["latin", "latin-ext", "cyrillic", "cyrillic-ext"],
  display: "swap",
  variable: "--font-inter",
  weight: ["400", "500", "600", "700"],
});

const siteUrl = getSiteUrl();
const defaultTitle = `${SITE_NAME}: kalkulator troška porcije za kuhinju`;
const legalLinks = [LEGAL_VERSIONS.terms, LEGAL_VERSIONS.privacy, LEGAL_VERSIONS.refund];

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
 * Keep the root layout free of cookies()/headers() so public routes can stay
 * static or ISR (landing revalidate=300, /r/[token] revalidate=3600).
 * Middleware still mints a per-request CSP nonce and forwards it on the
 * request; Next applies that nonce to its own inline scripts/styles.
 */
export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="sr" className={inter.variable} suppressHydrationWarning>
      <body className={`${inter.className} antialiased`}>
        <JsonLd data={softwareSchema} />
        <WebVitals />
        {children}
        <footer className="text-center text-xs text-muted-foreground py-8 border-t">
          {legalLinks.map(({ path, title }, index) => (
            <span key={path}>
              {index > 0 && " · "}
              <a href={path} className="hover:underline">{title}</a>
            </span>
          ))}
        </footer>
      </body>
    </html>
  );
}
