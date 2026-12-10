import type { Metadata, Viewport } from "next";
import type { ReactNode } from "react";
import Script from "next/script";
import { Inter } from "next/font/google";
import "./globals.css";

const bodyFont = Inter({
  subsets: ["latin"],
  variable: "--font-body",
});

export const metadata: Metadata = {
  title: "Kamlytics SchoolOS | School management",
  description: "A secure school management workspace.",
  applicationName: "Kamlytics SchoolOS",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "SchoolOS",
  },
  icons: {
    icon: [{ url: "/api/platform/branding/favicon?v=4", type: "image/png", sizes: "128x128" }],
    apple: "/api/platform/branding/app-icon?size=180&v=4",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#050505",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html
      lang="en-GB"
      suppressHydrationWarning
      className={`monochrome h-full antialiased ${bodyFont.variable}`}
    >
      <body className="min-h-full flex flex-col">
        <Script src="/schoolos-theme-init.js" strategy="beforeInteractive" />
        {children}
      </body>
    </html>
  );
}
