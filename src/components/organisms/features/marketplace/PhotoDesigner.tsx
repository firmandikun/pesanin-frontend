"use client";
import { Loader2, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { API_URL, getToken, rupiah } from "@/lib/api";

/**
 * Editor foto produk (pop-up): pasang bingkai/pita, label promo, harga & harga coret, Gratis Ongkir/COD, nama toko.
 * Hasilnya JPG 1000×1000 yang dikembalikan lewat onSave (pemanggil yang mengunggah).
 */

type Style = "none" | "frame" | "ribbon" | "minimal";
type Opts = { style: Style; color: string; badge: string; discount: number; showPrice: boolean; freeShip: boolean; cod: boolean; storeName: string };

const SIZE = 1000;
const COLORS = ["#ee4d2d", "#e11d48", "#7c3aed", "#0ea5e9", "#16a34a", "#111827"];
const BADGES = ["", "Best Seller", "Promo", "Terlaris", "Baru", "Stok Terbatas"];
const LAST = "pesanin.photoDesigner";

async function loadImage(src: string): Promise<ImageBitmap> {
  // Foto dari situs sendiri (data:/blob:/path lokal) bisa langsung; foto Shopee lewat proxy server agar canvas bisa diekspor.
  const direct = src.startsWith("data:") || src.startsWith("blob:") || src.startsWith("/");
  const res = direct
    ? await fetch(src)
    : await fetch(`${API_URL}/marketplace/publish/image-proxy?url=${encodeURIComponent(src)}`, { headers: { Authorization: `Bearer ${getToken()}` } });
  if (!res.ok) throw new Error("Foto tidak bisa dimuat");
  return createImageBitmap(await res.blob());
}

function pill(ctx: CanvasRenderingContext2D, x: number, y: number, text: string, bg: string, fg: string, size = 34) {
  ctx.font = `700 ${size}px system-ui, sans-serif`;
  const w = ctx.measureText(text).width + size * 1.1, h = size * 1.7;
  ctx.fillStyle = bg; ctx.beginPath(); ctx.roundRect(x, y, w, h, h / 2); ctx.fill();
  ctx.fillStyle = fg; ctx.textBaseline = "middle"; ctx.fillText(text, x + size * 0.55, y + h / 2 + 1);
  return w;
}

function ellipsis(ctx: CanvasRenderingContext2D, text: string, maxW: number) {
  if (ctx.measureText(text).width <= maxW) return text;
  let t = text;
  while (t.length > 1 && ctx.measureText(t + "…").width > maxW) t = t.slice(0, -1);
  return t + "…";
}

export function drawDesign(ctx: CanvasRenderingContext2D, img: ImageBitmap, name: string, price: number, o: Opts) {
  const S = SIZE;
  const dark = o.color === "#111827";
  const accent = dark ? "#111827" : o.color;
  ctx.clearRect(0, 0, S, S);
  ctx.fillStyle = o.style === "frame" ? o.color : "#fff";
  ctx.fillRect(0, 0, S, S);

  const pad = o.style === "frame" ? 40 : 0;
  const bottom = o.style === "ribbon" && o.showPrice && price > 0 ? 190 : 0;
  const box = { x: pad, y: pad, w: S - pad * 2, h: S - pad * 2 - bottom };
  ctx.save();
  ctx.beginPath(); ctx.roundRect(box.x, box.y, box.w, box.h, o.style === "frame" ? 28 : 0); ctx.clip();
  ctx.fillStyle = "#fff"; ctx.fillRect(box.x, box.y, box.w, box.h);
  const sc = Math.max(box.w / img.width, box.h / img.height);
  ctx.drawImage(img, box.x + (box.w - img.width * sc) / 2, box.y + (box.h - img.height * sc) / 2, img.width * sc, img.height * sc);
  ctx.restore();
  if (o.style === "none") return;

  let x = box.x + 28;
  if (o.badge) x += pill(ctx, x, box.y + 28, o.badge, dark ? "#facc15" : o.color, dark ? "#111827" : "#fff") + 14;
  if (o.discount > 0) pill(ctx, x, box.y + 28, `-${o.discount}%`, "#facc15", "#111827");

  let cy = box.y + 28;
  for (const c of [o.freeShip && "Gratis Ongkir", o.cod && "COD"].filter(Boolean) as string[]) {
    ctx.font = "700 28px system-ui, sans-serif";
    const w = ctx.measureText(c).width + 30;
    pill(ctx, box.x + box.w - 28 - w, cy, c, "rgba(255,255,255,.95)", accent, 28);
    cy += 62;
  }

  if (o.showPrice && price > 0) {
    const coret = o.discount > 0 ? Math.round(price / (1 - o.discount / 100) / 100) * 100 : 0;
    ctx.textBaseline = "alphabetic";
    if (o.style === "ribbon") {
      ctx.fillStyle = o.color; ctx.fillRect(0, S - bottom, S, bottom);
      ctx.fillStyle = "#fff"; ctx.font = "600 34px system-ui, sans-serif";
      ctx.fillText(ellipsis(ctx, name, S - 80), 40, S - bottom + 62);
      ctx.font = "800 70px system-ui, sans-serif"; ctx.fillText(rupiah(price), 40, S - 42);
      if (coret) {
        const px = 40 + ctx.measureText(rupiah(price)).width + 24;
        ctx.font = "500 36px system-ui, sans-serif"; ctx.globalAlpha = 0.75;
        ctx.fillText(rupiah(coret), px, S - 50); ctx.fillRect(px, S - 63, ctx.measureText(rupiah(coret)).width, 3); ctx.globalAlpha = 1;
      }
    } else {
      ctx.font = "800 60px system-ui, sans-serif"; const pw = ctx.measureText(rupiah(price)).width;
      ctx.font = "500 32px system-ui, sans-serif"; const cw = coret ? ctx.measureText(rupiah(coret)).width : 0;
      const w = Math.max(pw, cw) + 64, h = coret ? 150 : 110, bx = box.x + 28, by = box.y + box.h - 28 - h;
      ctx.fillStyle = "rgba(255,255,255,.96)"; ctx.beginPath(); ctx.roundRect(bx, by, w, h, 24); ctx.fill();
      if (coret) { ctx.fillStyle = "#64748b"; ctx.fillText(rupiah(coret), bx + 32, by + 50); ctx.fillRect(bx + 32, by + 39, cw, 3); }
      ctx.fillStyle = accent; ctx.font = "800 60px system-ui, sans-serif"; ctx.fillText(rupiah(price), bx + 32, by + h - 30);
    }
  }

  if (o.storeName.trim()) {
    ctx.font = "700 28px system-ui, sans-serif"; ctx.textBaseline = "alphabetic";
    const t = o.storeName.trim(), w = ctx.measureText(t).width;
    const sy = bottom ? S - bottom - 24 : box.y + box.h - 30;
    ctx.fillStyle = "rgba(0,0,0,.45)"; ctx.beginPath(); ctx.roundRect(box.x + box.w - w - 60, sy - 38, w + 32, 50, 12); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.fillText(t, box.x + box.w - w - 44, sy - 4);
  }
}

export function PhotoDesigner({ src, name, price, onClose, onSave }: {
  src: string; name: string; price: number; onClose: () => void; onSave: (file: File) => Promise<void> | void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [img, setImg] = useState<ImageBitmap | null>(null);
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);
  const [o, setO] = useState<Opts>(() => {
    const base: Opts = { style: "frame", color: COLORS[0], badge: "Best Seller", discount: 0, showPrice: true, freeShip: false, cod: false, storeName: "" };
    try { return { ...base, ...JSON.parse(localStorage.getItem(LAST) ?? "{}") }; } catch { return base; }
  });
  const set = <K extends keyof Opts>(k: K, v: Opts[K]) => setO((p) => ({ ...p, [k]: v }));

  useEffect(() => { loadImage(src).then(setImg).catch((e) => setErr(String(e.message ?? e))); }, [src]);
  useEffect(() => { if (img && ref.current) drawDesign(ref.current.getContext("2d")!, img, name, price, o); }, [img, name, price, o]);

  const save = () => {
    const c = ref.current; if (!c) return;
    setSaving(true);
    try { localStorage.setItem(LAST, JSON.stringify(o)); } catch { /* opsional */ }
    c.toBlob(async (b) => {
      try { if (b) await onSave(new File([b], "foto-produk.jpg", { type: "image/jpeg" })); }
      catch (e) { setErr(e instanceof Error ? e.message : "Gagal menyimpan foto"); }
      finally { setSaving(false); }
    }, "image/jpeg", 0.92);
  };

  const field = "mt-1 w-full rounded-lg border border-slate-200 px-2 py-1.5 text-sm text-slate-700";
  return (
    <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-900/50 p-4" onClick={onClose}>
      <div className="flex max-h-[92vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-3">
          <p className="font-semibold text-slate-800">Edit Foto Produk</p>
          <button onClick={onClose} className="rounded p-1 text-slate-400 hover:bg-slate-100" aria-label="Tutup"><X size={18} /></button>
        </div>
        <div className="grid min-h-0 flex-1 gap-5 overflow-y-auto p-5 md:grid-cols-[1fr_280px]">
          <div className="relative self-start overflow-hidden rounded-xl border border-slate-200 bg-slate-50">
            <canvas ref={ref} width={SIZE} height={SIZE} className="block aspect-square w-full" />
            {!img && !err && <div className="absolute inset-0 grid place-items-center"><Loader2 className="animate-spin text-slate-400" /></div>}
            {err && <div className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-rose-600">{err}</div>}
          </div>
          <div className="space-y-3 text-xs text-slate-500">
            <div>
              <p className="mb-1">Gaya</p>
              <div className="grid grid-cols-2 gap-1.5">
                {([["none", "Tanpa hiasan"], ["frame", "Bingkai"], ["ribbon", "Pita bawah"], ["minimal", "Minimal"]] as [Style, string][]).map(([k, l]) => (
                  <button key={k} onClick={() => set("style", k)} className={`rounded-lg border px-2 py-1.5 ${o.style === k ? "border-[#ee4d2d] bg-orange-50 text-[#ee4d2d]" : "border-slate-200 text-slate-600"}`}>{l}</button>
                ))}
              </div>
            </div>
            {o.style !== "none" && (<>
              <div>
                <p className="mb-1">Warna</p>
                <div className="flex gap-2">{COLORS.map((c) => <button key={c} onClick={() => set("color", c)} className={`h-7 w-7 rounded-full ring-offset-2 ${o.color === c ? "ring-2 ring-slate-400" : ""}`} style={{ background: c }} aria-label={c} />)}</div>
              </div>
              <label className="block">Label
                <select value={BADGES.includes(o.badge) ? o.badge : ""} onChange={(e) => set("badge", e.target.value)} className={field}>
                  {BADGES.map((b) => <option key={b} value={b}>{b || "Tanpa label"}</option>)}
                </select>
                <input value={o.badge} onChange={(e) => set("badge", e.target.value.slice(0, 20))} placeholder="atau tulis sendiri" className={field} />
              </label>
              <label className="block">Diskon untuk harga coret (%)
                <input type="number" min={0} max={90} value={o.discount || ""} onChange={(e) => set("discount", Math.max(0, Math.min(90, Number(e.target.value) || 0)))} placeholder="0 = tanpa harga coret" className={field} />
              </label>
              <label className="block">Nama toko (opsional)
                <input value={o.storeName} onChange={(e) => set("storeName", e.target.value.slice(0, 30))} className={field} />
              </label>
              <div className="space-y-1.5 text-sm text-slate-700">
                <label className="flex items-center gap-2"><input type="checkbox" checked={o.showPrice} onChange={(e) => set("showPrice", e.target.checked)} /> Tampilkan harga {price > 0 ? `(${rupiah(price)})` : "(isi harga dulu)"}</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={o.freeShip} onChange={(e) => set("freeShip", e.target.checked)} /> Gratis Ongkir</label>
                <label className="flex items-center gap-2"><input type="checkbox" checked={o.cod} onChange={(e) => set("cod", e.target.checked)} /> COD</label>
              </div>
              <p className="text-[11px] leading-snug text-slate-400">Pastikan label seperti Gratis Ongkir, COD, atau diskon memang berlaku di toko Anda.</p>
            </>)}
          </div>
        </div>
        <div className="flex justify-end gap-2 border-t border-slate-200 px-5 py-3">
          <button onClick={onClose} className="rounded-lg border border-slate-200 px-4 py-2 text-sm text-slate-600">Batal</button>
          <button onClick={save} disabled={!img || saving} className="inline-flex items-center gap-1.5 rounded-lg bg-[#ee4d2d] px-4 py-2 text-sm font-semibold text-white disabled:opacity-40">
            {saving && <Loader2 size={15} className="animate-spin" />} Simpan foto
          </button>
        </div>
      </div>
    </div>
  );
}
