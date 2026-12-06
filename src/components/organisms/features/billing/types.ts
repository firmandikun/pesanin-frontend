export type Limits = { orders: number | null; products: number | null; landing_pages: number | null; domains: number | null; team: number | null; research: number | null; shops?: number | null };
/** desc / features / highlight come from the database (Console → Paket & Fitur), same as the website's pricing table. */
export type PlanInfo = {
  id: string; name: string; rank: number; monthly: number; yearly: number; limits: Limits;
  desc: string; features: string[]; highlight: boolean; unlocks?: string[]; self_serve?: boolean; addon_monthly?: number;
};
export type Track = "marketplace" | "social";
export type Invoice = {
  id: number; number: string; plan: string; billing: "monthly" | "yearly"; amount: number; tax: number; total: number;
  track?: Track | null; addon?: boolean;
  method: string; pay_code: string | null; payment_url?: string | null; snap_token?: string | null; status: "unpaid" | "paid" | "expired" | "cancelled";
  period_start: string; period_end: string; due_at: string; paid_at: string | null; created_at: string;
};
export type Billing = {
  plan: string; billing: "monthly" | "yearly" | "trial" | null; expires_at: string | null; auto_renew: boolean; lapsed: boolean;
  usage: Record<keyof Limits, number>; plans: PlanInfo[]; tax_percent: number; methods: string[]; invoices: Invoice[]; can_simulate: boolean;
  subscription: import("@/lib/auth").Subscription; trial_days: number; grace_days: number;
  track: Track; addon: boolean; effective: { name: string; limits: Limits; monthly: number };
  tracks: Record<Track, string>; catalog: Record<Track, PlanInfo[]>; yearly_discount: number; addon_discount: number;
  /** Set when Pesanin's Midtrans account is configured: invoices are paid in the Snap popup. */
  midtrans: { client_key: string | null; production: boolean } | null;
  /** Tracks shown as "Segera hadir" (not for sale yet), and whether the second-track add-on can be bought. */
  coming_soon?: Track[]; addon_on_sale?: boolean;
};

export const TRACK_SHORT: Record<Track, string> = { marketplace: "Marketplace", social: "Social & Web" };
export const otherTrack = (t: Track): Track => (t === "marketplace" ? "social" : "marketplace");
/** Same rounding as the invoice: per-month price at the yearly discount, rounded down to Rp1.000, × 12. */
export const yearlyOf = (monthly: number, discount: number) => Math.floor((monthly * (100 - discount)) / 100 / 1000) * 1000 * 12;

export const METHOD: Record<string, { label: string; logo: string; group: "Virtual Account" | "QRIS" | "E-Wallet" }> = {
  va_bca: { label: "BCA Virtual Account", logo: "BCA", group: "Virtual Account" },
  va_bni: { label: "BNI Virtual Account", logo: "BNI", group: "Virtual Account" },
  va_bri: { label: "BRI Virtual Account", logo: "BRI", group: "Virtual Account" },
  va_mandiri: { label: "Mandiri Virtual Account", logo: "Mandiri", group: "Virtual Account" },
  qris: { label: "QRIS", logo: "QRIS", group: "QRIS" },
  dana: { label: "DANA", logo: "DANA", group: "E-Wallet" },
  ovo: { label: "OVO", logo: "OVO", group: "E-Wallet" },
  shopeepay: { label: "ShopeePay", logo: "ShopeePay", group: "E-Wallet" },
  midtrans: { label: "Midtrans (QRIS, VA, e-wallet)", logo: "QRIS", group: "QRIS" },
};

export const INVOICE_STATUS: Record<Invoice["status"], [string, string]> = {
  unpaid: ["Menunggu pembayaran", "bg-amber-100 text-amber-700"],
  paid: ["Lunas", "bg-emerald-100 text-emerald-700"],
  expired: ["Kedaluwarsa", "bg-slate-200 text-slate-600"],
  cancelled: ["Dibatalkan", "bg-slate-100 text-slate-500"],
};

export const LIMIT_LABEL: [keyof Limits, string][] = [
  ["orders", "Pesanan bulan ini"], ["shops", "Toko marketplace"], ["products", "Produk"], ["landing_pages", "Landing page"], ["domains", "Custom domain"], ["team", "Anggota tim"], ["research", "Riset pasar hari ini"],
];

export const FEATURE_LABEL: Record<string, string> = { stock_master: "Stok master lintas toko", pixels: "Tracking pixel", rotators: "WhatsApp Rotator", coupons: "Kupon & order bump", affiliates: "Program afiliasi", no_watermark: "Tanpa watermark Pesanin" };

export const fmtDay = (s: string) => new Date(s).toLocaleDateString("id-ID", { day: "numeric", month: "long", year: "numeric" });
