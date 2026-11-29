"use client";
import { useCallback, useEffect, useState } from "react";

/** Toko Online: types shared by the seller's editor and the public storefront, plus the buyer's cart. */

export type StoreTheme = {
  primary: string; accent: string; background: string; surface: string; text: string;
  font: string; heading_font: string; radius: "none" | "md" | "lg" | "full"; card: "border" | "shadow" | "flat";
  hero?: "split" | "full" | "center"; columns: 2 | 3 | 4 | 5 | 6; style?: StoreStyle;
};

export type StoreStyle = "marketplace" | "butik" | "modern" | "bold";
export const STORE_STYLE_INFO: Record<StoreStyle, [string, string]> = {
  marketplace: ["Marketplace", "Padat seperti aplikasi belanja: pencarian besar, badge, jumlah terjual"],
  butik: ["Butik", "Elegan & lega: logo di tengah, foto produk tinggi, tanpa badge"],
  modern: ["Modern", "Lembut & bulat: kartu melayang, tombol pil, nuansa ramah"],
  bold: ["Bold", "Tegas: header hitam, huruf kapital, garis tebal"],
};

export type SectionType = "announcement" | "slider" | "hero" | "banners" | "categories" | "flash_sale" | "products" | "vouchers" | "usp"
  | "image_text" | "text" | "video" | "testimonials" | "about" | "faq" | "contact";
export type SectionItem = {
  icon?: string; title?: string; subtitle?: string; text?: string; button?: string; code?: string; name?: string; q?: string; a?: string;
  image?: string; link?: string; bg?: string; bg2?: string; rating?: number;
};
export type StoreSection = {
  id: string; type: SectionType; enabled: boolean;
  title?: string; subtitle?: string; text?: string; button?: string; image?: string; link?: string; video?: string;
  source?: "all" | "category" | "picked" | "bestseller" | "newest" | "discount"; category?: string; product_ids?: number[]; limit?: number;
  layout?: "grid" | "carousel" | "split" | "full" | "center"; style?: "icons" | "chips" | "tiles"; align?: "left" | "center";
  background?: string; show_sort?: boolean; reverse?: boolean; ends_at?: string; items?: SectionItem[];
};

export type StoreSettings = {
  tagline?: string | null; logo?: string | null; whatsapp?: string | null; instagram?: string | null; tiktok?: string | null; facebook?: string | null;
  address?: string | null; product_ids?: number[] | null; payment_methods?: string[]; floating_whatsapp?: boolean; seo_description?: string | null;
};

export type Store = {
  id: number; slug: string; name: string; template: string; theme: StoreTheme; sections: StoreSection[]; settings: StoreSettings;
  is_published: boolean; views: number;
};

export type StoreProduct = {
  id: number; slug: string; name: string; category: string | null; price: number; sale_price: number | null; selling_price: number;
  images: string[]; description: string | null; features: string[]; min_purchase: number; weight: number;
  wholesale_prices: { min_qty: number; price: number }[];
  variants: { name: string; price: number | null; image: string | null; available: boolean }[];
  in_stock: boolean; is_preorder: boolean; sold: number; created_at: string | null;
};

export type PublicStore = {
  store: { name: string; slug: string; template: string; theme: StoreTheme; sections: StoreSection[]; settings: StoreSettings; published: boolean };
  products: StoreProduct[]; categories: string[]; payment_methods: string[]; cod_fee_percent: number; origin: string | null;
  global_pixels?: Record<string, string[]>; watermark: boolean;
  /** Preview only: the saved product selection (null = all). */
  selected_ids?: number[] | null;
};

export const SECTION_LABEL: Record<SectionType, string> = {
  announcement: "Bar pengumuman", slider: "Slider promo", hero: "Banner besar", banners: "Banner kecil", categories: "Kategori",
  flash_sale: "Flash sale", products: "Daftar produk", vouchers: "Voucher toko", usp: "Keunggulan toko", image_text: "Gambar + teks",
  text: "Teks", video: "Video YouTube", testimonials: "Testimoni", about: "Tentang kami", faq: "Tanya jawab (FAQ)", contact: "Kontak & sosmed",
};

/** One line per block for the "Tambah blok" gallery. */
export const SECTION_HINT: Record<SectionType, string> = {
  announcement: "Strip tipis paling atas: promo, gratis ongkir", slider: "Beberapa banner bergeser otomatis", hero: "Satu banner besar dengan judul & tombol",
  banners: "2–3 banner promo berdampingan", categories: "Ikon/tombol kategori produk", flash_sale: "Produk diskon dengan hitung mundur",
  products: "Grid atau carousel produk: terlaris, terbaru, pilihan", vouchers: "Kartu kode kupon yang bisa disalin", usp: "Gratis ongkir, COD, garansi…",
  image_text: "Gambar di samping cerita/penjelasan", text: "Paragraf bebas", video: "Tampilkan video dari YouTube", testimonials: "Ulasan asli pembeli",
  about: "Cerita singkat tentang toko", faq: "Pertanyaan yang sering ditanya", contact: "WhatsApp, Instagram, TikTok, alamat",
};

