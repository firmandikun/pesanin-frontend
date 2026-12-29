"use client";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDownUp, CheckCircle2, FileText, Info, Loader2, MessageSquare, PackageCheck, PackageSearch, PackageX, Printer, RefreshCcw, Search, StickyNote, Store, Truck, XCircle } from "lucide-react";
import { CancelStockDialog, ReturnDialog, SellerNote } from "@/components/organisms/features/marketplace/AfterSales";
import { ReturnsSummary } from "@/components/organisms/features/marketplace/ReturnsSummary";
import { askConfirm } from "@/components/molecules/Dialogs";
import { TrackingModal } from "@/components/organisms/TrackingModal";
import { ShipModal } from "@/components/organisms/features/marketplace/ShipModal";
import { openShopeeAwb, openShopeeAwbMerged, type AwbResult } from "@/lib/awb";
import { PrintJobPanel, rememberedPrintJob, rememberPrintJob, startPrintJob } from "@/components/organisms/features/marketplace/PrintJobPanel";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { ShopeeMark } from "@/components/atoms/ChannelBadge";
import { Dialog, Pager, PageHead, Panel } from "@/components/organisms/features/kit";
import { Select } from "@/components/atoms/Select";
import { needsShipping } from "@/components/organisms/ShipActions";
import { cleanCourier } from "@/lib/courier";

type SortKey = "created_at" | "sku" | "product" | "quantity" | "courier";
const SORT_STORAGE = "pesanin.shopeeOrders.sort";
const SORT_OPTIONS: { value: SortKey; label: string; asc: string; desc: string }[] = [
  { value: "created_at", label: "Tanggal pesanan", asc: "Terlama", desc: "Terbaru" },
  { value: "sku", label: "SKU", asc: "A → Z", desc: "Z → A" },
  { value: "product", label: "Nama produk", asc: "A → Z", desc: "Z → A" },
  { value: "quantity", label: "Jumlah produk", asc: "Sedikit", desc: "Banyak" },
  { value: "courier", label: "Jasa kirim", asc: "A → Z", desc: "Z → A" },
];
import { api, ApiError, Order, Paginated, rupiah, runLimited } from "@/lib/api";

/**
 * Pesanan Shopee, laid out like Seller Centre's "Pesanan Saya": status tabs, order type and sub-status
 * filters, then one card per order (buyer + order number on top; product, paid amount, status, courier, actions).
 */

// Main tabs → the backend's shopee_state ("" = every status).
const TABS: { key: string; label: string; count: boolean }[] = [
  { key: "", label: "Semua", count: false },
  { key: "unpaid", label: "Belum Bayar", count: true },
  { key: "perlu_kirim", label: "Perlu Dikirim", count: true },
  // Instant couriers (SPX / GoSend / GrabExpress Instant): hours to ship, so they get a tab of their own.
  { key: "instan", label: "Instan", count: true },
  // Orders fulfilled by Shopee (Advance Fulfilment): no manual arranging, just print the auto-issued resi.
  { key: "advance", label: "Advance Fulfilment", count: true },
  { key: "shipping", label: "Dikirim", count: true },
  { key: "done", label: "Selesai", count: false },
  // Badge = requests waiting for the seller (returns + buyer cancel requests), as in Seller Centre.
  { key: "cancelled", label: "Pengembalian/Pembatalan", count: false },
];
// Sub-status inside "Perlu Dikirim", as in Seller Centre.
// "Tertunda": paid orders Shopee is still reviewing (PENDING); shown only while there are any, like Seller Centre.
const SUB: [string, string][] = [["perlu_kirim", "Semua"], ["to_ship", "Perlu diproses"], ["processed", "Telah diproses"], ["in_cancel", "Pembatalan Diajukan"], ["pending", "Tertunda"]];
const WITH_KILAT = ["", "perlu_kirim", "to_ship", "processed", "shipping"];
/** More labels than this are printed by the server in the background (one PDF, notification when ready). */
const BACKGROUND_FROM = 20;
const SEARCH_BY: [string, string][] = [["sn", "No. Pesanan"], ["buyer", "Nama/username pembeli"], ["product", "Produk / SKU"], ["resi", "No. Resi"]];

/** "Pengiriman Kilat": a delivery van with speed lines (fast, Shopee-arranged fulfilment). */
function KilatIcon({ size = 14, className = "" }: { size?: number; className?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      <path d="M1 8h4M2 12h3M3 16h2" />
      <path d="M7 6h9v10H7z" />
      <path d="M16 9h3.5l2.5 3v4h-6" />
      <circle cx="10" cy="17.5" r="1.8" fill="white" />
      <circle cx="18.5" cy="17.5" r="1.8" fill="white" />
    </svg>
  );
}

/** Seller Centre's wording: [status, explanation]. */
function statusText(o: Order): [string, string, string] {
  const reason = o.custom_fields?.cancel_reason;
  switch (o.external_status) {
    case "UNPAID": return ["Belum Bayar", "Menunggu pembayaran dari pembeli.", "text-slate-600"];
    case "PENDING": return ["Menunggu", "Pesanan ini sedang diproses dan ditinjau oleh Tim Shopee. Mohon tunggu dalam 24 jam.", "text-amber-600"];
    case "READY_TO_SHIP": return ["Perlu Dikirim", "Atur pengiriman sebelum batas waktu.", "text-amber-600"];
    case "PROCESSED": return ["Perlu Dikirim", o.tracking_number ? "Menunggu pengiriman diverifikasi oleh jasa kirim." : "Nomor resi sedang diterbitkan Shopee.", "text-amber-600"];
    case "RETRY_SHIP": return ["Kirim Ulang", o.external_note || "Penjemputan gagal, kurir akan datang lagi.", "text-rose-600"];
    case "IN_CANCEL": return ["Pembatalan Diajukan", reason ? `Pembeli mengajukan batal: ${reason}` : "Pembeli mengajukan pembatalan.", "text-rose-600"];
    case "SHIPPED": return ["Sudah Kirim", "Pesanan sedang dikirimkan ke Pembeli.", "text-navy"];
    case "TO_CONFIRM_RECEIVE": return ["Sudah Kirim", "Pesanan sudah sampai, menunggu konfirmasi Pembeli.", "text-navy"];
    case "TO_RETURN": return ["Pengembalian", "Pembeli mengajukan pengembalian barang/dana.", "text-rose-600"];
    case "COMPLETED": return ["Selesai", "Pesanan selesai.", "text-emerald-600"];
    case "CANCELLED": return ["Batal", reason ? `Alasan: ${reason}` : "Pesanan dibatalkan.", "text-slate-500"];
    default: return [o.external_status ?? "-", "", "text-slate-600"];
  }
}

const ARRANGED = ["PROCESSED", "RETRY_SHIP", "IN_CANCEL"];
const canPrint = (o: Order) => ARRANGED.includes(o.external_status ?? "") && !!o.tracking_number;
const awaitingAwb = (o: Order) => ["PROCESSED", "RETRY_SHIP"].includes(o.external_status ?? "") && !o.tracking_number;
const canTrack = (o: Order) => !!o.tracking_number && ["PROCESSED", "RETRY_SHIP", "IN_CANCEL", "SHIPPED", "TO_CONFIRM_RECEIVE", "COMPLETED", "TO_RETURN"].includes(o.external_status ?? "");
const needsShipBk = (b: Booking) => b.booking_status === "READY_TO_SHIP";
const canPrintBk = (b: Booking) => b.booking_status === "PROCESSED";
const fmtShort = (s: string) => new Date(s).toLocaleString("id-ID", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });

type Booking = { id: number; marketplace_shop_id: number; booking_sn: string; order_sn: string | null; booking_status: string; shipping_carrier: string | null; tracking_number: string | null; booked_at: string | null; items: { name: string; variant: string | null; sku: string | null; item_sku?: string | null; model_sku?: string | null; qty: number; image?: string | null }[] | null; marketplace_shop?: { shop_name: string } };
type Item = NonNullable<Order["items"]>[number] & { image?: string | null };
type ShopeeSync = { pending: number; oldest_pending_at: string | null; last_processed_at: string | null; stalled: boolean };
type ListRes = { orders: Paginated<Order>; stats: { total_orders: number }; bookings?: { total: number; data: Booking[] }; couriers?: string[]; attention?: { returns: number; cancel_requests: number }; shopee_sync?: ShopeeSync };
/** "baru saja" / "3 menit lalu" / "2 jam lalu". */
const ago = (iso: string | null) => {
  if (!iso) return "belum ada";
  const s = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
  return s < 60 ? "baru saja" : s < 3600 ? `${Math.floor(s / 60)} menit lalu` : s < 86400 ? `${Math.floor(s / 3600)} jam lalu` : `${Math.floor(s / 86400)} hari lalu`;
};
/** Under the page title: automatic Shopee updates are flowing, or stuck (then Sinkronkan pesanan is the way out). */
function SyncFreshness({ s }: { s?: ShopeeSync }) {
  if (!s) return null;
  if (s.stalled) {
    return (
      <div className="flex items-start gap-2 rounded-xl bg-amber-50 p-3 text-sm text-amber-800 ring-1 ring-amber-200">
        <Info size={16} className="mt-0.5 shrink-0" />
        <span>Update otomatis dari Shopee sedang tertahan (sejak {ago(s.oldest_pending_at)}, {s.pending.toLocaleString("id-ID")} perubahan menunggu). Status pesanan bisa belum sama dengan Seller Centre. Klik <b>Sinkronkan pesanan</b> untuk memperbarui sekarang; admin sudah diberi tahu.</span>
      </div>
    );
  }
  return <p className="-mt-2 flex items-center gap-1.5 text-xs text-slate-500"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />Data Shopee diperbarui otomatis · terakhir {ago(s.last_processed_at)}</p>;
}
type ReturnReq = { id: number; order_id?: number | null; return_sn: string; order_sn: string | null; status: string; reason: string | null; text_reason: string | null; refund_amount: number; buyer_username: string | null; tracking_number: string | null; due_at: string | null; requested_at: string | null; items: { name: string; variant: string | null; sku: string | null; qty: number; image?: string | null }[] | null; marketplace_shop?: { shop_name: string } };

