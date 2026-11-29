/** Web Company (company-profile website): types shared by the builder and the public site. */

export type CompanyTheme = {
  primary: string; accent: string; background: string; surface: string; text: string; font: string; heading_font: string; radius: "none" | "md" | "lg" | "full";
  style?: CompanyStyle;
};

export type CompanyStyle = "modern" | "klasik" | "minimal" | "bold" | "elegan";
export const STYLE_INFO: Record<CompanyStyle, [string, string]> = {
  modern: ["Modern", "Bersih dengan kartu berbayang, cocok untuk korporat"],
  klasik: ["Klasik", "Formal: bar info di atas, judul berornamen, kartu bergaris"],
  minimal: ["Minimalis", "Banyak ruang kosong, rata kiri, tanpa bayangan"],
  bold: ["Bold", "Tegas: huruf besar kapital, header gelap, aksen kuat"],
  elegan: ["Elegan", "Logo di tengah, huruf serif, nuansa lembut"],
};

export type CompanyBlockType = "hero" | "about" | "vision" | "services" | "stats" | "gallery" | "clients" | "team" | "process" | "testimonials"
  | "certificates" | "cta" | "faq" | "contact" | "image_text" | "text" | "video";

export type CompanyItem = { icon?: string; title?: string; text?: string; name?: string; q?: string; a?: string; image?: string; link?: string; rating?: number };

export type CompanyBlock = {
  id: string; type: CompanyBlockType; enabled: boolean; nav?: string;
  title?: string; subtitle?: string; text?: string; button?: string; link?: string; button2?: string; link2?: string; image?: string; video?: string;
  layout?: "split" | "full" | "center"; align?: "left" | "center"; background?: string; reverse?: boolean; items?: CompanyItem[];
};

export type CompanySettings = {
  tagline?: string | null; logo?: string | null; whatsapp?: string | null; phone?: string | null; email?: string | null; address?: string | null;
  maps?: string | null; hours?: string | null; instagram?: string | null; facebook?: string | null; linkedin?: string | null; tiktok?: string | null;
  youtube?: string | null; floating_whatsapp?: boolean; seo_description?: string | null;
};

export type CompanySite = {
  id: number; slug: string; name: string; template: string; theme: CompanyTheme; sections: CompanyBlock[]; settings: CompanySettings; is_published: boolean; views: number;
};

export type PublicCompanySite = {
  site: { name: string; slug: string; template: string; theme: CompanyTheme; sections: CompanyBlock[]; settings: CompanySettings; published: boolean };
  global_pixels?: Record<string, string[]>; watermark: boolean;
};

export const BLOCK_LABEL: Record<CompanyBlockType, string> = {
  hero: "Banner utama", about: "Tentang kami", vision: "Visi & misi", services: "Layanan / produk", stats: "Angka pencapaian", gallery: "Galeri / portofolio",
  clients: "Klien & mitra", team: "Tim", process: "Alur kerja", testimonials: "Testimoni", certificates: "Sertifikat & legalitas", cta: "Ajakan (CTA)",
  faq: "Tanya jawab (FAQ)", contact: "Kontak & peta", image_text: "Gambar + teks", text: "Teks", video: "Video YouTube",
};

export const BLOCK_HINT: Record<CompanyBlockType, string> = {
  hero: "Judul besar, foto, dan 2 tombol", about: "Profil singkat dengan foto dan poin penting", vision: "Visi dan daftar misi",
  services: "Kartu layanan/produk dengan ikon atau foto", stats: "Pita angka: tahun berdiri, klien, proyek", gallery: "Foto proyek, fasilitas, kegiatan",
  clients: "Deretan logo klien atau mitra", team: "Foto, nama, dan jabatan", process: "Langkah-langkah bernomor", testimonials: "Ulasan asli klien",
  certificates: "Izin usaha, sertifikasi, penghargaan", cta: "Pita ajakan dengan tombol WhatsApp", faq: "Pertanyaan yang sering ditanya",
  contact: "Alamat, telepon, jam buka, dan Google Maps", image_text: "Foto di samping cerita", text: "Paragraf bebas", video: "Video dari YouTube",
};

export const COMPANY_ICONS = ["factory", "globe", "shield", "truck", "chart", "wallet", "users", "megaphone", "file", "target", "building", "home", "ruler",
  "stethoscope", "smile", "flask", "syringe", "book", "cpu", "star", "leaf", "check", "heart", "award", "clock", "phone"] as const;

/** Anchor for a block: its menu label ("Layanan" → #layanan), else its id. */
export const anchor = (b: CompanyBlock) => (b.nav ? b.nav.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") : `b-${b.id}`);
