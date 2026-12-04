"use client";
import { useQuery } from "@tanstack/react-query";
import { Check, Download, ImageIcon, Loader2, Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { PageHead, Panel } from "@/components/organisms/features/kit";
import { api, API_URL, ApiError, getToken, Paginated, rupiah } from "@/lib/api";
import { showAlert } from "@/components/molecules/Dialogs";

/**
 * Studio Foto Produk: ambil foto produk dari toko Shopee yang terhubung (lewat API resmi + proxy server),
 * pasang template promosi (bingkai, label diskon, harga, Gratis Ongkir/COD), lalu unduh sebagai JPG 1000×1000.
 */

type Listing = { id: number; marketplace_shop_id: number; item_id: number; name: string; price: number; image: string | null; shop: { shop_name: string } };
type Item = { key: string; listingId: number; name: string; price: number; image: string | null; shop: string };

type Style = "frame" | "ribbon" | "minimal";
type Opts = {
  style: Style;
  color: string;
  badge: string;
  discount: number; // % untuk harga coret; 0 = tanpa harga coret
  showPrice: boolean;
  freeShip: boolean;
  cod: boolean;
  storeName: string;
};

const SIZE = 1000;
const COLORS = ["#ee4d2d", "#e11d48", "#7c3aed", "#0ea5e9", "#16a34a", "#111827"];
const BADGES = ["", "Best Seller", "Promo", "Terlaris", "Baru", "Stok Terbatas"];

// ---------- gambar ----------
const imgCache = new Map<number, Promise<ImageBitmap | null>>();

async function loadImage(it: Item): Promise<ImageBitmap | null> {
  if (!it.image) return null;
  if (!imgCache.has(it.listingId)) {
    imgCache.set(it.listingId, (async () => {
      // Foto lokal (toko contoh) bisa langsung; foto Shopee lewat proxy server supaya canvas tidak "tainted".
      const url = it.image!.startsWith("/") ? it.image! : `${API_URL}/marketplace/listings/${it.listingId}/image`;
      const res = await fetch(url, it.image!.startsWith("/") ? {} : { headers: { Authorization: `Bearer ${getToken()}` } });
      if (!res.ok) return null;
      return createImageBitmap(await res.blob());
    })().catch(() => null));
  }
  return imgCache.get(it.listingId)!;
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function fitLines(ctx: CanvasRenderingContext2D, text: string, maxW: number, maxLines: number) {
  const words = text.split(/\s+/);
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const t = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(t).width <= maxW) cur = t;
    else { if (cur) lines.push(cur); cur = w; }
  }
  if (cur) lines.push(cur);
  if (lines.length > maxLines) {
    lines.length = maxLines;
    let last = lines[maxLines - 1];
    while (last.length > 1 && ctx.measureText(last + "…").width > maxW) last = last.slice(0, -1);
    lines[maxLines - 1] = last + "…";
  }
  return lines;
}

function pill(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, bg: string, fg: string, size = 34) {
  ctx.font = `700 ${size}px system-ui, sans-serif`;
  const w = ctx.measureText(text).width + size * 1.1;
  const h = size * 1.7;
  ctx.fillStyle = bg;
  roundRect(ctx, x, y, w, h, h / 2);
  ctx.fill();
  ctx.fillStyle = fg;
  ctx.textBaseline = "middle";
  ctx.fillText(text, x + size * 0.55, y + h / 2 + 1);
  return w;
}