/** Return request status in Seller Centre's words: [label, tone]. */
const RETURN_STATUS: Record<string, [string, string]> = {
  REQUESTED: ["Pengajuan Baru", "text-rose-600"], PROCESSING: ["Menunggu Validasi Penjual", "text-rose-600"],
  ACCEPTED: ["Dana Dikembalikan ke Pembeli", "text-slate-600"], JUDGING: ["Sedang Ditinjau Shopee", "text-amber-600"],
  SELLER_DISPUTE: ["Banding Diajukan", "text-amber-600"], CANCELLED: ["Dibatalkan Pembeli", "text-slate-500"], CLOSED: ["Selesai", "text-slate-500"],
};
const REASON: Record<string, string> = {
  NOT_RECEIPT: "Belum menerima pesanan", WRONG_ITEM: "Barang yang dikirim salah", ITEM_DAMAGED: "Barang rusak", DIFFERENT_DESCRIPTION: "Barang tidak sesuai deskripsi",
  MUTUAL_AGREE: "Kesepakatan bersama", OTHER: "Lainnya", ITEM_WRONGDAMAGED: "Barang salah/rusak", CHANGE_MIND: "Berubah pikiran", ITEM_MISSING: "Barang kurang",
  EXPECTATION_FAILED: "Tidak sesuai harapan", ITEM_FAKE: "Barang palsu", PHYSICAL_DMG: "Kerusakan fisik", FUNCTIONAL_DMG: "Tidak berfungsi",
};

// Column widths shared by the header row and every card, like Seller Centre's table.
const COLS = "grid grid-cols-[minmax(0,2.4fr)_minmax(0,1fr)_minmax(0,1.4fr)_minmax(0,1.15fr)_minmax(0,0.95fr)] gap-4";

function Thumb({ src }: { src?: string | null }) {
  // eslint-disable-next-line @next/next/no-img-element
  return src ? <img src={src} alt="" className="h-14 w-14 shrink-0 rounded-md border border-slate-100 object-cover" />
    : <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-md bg-slate-100 text-slate-300"><PackageCheck size={20} /></span>;
}

function Products({ items }: { items: Item[] }) {
  return (
    <div className="space-y-3">
      {items.map((i, k) => (
        <div key={k} className="flex gap-3">
          <Thumb src={i.image} />
          <div className="min-w-0 flex-1">
            <p className="flex gap-2 text-[13px] font-medium leading-snug text-slate-800"><span className="line-clamp-2 flex-1">{i.name}</span><span className="shrink-0 text-slate-500">x{i.qty}</span></p>
            {i.variant && <p className="mt-0.5 truncate text-xs text-slate-500">Variasi: {i.variant}</p>}
            {i.sku && <p className="mt-0.5 font-mono text-[11px] text-slate-400">SKU {i.sku}</p>}
          </div>
        </div>
      ))}
    </div>
  );
}

function ActionLink({ children, onClick, busy, disabled, icon: Icon, tone = "sky" }: { children: React.ReactNode; onClick: () => void; busy?: boolean; disabled?: boolean; icon?: typeof Truck; tone?: "sky" | "rose" | "amber" | "emerald" }) {
  const color = tone === "rose" ? "text-rose-600 hover:text-rose-700" : tone === "amber" ? "text-amber-600 hover:text-amber-700" : tone === "emerald" ? "text-emerald-600 hover:text-emerald-700" : "text-sky-600 hover:text-sky-700";
  return (
    <button onClick={onClick} disabled={disabled || busy} className={`flex items-center gap-1.5 text-left text-[13px] font-medium hover:underline disabled:opacity-50 ${color}`}>
      {busy ? <Loader2 size={13} className="animate-spin" /> : Icon ? <Icon size={13} /> : null}{children}
    </button>
  );
}

