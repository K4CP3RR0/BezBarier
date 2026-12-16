import type { Metadata, Viewport } from "next";
import { DM_Sans, Syne } from "next/font/google";
import "./globals.css";
import { cn } from "@/lib/utils";
import { OfflineBanner } from "@/components/offline-banner";
import { PwaInstallPrompt } from "@/components/pwa-install-prompt";
import { PwaRegister } from "@/components/pwa-register";


const dmSans = DM_Sans({
  subsets: ["latin", "latin-ext"],
  variable: "--font-sans",
});

const syne = Syne({
  subsets: ["latin", "latin-ext"],
  variable: "--font-heading",
});

export const metadata: Metadata = {
  title: "BezBarier — nawigacja miejska bez przeszkód",
  description:
    "Platforma nawigacji pieszej i audytu barier miejskich. Trasy dopasowane do profilu mobilności oraz głosowe zgłaszanie przeszkód.",
  applicationName: "BezBarier",
  manifest: "/manifest.webmanifest",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "BezBarier",
    startupImage: [
      {
        url: "/icons/apple-splash-1290x2796.png",
        media:
          "(device-width: 430px) and (device-height: 932px) and (-webkit-device-pixel-ratio: 3)",
      },
      {
        url: "/icons/apple-splash-1290x2796.png",
        media:
          "(device-width: 393px) and (device-height: 852px) and (-webkit-device-pixel-ratio: 3)",
      },
      {
        url: "/icons/apple-splash-1290x2796.png",
      },
    ],
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      { url: "/icons/apple-touch-icon.png", sizes: "180x180", type: "image/png" },
    ],
  },
  other: {
    "mobile-web-app-capable": "yes",
  },
};

export const viewport: Viewport = {
  themeColor: "#1f241c",
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  // Keep pinch-zoom available for WCAG; do not lock maximumScale.
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="pl"
      className={cn("h-full", "antialiased", dmSans.variable, syne.variable)}
    >
      <body className="min-h-full flex flex-col font-sans">
        {children}
        <OfflineBanner />
        <PwaRegister />
        <PwaInstallPrompt />
      </body>
    </html>
  );
}
