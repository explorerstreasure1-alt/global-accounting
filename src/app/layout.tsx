import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Caveat, DM_Sans, Literata } from "next/font/google";
import "./globals.css";
import { Providers } from "@/components/Providers";

const caveat = Caveat({
  subsets: ["latin", "latin-ext"],
  variable: "--font-caveat",
});

const literata = Literata({
  subsets: ["latin", "latin-ext"],
  variable: "--font-literata",
});

const dmSans = DM_Sans({
  subsets: ["latin", "latin-ext"],
  variable: "--font-dm",
});

export const metadata: Metadata = {
  title: "Defterdar — Global Accounting Ledger | Muhasebe Defteri",
  description: "Global multilingual accounting ledger and Defterdar AI assistant. Çok dilli dijital muhasebe defteri.",
  manifest: "/manifest.webmanifest",
  themeColor: "#16324f",
  applicationName: "Defterdar",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "Defterdar",
  },
  icons: {
    icon: [
      { url: "/images/logo-16.png", sizes: "16x16", type: "image/png" },
      { url: "/images/logo-32.png", sizes: "32x32", type: "image/png" },
      { url: "/images/logo.svg", type: "image/svg+xml" },
    ],
    apple: [{ url: "/images/apple-touch-icon.png", sizes: "180x180", type: "image/png" }],
  },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="tr" suppressHydrationWarning className={`${caveat.variable} ${literata.variable} ${dmSans.variable}`}>
      <body className="font-ui antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