/** Price for a variant + quantity, the way the server prices it (variant price, then wholesale tier). */
export function unitPrice(p: StoreProduct, variant: string | null, qty: number): number {
  let price = p.selling_price;
  const v = p.variants.find((x) => x.name === variant);
  if (v?.price) price = v.price;
  const tier = [...p.wholesale_prices].sort((a, b) => b.min_qty - a.min_qty).find((t) => qty >= Number(t.min_qty));
  return tier ? Math.min(price, Number(tier.price)) : price;
}

export const radiusPx = (r: StoreTheme["radius"]) => ({ none: "0px", md: "10px", lg: "16px", full: "24px" }[r] ?? "10px");

/** Black or white text, whichever reads better on the given background color. */
export function ink(hex: string): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex ?? "");
  if (!m) return "#ffffff";
  const n = parseInt(m[1], 16);
  const lum = (c: number) => { const v = c / 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
  const L = 0.2126 * lum((n >> 16) & 255) + 0.7152 * lum((n >> 8) & 255) + 0.0722 * lum(n & 255);
  return L > 0.4 ? "#111111" : "#ffffff";
}

/** CSS variables for a store theme; the storefront styles everything from these. */
export function themeVars(t: StoreTheme): React.CSSProperties {
  return {
    "--s-primary": t.primary, "--s-on-primary": ink(t.primary), "--s-accent": t.accent, "--s-on-accent": ink(t.accent), "--s-bg": t.background, "--s-surface": t.surface, "--s-text": t.text,
    "--s-radius": radiusPx(t.radius), "--s-font": `"${t.font}", system-ui, sans-serif`, "--s-heading": `"${t.heading_font || t.font}", system-ui, sans-serif`,
  } as React.CSSProperties;
}

export const fontsHref = (t: StoreTheme) =>
  `https://fonts.googleapis.com/css2?${[...new Set([t.font, t.heading_font].filter(Boolean))].map((f) => `family=${encodeURIComponent(f).replace(/%20/g, "+")}:wght@400;500;600;700`).join("&")}&display=swap`;

/* ── Cart (per store, in the buyer's browser) ─────────────────────────────────── */

export type CartLine = { product_id: number; variant: string | null; qty: number };

const cartKey = (slug: string) => `pesanin_cart_${slug}`;

function read(slug: string): CartLine[] {
  try {
    const v = JSON.parse(localStorage.getItem(cartKey(slug)) || "[]");
    return Array.isArray(v) ? v.filter((l) => l && typeof l.product_id === "number" && l.qty > 0) : [];
  } catch { return []; }
}

export function useCart(slug: string) {
  const [lines, setLines] = useState<CartLine[]>([]);
  useEffect(() => {
    setLines(read(slug));
    const sync = (e: StorageEvent) => e.key === cartKey(slug) && setLines(read(slug));
    window.addEventListener("storage", sync);
    return () => window.removeEventListener("storage", sync);
  }, [slug]);

  const save = useCallback((next: CartLine[]) => {
    setLines(next);
    try { localStorage.setItem(cartKey(slug), JSON.stringify(next)); } catch { /* private mode: cart lives in memory */ }
  }, [slug]);

  const add = (product_id: number, variant: string | null, qty: number) => {
    const i = lines.findIndex((l) => l.product_id === product_id && l.variant === variant);
    save(i >= 0 ? lines.map((l, k) => (k === i ? { ...l, qty: Math.min(1000, l.qty + qty) } : l)) : [...lines, { product_id, variant, qty }].slice(-30));
  };
  const setQty = (i: number, qty: number) => save(qty <= 0 ? lines.filter((_, k) => k !== i) : lines.map((l, k) => (k === i ? { ...l, qty: Math.min(1000, qty) } : l)));
  const clear = () => save([]);

  return { lines, add, setQty, clear, count: lines.reduce((t, l) => t + l.qty, 0) };
}

/* ── Buyer account (per store) ───────────────────────────────────────────────── */

export type Buyer = { id: number; name: string; phone: string; email: string | null; since: string | null };
const buyerKey = (slug: string) => `pesanin_buyer_${slug}`;

export function buyerToken(slug: string): string | null {
  try { return localStorage.getItem(buyerKey(slug)); } catch { return null; }
}
export function setBuyerToken(slug: string, token: string | null) {
  try { if (token) localStorage.setItem(buyerKey(slug), token); else localStorage.removeItem(buyerKey(slug)); } catch { /* private mode */ }
}
/** Header for buyer requests; kept apart from the seller's Bearer token. */
export const buyerHeaders = (slug: string): Record<string, string> => {
  const t = buyerToken(slug);
  return t ? { "X-Buyer-Token": t } : {};
};