export default function ShopeeOrders() {
  const qc = useQueryClient();
  const [tab, setTab] = useState("perlu_kirim");
  const [sub, setSub] = useState("perlu_kirim");
  const [kind, setKind] = useState<"" | "order" | "kilat">("order"); // starts on Perlu Dikirim: Pesanan / Kilat never mixed
  const [shopId, setShopId] = useState("");
  const [by, setBy] = useState("sn");
  const [appliedBy, setAppliedBy] = useState("sn");
  const [draft, setDraft] = useState({ search: "", courier: "", printed: "" });
  const [filters, setFilters] = useState({ search: "", courier: "", printed: "" });
  const [dir, setDir] = useState<"desc" | "asc">("desc");
  // Urutan daftar (diingat per browser): tanggal, SKU, nama produk, jumlah, atau jasa kirim.
  const [sortBy, setSortBy] = useState<SortKey>("created_at");
  useEffect(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(SORT_STORAGE) || "null") as { by?: string; dir?: string } | null;
      if (saved?.by && SORT_OPTIONS.some((o) => o.value === saved.by)) setSortBy(saved.by as SortKey);
      if (saved?.dir === "asc" || saved?.dir === "desc") setDir(saved.dir);
    } catch { /* storage unavailable */ }
  }, []);
  const changeSort = (by: SortKey, d: "asc" | "desc") => {
    setSortBy(by); setDir(d); setPage(1);
    try { localStorage.setItem(SORT_STORAGE, JSON.stringify({ by, dir: d })); } catch { /* storage unavailable */ }
  };
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);
  // Dikirim → "Dikirim Dari": seller's own stock vs Pengiriman Kilat stock.
  const [stock, setStock] = useState<"" | "seller" | "kilat">("");
  const [doneScope, setDoneScope] = useState<"today" | "all">("today");
  // Pengembalian/Pembatalan sub-tab.
  const [retTab, setRetTab] = useState<"returns" | "pembatalan">("returns");
  const [cancelSub, setCancelSub] = useState<"" | "in_cancel" | "cancelled">("");
  const [couriers, setCouriers] = useState<string[]>([]);
  const [attention, setAttention] = useState({ returns: 0, cancel_requests: 0 });
  const [selected, setSelected] = useState<number[]>([]);
  const [selectedBk, setSelectedBk] = useState<number[]>([]);
  const [notice, setNotice] = useState("");
  const [syncing, setSyncing] = useState(false);
  const [busy, setBusy] = useState("");
  // Background print in progress / finished: from the notification link (?print_job=) or the last one started here.
  const [printJobId, setPrintJobId] = useState<number | null>(null);
  useEffect(() => {
    const fromUrl = Number(new URLSearchParams(window.location.search).get("print_job")) || null;
    setPrintJobId(fromUrl ?? rememberedPrintJob());
  }, []);
  const [shipTarget, setShipTarget] = useState<{ orders: number[]; bookings: number[] } | null>(null);
  const [track, setTrack] = useState<Order | null>(null);
  const router = useRouter();
  const [detail, setDetail] = useState<Order | null>(null);
  const [cancelStock, setCancelStock] = useState<Order | null>(null);
  const [retOpen, setRetOpen] = useState<number | null>(null);

  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const selectedShop = q.get("shop_id");
    if (selectedShop) setShopId(selectedShop);
    // ?search=<no. pesanan> (e.g. from Kesehatan Akun → pesanan terlambat): find it in every tab.
    const search = q.get("search");
    if (search) { setDraft({ search, courier: "", printed: "" }); setFilters({ search, courier: "", printed: "" }); setTab(""); setKind(""); }
    const statusParam = q.get("status") || q.get("state") || q.get("shopee_state");
    if (statusParam === "in_cancel" || statusParam === "IN_CANCEL") {
      setTab("perlu_kirim"); setKind("order");
      setSub("in_cancel");
    }
  }, []);

  // Keep the chosen shop in the URL so a reload/remount restores it instead of snapping back to "Semua toko".
  useEffect(() => {
    const u = new URL(window.location.href);
    if (shopId) u.searchParams.set("shop_id", shopId); else u.searchParams.delete("shop_id");
    window.history.replaceState(null, "", u.toString());
  }, [shopId]);

  const state = tab === "perlu_kirim" ? sub : tab === "cancelled" ? (retTab === "returns" ? "" : (cancelSub || "pembatalan")) : tab;
  const showingReturns = tab === "cancelled" && retTab === "returns";
  const base = useCallback((extra: Record<string, string>) => new URLSearchParams({
    channel: "shopee", ...(shopId ? { marketplace_shop_id: shopId } : {}),
    ...(filters.search ? { search: filters.search, ...(appliedBy ? { search_by: appliedBy } : {}) } : {}),
    ...(filters.courier ? { shopee_courier: filters.courier } : {}), ...(filters.printed ? { printed: filters.printed } : {}), ...extra,
  }).toString(), [shopId, filters, appliedBy]);

  const st: Record<string, string> = state ? { shopee_state: state } : {};
  const stockQ: Record<string, string> = tab === "shipping" && kind === "order" && stock ? { stock } : {};
  const doneQ: Record<string, string> = tab === "done" && doneScope === "all" ? { done: "all" } : {};
  const listParams = base({ ...st, ...stockQ, ...doneQ, ...(kind ? { kind } : {}), sort: sortBy, dir, page: String(page), per_page: String(perPage), facets: "1" });

  const { data: listRes, isFetching: listFetching, isPlaceholderData: listStale } = useQuery({
    queryKey: ["marketplace-orders", "list", listParams],
    queryFn: () => api<ListRes>(`/orders?${listParams}`),
    placeholderData: keepPreviousData,
    refetchInterval: 15_000,
  });
  const data = listRes?.orders ?? null;
  const bookings = listRes?.bookings?.data ?? [];

  useEffect(() => {
    if (listRes?.couriers) setCouriers(listRes.couriers);
    if (listRes?.attention) setAttention(listRes.attention);
  }, [listRes]);

  useEffect(() => {
    setSelected([]);
    setSelectedBk([]);
  }, [listParams]);

  const returnsParams = new URLSearchParams({ ...(shopId ? { shop_id: shopId } : {}), ...(filters.search ? { search: filters.search } : {}), page: String(page), per_page: String(perPage) }).toString();
  const { data: returns = null, isFetching: retFetching, isPlaceholderData: retStale } = useQuery({
    queryKey: ["marketplace-orders", "returns", returnsParams],
    queryFn: () => api<Paginated<ReturnReq>>(`/marketplace/returns?${returnsParams}`),
    enabled: showingReturns,
    placeholderData: keepPreviousData,
  });

  const baseKey = base({});
  const { data: subCounts = {} } = useQuery({
    queryKey: ["marketplace-orders", "sub-counts", baseKey, kind],
    queryFn: async () => Object.fromEntries(await Promise.all(SUB.map(([k]) => api<ListRes>(`/orders?${base({ shopee_state: k, ...(kind ? { kind } : {}), per_page: "1" })}`)
      .then((d) => [k, d.stats.total_orders + (d.bookings?.total ?? 0)] as const)))),
    enabled: tab === "perlu_kirim",
    refetchInterval: 15_000,
  });

  const { data: stockCounts = { seller: 0, kilat: 0 } } = useQuery({
    queryKey: ["marketplace-orders", "stock-counts", baseKey, state],
    queryFn: async () => {
      const [seller, kilat] = await Promise.all((["seller", "kilat"] as const).map((k) => api<ListRes>(`/orders?${base({ ...st, kind: "order", stock: k, per_page: "1" })}`).then((d) => d.stats.total_orders)));
      return { seller, kilat };
    },
    enabled: tab === "shipping",
    refetchInterval: 15_000,
  });

  const { data: counts = {} } = useQuery({
    queryKey: ["marketplace-orders", "tab-counts", baseKey],
    queryFn: async () => Object.fromEntries(await Promise.all(TABS.filter((t) => t.count).map((t) => api<ListRes>(`/orders?${base({ shopee_state: t.key, per_page: "1" })}`)
      .then((d) => [t.key, d.stats.total_orders + (d.bookings?.total ?? 0)] as const)))),
    refetchInterval: 15_000,
  });

  const splitState = tab === "perlu_kirim" ? "perlu_kirim" : state;
  const { data: split = { order: 0, kilat: 0 } } = useQuery({
    queryKey: ["marketplace-orders", "split", baseKey, splitState],
    queryFn: () => api<ListRes>(`/orders?${base({ ...(splitState ? { shopee_state: splitState } : {}), per_page: "1" })}`)
      .then((d) => ({ order: d.stats.total_orders, kilat: d.bookings?.total ?? 0 })),
    refetchInterval: 15_000,
  });

  const load = useCallback((silent = false) => {
    qc.invalidateQueries({ queryKey: ["marketplace-orders"] });
    if (!silent) {
      setSelected([]);
      setSelectedBk([]);
    }
  }, [qc]);

  const { data: shops = null } = useQuery<{ id: number; shop_name: string; status: string; is_demo?: boolean }[]>({
    queryKey: ["marketplace-shops-active"],
    queryFn: () => api("/marketplace/shops").then((d) => d.shops.filter((s: any) => s.status !== "disconnected")).catch(() => []),
    staleTime: 5 * 60_000,
  });

  const syncedOnMount = useRef(false);
  useEffect(() => {
    if (!shops || syncedOnMount.current) return;
    syncedOnMount.current = true;
    const liveShops = shops.filter((s) => !s.is_demo);
    if (!liveShops.length) return;
    runLimited(liveShops, 3, (s) => api(`/marketplace/shops/${s.id}/sync`, { method: "POST", json: { what: "recent" } }).catch(() => null))
      .then((res) => { if (res.some((r: any) => (r?.result?.recent ?? 0) > 0)) qc.invalidateQueries({ queryKey: ["marketplace-orders"] }); });
  }, [shops, qc]);
  const shopList = shops ?? [];

  const rows = data?.data ?? [];
  // Pengiriman Kilat (tabel terpisah, semuanya di halaman 1) ikut urutan yang dipilih, berbaur dengan pesanan, bukan selalu di atas.
  const merged: ({ k: "b"; b: Booking } | { k: "o"; o: Order })[] = (() => {
    const list: ({ k: "b"; b: Booking } | { k: "o"; o: Order })[] = [...(page === 1 ? bookings.map((b) => ({ k: "b" as const, b })) : []), ...rows.map((o) => ({ k: "o" as const, o }))];
    if (page !== 1 || !bookings.length) return list;
    const firstItem = (e: (typeof list)[number]) => ((e.k === "b" ? e.b.items : e.o.items) ?? [])[0] as { name?: string; sku?: string | null; qty?: number } | undefined;
    const key = (e: (typeof list)[number]): string | number | null => {
      if (sortBy === "sku") return (firstItem(e)?.sku || "").toLowerCase() || null;
      if (sortBy === "product") return (firstItem(e)?.name || "").toLowerCase() || null;
      if (sortBy === "courier") return ((e.k === "b" ? e.b.shipping_carrier : (e.o.courier_service || e.o.courier)) || "").toLowerCase() || null;
      if (sortBy === "quantity") return e.k === "b" ? (e.b.items ?? []).reduce((n, i) => n + (i.qty || 0), 0) : e.o.quantity ?? 0;
      return new Date((e.k === "b" ? e.b.booked_at : e.o.created_at) || 0).getTime();
    };
    const sign = dir === "asc" ? 1 : -1;
    return list.map((e, i) => ({ e, i, v: key(e) })).sort((x, y) => {
      if (x.v === null || y.v === null) return x.v === y.v ? x.i - y.i : x.v === null ? 1 : -1; // tanpa nilai selalu di bawah
      const c = typeof x.v === "number" && typeof y.v === "number" ? x.v - y.v : String(x.v).localeCompare(String(y.v), "id");
      return c ? c * sign : x.i - y.i;
    }).map((x) => x.e);
  })();
  const chosen = rows.filter((o) => selected.includes(o.id));
  // Only orders with a next step (atur pengiriman / cetak label) can be picked, as in Seller Centre.
  const selectableRows = rows.filter((o) => needsShipping(o) || canPrint(o));
  const shipChosen = chosen.filter(needsShipping);
  const printChosen = chosen.filter(canPrint);
  const total = (data?.total ?? 0) + (page === 1 ? bookings.length : 0);
  const showKilat = WITH_KILAT.includes(state);
  // Pengiriman Kilat reservations that can be arranged (READY_TO_SHIP) or printed (PROCESSED).
  const selectableBk = bookings.filter((b) => needsShipBk(b) || canPrintBk(b));
  const shippableBk = bookings.filter(needsShipBk);
  const printableBk = bookings.filter(canPrintBk);
  const chosenBk = selectableBk.filter((b) => selectedBk.includes(b.id));
  const shipChosenBk = chosenBk.filter(needsShipBk);
  const printChosenBk = chosenBk.filter(canPrintBk);
  // One master "select all" covers both orders and Pengiriman Kilat reservations.
  const anySelectable = selectableRows.length > 0 || selectableBk.length > 0;
  const allChosen = anySelectable && selectableRows.every((o) => selected.includes(o.id)) && selectableBk.every((b) => selectedBk.includes(b.id));
  const selectAll = (on: boolean) => { setSelected(on ? selectableRows.map((o) => o.id) : []); setSelectedBk(on ? selectableBk.map((b) => b.id) : []); };

  /**
   * After a print: tell which labels were left out (already shipped — the server moved them to "Dikirim") or failed,
   * and reload so those orders leave this tab.
   */
  function afterPrint(r: AwbResult | null, error?: unknown) {
    const parts: string[] = [];
    if (r?.printed) parts.push(`${r.printed} label dikirim langsung ke printer.`);
    if (r?.skipped.length) parts.push(`${r.skipped.length} resi tidak dicetak karena pesanannya sudah dikirim dan dipindah ke tab Dikirim: ${r.skipped.join(", ")}.`);
    if (r?.errors.length) parts.push(`Sebagian gagal dicetak: ${r.errors.join(" ")}`);
    if (error) parts.push((error as Error).message);
    setNotice(parts.join(" "));
    if (r?.skipped.length || error) load(true);
  }
  const bookingAwb = (b: Booking) => ({ id: b.id, marketplace_shop_id: b.marketplace_shop_id, courier: b.shipping_carrier, items: b.items ?? undefined, booking_sn: b.booking_sn, order_sn: b.order_sn });
  async function print(list: Order[]) {
    setBusy("print"); setNotice("");
    try { afterPrint(await openShopeeAwb(list)); } catch (e) { afterPrint(null, e); } finally { setBusy(""); }
  }
  /** Print orders and Pengiriman Kilat reservations together in one merged PDF. */
  /** Big batches go to the server ("cetak di latar belakang"): the browser would have to format every page itself. */
  async function printInBackground(scope: "selected" | "new", ords: Order[] = [], bks: Booking[] = []) {
    setBusy("print"); setNotice("");
    try {
      const job = await startPrintJob(scope, ords.map((o) => o.id), bks.map((b) => b.id));
      setPrintJobId(job.id); rememberPrintJob(job.id);
      setSelected([]); setSelectedBk([]);
    } catch (e) { setNotice(e instanceof ApiError ? e.message : "Cetak di latar belakang gagal dimulai."); } finally { setBusy(""); }
  }
  async function printMixed(ords: Order[], bks: Booking[]) {
    if (!ords.length && !bks.length) return;
    if (ords.length + bks.length > BACKGROUND_FROM) return printInBackground("selected", ords, bks);
    setBusy("print"); setNotice("");
    try {
      afterPrint(await openShopeeAwbMerged({ orders: ords, bookings: bks.map(bookingAwb) }));
      setSelected([]); setSelectedBk([]);
    } catch (e) { afterPrint(null, e); } finally { setBusy(""); }
  }
  async function printBookings(list: Booking[]) {
    if (!list.length) return;
    setBusy(list.length > 1 ? "printbk" : `kb${list[0].id}`); setNotice("");
    try { afterPrint(await openShopeeAwb(list.map(bookingAwb), "booking")); setSelectedBk([]); }
    catch (e) { afterPrint(null, e); } finally { setBusy(""); }
  }
  async function handleCancel(o: Order, operation: "REJECT" | "ACCEPT" = "REJECT") {
    const sn = o.external_order_sn ?? o.code;
    const ok = await askConfirm(
      operation === "ACCEPT"
        ? `Setujui pembatalan pesanan ${sn}? Pesanan dibatalkan dan dana dikembalikan ke pembeli. Tindakan ini tidak bisa diurungkan.`
        : `Tolak pembatalan pesanan ${sn}? Pesanan tetap diproses dan wajib kamu kirim.`,
      { title: operation === "ACCEPT" ? "Setujui Pembatalan" : "Tolak Pembatalan", confirmLabel: operation === "ACCEPT" ? "Setujui" : "Tolak", danger: operation === "ACCEPT" },
    );
    if (!ok) return;
    setBusy(`cancel${o.id}`); setNotice("");
    try {
      const r = await api<{ order: Order; message: string }>("/labels/shopee/cancel", {
        method: "POST",
        json: { order_id: o.id, operation },
      });
      setNotice(r.message);
      if (detail?.id === o.id) setDetail(r.order);
      load(true);
    } catch (e) {
      setNotice(e instanceof ApiError ? e.message : "Gagal memproses pengajuan pembatalan di Shopee.");
    } finally {
      setBusy("");
    }
  }
  const toggleBk = (id: number, on: boolean) => setSelectedBk(on ? [...selectedBk, id] : selectedBk.filter((x) => x !== id));
  async function refreshAwb(orderIds: number[] = [], bookingIds: number[] = [], tries = 3) {
    if (!orderIds.length && !bookingIds.length) { load(true); return; }
    for (let i = 0; i < tries; i++) {
      await new Promise((r) => setTimeout(r, i === 0 && tries > 1 ? 4000 : 1500));
      const r = await api("/labels/shopee/refresh", { method: "POST", json: { order_ids: orderIds, booking_ids: bookingIds } }).catch(() => null);
      if (r && r.ready >= r.total) break;
    }
    load(true);
  }
  /** "Cek semua resi": ask Shopee for every AWB number not issued yet (all pages, orders + Pengiriman Kilat). */
  async function refreshAllAwb() {
    setBusy("awbAll"); setNotice("");
    let ready = 0, waiting = 0;
    try {
      // The server checks the newest 100 orders + 100 reservations per call (25 s budget) and returns where to go on;
      // follow those cursors (up to 20 calls) so a big backlog of older ones doesn't hide the new orders.
      type Res = { ready: number; total: number; checked: number; timed_out: boolean; next_before_id?: number | null; next_before_booking_id?: number | null; waiting?: number };
      let cursor: { before_id?: number; before_booking_id?: number } = {};
      for (let i = 0; i < 20; i++) {
        const r = await api<Res>("/labels/shopee/refresh", { method: "POST", json: { all: true, ...cursor } });
        if (i === 0) waiting = (r.waiting ?? r.total) + r.ready; // `waiting` = still without AWB after this call
        ready += r.ready;
        if (!r.next_before_id && !r.next_before_booking_id) break;
        cursor = { ...(r.next_before_id ? { before_id: r.next_before_id } : {}), ...(r.next_before_booking_id ? { before_booking_id: r.next_before_booking_id } : {}) };
      }
      setNotice(waiting ? `${ready} dari ${waiting} resi sudah terbit${ready < waiting ? ". Sisanya belum diterbitkan Shopee (biasanya beberapa menit setelah Atur Pengiriman); resi dicek otomatis tiap 2 menit." : "."}` : "Semua pesanan yang sudah diatur pengirimannya sudah punya resi.");
    } catch (e) { setNotice(e instanceof ApiError ? e.message : "Gagal mengecek resi"); } finally { setBusy(""); load(true); }
  }
  /**
   * "Sinkronkan pesanan": each shop's sync is queued on the server (it can take tens of seconds per shop), then
   * this polls its status. Nothing here blocks the other buttons, and one failing shop doesn't hide the others.
   */
  async function sync() {
    const targets = (shopId ? shopList.filter((s) => String(s.id) === shopId) : shopList).filter((s) => !s.is_demo);
    if (!targets.length || syncing) return;
    setSyncing(true); setNotice(`Memulai sinkron ${targets.length} toko…`);
    type SyncState = { status: "queued" | "running" | "done" | "failed"; orders?: number; error?: string } | null;
    const failed: { name: string; error: string }[] = [];
    const started: typeof targets = [];
    await runLimited(targets, 6, async (s) => {
      try {
        await api(`/marketplace/shops/${s.id}/sync`, { method: "POST", json: { what: "orders", background: true } });
        started.push(s);
      } catch (e) {
        failed.push({ name: s.shop_name, error: e instanceof ApiError ? e.message : "tidak bisa dihubungi" });
      }
    });
    const states: Record<number, SyncState> = {};
    const isDone = (st: SyncState) => st?.status === "done" || st?.status === "failed";
    const deadline = Date.now() + 15 * 60_000;
    let reloadedAt = 0;
    while (started.length && Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 3000));
      try {
        const r = await api<{ shops: Record<string, SyncState> }>(`/marketplace/shops/sync-status?ids=${started.map((s) => s.id).join(",")}`);
        started.forEach((s) => { states[s.id] = r.shops[s.id] ?? null; });
      } catch { continue; }
      const finished = started.filter((s) => isDone(states[s.id])).length;
      if (finished === started.length) break;
      setNotice(`Menyinkronkan di latar belakang… ${finished}/${started.length} toko selesai. Halaman lain tetap bisa dipakai.`);
      // Show shops that are already done without waiting for the slowest one.
      if (finished > reloadedAt) { reloadedAt = finished; load(true); }
    }
    let updated = 0;
    let ok = 0;
    let unfinished = 0;
    started.forEach((s) => {
      const st = states[s.id];
      if (st?.status === "done") { ok++; updated += st.orders ?? 0; }
      else if (st?.status === "failed") failed.push({ name: s.shop_name, error: st.error ?? "gagal" });
      else unfinished++;
    });
    setNotice(`Sinkron selesai: ${updated} pesanan diperbarui dari ${ok} toko.`
      + (unfinished ? ` ${unfinished} toko masih berjalan di latar belakang.` : "")
      + (failed.length ? ` Gagal di ${failed.length} toko: ${failed.map((f) => `${f.name} (${f.error})`).join("; ")}.` : ""));
    setSyncing(false);
    load(true);
  }
  // Seller Centre's Dikirim tab has no "Semua" type: it opens on Pesanan.
  const pickTab = (k: string) => { setTab(k); setSub("perlu_kirim"); setKind(k === "shipping" || k === "perlu_kirim" ? "order" : ""); setStock(""); setDoneScope("today"); setRetTab("returns"); setCancelSub(""); setPage(1); };
  const apply = () => { setFilters(draft); setAppliedBy(by); setPage(1); };
  const reset = () => { const empty = { search: "", courier: "", printed: "" }; setDraft(empty); setFilters(empty); setBy("sn"); setAppliedBy("sn"); setKind(tab === "shipping" || tab === "perlu_kirim" ? "order" : ""); setStock(""); setCancelSub(""); setPage(1); };
  const toggle = (id: number, on: boolean) => setSelected(on ? [...selected, id] : selected.filter((x) => x !== id));
  const pill = (on: boolean) => `h-8 rounded-full border px-4 text-[13px] transition ${on ? "border-brand-500 bg-white font-semibold text-brand-600" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"}`;

  return (
    <div className="space-y-4">
      <PageHead title="Pesanan Shopee" tutorial={false} crumbs={[["Marketplace"], ["Pesanan Shopee"]]}>
        {shopList.length > 1 && (
          <Select className="input w-56" value={shopId} onChange={(e) => { setShopId(e.target.value); setPage(1); }}>
            <option value="">Semua toko ({shopList.length})</option>
            {shopList.map((s) => <option key={s.id} value={s.id}>{s.shop_name}</option>)}
          </Select>
        )}
        <button onClick={sync} disabled={syncing || !shopList.length} className="flex h-10 items-center gap-2 rounded-lg bg-white px-4 text-sm font-semibold text-navy hover:bg-slate-50 disabled:opacity-50">
          {syncing ? <Loader2 size={16} className="animate-spin" /> : <RefreshCcw size={16} />}{syncing ? "Menyinkronkan…" : "Sinkronkan pesanan"}
        </button>
      </PageHead>

      {shops && !shops.length && <Panel className="flex items-center gap-3 p-5 text-sm text-slate-600"><Store size={18} />Belum ada toko Shopee terhubung. <Link href="/marketplace/shops" className="font-semibold text-brand-600">Hubungkan toko</Link></Panel>}
      <SyncFreshness s={listRes?.shopee_sync} />
      {notice && <div className="flex items-start gap-2 rounded-xl bg-brand-50 p-3 text-sm text-brand-800"><Info size={16} className="mt-0.5 shrink-0" />{notice}</div>}
      {printJobId && <PrintJobPanel key={printJobId} id={printJobId} onClose={() => { setPrintJobId(null); rememberPrintJob(null); }} onFinished={() => load(true)} />}

      <Panel className="px-5 pb-5 sm:px-6">
        {/* Status tabs */}
        <div className="-mx-5 flex gap-1 overflow-x-auto border-b border-slate-100 px-5 sm:-mx-6 sm:px-6">
          {TABS.map((t) => (
            <button key={t.key || "all"} onClick={() => pickTab(t.key)}
              className={`relative whitespace-nowrap px-3 py-4 text-sm transition ${tab === t.key ? "font-semibold text-brand-600" : "text-slate-600 hover:text-brand-600"}`}>
              {t.label}{t.count && counts[t.key] !== undefined ? ` (${counts[t.key]})` : ""}{t.key === "cancelled" ? ` (${attention.returns + attention.cancel_requests})` : ""}
              {tab === t.key && <span className="absolute inset-x-3 bottom-0 h-0.5 rounded-full bg-brand-600" />}
            </button>
          ))}
        </div>

        {/* Order type + sub-status */}
        <div className="space-y-3 pt-3 text-sm sm:pt-5">
          {showKilat && (
            <div className="no-scrollbar -mx-5 flex items-center gap-2 overflow-x-auto px-5 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 [&>*]:shrink-0">
              <span className="hidden w-28 text-slate-500 sm:inline">Tipe Pesanan</span>
              {tab !== "shipping" && tab !== "perlu_kirim" && <button onClick={() => { setKind(""); setPage(1); }} className={pill(kind === "")}>Semua</button>}
              <button onClick={() => { setKind("order"); setPage(1); }} className={pill(kind === "order")}>Pesanan ({split.order})</button>
              <button onClick={() => { setKind("kilat"); if (tab === "perlu_kirim" && sub !== "perlu_kirim") setSub("perlu_kirim"); setPage(1); }} className={pill(kind === "kilat")}><span className="flex items-center gap-1.5"><KilatIcon size={15} />Pengiriman Kilat ({split.kilat})</span></button>
            </div>
          )}
          {tab === "shipping" && kind === "order" && (
            <div className="no-scrollbar -mx-5 flex items-center gap-2 overflow-x-auto px-5 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 [&>*]:shrink-0">
              <span className="hidden w-28 text-slate-500 sm:inline">Dikirim Dari</span>
              <button onClick={() => { setStock(""); setPage(1); }} className={pill(stock === "")}>Semua</button>
              <button onClick={() => { setStock("seller"); setPage(1); }} className={pill(stock === "seller")}>Dikirim dari stok Penjual ({stockCounts.seller})</button>
              <button onClick={() => { setStock("kilat"); setPage(1); }} className={pill(stock === "kilat")}>Dikirim dari stok Pengiriman Kilat ({stockCounts.kilat})</button>
            </div>
          )}
          {tab === "done" && (
            <div className="no-scrollbar -mx-5 flex items-center gap-2 overflow-x-auto px-5 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 [&>*]:shrink-0">
              <span className="hidden w-28 text-slate-500 sm:inline">Periode</span>
              <button onClick={() => { setDoneScope("today"); setPage(1); }} className={pill(doneScope === "today")}>Selesai hari ini</button>
              <button onClick={() => { setDoneScope("all"); setPage(1); }} className={pill(doneScope === "all")}>Semua</button>
            </div>
          )}
          {tab === "cancelled" && (
            <div className="space-y-3">
              <div className="no-scrollbar -mx-5 flex items-center gap-2 overflow-x-auto px-5 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 [&>*]:shrink-0">
                <span className="hidden w-28 text-slate-500 sm:inline">Jenis</span>
                <button onClick={() => { setRetTab("returns"); setPage(1); }} className={pill(retTab === "returns")}>Pengembalian Barang/Dana{attention.returns ? ` (${attention.returns})` : ""}</button>
                <button onClick={() => { setRetTab("pembatalan"); setCancelSub(""); setPage(1); }} className={pill(retTab === "pembatalan")}>Pembatalan{attention.cancel_requests ? ` (${attention.cancel_requests})` : ""}</button>
              </div>
              {retTab === "pembatalan" && (
                <div className="no-scrollbar -mx-5 flex items-center gap-2 overflow-x-auto px-5 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 [&>*]:shrink-0">
                  <span className="hidden w-28 text-slate-500 sm:inline">Status</span>
                  <button onClick={() => { setCancelSub(""); setPage(1); }} className={pill(cancelSub === "")}>Semua</button>
                  <button onClick={() => { setCancelSub("in_cancel"); setPage(1); }} className={`flex h-8 items-center gap-1.5 rounded-full border px-4 text-[13px] transition ${cancelSub === "in_cancel" ? "border-rose-500 bg-white font-semibold text-rose-600 ring-1 ring-rose-200" : (attention.cancel_requests ? "border-rose-300 bg-rose-50 font-medium text-rose-700 hover:border-rose-400" : "border-slate-200 bg-white text-slate-600 hover:border-slate-300")}`}><XCircle size={13} className="text-rose-500" />Pembatalan Diajukan{attention.cancel_requests ? ` (${attention.cancel_requests})` : ""}</button>
                  <button onClick={() => { setCancelSub("cancelled"); setPage(1); }} className={pill(cancelSub === "cancelled")}>Telah Dibatalkan</button>
                </div>
              )}
            </div>
          )}
          {tab === "perlu_kirim" && (
            <div className="no-scrollbar -mx-5 flex items-center gap-2 overflow-x-auto px-5 sm:mx-0 sm:flex-wrap sm:overflow-visible sm:px-0 [&>*]:shrink-0">
              <span className="hidden w-28 text-slate-500 sm:inline">Status Pesanan</span>
              {SUB.filter(([k]) => k !== "pending" || sub === "pending" || (subCounts.pending ?? 0) > 0).map(([k, l]) => {
                const count = subCounts[k];
                const isCancel = k === "in_cancel";
                const hasCancel = isCancel && (count ?? 0) > 0;
                return (
                  <button
                    key={k}
                    onClick={() => {
                      setSub(k);
                      if (isCancel && kind === "kilat") setKind("order");
                      setPage(1);
                    }}
                    className={`flex h-8 items-center gap-1.5 rounded-full border px-4 text-[13px] transition ${
                      sub === k
                        ? isCancel
                          ? "border-rose-500 bg-white font-semibold text-rose-600 ring-1 ring-rose-200"
                          : "border-brand-500 bg-white font-semibold text-brand-600"
                        : hasCancel
                          ? "border-rose-300 bg-rose-50 font-medium text-rose-700 hover:border-rose-400"
                          : "border-slate-200 bg-white text-slate-600 hover:border-slate-300"
                    }`}
                  >
                    {isCancel && <XCircle size={13} className={sub === k ? "text-rose-600" : "text-rose-500"} />}
                    {l}{count !== undefined ? ` (${count})` : ""}
                  </button>
                );
              })}
            </div>
          )}

          {/* Search + courier (desktop) */}
          <div className="hidden flex-wrap items-center gap-2 pt-1 sm:flex">
            <div className="flex min-w-[300px] flex-1">
              <Select className="input h-10 w-52 shrink-0 rounded-r-none bg-slate-50" value={by} onChange={(e) => setBy(e.target.value)} aria-label="Cari berdasarkan">
                {SEARCH_BY.map(([k, l]) => <option key={k} value={k}>{l}</option>)}
              </Select>
              <div className="relative min-w-0 flex-1">
                <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                <input value={draft.search} onChange={(e) => setDraft({ ...draft, search: e.target.value })} onKeyDown={(e) => e.key === "Enter" && apply()}
                  placeholder={`Masukkan ${SEARCH_BY.find(([k]) => k === by)?.[1].toLowerCase()}`} className="input h-10 rounded-l-none border-l-0 pl-9" />
              </div>
            </div>
            {!showingReturns && <div className="flex min-w-[260px]">
              <span className="flex h-10 shrink-0 items-center rounded-l-lg border border-r-0 border-slate-200 bg-slate-50 px-3 text-sm text-slate-500">Jasa Kirim</span>
              <Select className="input h-10 flex-1 rounded-l-none" value={draft.courier || "all"} onChange={(e) => setDraft({ ...draft, courier: e.target.value === "all" ? "" : e.target.value })} aria-label="Jasa Kirim">
                <option value="all">Semua Jasa Kirim</option>
                {couriers.map((c) => <option key={c} value={c}>{cleanCourier(c)}</option>)}
              </Select>
            </div>}
            {!showingReturns && ["perlu_kirim", "instan", "shipping", "done"].includes(tab) && <div className="flex min-w-[220px]">
              <span className="flex h-10 shrink-0 items-center rounded-l-lg border border-r-0 border-slate-200 bg-slate-50 px-3 text-sm text-slate-500">Label</span>
              <Select className="input h-10 flex-1 rounded-l-none" value={draft.printed || "all"} onChange={(e) => setDraft({ ...draft, printed: e.target.value === "all" ? "" : e.target.value })} aria-label="Status Label">
                <option value="all">Semua Label</option>
                <option value="yes">Sudah dicetak</option>
                <option value="no">Belum dicetak</option>
              </Select>
            </div>}
            <button onClick={apply} className="h-10 rounded-lg border border-brand-500 px-5 text-sm font-semibold text-brand-600 hover:bg-brand-50">Terapkan</button>
            <button onClick={reset} className="h-10 rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-600 hover:bg-slate-50">Atur Ulang</button>
          </div>
        </div>

        {showingReturns && <ReturnsSummary shopId={shopId || undefined} />}
        {showingReturns ? <ReturnsList data={returns} fetching={retFetching} stale={retStale} onPage={setPage} perPage={perPage} onPerPage={setPerPage} showShop={!shopId} onOpen={setRetOpen} onOrder={(oid) => router.push(`/marketplace/orders/${oid}`)} /> : (<>
        {/* Result count, sort, mass actions */}
        <div className="mt-3 flex flex-wrap items-center gap-3 sm:mt-6">
          <h2 className="flex items-center gap-2 text-base font-bold text-navy sm:text-lg">
            {data ? `${total.toLocaleString("id-ID")} Pesanan` : "Memuat…"}
            {listFetching && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-medium text-brand-600">
                <Loader2 size={12} className="animate-spin" />Memuat…
              </span>
            )}
          </h2>
          <div className="ml-auto flex items-center gap-2">
            <span className="hidden items-center gap-1.5 text-sm text-slate-500 sm:flex"><ArrowDownUp size={15} />Urutkan</span>
            <Select className="input h-10 w-44" aria-label="Urutkan pesanan" value={sortBy} onChange={(e) => { const by = e.target.value as SortKey; changeSort(by, by === "created_at" ? "desc" : "asc"); }}>
              {SORT_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </Select>
            <button onClick={() => changeSort(sortBy, dir === "desc" ? "asc" : "desc")} title="Balik urutan"
              className="flex h-10 min-w-[92px] items-center justify-center gap-1.5 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-slate-600 hover:bg-slate-50">
              <ArrowDownUp size={14} className="text-slate-400" />{SORT_OPTIONS.find((o) => o.value === sortBy)?.[dir] ?? dir}
            </button>
          </div>
          {(state === "to_ship" || state === "instan" || (state === "perlu_kirim" && kind === "kilat")) && (rows.some(needsShipping) || shippableBk.length > 0) && (
            <button onClick={() => setShipTarget({ orders: rows.filter(needsShipping).map((o) => o.id), bookings: shippableBk.map((b) => b.id) })} className="flex h-9 items-center gap-2 rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700"><Truck size={15} />Atur Pengiriman Massal</button>
          )}
          {(rows.some(awaitingAwb) || bookings.some((b) => b.booking_status === "PROCESSED" && !b.tracking_number)) && (
            <button onClick={refreshAllAwb} disabled={!!busy} title="Tanyakan ke Shopee semua nomor resi yang belum terbit, di semua halaman (pesanan dan Pengiriman Kilat)." className="flex h-9 items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60">{busy === "awbAll" ? <Loader2 size={15} className="animate-spin" /> : <RefreshCcw size={15} />}Cek semua resi</button>
          )}
          {(state === "processed" || state === "advance" || state === "instan" || (state === "perlu_kirim" && kind === "kilat")) && (rows.some(canPrint) || printableBk.length > 0) && (
            <>
              {/* "Cetak semua resi baru" covers every order, not just this tab's: not offered under Instan. */}
              {state !== "instan" && <button onClick={() => printInBackground("new")} disabled={!!busy} title="Semua resi Shopee yang siap cetak dan belum pernah dicetak, di semua halaman. Diproses server; PDF siap diunduh saat selesai." className="flex h-9 items-center gap-2 rounded-lg border border-brand-200 bg-white px-4 text-sm font-semibold text-brand-700 hover:bg-brand-50 disabled:opacity-60"><Printer size={15} />Cetak semua yang belum dicetak</button>}
              <button onClick={() => printMixed(rows.filter(canPrint), printableBk)} disabled={!!busy} className="flex h-9 items-center gap-2 rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60">{busy === "print" ? <Loader2 size={15} className="animate-spin" /> : <Printer size={15} />}Cetak Resi Massal</button>
            </>
          )}
        </div>

        {(selected.length > 0 || selectedBk.length > 0) && (
          <div className="mt-3 flex flex-wrap items-center gap-3 rounded-lg border border-brand-100 bg-brand-50 px-4 py-2.5 text-sm">
            <b>{selected.length + selectedBk.length} dipilih{selectedBk.length > 0 ? ` (${selected.length} pesanan + ${selectedBk.length} Kilat)` : ""}</b>
            {shipChosen.length + shipChosenBk.length > 0 && <button onClick={() => setShipTarget({ orders: shipChosen.map((o) => o.id), bookings: shipChosenBk.map((b) => b.id) })} className="flex items-center gap-1.5 font-semibold text-brand-700 hover:underline"><Truck size={14} />Atur pengiriman ({shipChosen.length + shipChosenBk.length})</button>}
            {printChosen.length + printChosenBk.length > 0 && <button onClick={() => printMixed(printChosen, printChosenBk)} disabled={!!busy} className="flex items-center gap-1.5 font-semibold text-brand-700 hover:underline">{busy === "print" ? <Loader2 size={14} className="animate-spin" /> : <Printer size={14} />}Cetak Resi Massal ({printChosen.length + printChosenBk.length})</button>}
            <button onClick={() => { setSelected([]); setSelectedBk([]); }} className="ml-auto text-xs font-semibold text-slate-500 hover:text-navy">Batal pilih</button>
          </div>
        )}

        {/* ===== Daftar kartu (HP) ===== */}
        <div className={`-mx-5 mt-3 space-y-2 bg-slate-50 py-2 transition-opacity sm:hidden ${listFetching && listStale ? "pointer-events-none opacity-50" : ""}`}>
          {!data && <p className="py-12 text-center text-sm text-slate-400">Memuat pesanan…</p>}
          {data && rows.length === 0 && <p className="py-12 text-center text-sm text-slate-500">Pesanan Tidak Ditemukan</p>}
          {rows.map((o) => {
            const [title, desc, tone] = statusText(o);
            const buyer = o.custom_fields?.buyer_username || o.customer_name;
            const items = ((o.items ?? []) as Item[]).length ? (o.items as Item[]) : [{ name: o.variant ?? "Produk", qty: o.quantity } as Item];
            const shipBy = o.custom_fields?.ship_by;
            return (
              <div key={o.id} className="bg-white">
                <div className="flex items-center gap-2 px-4 pt-3.5">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-slate-200 text-xs font-bold uppercase text-slate-600">{(buyer || "?").slice(0, 1)}</span>
                  <span className="min-w-0 flex-1 truncate text-[15px] text-slate-800">{buyer}</span>
                  <span className={`shrink-0 text-[15px] font-semibold ${tone === "text-navy" ? "text-slate-700" : tone}`}>{title}</span>
                </div>
                <button type="button" onClick={() => router.push(`/marketplace/orders/${o.id}`)} className="block w-full space-y-3 px-4 py-3 text-left">
                  {items.slice(0, 2).map((i, k) => (
                    <div key={k} className="flex gap-3">
                      <Thumb src={i.image} />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px] text-slate-800">{i.name}</p>
                        {i.variant && <p className="mt-0.5 flex justify-between gap-2 text-[13px] text-slate-500"><span className="truncate">Variasi: {i.variant}</span><span>x{i.qty}</span></p>}
                        {!i.variant && <p className="mt-0.5 text-right text-[13px] text-slate-500">x{i.qty}</p>}
                        {i.price ? <p className="mt-0.5 text-right text-[15px] text-slate-800">{rupiah(i.price)}</p> : null}
                      </div>
                    </div>
                  ))}
                  {items.length > 2 && <p className="text-center text-xs text-slate-500">+{items.length - 2} produk lainnya</p>}
                </button>
                <div className="flex items-center justify-between border-t border-slate-100 px-4 py-2.5 text-[15px]">
                  <span className="text-slate-700"><b className="text-[#ee4d2d]">{items.length}</b> produk</span>
                  <span className="text-slate-700">Total Pesanan: <b className="text-[#ee4d2d]">{rupiah(o.total)}</b></span>
                </div>
                <div className="flex items-center gap-3 border-t border-slate-100 px-4 py-3">
                  <p className="min-w-0 flex-1 text-[13px] leading-snug text-slate-500">
                    {desc}
                    {shipBy && ["READY_TO_SHIP", "PROCESSED", "RETRY_SHIP"].includes(o.external_status ?? "") && <span className="block text-rose-600">Kirim sebelum {fmtShort(shipBy)}</span>}
                  </p>
                  {needsShipping(o) ? (
                    <button disabled={!!busy} onClick={() => setShipTarget({ orders: [o.id], bookings: [] })} className="shrink-0 rounded-md bg-[#ee4d2d] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Atur Pengiriman</button>
                  ) : canPrint(o) ? (
                    <button disabled={!!busy} onClick={() => print([o])} className="shrink-0 rounded-md bg-[#ee4d2d] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">Cetak Label</button>
                  ) : canTrack(o) ? (
                    <button onClick={() => setTrack(o)} className="shrink-0 rounded-md border border-slate-300 px-4 py-2 text-sm text-slate-700">Lacak Paket</button>
                  ) : (
                    <button onClick={() => router.push(`/marketplace/orders/${o.id}`)} className="shrink-0 rounded-md border border-slate-300 px-4 py-2 text-sm text-slate-700">Rincian</button>
                  )}
                </div>
                <div className="flex justify-between border-t border-slate-100 px-4 py-2.5 text-[13px] text-slate-500">
                  <span>No. Pesanan</span><span className="font-mono text-slate-700">#{o.external_order_sn}</span>
                </div>
              </div>
            );
          })}
          {page === 1 && bookings.length > 0 && <p className="px-4 py-2 text-center text-xs text-slate-500">{bookings.length} Pengiriman Kilat: buka di tampilan desktop untuk mengaturnya.</p>}
        </div>

        <div className="mt-3 hidden overflow-x-auto sm:block">
          <div className="min-w-[960px]">
            <div className={`${COLS} rounded-t-lg bg-slate-50 px-4 py-3 text-[13px] font-medium text-slate-500`}>
              <span className="flex items-center gap-3">
                {anySelectable && (
                  <input type="checkbox" aria-label="Pilih semua (pesanan & Pengiriman Kilat)" className="h-4 w-4 accent-brand-600"
                    checked={allChosen} ref={(el) => { if (el) el.indeterminate = (selected.length > 0 || selectedBk.length > 0) && !allChosen; }}
                    onChange={(e) => selectAll(e.target.checked)} />
                )}
                Produk
              </span><span>Dibayar Pembeli</span><span>Status · Batas Waktu Pengiriman</span><span>Jasa Kirim</span><span>Aksi</span>
            </div>

            <div className={`mt-3 space-y-3 transition-opacity ${listFetching && listStale ? "pointer-events-none opacity-50" : ""}`}>
              {merged.map((e) => e.k === "b" ? ((b: Booking) => {
                const selectable = needsShipBk(b) || canPrintBk(b);
                return (
                  <div key={`b${b.id}`} className={`overflow-hidden rounded-lg border ${selectedBk.includes(b.id) ? "border-teal-300 ring-1 ring-teal-200" : "border-slate-200"}`}>
                    <div className="flex items-center gap-3 border-b border-slate-100 bg-slate-50/70 px-4 py-2.5 text-[13px]">
                      {selectable && <input type="checkbox" className="h-4 w-4 accent-teal-600" checked={selectedBk.includes(b.id)} onChange={(e) => toggleBk(b.id, e.target.checked)} />}
                      <span className="flex items-center gap-1.5 text-slate-700"><Store size={14} className="text-slate-400" />Dibuat oleh Shopee</span>
                      <span className="flex items-center gap-1 rounded bg-teal-50 px-1.5 py-0.5 text-[11px] font-semibold text-teal-700 ring-1 ring-teal-100"><KilatIcon size={13} />Pengiriman Kilat</span>
                      {!shopId && <span className="flex items-center gap-1 text-xs text-slate-400"><ShopeeMark size={12} />{b.marketplace_shop?.shop_name}</span>}
                      <span className="ml-auto text-slate-500">No. Reservasi <b className="font-medium text-slate-700">{b.booking_sn}</b>{b.order_sn && <> · No. Pesanan <b className="font-medium text-slate-700">{b.order_sn}</b></>}</span>
                    </div>
                    <div className={`${COLS} px-4 py-4 text-[13px]`}>
                      <Products items={(b.items ?? []) as Item[]} />
                      <div className="text-slate-400">-</div>
                      <div>
                        <p className="font-semibold text-navy">{b.booking_status === "SHIPPED" ? "Sudah Kirim" : "Perlu Dikirim"}</p>
                        <p className="mt-0.5 text-xs leading-snug text-slate-500">{b.booking_status === "SHIPPED" ? "Paket sedang dikirim." : b.booking_status === "PROCESSED" ? (b.tracking_number ? "Menunggu pengiriman diverifikasi oleh jasa kirim." : "Nomor resi sedang diterbitkan Shopee.") : "Atur pengiriman sebelum reservasi dibatalkan otomatis oleh Shopee."}</p>
                      </div>
                      <div>
                        <p className="font-medium text-slate-800">{cleanCourier(b.shipping_carrier)}</p>
                        <p className="mt-0.5 font-mono text-[11px] text-slate-400">{b.tracking_number || "resi belum terbit"}</p>
                      </div>
                      <div className="space-y-2">
                        {needsShipBk(b) && <ActionLink icon={Truck} disabled={!!busy} onClick={() => setShipTarget({ orders: [], bookings: [b.id] })}>Atur Pengiriman</ActionLink>}
                        {canPrintBk(b) && <ActionLink icon={Printer} busy={busy === `kb${b.id}`} disabled={!!busy} onClick={() => printBookings([b])}>Cetak Label</ActionLink>}
                        {b.booking_status === "PROCESSED" && !b.tracking_number && (
                          <ActionLink icon={RefreshCcw} busy={busy === `awbbk${b.id}`} disabled={!!busy} onClick={async () => { setBusy(`awbbk${b.id}`); await refreshAwb([], [b.id], 1); setBusy(""); }}>Cek resi</ActionLink>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })(e.b) : ((o: Order) => {
                const [title, desc, tone] = statusText(o);
                const shipBy = o.custom_fields?.ship_by;
                const buyer = o.custom_fields?.buyer_username || o.customer_name;
                const selectable = needsShipping(o) || canPrint(o);
                const items = ((o.items ?? []) as Item[]).length ? (o.items as Item[]) : [{ name: o.variant ?? "Produk", qty: o.quantity } as Item];
                return (
                  <div key={o.id}
                    // Click anywhere on the card (not on a button, link or checkbox) opens Rincian Pesanan, like Seller Centre.
                    onClick={(e) => { if (!(e.target as HTMLElement).closest("button,a,input,label,select,textarea") && !window.getSelection()?.toString()) router.push(`/marketplace/orders/${o.id}`); }}
                    className={`cursor-pointer overflow-hidden rounded-lg border transition hover:border-slate-300 hover:shadow-sm ${selected.includes(o.id) ? "border-brand-300 ring-1 ring-brand-200" : "border-slate-200"}`}>
                    <div className="flex items-center gap-3 border-b border-slate-100 bg-slate-50/70 px-4 py-2.5 text-[13px]">
                      {selectable && <input type="checkbox" className="h-4 w-4 accent-brand-600" checked={selected.includes(o.id)} onChange={(e) => toggle(o.id, e.target.checked)} />}
                      {!selectable && awaitingAwb(o) && (
                        // Arranged, but Shopee hasn't issued the AWB number yet: nothing to print until it arrives (checked every 2 minutes).
                        <input type="checkbox" disabled aria-label="Menunggu resi dari Shopee" title="Menunggu nomor resi dari Shopee. Resi dicek otomatis tiap 2 menit, atau klik Cek resi." className="h-4 w-4 cursor-not-allowed opacity-40" />
                      )}
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-200 text-[11px] font-bold uppercase text-slate-600">{(buyer || "?").slice(0, 1)}</span>
                      <span className="font-medium text-slate-700">{buyer}</span>
                      {!shopId && <span className="flex items-center gap-1 text-xs text-slate-400"><ShopeeMark size={12} />{o.marketplace_shop?.shop_name}</span>}
                      {o.external_status === "IN_CANCEL" && (
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); setTab("perlu_kirim"); setKind("order"); setSub("in_cancel"); setPage(1); }}
                          className="inline-flex items-center gap-1 rounded-full bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-600 ring-1 ring-rose-200 transition hover:bg-rose-100"
                          title="Klik untuk memfilter pesanan Pembatalan Diajukan"
                        >
                          <XCircle size={11} />Pembatalan Diajukan
                        </button>
                      )}
                      <span className="ml-auto text-slate-500">No. Pesanan <b className="font-medium text-slate-700">{o.external_order_sn}</b></span>
                    </div>
                    <div className={`${COLS} px-4 py-4 text-[13px]`}>
                      <Products items={items} />
                      <div>
                        <p className="font-semibold text-navy">{rupiah(o.total)}</p>
                        <p className="mt-0.5 text-xs text-slate-500">{o.payment_channel || (o.payment_status === "paid" ? "Sudah dibayar" : "Belum dibayar")}</p>
                      </div>
                      <div>
                        <p className={`font-semibold ${tone}`}>{title}</p>
                        <p className="mt-0.5 text-xs leading-snug text-slate-500">{desc}</p>
                        {shipBy && ["PENDING", "READY_TO_SHIP", "PROCESSED", "RETRY_SHIP", "IN_CANCEL"].includes(o.external_status ?? "") && (
                          <p className={`mt-1.5 text-xs ${new Date(shipBy).getTime() - Date.now() < 864e5 ? "font-semibold text-rose-600" : "text-slate-600"}`}>Kirim sebelum {fmtShort(shipBy)}</p>
                        )}
                      </div>
                      <div>
                        <p className="font-medium text-slate-800">{o.courier_service || cleanCourier(o.courier)}</p>
                        {o.courier_service && <p className="mt-0.5 text-xs text-slate-500">{cleanCourier(o.courier)}</p>}
                        <p className="mt-0.5 font-mono text-[11px] text-slate-400">{o.tracking_number || "resi belum terbit"}</p>
                        {o.awb_printed_at && <span className="mt-1 inline-flex items-center gap-1 rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-700"><CheckCircle2 size={11} />Label sudah dicetak</span>}
                      </div>
                      <div className="space-y-2">
                        {needsShipping(o) && <ActionLink icon={Truck} disabled={!!busy} onClick={() => setShipTarget({ orders: [o.id], bookings: [] })}>Atur Pengiriman</ActionLink>}
                        {o.external_status === "PENDING" && <p className="text-[13px] font-medium text-amber-600" title="Atur pengiriman bisa dilakukan setelah Shopee selesai meninjau pesanan ini. Jika atur otomatis aktif, Pesanin mengaturnya begitu Shopee melepasnya.">Tertunda</p>}
                        {canPrint(o) && <ActionLink icon={Printer} busy={busy === "print"} disabled={!!busy} onClick={() => print([o])}>Cetak Label</ActionLink>}
                        {awaitingAwb(o) && <ActionLink icon={RefreshCcw} busy={busy === `awb${o.id}`} onClick={async () => { setBusy(`awb${o.id}`); await refreshAwb([o.id], [], 1); setBusy(""); }}>Cek resi</ActionLink>}
                        {canTrack(o) && <ActionLink icon={PackageSearch} onClick={() => setTrack(o)}>Lacak Paket</ActionLink>}
                        <ActionLink icon={FileText} onClick={() => router.push(`/marketplace/orders/${o.id}`)}>Periksa Rincian</ActionLink>
                        {o.seller_note && <p className="flex items-start gap-1 text-[11px] text-amber-700" title={o.seller_note}><StickyNote size={11} className="mt-0.5 shrink-0" /><span className="line-clamp-2">{o.seller_note}</span></p>}
                      </div>
                    </div>
                  </div>
                );
              })(e.o))}
            </div>

            {data && rows.length === 0 && bookings.length === 0 && (
              <div className="py-16 text-center"><PackageCheck size={40} className="mx-auto text-slate-200" /><p className="mt-3 text-sm text-slate-500">Pesanan Tidak Ditemukan</p></div>
            )}
            {!data && <p className="py-16 text-center text-sm text-slate-400">Memuat pesanan…</p>}
          </div>
        </div>
        {data && kind !== "kilat" && <div className="mt-4"><Pager page={data.current_page} last={data.last_page} onPage={setPage} total={data.total} perPage={perPage} onPerPage={setPerPage} /></div>}
        </>)}
      </Panel>

      {detail && (
        <OrderDetail
          order={detail}
          busy={busy}
          onRejectCancel={() => handleCancel(detail, "REJECT")}
          onAcceptCancel={() => handleCancel(detail, "ACCEPT")}
          onPrint={() => print([detail])}
          onClose={() => setDetail(null)}
          onCancelStock={canSellerCancel(detail) ? () => { setCancelStock(detail); setDetail(null); } : undefined}
          onNoteSaved={(note) => { setDetail({ ...detail, seller_note: note }); load(); }}
        />
      )}
      {cancelStock && <CancelStockDialog order={cancelStock} onClose={() => setCancelStock(null)} onDone={(_, m) => { setCancelStock(null); setNotice(m); load(); }} />}
      {retOpen && <ReturnDialog id={retOpen} onClose={() => setRetOpen(null)} onDone={(m) => { setRetOpen(null); setNotice(m); load(); }} />}
      {track && <TrackingModal orderId={track.id} title={`Lacak · ${track.external_order_sn}`} onClose={() => setTrack(null)} />}
      {shipTarget && (
        <ShipModal
          orderIds={shipTarget.orders}
          bookingIds={shipTarget.bookings}
          onClose={() => setShipTarget(null)}
          onDone={(m) => {
            const target = shipTarget;
            setShipTarget(null);
            setNotice(m);
            load();
            refreshAwb(target.orders, target.bookings);
          }}
        />
      )}
    </div>
  );
}

