import type { MetadataRoute } from "next";

/** PWA: membuat Pesanin bisa diinstal di HP/desktop (Tambahkan ke Layar Utama). */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Pesanin — Terima pesanan rapi, tanpa ribet",
    short_name: "Pesanin",
    description: "Kelola pesanan, chat, dan toko Shopee dalam satu aplikasi.",
    start_url: "/dashboard",
    scope: "/",
    display: "standalone",
    // Link ke Pesanin yang dibuka saat aplikasi sudah terbuka → pakai jendela aplikasi yang ada (tidak menumpuk jendela baru).
    ...({ launch_handler: { client_mode: ["navigate-existing", "auto"] } } as object),
    orientation: "portrait",
    background_color: "#ffffff",
    theme_color: "#FE551B",
    lang: "id",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-192.png", sizes: "192x192", type: "image/png", purpose: "maskable" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Pesanan", url: "/orders", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Chat", url: "/chat", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
