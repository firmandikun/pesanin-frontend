"use client";
import { Boxes, Calculator, Download, Link2, Percent, Upload } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { Dialog } from "@/components/organisms/features/kit";
import { api, ApiError, rupiah } from "@/lib/api";
import { normSku, SKU_RE, SkuCombo, type MasterSku } from "@/components/molecules/SkuCombo";

type Group = { key: string; listings: number; shops: string[]; price: number; image: string | null; example: string; cost_price: number | null; mixed: boolean; sold_30d?: number; skus?: string[]; no_sku?: number; master_stock?: number | null };

/** Minimal CSV reader for a sheet saved from Excel/Google Sheets: `;`, `,` or tab separated, quoted cells allowed. */
function parseCsv(text: string): string[][] {
  const clean = text.replace(/^\uFEFF/, "");
  const first = clean.split(/\r?\n/, 1)[0] ?? "";
  const sep = [";", "\t", ","].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows: string[][] = [];
  let row: string[] = [], cell = "", q = false;
  for (let i = 0; i < clean.length; i++) {
    const c = clean[i];
    if (q) { if (c === '"' && clean[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') q = false; else cell += c; }
    else if (c === '"') q = true;
    else if (c === sep) { row.push(cell); cell = ""; }
    else if (c === "\n" || c === "\r") { if (c === "\r" && clean[i + 1] === "\n") i++; row.push(cell); rows.push(row); row = []; cell = ""; }
    else cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.filter((r) => r.some((x) => x.trim()));
}

/** "Rp 12.500", "12500", "12,500.00" → 12500; blank → "". */
function toRupiah(v: string): string {
  const t = v.replace(/rp/i, "").trim();
  if (!t) return "";
  const n = /[.,]\d{1,2}$/.test(t) ? Number(t.replace(/[.,](\d{1,2})$/, "").replace(/[^\d]/g, "")) : Number(t.replace(/[^\d]/g, ""));
  return Number.isFinite(n) ? String(n) : "";
}

/**
 * Bulk HPP entry for Shopee listings, grouped by unique SKU or unique product name (+ variation).
 * One value fills every listing that shares the key, across all connected shops.
 */
export function BulkCostDialog({ onClose, onSaved, onlyEmptyFirst = false }: { onClose: () => void; onSaved: (msg: string) => void; onlyEmptyFirst?: boolean }) {
  const [by, setBy] = useState<"sku" | "name">("sku");
  const [groups, setGroups] = useState<Group[] | null>(null);
  const [noKey, setNoKey] = useState(0);
  const [values, setValues] = useState<Record<string, string>>({});
  const [skuIn, setSkuIn] = useState<Record<string, string>>({});
  const [masters, setMasters] = useState<MasterSku[]>([]);
  const [pct, setPct] = useState("40");
  const [onlyEmpty, setOnlyEmpty] = useState(onlyEmptyFirst);
  const [csvNote, setCsvNote] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  const load = () => {
    setGroups(null);
    api<{ groups: Group[]; without_key: number; masters?: MasterSku[] }>(`/marketplace/listing-costs?by=${by}`).then((d) => {
      setMasters(d.masters ?? []);
      setSkuIn({});
      // Best sellers first: their HPP moves laba bersih the most.
      setGroups([...d.groups].sort((a, b) => (b.sold_30d ?? 0) - (a.sold_30d ?? 0) || a.key.localeCompare(b.key)));
      setNoKey(d.without_key);
      setValues(Object.fromEntries(d.groups.map((g) => [g.key, g.cost_price ? String(g.cost_price) : ""])));
    });
  };
  useEffect(load, [by]); // eslint-disable-line react-hooks/exhaustive-deps
  const masterBySku = useMemo(() => new Map(masters.map((m) => [normSku(m.sku), m])), [masters]);

  const shown = useMemo(() => (groups ?? []).filter((g) => !onlyEmpty || !g.cost_price), [groups, onlyEmpty]);
  const costChanged = (g: Group) => (values[g.key] ?? "") !== (g.cost_price ? String(g.cost_price) : "");
  const newSku = (g: Group) => (by === "name" && !g.skus?.length && g.no_sku ? (skuIn[g.key] ?? "").trim() : "");
  const changed = (groups ?? []).filter((g) => costChanged(g) || newSku(g));
  const badSku = changed.some((g) => newSku(g) && !SKU_RE.test(newSku(g)));

  /** Quick estimate: HPP = x% of the selling price, only for rows still empty. */
  const fillPercent = () => {
    const p = Number(pct) / 100;
    setValues((v) => ({ ...v, ...Object.fromEntries(shown.filter((g) => !v[g.key]).map((g) => [g.key, String(Math.round(g.price * p))])) }));
  };

  /** Spreadsheet round trip: download every group with its current HPP, fill the last column, upload it back. */
  const exportCsv = () => {
    const esc = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
    const head = [by === "sku" ? "SKU" : "Nama produk", "Contoh produk", "Harga jual", "Terjual 30 hari", "HPP per unit"];
    const lines = [head, ...(groups ?? []).map((g) => [g.key, g.example, g.price, g.sold_30d ?? 0, values[g.key] ?? ""])].map((r) => r.map(esc).join(";"));
    const url = URL.createObjectURL(new Blob(["\uFEFF" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" }));
    const a = Object.assign(document.createElement("a"), { href: url, download: `hpp-${by === "sku" ? "per-sku" : "per-nama"}.csv` });
    a.click(); URL.revokeObjectURL(url);
  };
  const importCsv = async (file: File) => {
    setCsvNote(""); setErr("");
    const rows = parseCsv(await file.text());
    const known = new Set((groups ?? []).map((g) => g.key));
    const next: Record<string, string> = {};
    let unknown = 0;
    for (const r of rows.slice(1)) {
      const key = (r[0] ?? "").trim();
      const hpp = toRupiah(r[r.length - 1] ?? "");
      if (!key || !hpp) continue;
      if (known.has(key)) next[key] = hpp; else unknown++;
    }
    const n = Object.keys(next).length;
    if (!n) { setErr(`Tidak ada HPP yang terbaca. Pastikan kolom pertama berisi ${by === "sku" ? "SKU" : "nama produk"} dan kolom terakhir berisi HPP.`); return; }
    setValues((v) => ({ ...v, ...next }));
    setOnlyEmpty(false);
    setCsvNote(`${n} HPP terbaca dari file${unknown ? `, ${unknown} baris dilewati karena ${by === "sku" ? "SKU" : "nama"}-nya tidak ditemukan` : ""}. Periksa lalu klik Simpan HPP.`);
  };

  async function save() {
    setSaving(true); setErr("");
    try {
      const r = await api<{ updated: number; skus?: number; failed?: string[] }>("/marketplace/listing-costs", { method: "POST", json: { by, items: changed.map((g) => ({
        key: g.key,
        ...(costChanged(g) ? { cost_price: values[g.key] ? Number(values[g.key]) : null } : {}),
        ...(newSku(g) ? { sku: newSku(g).toUpperCase() } : {}),
      })) } });
      const msg = [r.updated && `HPP disimpan untuk ${r.updated} listing`, r.skus && `SKU tersimpan ke Shopee untuk ${r.skus} listing`].filter(Boolean).join(" · ") || "Tidak ada perubahan.";
      if (r.failed?.length) {
        setErr(`${msg}. Sebagian SKU ditolak Shopee:\n${r.failed.join("\n")}`);
        load();
      } else onSaved(`${msg}.`);
    } catch (e) { setErr(e instanceof ApiError ? e.message : "Gagal menyimpan HPP"); }
    finally { setSaving(false); }
  }

  // "Nama produk · Variasi": the variation is shown as a tag under the name.
  const split = (key: string) => {
    if (by === "sku") return { name: key, variant: null as string | null };
    const i = key.lastIndexOf(" · ");
    return i > 0 ? { name: key.slice(0, i), variant: key.slice(i + 3) } : { name: key, variant: null };
  };

  return (
    <Dialog title="Input HPP massal" icon={Calculator} onClose={onClose} width="max-w-4xl">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="flex items-center gap-2">
          <span className="text-sm text-slate-600">Kelompokkan</span>
          <div className="inline-flex rounded-lg bg-slate-100 p-0.5">
            {(["sku", "name"] as const).map((k) => (
              <button key={k} onClick={() => setBy(k)} className={`h-8 rounded-md px-3 text-sm font-semibold transition ${by === k ? "bg-white text-navy shadow-sm" : "text-slate-500 hover:text-navy"}`}>
                {k === "sku" ? "SKU unik" : "Nama produk unik"}
              </button>
            ))}
          </div>
        </div>
        <label className="ml-auto flex cursor-pointer items-center gap-1.5 text-sm text-slate-600"><input type="checkbox" className="accent-brand-600" checked={onlyEmpty} onChange={(e) => setOnlyEmpty(e.target.checked)} />Hanya yang HPP-nya kosong</label>
      </div>
      <p className="mt-2 text-xs text-slate-500">
        {by === "sku" ? "Satu nilai HPP berlaku untuk semua listing dengan SKU yang sama, di semua toko." : "Satu nilai HPP berlaku untuk semua listing dengan nama produk dan variasi yang sama, di semua toko."}
        {by === "sku" && noKey > 0 && <> {noKey} listing tanpa SKU tidak muncul di sini; pakai mode Nama produk unik.</>}
      </p>

      <div className="mt-3 grid gap-2 md:grid-cols-2">
        <div className="rounded-xl bg-slate-50 p-3">
          <p className="text-xs font-semibold text-slate-600">Banyak produk? Isi di Excel</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button onClick={exportCsv} disabled={!groups?.length} className="flex h-8 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-semibold text-navy ring-1 ring-slate-200 hover:bg-slate-100 disabled:opacity-50"><Download size={13} />Unduh CSV</button>
            <button onClick={() => fileRef.current?.click()} disabled={!groups?.length} className="flex h-8 items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-semibold text-navy ring-1 ring-slate-200 hover:bg-slate-100 disabled:opacity-50"><Upload size={13} />Unggah CSV terisi</button>
          </div>
          <input ref={fileRef} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) importCsv(f); e.target.value = ""; }} />
          <p className="mt-1.5 text-[11px] text-slate-400">Isi kolom terakhir (HPP per unit), simpan sebagai CSV, lalu unggah.</p>
        </div>
        <div className="rounded-xl bg-slate-50 p-3">
          <p className="flex items-center gap-1.5 text-xs font-semibold text-slate-600"><Percent size={13} />Isi cepat yang masih kosong</p>
          <div className="mt-2 flex flex-wrap items-center gap-2 text-sm">
            <input type="number" min={1} max={100} className="input h-8 w-16 px-2 text-center" value={pct} onChange={(e) => setPct(e.target.value)} />
            <span className="text-slate-600">% dari harga jual</span>
            <button onClick={fillPercent} className="h-8 rounded-lg bg-white px-3 text-xs font-semibold text-navy ring-1 ring-slate-200 hover:bg-slate-100">Terapkan</button>
          </div>
          <p className="mt-1.5 text-[11px] text-slate-400">Contoh: 40% dari Rp10.000 = HPP Rp4.000.</p>
        </div>
      </div>
      {csvNote && <p className="mt-2 rounded-lg bg-emerald-50 p-2 text-sm text-emerald-700">{csvNote}</p>}

      <div className="mt-3 max-h-[50vh] overflow-auto rounded-xl ring-1 ring-slate-200">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="sticky top-0 z-10 bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500 shadow-[0_1px_0_#e2e8f0]">
            <tr>
              <th className="px-3 py-2.5 font-semibold">{by === "sku" ? "SKU" : "Produk"}</th>
              <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Terjual 30 hr</th>
              <th className="px-3 py-2.5 text-right font-semibold">Listing</th>
              <th className="whitespace-nowrap px-3 py-2.5 text-right font-semibold">Harga jual</th>
              <th className="whitespace-nowrap px-3 py-2.5 font-semibold">HPP / unit</th>
              <th className="px-3 py-2.5 text-right font-semibold">Margin</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {shown.map((g) => {
              const v = Number(values[g.key] || 0);
              const margin = v ? Math.round(((g.price - v) / g.price) * 100) : null;
              const { name, variant } = split(g.key);
              return (
                <tr key={g.key} className="align-middle hover:bg-slate-50/60">
                  <td className="px-3 py-2.5">
                    <div className="flex items-center gap-2.5">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      {g.image ? <img src={g.image} alt="" className="h-10 w-10 shrink-0 rounded-lg object-cover ring-1 ring-slate-200" /> : <span className="h-10 w-10 shrink-0 rounded-lg bg-slate-100" />}
                      <div className="min-w-0">
                        <p title={name} className={`line-clamp-2 font-medium leading-snug text-navy ${by === "sku" ? "font-mono" : ""}`}>{name}</p>
                        {variant && <span className="mt-1 inline-block max-w-full truncate rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-600">{variant}</span>}
                        {by === "name" && (g.skus?.length ? (
                          <p className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                            <span className="text-slate-400">SKU</span>
                            {g.skus.map((x) => <span key={x} className="rounded bg-white px-1.5 py-0.5 font-mono font-semibold text-slate-700 ring-1 ring-slate-200">{x}</span>)}
                            {g.master_stock != null && <span className="flex items-center gap-1 text-emerald-700"><Boxes size={11} />Stok Master · {g.master_stock}</span>}
                            {!!g.no_sku && <span className="text-amber-600">{g.no_sku} listing belum ber-SKU</span>}
                          </p>
                        ) : g.no_sku ? (
                          <div className="mt-1.5 w-52">
                            <SkuCombo value={skuIn[g.key] ?? ""} invalid={!!(skuIn[g.key] ?? "").trim() && !SKU_RE.test((skuIn[g.key] ?? "").trim())} masters={masters}
                              onChange={(v) => setSkuIn({ ...skuIn, [g.key]: v })} />
                            {(() => {
                              const typed = (skuIn[g.key] ?? "").trim();
                              const m = typed ? masterBySku.get(normSku(typed)) : null;
                              if (typed && !SKU_RE.test(typed)) return <p className="mt-0.5 text-[11px] text-rose-600">Huruf, angka, . / - _ saja</p>;
                              if (m) return <p className="mt-0.5 flex items-start gap-1 text-[11px] leading-snug text-emerald-700"><Link2 size={11} className="mt-0.5 shrink-0" />Ada di Stok Master (stok {m.stock}). Stok toko ikut master.</p>;
                              return <p className="mt-0.5 text-[11px] text-slate-400">{typed ? "SKU baru, disimpan ke Shopee" : "Belum ada SKU"}</p>;
                            })()}
                          </div>
                        ) : null)}
                        {by === "sku" && <p title={g.example} className="max-w-[300px] truncate text-xs text-slate-400">{g.example}</p>}
                        {g.mixed && <p className="mt-0.5 text-[11px] text-amber-600">HPP saat ini berbeda-beda; nilai baru menyamakan semuanya</p>}
                      </div>
                    </div>
                  </td>
                  <td className={`px-3 py-2.5 text-right tabular-nums ${g.sold_30d ? "font-semibold text-navy" : "text-slate-300"}`}>{g.sold_30d ?? 0}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right text-slate-600 tabular-nums">{g.listings}<span className="block text-[11px] text-slate-400">{g.shops.length} toko</span></td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right text-slate-700 tabular-nums">{rupiah(g.price)}</td>
                  <td className="px-3 py-2.5">
                    <span className="relative block w-32"><span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400">Rp</span>
                      <input type="number" min={0} className="input h-9 w-full pl-8 pr-2 tabular-nums" value={values[g.key] ?? ""} placeholder="0" onChange={(e) => setValues({ ...values, [g.key]: e.target.value })} /></span>
                  </td>
                  <td className={`px-3 py-2.5 text-right text-sm font-semibold tabular-nums ${margin === null ? "text-slate-300" : margin < 15 ? "text-orange-600" : "text-emerald-600"}`}>{margin === null ? "–" : `${margin}%`}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {groups && shown.length === 0 && <p className="py-10 text-center text-sm text-slate-500">Tidak ada data untuk ditampilkan.</p>}
        {!groups && <p className="py-10 text-center text-sm text-slate-400">Memuat…</p>}
      </div>

      {err && <p className="mt-3 whitespace-pre-line rounded-lg bg-rose-50 p-2 text-sm text-rose-600">{err}</p>}
      <div className="mt-4 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
        <span className="text-sm text-slate-500">{changed.length} perubahan</span>
        <span className="flex gap-2">
          <button onClick={onClose} className="h-10 rounded-lg border border-slate-200 px-5 text-sm font-semibold text-slate-600">Batal</button>
          <button onClick={save} disabled={!changed.length || saving || badSku} className="h-10 rounded-lg bg-brand-600 px-5 text-sm font-semibold text-white disabled:opacity-50">{saving ? "Menyimpan…" : "Simpan HPP"}</button>
        </span>
      </div>
    </Dialog>
  );
}
