import type { Metadata, Viewport } from "next";
import "./globals.css";
import { DialogHost } from "@/components/molecules/Dialogs";
import { QueryProvider } from "@/components/templates/QueryProvider";
import { RegisterSW } from "@/components/templates/RegisterSW";

export const metadata: Metadata = {
  title: "Pesanin — Terima pesanan rapi, tanpa ribet",
  description: "Pesanin: form order, checkout dengan ongkir otomatis, COD, follow up WhatsApp, dan landing page untuk jualan online.",
  applicationName: "Pesanin",
  appleWebApp: { capable: true, title: "Pesanin", statusBarStyle: "default" },
  icons: {
    icon: [
      { url: "/favicon.ico", sizes: "any" },
      { url: "/icons/favicon-32.png", sizes: "32x32", type: "image/png" },
      { url: "/icons/favicon-16.png", sizes: "16x16", type: "image/png" },
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
    ],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
};

// Kunci zoom (pinch) agar terasa seperti aplikasi; input dibuat ≥16px supaya iPhone tidak auto-zoom saat mengetik.
export const viewport: Viewport = { themeColor: "#FE551B", width: "device-width", initialScale: 1, maximumScale: 1, userScalable: false, viewportFit: "cover" };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id" suppressHydrationWarning>
      <head>
        {/* Dibaca extension "Simpan ke Pesanin" untuk tahu alamat API akun yang sedang login. */}
        <meta name="pesanin-api" content={process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000/api"} />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
      </head>
      <body suppressHydrationWarning><QueryProvider>{children}<DialogHost /></QueryProvider><RegisterSW /></body>
    </html>
  );
}
