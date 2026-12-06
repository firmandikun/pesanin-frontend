"use client";
import { Boxes, Calculator, CheckCircle2, Link2, Loader2 } from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { SkuCombo } from "@/components/molecules/SkuCombo";
import { Dialog } from "@/components/organisms/features/kit";
import { api, ApiError, rupiah } from "@/lib/api";

type Master = { id: number; sku: string; name: string | null; stock: number; hpp: number | null };
type Row = {
  type: "listing" | "product" | "unsynced"; id: number | null; name: string; variant: string | null; image: string | null; shop: string | null;
  sku: string | null; price: number; stock: number | null; status: string | null; qty: number; orders: number; master: Master | null;
};
type Data = { days: number; from: string; to: string; orders: number; rows: Row[]; masters: Master[] };
type Result = { saved: number; skus: number; joined: Record<string, { sku: string; stock: number }>; failed: Record<string, string> };

const norm = (s: string) => s.trim().toLowerCase();
const fmtDay = (d: string) => new Date(`${d}T00:00:00`).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
function period(d: Data, custom: boolean) {
  if (!custom) return d.days === 1 ? "hari ini" : `${d.days} hari terakhir`;
  return d.from === d.to ? `tanggal ${fmtDay(d.from)}` : `periode ${fmtDay(d.from)} – ${fmtDay(d.to)}`;
}
const SKU_RE = /^[A-Za-z0-9._/-]+$/;

/**
 * Dashboard "N pesanan berisi produk tanpa HPP": the products behind it, to fill in place. A Shopee listing without a
 * SKU can get one here; when that SKU already exists in Stok Master, the listing joins it and its stock follows the master.
 */
