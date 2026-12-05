"use client";
import { ExternalLink, Inbox, Loader2, Pencil, Puzzle, Send, Tags, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Dialog, DialogActions, PageHead, Panel, SearchBox } from "@/components/organisms/features/kit";
import { api, ApiError, rupiah } from "@/lib/api";

export type Item = {
  id: number; source_url: string; source_site: string | null; name: string; description: string | null;
  cost_price: number; price: number; stock: number; weight: number; sku: string | null; images: string[] | null;
  meta: { category_path?: string; brand_name?: string; tiers?: { name: string; options: string[]; images?: (string | null)[] }[]; models?: { index: number[]; price: number | null; stock: number; name?: string }[]; video?: string | null; [k: string]: unknown } | null;
  status: "draft" | "published"; published: { shop_id: number; shop_name?: string; item_id?: number }[] | null; updated_at: string;
};
type Page = { items: { data: Item[]; total: number }; counts: { draft: number; published: number } };

const margin = (i: Item) => (i.price && i.cost_price ? Math.round(((i.price - i.cost_price) / i.price) * 100) : null);

export default function CollectBoxPage() {
  const router = useRouter();
  const [tab, setTab] = useState<"draft" | "published">("draft");
  const [search, setSearch] = useState("");
  const [data, setData] = useState<Page | null>(null);
  const [sel, setSel] = useState<number[]>([]);
  const [err, setErr] = useState("");
  const [pricing, setPricing] = useState(false);

  const load = useCallback(() => {
    api<Page>(`/collect-box?status=${tab}&per_page=100${search ? `&search=${encodeURIComponent(search)}` : ""}`)
      .then((d) => { setData(d); setSel((s) => s.filter((id) => d.items.data.some((x) => x.id === id))); })
      .catch((e) => setErr(e instanceof ApiError ? e.message : "Gagal memuat Kotak Koleksi"));
  }, [tab, search]);
  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  const items = data?.items.data ?? [];
  const allOn = items.length > 0 && sel.length === items.length;
  const toggle = (id: number) => setSel((s) => (s.includes(id) ? s.filter((x) => x !== id) : [...s, id]));

  const patch = async (id: number, body: Partial<Item>) => {
    setData((d) => d && { ...d, items: { ...d.items, data: d.items.data.map((x) => (x.id === id ? { ...x, ...body } : x)) } });
    try { await api(`/collect-box/${id}`, { method: "PUT", json: body }); } catch (e) { setErr(e instanceof ApiError ? e.message : "Gagal menyimpan"); load(); }
  };

  const [askDelete, setAskDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const remove = () => { if (sel.length) setAskDelete(true); };
  const doRemove = async () => {
    setDeleting(true);
    try { await api("/collect-box/delete", { method: "POST", json: { ids: sel } }); setSel([]); setAskDelete(false); load(); }
    catch (e) { setErr(e instanceof ApiError ? e.message : "Gagal menghapus"); setAskDelete(false); }
    finally { setDeleting(false); }
  };

  const publish = (ids: number[]) => {
    const chosen = items.filter((i) => ids.includes(i.id));
    const noPrice = chosen.filter((i) => !i.price);
    if (noPrice.length) { setErr(`${noPrice.length} produk belum punya harga jual. Pakai "Atur Harga" dulu.`); return; }
    const [first, ...rest] = ids;
    router.push(`/marketplace/publish?collect=${first}${rest.length ? `&queue=${rest.join(",")}` : ""}`);
  };

  return (
    <div className="space-y-4 pb-24 sm:pb-0">
      <PageHead title="Kotak Koleksi" crumbs={[["Marketplace"], ["Kotak Koleksi"]]}>
        <a href="https://pesaninn.my.id/extension" target="_blank" rel="noreferrer" className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 text-sm font-semibold text-navy"><Puzzle size={16} /> Extension</a>
      </PageHead>

      <Panel className="p-4 text-sm text-slate-600">
        <b className="text-navy">Alurnya:</b> buka halaman produk supplier → klik tombol <b>Koleksi ke Pesanin</b> dari extension → atur harga di sini → <b>Terbitkan ke Shopee</b>.
      </Panel>

      {err && <div className="flex items-start justify-between gap-2 rounded-lg bg-rose-50 px-3 py-2 text-sm text-rose-700"><span>{err}</span><button onClick={() => setErr("")} aria-label="Tutup"><X size={16} /></button></div>}

      <Panel className="overflow-hidden">
        <div className="flex gap-1 border-b border-slate-100 px-3">
          {([["draft", "Belum Terbit"], ["published", "Sudah Terbit"]] as const).map(([k, l]) => (
            <button key={k} onClick={() => { setTab(k); setSel([]); }} className={`-mb-px border-b-2 px-3 py-3 text-sm font-semibold ${tab === k ? "border-brand-600 text-brand-600" : "border-transparent text-slate-500"}`}>
              {l} <span className="text-xs font-normal">({data?.counts[k] ?? 0})</span>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2 p-3">
          <SearchBox value={search} onChange={setSearch} placeholder="Cari nama produk" />
          <div className="flex flex-wrap gap-2 sm:ml-auto">
            <button disabled={!sel.length} onClick={() => setPricing(true)} className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-navy disabled:opacity-40"><Tags size={16} /> Atur Harga</button>
            <button disabled={!sel.length} onClick={remove} className="inline-flex h-10 items-center gap-2 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-rose-600 disabled:opacity-40"><Trash2 size={16} /> Hapus</button>
            <button disabled={!sel.length} onClick={() => publish(sel)} className="hidden h-10 items-center gap-2 rounded-lg bg-[#ee4d2d] px-4 text-sm font-semibold text-white disabled:opacity-40 sm:inline-flex"><Send size={16} /> Terbitkan ke Shopee{sel.length ? ` (${sel.length})` : ""}</button>
          </div>
        </div>

        {!data ? (
          <div className="flex justify-center py-16 text-slate-400"><Loader2 className="animate-spin" /></div>
        ) : !items.length ? (
          <div className="flex flex-col items-center gap-2 py-16 text-center text-sm text-slate-500">
            <Inbox size={36} className="text-slate-300" />
            {tab === "draft" ? <>Belum ada produk dikoleksi.<br />Buka halaman produk supplier, lalu klik <b>Koleksi ke Pesanin</b>.</> : "Belum ada produk yang diterbitkan."}
          </div>
        ) : (
          <>
            {/* Desktop */}
            <table className="hidden w-full table-fixed text-sm sm:table">
              <thead className="bg-slate-50 text-left text-xs text-slate-500">
                <tr>
                  <th className="w-10 px-3 py-2"><input type="checkbox" checked={allOn} onChange={() => setSel(allOn ? [] : items.map((i) => i.id))} /></th>
                  <th className="px-2 py-2">Produk</th>
                  <th className="w-32 px-2 py-2">HPP</th>
                  <th className="w-36 px-2 py-2">Harga Jual</th>
                  <th className="w-24 px-2 py-2">Stok</th>
                  <th className="w-40 px-2 py-2 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {items.map((i) => (
                  <tr key={i.id} className={sel.includes(i.id) ? "bg-brand-50/40" : ""}>
                    <td className="px-3 py-3 align-top"><input type="checkbox" checked={sel.includes(i.id)} onChange={() => toggle(i.id)} /></td>
                    <td className="px-2 py-3"><ProductCell i={i} /></td>
                    <td className="px-2 py-3 align-top"><Money value={i.cost_price} onSave={(v) => patch(i.id, { cost_price: v })} /></td>
                    <td className="px-2 py-3 align-top">
                      <Money value={i.price} onSave={(v) => patch(i.id, { price: v })} warn={!i.price} />
                      {margin(i) !== null && <div className={`mt-1 text-[11px] ${margin(i)! < 10 ? "text-rose-600" : "text-emerald-600"}`}>Margin {margin(i)}%</div>}
                    </td>
                    <td className="px-2 py-3 align-top"><input type="number" min={0} defaultValue={i.stock} onBlur={(e) => +e.target.value !== i.stock && patch(i.id, { stock: +e.target.value })} className="input h-9 w-full" /></td>
                    <td className="px-2 py-3 text-right align-top">
                      <div className="flex justify-end gap-1">
                        <button onClick={() => router.push(`/marketplace/publish?collect=${i.id}&edit=1`)} className="rounded-lg border border-slate-200 p-2 text-slate-600" title="Edit"><Pencil size={15} /></button>
                        <button onClick={() => publish([i.id])} className="rounded-lg bg-[#ee4d2d] px-3 text-xs font-semibold text-white">{i.status === "published" ? "Terbit lagi" : "Terbitkan"}</button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>

            {/* HP */}
            <div className="divide-y divide-slate-100 sm:hidden">
              <label className="flex items-center gap-2 px-3 py-2 text-xs text-slate-500"><input type="checkbox" checked={allOn} onChange={() => setSel(allOn ? [] : items.map((i) => i.id))} /> Pilih semua</label>
              {items.map((i) => (
                <div key={i.id} className="flex gap-2 p-3">
                  <input type="checkbox" className="mt-1" checked={sel.includes(i.id)} onChange={() => toggle(i.id)} />
                  <div className="min-w-0 flex-1 space-y-2">
                    <ProductCell i={i} />
                    <div className="grid grid-cols-2 gap-2 [&>*]:min-w-0">
                      <label className="text-[11px] text-slate-500">HPP<Money value={i.cost_price} onSave={(v) => patch(i.id, { cost_price: v })} /></label>
                      <label className="text-[11px] text-slate-500">Harga Jual<Money value={i.price} onSave={(v) => patch(i.id, { price: v })} warn={!i.price} /></label>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={() => router.push(`/marketplace/publish?collect=${i.id}&edit=1`)} className="h-9 flex-1 rounded-lg border border-slate-200 text-xs font-semibold text-navy">Edit</button>
                      <button onClick={() => publish([i.id])} className="h-9 flex-1 rounded-lg bg-[#ee4d2d] text-xs font-semibold text-white">{i.status === "published" ? "Terbit lagi" : "Terbitkan"}</button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </>
        )}
      </Panel>

      {/* HP: tombol terbit massal menempel di atas tab bar */}
      {sel.length > 0 && (
        <div className="fixed inset-x-0 z-30 border-t border-slate-200 bg-white p-3 sm:hidden" style={{ bottom: "calc(3.5rem + env(safe-area-inset-bottom))" }}>
          <button onClick={() => publish(sel)} className="h-11 w-full rounded-lg bg-[#ee4d2d] text-sm font-semibold text-white">Terbitkan ke Shopee ({sel.length})</button>
        </div>
      )}

      {askDelete && (
        <Dialog title="Hapus dari Kotak Koleksi?" icon={Trash2} onClose={() => !deleting && setAskDelete(false)}>
          <div className="space-y-4 text-sm">
            <p className="text-slate-600"><b className="text-navy">{sel.length} produk</b> akan dihapus dari Kotak Koleksi. Produk yang sudah tayang di Shopee tidak ikut terhapus.</p>
            <ul className="max-h-40 space-y-1 overflow-y-auto rounded-lg bg-slate-50 p-3 text-xs text-slate-600">
              {items.filter((i) => sel.includes(i.id)).map((i) => <li key={i.id} className="truncate">• {i.name}</li>)}
            </ul>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setAskDelete(false)} disabled={deleting} className="h-10 rounded-lg border border-slate-200 px-4 font-semibold text-slate-600">Batal</button>
              <button type="button" onClick={doRemove} disabled={deleting} className="flex h-10 items-center gap-2 rounded-lg bg-rose-600 px-4 font-semibold text-white disabled:opacity-60">{deleting && <Loader2 size={15} className="animate-spin" />}Hapus</button>
            </div>
          </div>
        </Dialog>
      )}
      {pricing && <PriceDialog ids={sel} onClose={() => setPricing(false)} onDone={() => { setPricing(false); load(); }} />}
    </div>
  );
}

function ProductCell({ i }: { i: Item }) {
  const img = i.images?.[0];
  return (
    <div className="flex min-w-0 gap-3">
      <div className="h-14 w-14 shrink-0 overflow-hidden rounded-lg bg-slate-100">{img && <img src={img} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" />}</div>
      <div className="min-w-0">
        <div className="line-clamp-2 font-medium text-navy">{i.name}</div>
        {i.meta?.category_path && <div className="truncate text-[11px] text-slate-500">{i.meta.category_path}{i.meta.brand_name ? ` · ${i.meta.brand_name}` : ""}</div>}
        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px] text-slate-500">
          <a href={i.source_url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 hover:text-brand-600">{i.source_site ?? "sumber"} <ExternalLink size={11} /></a>
          <span>{i.images?.length ?? 0} foto</span>
          {!!i.meta?.tiers?.length && <span>{i.meta.models?.length ?? 0} varian ({i.meta.tiers.map((t) => t.name).join(", ")})</span>}
          {i.published?.map((p) => <span key={p.shop_id} className="rounded bg-emerald-50 px-1.5 text-emerald-700">{p.shop_name ?? "Shopee"}</span>)}
        </div>
      </div>
    </div>
  );
}

function Money({ value, onSave, warn }: { value: number; onSave: (v: number) => void; warn?: boolean }) {
  const [v, setV] = useState(value ? value.toLocaleString("id-ID") : "");
  useEffect(() => setV(value ? value.toLocaleString("id-ID") : ""), [value]);
  const n = (s: string) => parseInt(s.replace(/\D/g, ""), 10) || 0;
  return (
    <div className="relative mt-0.5">
      <span className="absolute left-2 top-1/2 -translate-y-1/2 text-xs text-slate-400">Rp</span>
      <input inputMode="numeric" value={v} placeholder="Isi" onChange={(e) => setV(n(e.target.value) ? n(e.target.value).toLocaleString("id-ID") : "")}
        onBlur={() => n(v) !== value && onSave(n(v))} className={`input h-9 w-full pl-7 ${warn ? "border-amber-400" : ""}`} />
    </div>
  );
}

function PriceDialog({ ids, onClose, onDone }: { ids: number[]; onClose: () => void; onDone: () => void }) {
  const [mode, setMode] = useState<"percent" | "add" | "set">("percent");
  const [value, setValue] = useState("30");
  const [round, setRound] = useState(100);
  const [stock, setStock] = useState("");
  const [weight, setWeight] = useState("");
  const [saving, setSaving] = useState(false);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setSaving(true);
    try {
      await api("/collect-box/bulk", { method: "POST", json: { ids, price_mode: value ? mode : null, price_value: value ? +value : null, round, ...(stock ? { stock: +stock } : {}), ...(weight ? { weight: +weight } : {}) } });
      onDone();
    } finally { setSaving(false); }
  };
  return (
    <Dialog title={`Atur Harga Massal (${ids.length} produk)`} icon={Tags} onClose={onClose}>
      <form onSubmit={submit} className="space-y-4 text-sm">
        <div>
          <div className="mb-1 font-medium text-navy">Harga jual dihitung dari HPP</div>
          <div className="grid grid-cols-3 gap-2">
            {([["percent", "HPP + %"], ["add", "HPP + Rp"], ["set", "Harga tetap"]] as const).map(([k, l]) => (
              <button type="button" key={k} onClick={() => setMode(k)} className={`h-9 rounded-lg border text-xs font-semibold ${mode === k ? "border-brand-600 bg-brand-50 text-brand-600" : "border-slate-200 text-slate-600"}`}>{l}</button>
            ))}
          </div>
          <div className="relative mt-2">
            <input type="number" min={0} className="input h-10 w-full pr-10" value={value} onChange={(e) => setValue(e.target.value)} />
            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400">{mode === "percent" ? "%" : "Rp"}</span>
          </div>
          <p className="mt-1 text-xs text-slate-500">Contoh: HPP Rp26.270 {mode === "percent" ? `+ ${value || 0}% ≈ ${rupiah(Math.ceil((26270 * (1 + (+value || 0) / 100)) / round) * round)}` : mode === "add" ? `+ ${rupiah(+value || 0)} = ${rupiah(Math.ceil((26270 + (+value || 0)) / round) * round)}` : `→ ${rupiah(+value || 0)}`}</p>
        </div>
        <label className="block"><span className="mb-1 block font-medium text-navy">Pembulatan ke atas</span>
          <select className="input h-10 w-full" value={round} onChange={(e) => setRound(+e.target.value)}>
            <option value={1}>Tanpa pembulatan</option><option value={100}>Rp100</option><option value={500}>Rp500</option><option value={1000}>Rp1.000</option>
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label><span className="mb-1 block font-medium text-navy">Stok (opsional)</span><input type="number" min={0} className="input h-10 w-full" value={stock} onChange={(e) => setStock(e.target.value)} /></label>
          <label><span className="mb-1 block font-medium text-navy">Berat gram (opsional)</span><input type="number" min={1} className="input h-10 w-full" value={weight} onChange={(e) => setWeight(e.target.value)} /></label>
        </div>
        <DialogActions onCancel={onClose} saving={saving} label="Terapkan" />
      </form>
    </Dialog>
  );
}