/** Pengembalian Barang/Dana: return / refund requests, laid out like Seller Centre's list. */
function ReturnsList({ data, fetching, stale, onPage, perPage, onPerPage, showShop, onOpen, onOrder }: { data: Paginated<ReturnReq> | null; fetching?: boolean; stale?: boolean; onPage: (p: number) => void; perPage: number; onPerPage: (n: number) => void; showShop: boolean; onOpen: (id: number) => void; onOrder: (orderId: number) => void }) {
  const cols = "grid grid-cols-[minmax(0,2.2fr)_minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1.4fr)_minmax(0,1fr)] gap-4";
  return (
    <>
      <h2 className="mt-6 flex items-center gap-2 text-lg font-bold text-navy">
        {data ? `${data.total.toLocaleString("id-ID")} Pengajuan` : "Memuat…"}
        {fetching && (
          <span className="inline-flex items-center gap-1.5 rounded-full bg-brand-50 px-2.5 py-0.5 text-xs font-medium text-brand-600">
            <Loader2 size={12} className="animate-spin" />Memuat…
          </span>
        )}
      </h2>
      <div className="mt-3 overflow-x-auto">
        <div className="min-w-[960px]">
          <div className={`${cols} rounded-t-lg bg-slate-50 px-4 py-3 text-[13px] font-medium text-slate-500`}>
            <span>Produk</span><span>Jumlah Pengembalian Dana</span><span>Alasan Pengajuan</span><span>Status Pengajuan</span><span>Aksi</span>
          </div>
          <div className={`mt-3 space-y-3 transition-opacity ${fetching && stale ? "pointer-events-none opacity-50" : ""}`}>
            {(data?.data ?? []).map((r) => {
              const [label, tone] = RETURN_STATUS[r.status] ?? [r.status, "text-slate-600"];
              const open = r.status === "REQUESTED" || r.status === "PROCESSING";
              return (
                <div key={r.id}
                  // Like Seller Centre: the request opens its order's Rincian Pesanan (with the return on top).
                  onClick={(e) => { if (!(e.target as HTMLElement).closest("button,a")) { if (r.order_id) onOrder(r.order_id); else onOpen(r.id); } }}
                  className={`cursor-pointer overflow-hidden rounded-lg border transition hover:shadow-sm ${open ? "border-rose-200 hover:border-rose-300" : "border-slate-200 hover:border-slate-300"}`}>
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-slate-100 bg-slate-50/70 px-4 py-2.5 text-[13px]">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-slate-200 text-[11px] font-bold uppercase text-slate-600">{(r.buyer_username || "?").slice(0, 1)}</span>
                    <span className="font-medium text-slate-700">{r.buyer_username || "-"}</span>
                    {showShop && <span className="flex items-center gap-1 text-xs text-slate-400"><ShopeeMark size={12} />{r.marketplace_shop?.shop_name}</span>}
                    <span className="text-slate-300">|</span><span className="text-slate-500">No. Pesanan <b className="font-medium text-slate-700">{r.order_sn}</b></span>
                    <span className="text-slate-300">|</span><span className="text-slate-500">No. Pengajuan <b className="font-medium text-slate-700">{r.return_sn}</b></span>
                  </div>
                  <div className={`${cols} px-4 py-4 text-[13px]`}>
                    <Products items={(r.items ?? []) as Item[]} />
                    <div><p className="text-xs text-slate-500">Pengembalian Dana</p><p className="font-semibold text-navy">{rupiah(r.refund_amount)}</p></div>
                    <div><p className="text-slate-700">{REASON[r.reason ?? ""] ?? r.reason ?? "-"}</p>{r.text_reason && <p className="mt-0.5 line-clamp-3 text-xs text-slate-500">“{r.text_reason}”</p>}</div>
                    <div>
                      <p className={`font-semibold ${tone}`}>{label}</p>
                      {open && r.due_at && <p className={`mt-0.5 text-xs ${new Date(r.due_at).getTime() - Date.now() < 2 * 864e5 ? "font-semibold text-rose-600" : "text-slate-500"}`}>Tanggapi sebelum {fmtShort(r.due_at)}</p>}
                      {r.tracking_number && <p className="mt-0.5 font-mono text-[11px] text-slate-400">Resi retur {r.tracking_number}</p>}
                    </div>
                    <div className="space-y-1.5">
                      <button onClick={() => onOpen(r.id)} className={`block text-[13px] font-semibold hover:underline ${open ? "text-[#ee4d2d]" : "text-sky-600"}`}>{open ? "Tanggapi" : "Rincian"}</button>
                      <a href="https://seller.shopee.co.id/portal/sale/returnrefundcancel" target="_blank" rel="noopener noreferrer" className="block text-xs text-slate-500 hover:underline">Buka Seller Centre</a>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
          {data && data.data.length === 0 && <div className="py-16 text-center"><PackageCheck size={40} className="mx-auto text-slate-200" /><p className="mt-3 text-sm text-slate-500">Tidak ada pengajuan pengembalian</p></div>}
          {!data && <p className="py-16 text-center text-sm text-slate-400">Memuat pengajuan…</p>}
        </div>
      </div>
      {data && <div className="mt-4"><Pager page={data.current_page} last={data.last_page} onPage={onPage} total={data.total} perPage={perPage} onPerPage={onPerPage} /></div>}
    </>
  );
}

/** "Periksa Rincian": buyer, address, items and money for one Shopee order. */
/** Seller can cancel (stok habis) only before the parcel leaves. */
const canSellerCancel = (o: Order) => !o.marketplace_shop?.is_demo && ["UNPAID", "READY_TO_SHIP", "PROCESSED"].includes(o.external_status ?? "") && !!o.items?.length;

function OrderDetail({ order: o, busy, onRejectCancel, onAcceptCancel, onPrint, onClose, onCancelStock, onNoteSaved }: { order: Order; busy?: string; onRejectCancel?: () => void; onAcceptCancel?: () => void; onPrint?: () => void; onClose: () => void; onCancelStock?: () => void; onNoteSaved?: (note: string | null) => void }) {
  const [title, desc, tone] = statusText(o);
  const items = (o.items ?? []) as Item[];
  const rows: [string, string][] = [
    ["Subtotal produk", rupiah(o.subtotal)],
    ["Ongkos kirim", rupiah(o.shipping_cost)],
    ["Dibayar pembeli", rupiah(o.total)],
    ...(o.escrow_amount !== null ? [["Penghasilan (escrow)", rupiah(o.escrow_amount)] as [string, string]] : []),
  ];
  return (
    <Dialog title={`Rincian · ${o.external_order_sn}`} icon={FileText} onClose={onClose} width="max-w-2xl">
      <div className="space-y-5 text-sm">
        <div className="grid gap-4 sm:grid-cols-2">
          <div><p className="text-xs text-slate-500">Status</p><p className={`font-semibold ${tone}`}>{title}</p><p className="text-xs text-slate-500">{desc}</p></div>
          <div><p className="text-xs text-slate-500">Waktu pesanan</p><p className="font-medium text-navy">{fmtShort(o.created_at)}</p>{o.paid_at && <p className="text-xs text-slate-500">Dibayar {fmtShort(o.paid_at)}</p>}</div>
          <div><p className="text-xs text-slate-500">Pembeli</p><p className="font-medium text-navy">{o.custom_fields?.buyer_username || "-"}</p><p className="text-xs text-slate-500">{o.customer_name} · {o.phone}</p></div>
          <div><p className="text-xs text-slate-500">Alamat</p><p className="text-slate-700">{o.address || "-"}</p></div>
          <div><p className="text-xs text-slate-500">Jasa kirim</p><p className="font-medium text-navy">{o.courier_service || cleanCourier(o.courier)}</p><p className="font-mono text-xs text-slate-500">{o.tracking_number || "resi belum terbit"}</p></div>
          <div><p className="text-xs text-slate-500">Pembayaran</p><p className="font-medium text-navy">{o.payment_channel || "-"}</p></div>
        </div>
        <div className="rounded-lg border border-slate-100 p-3"><Products items={items} /></div>
        <dl className="space-y-1.5 rounded-lg bg-slate-50 p-3">
          {rows.map(([l, v]) => <div key={l} className="flex justify-between"><dt className="text-slate-500">{l}</dt><dd className="font-semibold text-navy">{v}</dd></div>)}
        </dl>
        {!o.marketplace_shop?.is_demo && onNoteSaved && <SellerNote order={o} onSaved={onNoteSaved} />}
        {(o.external_status === "IN_CANCEL" || canPrint(o) || onCancelStock) && (
          <div className="flex flex-wrap justify-end gap-2 border-t border-slate-100 pt-4">
            {onCancelStock && (
              <button onClick={onCancelStock} disabled={!!busy} className="mr-auto inline-flex h-9 items-center gap-1.5 rounded-lg border border-rose-200 px-4 text-xs font-semibold text-rose-600 hover:bg-rose-50 disabled:opacity-50"><PackageX size={14} />Batalkan (stok habis)</button>
            )}
            {canPrint(o) && onPrint && (
              <button onClick={onPrint} disabled={!!busy} className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-4 text-xs font-semibold text-navy hover:bg-slate-50 disabled:opacity-50">
                {busy === "print" ? <Loader2 size={14} className="animate-spin" /> : <Printer size={14} />}Cetak Label
              </button>
            )}
            {o.external_status === "IN_CANCEL" && onAcceptCancel && (
              <button onClick={onAcceptCancel} disabled={!!busy} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50">
                {busy === `cancel${o.id}` ? <Loader2 size={14} className="animate-spin" /> : <CheckCircle2 size={14} />}Setujui Pembatalan
              </button>
            )}
            {o.external_status === "IN_CANCEL" && onRejectCancel && (
              <button onClick={onRejectCancel} disabled={!!busy} className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50">
                {busy === `cancel${o.id}` ? <Loader2 size={14} className="animate-spin" /> : <XCircle size={14} />}Tolak Pembatalan
              </button>
            )}
          </div>
        )}
      </div>
    </Dialog>
  );
}