function drawDesign(ctx: CanvasRenderingContext2D, img: ImageBitmap | null, it: Item, o: Opts) {
  const S = SIZE;
  ctx.clearRect(0, 0, S, S);
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, S, S);

  // Area foto (cover di dalam kotak)
  const pad = o.style === "frame" ? 40 : 0;
  const bottom = o.style === "ribbon" && o.showPrice ? 190 : 0;
  const box = { x: pad, y: pad, w: S - pad * 2, h: S - pad * 2 - bottom };
  if (o.style === "frame") { ctx.fillStyle = o.color; ctx.fillRect(0, 0, S, S); }
  ctx.save();
  roundRect(ctx, box.x, box.y, box.w, box.h, o.style === "frame" ? 28 : 0);
  ctx.clip();
  ctx.fillStyle = "#f1f5f9";
  ctx.fillRect(box.x, box.y, box.w, box.h);
  if (img) {
    const sc = Math.max(box.w / img.width, box.h / img.height);
    const w = img.width * sc, h = img.height * sc;
    ctx.drawImage(img, box.x + (box.w - w) / 2, box.y + (box.h - h) / 2, w, h);
  } else {
    ctx.fillStyle = "#94a3b8"; ctx.font = "600 40px system-ui, sans-serif"; ctx.textAlign = "center"; ctx.textBaseline = "middle";
    ctx.fillText("Foto tidak tersedia", S / 2, S / 2); ctx.textAlign = "left";
  }
  ctx.restore();

  // Label kiri atas
  let x = box.x + 28;
  const y = box.y + 28;
  if (o.badge) x += pill(ctx, x, y, o.badge, o.color === "#111827" ? "#facc15" : o.color, o.color === "#111827" ? "#111827" : "#fff") + 14;
  if (o.discount > 0) pill(ctx, x, y, `-${o.discount}%`, "#facc15", "#111827");

  // Chip kanan atas
  const chips = [o.freeShip && "Gratis Ongkir", o.cod && "COD"].filter(Boolean) as string[];
  let cy = box.y + 28;
  for (const c of chips) {
    ctx.font = "700 28px system-ui, sans-serif";
    const w = ctx.measureText(c).width + 30;
    pill(ctx, box.x + box.w - 28 - w, cy, c, "rgba(255,255,255,.95)", o.color === "#111827" ? "#111827" : o.color, 28);
    cy += 62;
  }

  // Harga & nama
  if (o.showPrice) {
    const coret = o.discount > 0 ? Math.round(it.price / (1 - o.discount / 100) / 100) * 100 : 0;
    if (o.style === "ribbon") {
      ctx.fillStyle = o.color;
      ctx.fillRect(0, S - bottom, S, bottom);
      ctx.fillStyle = "#fff"; ctx.textBaseline = "alphabetic";
      ctx.font = "600 34px system-ui, sans-serif";
      ctx.fillText(fitLines(ctx, it.name, S - 80, 1)[0] ?? "", 40, S - bottom + 62);
      ctx.font = "800 70px system-ui, sans-serif";
      ctx.fillText(rupiah(it.price), 40, S - 42);
      if (coret) {
        const px = 40 + ctx.measureText(rupiah(it.price)).width + 24;
        ctx.font = "500 36px system-ui, sans-serif"; ctx.globalAlpha = .75;
        const t = rupiah(coret); ctx.fillText(t, px, S - 50);
        const tw = ctx.measureText(t).width; ctx.fillRect(px, S - 63, tw, 3); ctx.globalAlpha = 1;
      }
    } else {
      // Kartu harga di kiri bawah foto
      ctx.font = "800 60px system-ui, sans-serif";
      const pw = ctx.measureText(rupiah(it.price)).width;
      ctx.font = "500 32px system-ui, sans-serif";
      const cw = coret ? ctx.measureText(rupiah(coret)).width : 0;
      const w = Math.max(pw, cw) + 64, h = coret ? 150 : 110;
      const bx = box.x + 28, by = box.y + box.h - 28 - h;
      ctx.fillStyle = "rgba(255,255,255,.96)"; roundRect(ctx, bx, by, w, h, 24); ctx.fill();
      ctx.textBaseline = "alphabetic";
      if (coret) {
        ctx.fillStyle = "#64748b"; ctx.font = "500 32px system-ui, sans-serif";
        ctx.fillText(rupiah(coret), bx + 32, by + 50);
        ctx.fillRect(bx + 32, by + 39, cw, 3);
      }
      ctx.fillStyle = o.color === "#111827" ? "#111827" : o.color; ctx.font = "800 60px system-ui, sans-serif";
      ctx.fillText(rupiah(it.price), bx + 32, by + h - 30);
    }
  }

  // Nama toko
  if (o.storeName.trim()) {
    ctx.font = "700 28px system-ui, sans-serif"; ctx.textBaseline = "alphabetic";
    const t = o.storeName.trim(); const w = ctx.measureText(t).width;
    const sy = o.style === "ribbon" && o.showPrice ? S - bottom - 24 : box.y + box.h - 30;
    ctx.fillStyle = "rgba(0,0,0,.45)"; roundRect(ctx, box.x + box.w - w - 60, sy - 38, w + 32, 50, 12); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.fillText(t, box.x + box.w - w - 44, sy - 4);
  }
}