export function MissingCostDialog({ days = 1, params, onClose, onSaved }: {
  days?: number;
  /** A report's own filters instead of "the last N days": from, to (YYYY-MM-DD), channel, shop_id. */
  params?: Record<string, string>;
  onClose: () => void;
  onSaved: () => void;
}) {
  const query = new URLSearchParams(params && params.from ? params : { days: String(days) }).toString();
  const [data, setData] = useState<Data | null>(null);
  const [err, setErr] = useState("");
  const [cost, setCost] = useState<Record<string, string>>({});
  const [sku, setSku] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  const load = () => api<Data>(`/marketplace/listings/missing-cost?${query}`).then(setData)
    .catch((e) => setErr(e instanceof ApiError && e.status === 403 ? "Peranmu tidak punya akses untuk mengisi HPP. Minta pemilik toko atau admin." : "Daftar produk gagal dimuat."));
  useEffect(() => { load(); }, [query]); // eslint-disable-line react-hooks/exhaustive-deps

  const masters = useMemo(() => new Map((data?.masters ?? []).map((m) => [norm(m.sku), m])), [data]);
  const key = (r: Row) => `${r.type}:${r.id}`;
  const masterFor = (r: Row): Master | null => {
    if (r.master) return r.master;
    const typed = sku[key(r)];
    return typed ? masters.get(norm(typed)) ?? null : null;
  };

  const changes = (data?.rows ?? []).filter((r) => r.id && (r.type === "listing" || r.type === "product")).map((r) => {
    const c = Number(cost[key(r)] || 0);
    const s = r.type === "listing" && !r.sku ? (sku[key(r)] ?? "").trim() : "";
    return { r, c, s };
  }).filter((x) => x.c > 0 || x.s);
  const badSku = changes.find((x) => x.s && !SKU_RE.test(x.s));

  async function save() {
    if (!changes.length || badSku) return;
    setSaving(true); setErr("");
    try {
      const res = await api<Result>("/marketplace/listings/missing-cost", { method: "POST", json: {
        items: changes.map(({ r, c, s }) => ({ type: r.type, id: r.id, ...(c ? { cost_price: c } : {}), ...(s ? { sku: s.toUpperCase() } : {}) })),
      } });
      setResult(res);
      setCost({}); setSku({});
      onSaved();
      await load();
    } catch (e) { setErr(e instanceof ApiError ? e.message : "Gagal menyimpan."); }
    finally { setSaving(false); }
  }

  const rows = data?.rows ?? [];
  const failedCount = result ? Object.keys(result.failed).length : 0;

  return (
    <Dialog title="Produk tanpa HPP" icon={Calculator} onClose={onClose} width="max-w-4xl">
      {!data && !err && <p className="flex items-center justify-center gap-2 py-12 text-sm text-slate-400"><Loader2 size={16} className="animate-spin" />Memuat produk…</p>}
      {data && (
        <>
          <p className="text-sm text-slate-600">
            {data.orders > 0
              ? <><b className="text-navy">{data.orders} pesanan</b> {period(data, !!params?.from)} berisi <b className="text-navy">{rows.length} produk</b> yang belum punya HPP. Isi HPP-nya supaya laba bersih akurat.</>
              : "Semua produk yang terjual sudah punya HPP."}
          </p>
          {rows.some((r) => r.type === "listing" && !r.sku) && (
            <p className="mt-1.5 text-xs text-slate-500">Produk tanpa SKU bisa diberi SKU di sini (langsung tersimpan ke Shopee). Kalau SKU itu sudah ada di Stok Master, stok toko ikut stok master.</p>
          )}

          {result && (
            <div className={`mt-3 rounded-xl p-3 text-sm ${failedCount ? "bg-amber-50 text-amber-900" : "bg-emerald-50 text-emerald-800"}`}>
              <p className="flex items-center gap-1.5 font-semibold"><CheckCircle2 size={15} />
                {[result.saved && `HPP ${result.saved} produk tersimpan`, result.skus && `SKU ${result.skus} listing tersimpan ke Shopee`].filter(Boolean).join(" · ") || "Tidak ada yang tersimpan"}
              </p>
              {Object.values(result.joined).length > 0 && <p className="mt-1 text-xs">{Object.values(result.joined).map((j) => `${j.sku} (stok ${j.stock})`).join(", ")} sekarang mengikuti Stok Master.</p>}
              {failedCount > 0 && <ul className="mt-1 list-disc pl-5 text-xs">{Object.entries(result.failed).map(([id, msg]) => <li key={id}>{rows.find((r) => String(r.id) === id)?.name ?? `Listing ${id}`}: {msg}</li>)}</ul>}
            </div>
          )}

          {rows.length > 0 && (
            <div className="mt-3 max-h-[52vh] overflow-auto rounded-xl ring-1 ring-slate-200">
              <table className="w-full min-w-[720px] text-sm">
                <thead className="sticky top-0 z-10 bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500 shadow-[0_1px_0_#e2e8f0]">
                  <tr>
                    <th className="px-3 py-2.5 font-semibold">Produk</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Terjual</th>
                    <th className="px-3 py-2.5 font-semibold">SKU</th>
                    <th className="whitespace-nowrap px-3 py-2.5 font-semibold">HPP / unit</th>
                    <th className="px-3 py-2.5 text-right font-semibold">Margin</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {rows.map((r) => {
                    const k = key(r);
                    const m = masterFor(r);
                    const typedSku = sku[k] ?? "";
                    const skuInvalid = !!typedSku.trim() && !SKU_RE.test(typedSku.trim());
                    const c = Number(cost[k] || 0) || (m?.hpp ?? 0);
                    const margin = c && r.price ? Math.round(((r.price - c) / r.price) * 100) : null;
                    const editable = r.type !== "unsynced" && !!r.id;
                    return (
                      <tr key={k} className="align-middle">
                        <td className="px-3 py-2.5">
                          <div className="flex items-center gap-2.5">
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            {r.image ? <img src={r.image} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover ring-1 ring-slate-200" /> : <span className="h-10 w-10 shrink-0 rounded-lg bg-slate-100" />}
                            <div className="min-w-0">
                              <p title={r.name} className="line-clamp-2 font-medium leading-snug text-navy">{r.name}</p>
                              <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px]">
                                {r.variant && <span className="max-w-[220px] truncate rounded bg-slate-100 px-1.5 py-0.5 font-medium text-slate-600">{r.variant}</span>}
                                {r.shop && <span className="text-slate-400">{r.shop}</span>}
                                {r.price > 0 && <span className="text-slate-400">· {rupiah(r.price)}</span>}
                              </div>
                              {r.type === "unsynced" && <p className="mt-0.5 text-[11px] text-amber-600">Belum ada di daftar produk. Sinkronkan produk Shopee dulu.</p>}
                            </div>
                          </div>
                        </td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums"><b className="text-navy">{r.qty}</b><span className="block text-[11px] text-slate-400">{r.orders} pesanan</span></td>
                        <td className="px-3 py-2.5">
                          {r.type === "listing" && !r.sku ? (
                            <div className="w-44">
                              <SkuCombo value={typedSku} invalid={skuInvalid} masters={data.masters} onChange={(v) => setSku({ ...sku, [k]: v })} />
                              {skuInvalid && <p className="mt-0.5 text-[11px] text-rose-600">Huruf, angka, . / - _ saja</p>}
                              {!skuInvalid && m && <p className="mt-0.5 flex items-start gap-1 text-[11px] leading-snug text-emerald-700"><Link2 size={11} className="mt-0.5 shrink-0" />Ada di Stok Master (stok {m.stock}). Stok toko ikut master.</p>}
                              {!skuInvalid && !m && typedSku.trim() && <p className="mt-0.5 text-[11px] text-slate-400">SKU baru</p>}
                            </div>
                          ) : r.sku ? (
                            <div>
                              <span className="font-mono text-xs text-slate-700">{r.sku}</span>
                              {r.master && <span className="mt-0.5 flex items-center gap-1 text-[11px] text-emerald-700"><Boxes size={11} />Stok Master · {r.master.stock}</span>}
                            </div>
                          ) : <span className="text-xs text-slate-300">{r.type === "product" ? "Produk Pesanin" : "–"}</span>}
                        </td>
                        <td className="px-3 py-2.5">
                          <span className="relative block w-32"><span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400">Rp</span>
                            <input type="number" min={0} disabled={!editable} className="input h-9 w-full pl-8 pr-2 tabular-nums disabled:bg-slate-50"
                              value={cost[k] ?? ""} placeholder={m?.hpp ? String(m.hpp) : "0"} onChange={(e) => setCost({ ...cost, [k]: e.target.value })} /></span>
                          {m?.hpp && !cost[k] && <p className="mt-0.5 text-[11px] text-emerald-700">Ikut HPP master {rupiah(m.hpp)}</p>}
                        </td>
                        <td className={`px-3 py-2.5 text-right text-sm font-semibold tabular-nums ${margin === null ? "text-slate-300" : margin < 15 ? "text-orange-600" : "text-emerald-600"}`}>{margin === null ? "–" : `${margin}%`}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {err && <p className="mt-3 rounded-lg bg-rose-50 p-2 text-sm text-rose-600">{err}</p>}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
        <Link href="/marketplace/products?cost=empty&bulk=1" onClick={onClose} className="text-sm font-semibold text-brand-600 hover:underline">Isi HPP semua produk →</Link>
        <span className="flex items-center gap-2">
          <span className="text-sm text-slate-500">{changes.length} perubahan</span>
          <button onClick={onClose} className="h-10 rounded-lg border border-slate-200 px-5 text-sm font-semibold text-slate-600">Tutup</button>
          <button onClick={save} disabled={!changes.length || saving || !!badSku} className="h-10 rounded-lg bg-brand-600 px-5 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Menyimpan…" : "Simpan"}</button>
        </span>
      </div>
    </Dialog>
  );
}