// ---------- kartu pratinjau ----------
function Preview({ it, o, onCanvas }: { it: Item; o: Opts; onCanvas: (key: string, c: HTMLCanvasElement | null) => void }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [state, setState] = useState<"load" | "ok" | "nofoto">("load");
  useEffect(() => {
    let off = false;
    loadImage(it).then((img) => {
      if (off || !ref.current) return;
      drawDesign(ref.current.getContext("2d")!, img, it, o);
      setState(img ? "ok" : "nofoto");
    });
    return () => { off = true; };
  }, [it, o]);
  useEffect(() => { onCanvas(it.key, ref.current); return () => onCanvas(it.key, null); }, [it.key, onCanvas]);
  return (
    <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="relative">
        <canvas ref={ref} width={SIZE} height={SIZE} className="block aspect-square w-full" />
        {state === "load" && <div className="absolute inset-0 grid place-items-center bg-white/70"><Loader2 className="animate-spin text-slate-400" /></div>}
      </div>
      <div className="flex items-center gap-2 p-3">
        <p className="min-w-0 flex-1 truncate text-sm text-slate-700" title={it.name}>{it.name}</p>
        <button
          onClick={() => saveCanvas(ref.current, it.name)}
          disabled={state === "load"}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:border-[#ee4d2d] hover:text-[#ee4d2d] disabled:opacity-40"
        >
          <Download size={14} /> Unduh
        </button>
      </div>
    </div>
  );
}

function saveCanvas(c: HTMLCanvasElement | null, name: string) {
  if (!c) return;
  c.toBlob((b) => {
    if (!b) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(b);
    a.download = `${name.replace(/[\\/:*?"<>|]+/g, "_").slice(0, 80)}.jpg`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }, "image/jpeg", 0.92);
}

// ---------- halaman ----------
export default function PhotoStudioPage() {
  const [search, setSearch] = useState("");
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<Set<string>>(new Set());
  const [o, setO] = useState<Opts>({ style: "frame", color: COLORS[0], badge: "Best Seller", discount: 0, showPrice: true, freeShip: true, cod: false, storeName: "" });
  const canvases = useRef(new Map<string, HTMLCanvasElement>());
  const onCanvas = useMemo(() => (k: string, c: HTMLCanvasElement | null) => { if (c) canvases.current.set(k, c); else canvases.current.delete(k); }, []);

  useEffect(() => { const t = setTimeout(() => setQ(search), 350); return () => clearTimeout(t); }, [search]);

  const { data, isLoading, error } = useQuery({
    queryKey: ["photo-studio", q],
    queryFn: () => api<{ listings: Paginated<Listing> }>(`/marketplace/listings?per_page=60${q ? `&search=${encodeURIComponent(q)}` : ""}`),
  });

  // Satu kartu per produk Shopee (variasi digabung, harga termurah).
  const items: Item[] = useMemo(() => {
    const m = new Map<string, Item>();
    for (const l of data?.listings.data ?? []) {
      const key = `${l.marketplace_shop_id}:${l.item_id}`;
      const cur = m.get(key);
      if (!cur) m.set(key, { key, listingId: l.id, name: l.name, price: l.price, image: l.image, shop: l.shop?.shop_name ?? "" });
      else {
        if (l.price > 0 && (cur.price <= 0 || l.price < cur.price)) cur.price = l.price;
        if (!cur.image && l.image) { cur.image = l.image; cur.listingId = l.id; }
      }
    }
    return [...m.values()];
  }, [data]);

  const chosen = items.filter((i) => sel.has(i.key));
  const toggle = (k: string) => setSel((s) => { const n = new Set(s); if (n.has(k)) n.delete(k); else n.add(k); return n; });
  const set = <K extends keyof Opts>(k: K, v: Opts[K]) => setO((p) => ({ ...p, [k]: v }));

  const downloadAll = async () => {
    for (const it of chosen) {
      saveCanvas(canvases.current.get(it.key) ?? null, it.name);
      await new Promise((r) => setTimeout(r, 400)); // beri jeda agar browser tidak memblokir unduhan beruntun
    }
  };

  useEffect(() => { if (error) showAlert(error instanceof ApiError ? error.message : "Gagal memuat produk", "Gagal"); }, [error]);

  return (
    <div className="space-y-4">
      <PageHead title="Studio Foto Produk" tutorial={false} crumbs={[["Marketplace"], ["Studio Foto Produk"]]} />

      <div className="grid gap-4 lg:grid-cols-[340px_1fr]">
        {/* Kiri: pilih produk + pengaturan */}
        <div className="space-y-4">
          <Panel className="p-4">
            <p className="mb-2 text-sm font-semibold text-slate-800">1. Pilih produk</p>
            <div className="relative mb-3">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Cari nama / SKU…" className="w-full rounded-lg border border-slate-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-[#ee4d2d]" />
            </div>
            <div className="max-h-[340px] space-y-1 overflow-y-auto pr-1">
              {isLoading && <p className="py-6 text-center text-sm text-slate-400"><Loader2 className="mx-auto mb-1 animate-spin" size={18} />Memuat produk…</p>}
              {!isLoading && !items.length && <p className="py-6 text-center text-sm text-slate-400">Belum ada produk. Hubungkan toko Shopee dan sinkronkan dulu.</p>}
              {items.map((it) => (
                <button key={it.key} onClick={() => toggle(it.key)} className={`flex w-full items-center gap-2 rounded-lg p-2 text-left ${sel.has(it.key) ? "bg-orange-50 ring-1 ring-[#ee4d2d]/40" : "hover:bg-slate-50"}`}>
                  <span className={`grid h-5 w-5 shrink-0 place-items-center rounded border ${sel.has(it.key) ? "border-[#ee4d2d] bg-[#ee4d2d] text-white" : "border-slate-300"}`}>{sel.has(it.key) && <Check size={13} />}</span>
                  {it.image && !it.image.startsWith("/") ? <img src={it.image} alt="" className="h-9 w-9 shrink-0 rounded object-cover" /> : <span className="grid h-9 w-9 shrink-0 place-items-center rounded bg-slate-100"><ImageIcon size={16} className="text-slate-400" /></span>}
                  <span className="min-w-0 flex-1"><span className="block truncate text-sm text-slate-700">{it.name}</span><span className="text-xs text-slate-400">{rupiah(it.price)}</span></span>
                </button>
              ))}
            </div>
            {items.length > 0 && (
              <div className="mt-2 flex gap-3 text-xs">
                <button className="text-[#ee4d2d]" onClick={() => setSel(new Set(items.map((i) => i.key)))}>Pilih semua</button>
                <button className="text-slate-500" onClick={() => setSel(new Set())}>Kosongkan</button>
              </div>
            )}
          </Panel>

          <Panel className="space-y-3 p-4">
            <p className="text-sm font-semibold text-slate-800">2. Atur desain</p>
            <div>
              <p className="mb-1 text-xs text-slate-500">Gaya</p>
              <div className="grid grid-cols-3 gap-1.5">
                {([["frame", "Bingkai"], ["ribbon", "Pita bawah"], ["minimal", "Minimal"]] as [Style, string][]).map(([k, l]) => (
                  <button key={k} onClick={() => set("style", k)} className={`rounded-lg border px-2 py-1.5 text-xs ${o.style === k ? "border-[#ee4d2d] bg-orange-50 text-[#ee4d2d]" : "border-slate-200 text-slate-600"}`}>{l}</button>
                ))}
              </div>
            </div>
            <div>
              <p className="mb-1 text-xs text-slate-500">Warna</p>
              <div className="flex gap-2">
                {COLORS.map((c) => <button key={c} onClick={() => set("color", c)} className={`h-7 w-7 rounded-full ring-offset-2 ${o.color === c ? "ring-2 ring-slate-400" : ""}`} style={{ background: c }} aria-label={c} />)}
              </div>
            </div>
            <label className="block text-xs text-slate-500">Label
              <select value={BADGES.includes(o.badge) ? o.badge : "__"} onChange={(e) => set("badge", e.target.value === "__" ? o.badge : e.target.value)} className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm text-slate-700">
                {BADGES.map((b) => <option key={b} value={b}>{b || "Tanpa label"}</option>)}
                {!BADGES.includes(o.badge) && <option value="__">{o.badge}</option>}
              </select>
              <input value={o.badge} onChange={(e) => set("badge", e.target.value.slice(0, 20))} placeholder="atau tulis sendiri" className="mt-1.5 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm text-slate-700" />
            </label>
            <label className="block text-xs text-slate-500">Diskon untuk harga coret (%)
              <input type="number" min={0} max={90} value={o.discount || ""} onChange={(e) => set("discount", Math.max(0, Math.min(90, Number(e.target.value) || 0)))} placeholder="0 = tanpa harga coret" className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm text-slate-700" />
            </label>
            <label className="block text-xs text-slate-500">Nama toko (opsional)
              <input value={o.storeName} onChange={(e) => set("storeName", e.target.value.slice(0, 30))} className="mt-1 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm text-slate-700" />
            </label>
            <div className="space-y-1.5 text-sm text-slate-700">
              {([["showPrice", "Tampilkan harga"], ["freeShip", "Gratis Ongkir"], ["cod", "COD"]] as [keyof Opts, string][]).map(([k, l]) => (
                <label key={k} className="flex items-center gap-2"><input type="checkbox" checked={o[k] as boolean} onChange={(e) => set(k, e.target.checked as never)} /> {l}</label>
              ))}
            </div>
            <p className="text-[11px] leading-snug text-slate-400">Pastikan label seperti Gratis Ongkir, COD, atau diskon memang berlaku di toko Anda, supaya tidak menyesatkan pembeli.</p>
          </Panel>
        </div>

        {/* Kanan: pratinjau */}
        <Panel className="p-4">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <p className="flex-1 text-sm font-semibold text-slate-800">3. Pratinjau & unduh <span className="font-normal text-slate-400">({chosen.length} produk · JPG 1000×1000)</span></p>
            <button disabled={!chosen.length} onClick={downloadAll} className="inline-flex items-center gap-1.5 rounded-lg bg-[#ee4d2d] px-3 py-2 text-sm font-semibold text-white disabled:opacity-40">
              <Download size={15} /> Unduh semua
            </button>
          </div>
          {!chosen.length ? (
            <div className="grid place-items-center rounded-xl border border-dashed border-slate-200 py-20 text-center text-sm text-slate-400">
              <ImageIcon className="mb-2" />Pilih produk di kiri untuk melihat hasil desainnya.
            </div>
          ) : (
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
              {chosen.map((it) => <Preview key={it.key} it={it} o={o} onCanvas={onCanvas} />)}
            </div>
          )}
        </Panel>
      </div>
    </div>
  );
}
