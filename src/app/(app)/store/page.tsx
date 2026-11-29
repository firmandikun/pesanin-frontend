"use client";
import {
  ArrowDown, ArrowUp, Check, ChevronDown, Copy, ExternalLink, Eye, EyeOff, GripVertical, Info, LayoutTemplate, Loader2, Monitor, Package, Palette, Plus, Save,
  Search, Smartphone, Store as StoreIcon, Trash2, Upload, X,
} from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { askConfirm, showAlert } from "@/components/molecules/Dialogs";
import { PageHead, Panel } from "@/components/organisms/features/kit";
import { Toggle } from "@/components/atoms/ui";
import { api, API_URL, ApiError, getToken, PAYMENT_LABEL, rupiah } from "@/lib/api";
import { SECTION_HINT, SECTION_LABEL, SectionItem, SectionType, Store, STORE_STYLE_INFO, StoreSection, StoreStyle, StoreTheme } from "@/lib/store";

type Template = { key: string; name: string; description: string; theme: StoreTheme };
type SellerProduct = { id: number; name: string; image: string | null; category: string | null; price: number; sellable: boolean; reason: string | null };
type Data = { store: Store | null; url: string | null; templates: Template[]; fonts: string[]; section_types: SectionType[]; products: SellerProduct[]; has_pickup: boolean; orders: number };

const uid = () => Math.random().toString(36).slice(2, 10);
const firstError = (e: unknown) => e instanceof ApiError ? Object.values(e.errors ?? {}).flat()[0] ?? e.message : "Gagal menyimpan";

async function upload(file: File): Promise<string> {
  const fd = new FormData();
  fd.append("files[]", file);
  const res = await fetch(`${API_URL}/uploads`, { method: "POST", body: fd, headers: { Authorization: `Bearer ${getToken()}`, Accept: "application/json" } });
  const d = await res.json();
  if (!res.ok) throw new Error(d.message || "Gagal mengunggah");
  return d.urls[0];
}

function ImageInput({ value, onChange, label = "Gambar" }: { value?: string | null; onChange: (v: string | null) => void; label?: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <div>
      <p className="mb-1 text-xs font-semibold text-slate-600">{label}</p>
      <div className="flex items-center gap-2">
        {value ? <img src={value} alt="" className="h-12 w-12 rounded-lg object-cover" /> : <div className="h-12 w-12 rounded-lg bg-slate-100" />}
        <label className="btn-outline btn-sm cursor-pointer"><Upload size={14} />{busy ? "Mengunggah…" : "Unggah"}
          <input type="file" accept="image/*" hidden onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            setBusy(true);
            try { onChange(await upload(f)); } catch (err) { showAlert((err as Error).message, "Gagal"); } finally { setBusy(false); e.target.value = ""; }
          }} /></label>
        {value && <button type="button" onClick={() => onChange(null)} className="text-xs font-semibold text-rose-600">Hapus</button>}
      </div>
    </div>
  );
}

const Swatches = ({ t }: { t: StoreTheme }) => (
  <div className="flex">{[t.primary, t.accent, t.background, t.text].map((c, i) => <span key={i} className="-ml-1 h-6 w-6 rounded-full border-2 border-white first:ml-0" style={{ background: c }} />)}</div>
);

/** Toko Online: pick a template, then edit the look, page sections, products and contacts with a live preview. */
export default function StorePage() {
  const [d, setD] = useState<Data | null>(null);
  const [s, setS] = useState<Store | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<"look" | "sections" | "products" | "info">("look");
  const [device, setDevice] = useState<"mobile" | "desktop">("desktop");
  const [creating, setCreating] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);

  const load = useCallback(() => api<Data>("/store").then((r) => { setD(r); setS(r.store); setDirty(false); }), []);
  useEffect(() => { load(); }, [load]);

  const edit = (fn: (x: Store) => Store) => { setS((x) => (x ? fn(x) : x)); setDirty(true); };
  const theme = (k: keyof StoreTheme, v: string | number) => edit((x) => ({ ...x, theme: { ...x.theme, [k]: v } }));
  const setting = (k: keyof Store["settings"], v: unknown) => edit((x) => ({ ...x, settings: { ...x.settings, [k]: v } }));
  const section = (i: number, patch: Partial<StoreSection>) => edit((x) => ({ ...x, sections: x.sections.map((y, k) => (k === i ? { ...y, ...patch } : y)) }));

  // Live preview: send the unsaved store to the preview iframe on every change.
  const post = useCallback(() => {
    if (!s) return;
    frame.current?.contentWindow?.postMessage({ type: "pesanin-store-draft", store: {
      name: s.name, theme: s.theme, sections: s.sections, published: s.is_published, product_ids: s.settings.product_ids ?? null,
      settings: { tagline: s.settings.tagline, logo: s.settings.logo, whatsapp: s.settings.whatsapp, instagram: s.settings.instagram, tiktok: s.settings.tiktok,
        facebook: s.settings.facebook, address: s.settings.address, floating_whatsapp: s.settings.floating_whatsapp },
    } }, location.origin);
  }, [s]);
  useEffect(() => { post(); }, [post]);
  useEffect(() => {
    const on = (e: MessageEvent) => { if (e.origin === location.origin && e.data?.type === "pesanin-store-ready") post(); };
    window.addEventListener("message", on);
    return () => window.removeEventListener("message", on);
  }, [post]);

  const create = async (template: string) => {
    setCreating(template);
    try { await api("/store", { method: "POST", json: { template } }); await load(); } catch (e) { showAlert(firstError(e), "Gagal"); } finally { setCreating(null); }
  };
  const switchTemplate = async (template: string) => {
    if (!s || template === s.template) return;
    const replace = await askConfirm("Ganti juga isi halaman (banner, keunggulan, FAQ) dengan contoh dari template ini? Pilih Batal untuk hanya mengganti tampilan.", { title: "Ganti template", confirmLabel: "Ganti isi juga" });
    if (dirty && !(await askConfirm("Perubahan yang belum disimpan akan hilang. Lanjutkan?"))) return;
    try {
      const r = await api<Store>("/store/template", { method: "POST", json: { template, replace_sections: replace } });
      setS(r); setDirty(false);
    } catch (e) { showAlert(firstError(e), "Gagal"); }
  };
  const save = async (publish?: boolean) => {
    if (!s) return;
    setSaving(true);
    try {
      const r = await api<Store>("/store", { method: "PUT", json: { ...s, is_published: publish ?? s.is_published } });
      setS(r); setDirty(false);
      setD((x) => (x ? { ...x, url: x.url?.replace(/\/toko\/[^/]+$/, `/toko/${r.slug}`) ?? null } : x));
      frame.current?.contentWindow?.location.reload();
    } catch (e) { showAlert(firstError(e), "Gagal menyimpan"); } finally { setSaving(false); }
  };

  if (!d) return <p className="py-20 text-center text-slate-400"><Loader2 className="mx-auto animate-spin" /></p>;

  if (!s) return (
    <div className="space-y-5">
      <PageHead title="Toko Online" tutorial={false} crumbs={[["Promosi"], ["Toko Online"]]} />
      <Panel className="p-6">
        <h2 className="text-lg font-bold text-navy">Pilih template untuk tokomu</h2>
        <p className="mt-1 text-sm text-slate-500">Semua warna, font, banner, dan isi halaman bisa diubah setelahnya. Produk diambil dari menu Produk (produk fisik yang aktif).</p>
        {!d.has_pickup && <p className="mt-3 flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-800"><Info size={16} className="mt-0.5 shrink-0" />Atur <Link href="/settings/addresses" className="font-semibold underline">Alamat Pickup</Link> dulu supaya ongkir bisa dihitung saat pembeli checkout.</p>}
        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {d.templates.map((t) => (
            <button key={t.key} onClick={() => create(t.key)} disabled={!!creating} className="group overflow-hidden rounded-xl border border-slate-200 text-left transition hover:border-brand-500 hover:shadow-md disabled:opacity-60">
              <div className="p-3" style={{ background: t.theme.background }}>
                <div className="overflow-hidden rounded-md shadow-sm" style={{ background: t.theme.surface }}>
                  <div className="flex items-center gap-1.5 px-2 py-1.5"><span className="h-3 w-3 rounded-full" style={{ background: t.theme.primary }} />
                    <span className="h-3 flex-1 rounded-sm border" style={{ borderColor: t.theme.primary }} /></div>
                </div>
                <div className="mt-2 flex h-14 items-center rounded-md px-3" style={{ background: `linear-gradient(120deg, ${t.theme.primary}, ${t.theme.accent})`, borderRadius: { none: 0, md: 6, lg: 10, full: 14 }[t.theme.radius] }}>
                  <div><div className="h-2 w-20 rounded-full bg-white/90" /><div className="mt-1 h-1.5 w-14 rounded-full bg-white/60" /></div>
                </div>
                <div className="mt-2 grid gap-1" style={{ gridTemplateColumns: `repeat(${Math.min(5, t.theme.columns)}, minmax(0, 1fr))` }}>
                  {Array.from({ length: Math.min(5, t.theme.columns) }, (_, i) => (
                    <div key={i} className="overflow-hidden rounded" style={{ background: t.theme.surface }}>
                      <div className="aspect-square" style={{ background: t.theme.text, opacity: 0.08 + (i % 3) * 0.04 }} />
                      <div className="space-y-0.5 p-1"><div className="h-1 w-full rounded-full" style={{ background: t.theme.text, opacity: 0.3 }} /><div className="h-1.5 w-2/3 rounded-full" style={{ background: t.theme.primary }} /></div>
                    </div>
                  ))}
                </div>
              </div>
              <div className="flex items-start gap-3 p-4">
                <div className="mr-auto"><p className="flex items-center gap-2 font-bold text-navy">{t.name}<span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">{STORE_STYLE_INFO[t.theme.style ?? "marketplace"][0]}</span></p><p className="text-xs text-slate-500">{t.description}</p></div>
                {creating === t.key ? <Loader2 size={18} className="animate-spin text-brand-600" /> : <Swatches t={t.theme} />}
              </div>
            </button>
          ))}
        </div>
      </Panel>
    </div>
  );

  const previewUrl = `/toko/${s.slug}?preview=1`;
  const selected = s.settings.product_ids ?? null;
  const sellable = d.products.filter((p) => p.sellable);

  return (
    <div className="space-y-4">
      <PageHead title="Toko Online" tutorial={false} crumbs={[["Promosi"], ["Toko Online"]]}>
        <div className="flex flex-wrap items-center gap-2">
          {d.url && s.is_published && (
            <>
              <button onClick={() => { navigator.clipboard.writeText(d.url!); setCopied(true); setTimeout(() => setCopied(false), 1500); }} className="btn-outline btn-sm">{copied ? <Check size={14} /> : <Copy size={14} />}{copied ? "Tersalin" : "Salin link"}</button>
              <a href={`/toko/${s.slug}`} target="_blank" rel="noreferrer" className="btn-outline btn-sm"><ExternalLink size={14} />Buka toko</a>
            </>
          )}
          {s.is_published
            ? <button onClick={() => save(false)} disabled={saving} className="btn-outline btn-sm"><EyeOff size={14} />Tutup toko</button>
            : <button onClick={() => save(true)} disabled={saving} className="btn-outline btn-sm"><Eye size={14} />Buka untuk umum</button>}
          <button onClick={() => save()} disabled={saving || !dirty} className="btn-primary btn-sm">{saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}Simpan</button>
        </div>
      </PageHead>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-slate-600">
        <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${s.is_published ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
          <span className={`h-1.5 w-1.5 rounded-full ${s.is_published ? "bg-emerald-500" : "bg-slate-400"}`} />{s.is_published ? "Toko buka" : "Belum dibuka"}
        </span>
        {d.url && <span className="truncate">{d.url}</span>}
        <span>{s.views.toLocaleString("id-ID")} kunjungan · {d.orders} pesanan</span>
        {dirty && <span className="font-semibold text-amber-600">Ada perubahan belum disimpan</span>}
      </div>
      {!d.has_pickup && <p className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-800"><Info size={16} className="mt-0.5 shrink-0" />Pembeli belum bisa checkout: atur <Link href="/settings/addresses" className="font-semibold underline">Alamat Pickup</Link> untuk menghitung ongkir.</p>}

      <div className="grid gap-4 xl:grid-cols-[420px_1fr]">
        <Panel className="overflow-hidden">
          <div className="grid grid-cols-4 border-b border-slate-100 text-xs font-semibold">
            {([["look", Palette, "Tampilan"], ["sections", LayoutTemplate, "Halaman"], ["products", Package, "Produk"], ["info", StoreIcon, "Info"]] as const).map(([k, Icon, label]) => (
              <button key={k} onClick={() => setTab(k)} className={`flex flex-col items-center gap-1 py-3 ${tab === k ? "border-b-2 border-brand-600 text-brand-700" : "text-slate-500 hover:text-slate-700"}`}><Icon size={17} />{label}</button>
            ))}
          </div>
          <div className="max-h-[calc(100vh-260px)] space-y-5 overflow-y-auto p-4">
            {tab === "look" && <>
              <div>
                <p className="mb-2 text-sm font-semibold text-slate-700">Template</p>
                <div className="grid grid-cols-2 gap-2">
                  {d.templates.map((t) => (
                    <button key={t.key} onClick={() => switchTemplate(t.key)} className={`flex items-center gap-2 rounded-lg border p-2.5 text-left text-sm ${s.template === t.key ? "border-brand-500 bg-brand-50/60 font-semibold" : "border-slate-200 hover:border-slate-300"}`}>
                      <Swatches t={t.theme} /><span className="truncate">{t.name}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="mb-1 text-sm font-semibold text-slate-700">Gaya desain</p>
                <p className="mb-2 text-xs text-slate-500">Mengubah bentuk header, kartu produk, judul, tombol, dan footer. Isi toko tetap.</p>
                <div className="grid gap-1.5">
                  {(Object.keys(STORE_STYLE_INFO) as StoreStyle[]).map((k) => {
                    const on = (s.theme.style ?? "marketplace") === k;
                    return (
                      <button key={k} onClick={() => edit((x) => ({ ...x, theme: { ...x.theme, style: k } }))} className={`flex items-center gap-3 rounded-lg border px-3 py-2 text-left ${on ? "border-brand-500 bg-brand-50/60" : "border-slate-200 hover:border-slate-300"}`}>
                        <StoreStyleThumb style={k} theme={s.theme} />
                        <span className="min-w-0"><span className={`block text-sm ${on ? "font-bold text-brand-700" : "font-semibold text-slate-800"}`}>{STORE_STYLE_INFO[k][0]}</span><span className="block text-xs text-slate-500">{STORE_STYLE_INFO[k][1]}</span></span>
                        {on && <Check size={16} className="ml-auto shrink-0 text-brand-600" />}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <p className="mb-2 text-sm font-semibold text-slate-700">Warna</p>
                <div className="grid grid-cols-2 gap-2">
                  {([["primary", "Utama (tombol)"], ["accent", "Aksen"], ["background", "Latar"], ["surface", "Kartu"], ["text", "Teks"]] as const).map(([k, label]) => (
                    <label key={k} className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-2 text-sm">
                      <input type="color" value={s.theme[k]} onChange={(e) => theme(k, e.target.value)} className="h-7 w-7 cursor-pointer rounded border-0 bg-transparent p-0" />
                      <span className="truncate">{label}</span>
                    </label>
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-sm"><span className="mb-1 block font-semibold text-slate-700">Font judul</span>
                  <select className="input" value={s.theme.heading_font} onChange={(e) => theme("heading_font", e.target.value)}>{d.fonts.map((f) => <option key={f}>{f}</option>)}</select></label>
                <label className="text-sm"><span className="mb-1 block font-semibold text-slate-700">Font teks</span>
                  <select className="input" value={s.theme.font} onChange={(e) => theme("font", e.target.value)}>{d.fonts.map((f) => <option key={f}>{f}</option>)}</select></label>
              </div>
              {([
                ["radius", "Sudut", [["none", "Tajam"], ["md", "Sedang"], ["lg", "Bulat"], ["full", "Sangat bulat"]]],
                ["card", "Kartu produk", [["border", "Garis"], ["shadow", "Bayangan"], ["flat", "Polos"]]],
                ["columns", "Produk per baris (layar lebar)", [["3", "3"], ["4", "4"], ["5", "5"], ["6", "6"]]],
              ] as const).map(([k, label, opts]) => (
                <div key={k}>
                  <p className="mb-1.5 text-sm font-semibold text-slate-700">{label}</p>
                  <div className="flex flex-wrap gap-1.5">
                    {opts.map(([v, l]) => {
                      const on = String(s.theme[k]) === v;
                      return <button key={v} onClick={() => theme(k, k === "columns" ? Number(v) : v)} className={`rounded-lg border px-3 py-1.5 text-sm ${on ? "border-brand-500 bg-brand-50 font-semibold text-brand-700" : "border-slate-200"}`}>{l}</button>;
                    })}
                  </div>
                </div>
              ))}
            </>}

            {tab === "sections" && <SectionsEditor sections={s.sections} types={d.section_types} categories={[...new Set(d.products.map((p) => p.category).filter(Boolean) as string[])]}
              products={d.products.filter((p) => p.sellable)} onChange={(sections) => edit((x) => ({ ...x, sections }))} onPatch={section} />}

            {tab === "products" && <>
              <Toggle checked={selected === null} onChange={(all) => setting("product_ids", all ? null : sellable.map((p) => p.id))}
                label="Tampilkan semua produk" hint="Produk fisik aktif yang baru ditambahkan otomatis ikut tampil." />
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                {d.products.map((p) => {
                  const on = p.sellable && (selected === null || selected.includes(p.id));
                  return (
                    <label key={p.id} className={`flex items-center gap-3 px-3 py-2.5 text-sm ${p.sellable ? "cursor-pointer" : "opacity-50"}`}>
                      <input type="checkbox" className="h-4 w-4 accent-brand-600" disabled={!p.sellable} checked={on}
                        onChange={() => setting("product_ids", on ? (selected ?? sellable.map((x) => x.id)).filter((id) => id !== p.id) : [...(selected ?? []), p.id])} />
                      {p.image ? <img src={p.image} alt="" className="h-9 w-9 rounded object-cover" /> : <div className="h-9 w-9 rounded bg-slate-100" />}
                      <span className="min-w-0 flex-1"><span className="block truncate font-semibold text-slate-800">{p.name}</span>
                        <span className="text-xs text-slate-500">{[rupiah(p.price), p.category, p.reason].filter(Boolean).join(" · ")}</span></span>
                    </label>
                  );
                })}
                {!d.products.length && <p className="p-4 text-center text-sm text-slate-500">Belum ada produk. <Link href="/products" className="font-semibold text-brand-600 underline">Tambah produk</Link></p>}
              </div>
              <p className="text-xs text-slate-500">Kategori di toko diambil dari kolom Kategori produk. Produk digital dan dropship belum bisa dijual di keranjang.</p>
            </>}

            {tab === "info" && <>
              <label className="block text-sm"><span className="mb-1 block font-semibold text-slate-700">Nama toko</span><input className="input" value={s.name} onChange={(e) => edit((x) => ({ ...x, name: e.target.value }))} /></label>
              <label className="block text-sm"><span className="mb-1 block font-semibold text-slate-700">Alamat toko</span>
                <span className="flex items-center rounded-lg border border-slate-200 pl-3 text-slate-400"><span className="shrink-0 text-xs">/toko/</span>
                  <input className="w-full rounded-lg px-1 py-2 text-slate-800 outline-none" value={s.slug} onChange={(e) => edit((x) => ({ ...x, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") }))} /></span></label>
              <label className="block text-sm"><span className="mb-1 block font-semibold text-slate-700">Slogan</span><input className="input" maxLength={160} value={s.settings.tagline ?? ""} onChange={(e) => setting("tagline", e.target.value)} placeholder="Contoh: Hijab adem untuk aktivitas harian" /></label>
              <ImageInput label="Logo" value={s.settings.logo} onChange={(v) => setting("logo", v)} />
              <div className="grid grid-cols-2 gap-3">
                {([["whatsapp", "WhatsApp", "0812…"], ["instagram", "Instagram", "@tokokamu"], ["tiktok", "TikTok", "@tokokamu"], ["facebook", "Facebook", "tokokamu"]] as const).map(([k, l, ph]) => (
                  <label key={k} className="block text-sm"><span className="mb-1 block font-semibold text-slate-700">{l}</span><input className="input" value={s.settings[k] ?? ""} placeholder={ph} onChange={(e) => setting(k, e.target.value)} /></label>
                ))}
              </div>
              <label className="block text-sm"><span className="mb-1 block font-semibold text-slate-700">Alamat (tampil di bagian Kontak)</span><textarea className="textarea" rows={2} value={s.settings.address ?? ""} onChange={(e) => setting("address", e.target.value)} /></label>
              <Toggle checked={s.settings.floating_whatsapp !== false} onChange={(v) => setting("floating_whatsapp", v)} label="Tombol chat melayang" hint="Membuka Chat Toko; chatnya masuk ke Kotak Masuk Pesanin." />
              <div>
                <p className="mb-1.5 text-sm font-semibold text-slate-700">Metode pembayaran</p>
                {(["cod", "bank_transfer", "epayment"] as const).map((m) => {
                  const list = s.settings.payment_methods ?? [];
                  return (
                    <label key={m} className="flex items-center gap-2 py-1 text-sm">
                      <input type="checkbox" className="h-4 w-4 accent-brand-600" checked={list.includes(m)} onChange={() => setting("payment_methods", list.includes(m) ? list.filter((x) => x !== m) : [...list, m])} />{PAYMENT_LABEL[m]}
                    </label>
                  );
                })}
                <p className="mt-1 text-xs text-slate-500">Rekening transfer dan biaya COD diambil dari <Link href="/settings/account" className="underline">Pengaturan Akun</Link>. Konfirmasi COD otomatis dan CS bergiliran juga berlaku untuk pesanan toko.</p>
              </div>
              <label className="block text-sm"><span className="mb-1 block font-semibold text-slate-700">Deskripsi untuk Google & share link</span><textarea className="textarea" rows={2} maxLength={300} value={s.settings.seo_description ?? ""} onChange={(e) => setting("seo_description", e.target.value)} /></label>
            </>}
          </div>
        </Panel>

        <Panel className="flex flex-col overflow-hidden">
          <div className="flex items-center gap-2 border-b border-slate-100 px-4 py-2.5">
            <p className="mr-auto text-sm font-semibold text-slate-700">Pratinjau langsung</p>
            {([["mobile", Smartphone], ["desktop", Monitor]] as const).map(([k, Icon]) => (
              <button key={k} onClick={() => setDevice(k)} className={`flex h-8 w-8 items-center justify-center rounded-lg ${device === k ? "bg-brand-50 text-brand-700" : "text-slate-400 hover:bg-slate-50"}`} aria-label={k}><Icon size={16} /></button>
            ))}
          </div>
          <div className="flex flex-1 justify-center bg-slate-100 p-3">
            <iframe ref={frame} src={previewUrl} title="Pratinjau toko" onLoad={post}
              className={`h-[calc(100vh-280px)] min-h-[520px] rounded-lg border border-slate-200 bg-white shadow-sm transition-all ${device === "mobile" ? "w-[390px]" : "w-full"}`} />
          </div>
        </Panel>
      </div>
    </div>
  );
}

/* ── Builder: blocks ─────────────────────────────────────────────────────────── */

type Picker = { id: number; name: string; image: string | null; price: number; category: string | null };

/** Starting content for a new block, so it looks finished the moment it's added. */
function starter(type: SectionType): Partial<StoreSection> {
  switch (type) {
    case "announcement": return { text: "Gratis ongkir untuk pembelian pertama" };
    case "slider": return { items: [{ title: "Promo Spesial", subtitle: "Diskon untuk produk pilihan", button: "Belanja Sekarang", bg: "#ee4d2d", bg2: "#ff7337" }, { title: "Bisa Bayar di Tempat", subtitle: "Pesan sekarang, bayar saat paket sampai", button: "Lihat Produk", bg: "#1c7ed6", bg2: "#22b8cf" }] };
    case "hero": return { title: "Judul besar tokomu", subtitle: "Satu kalimat yang membuat pembeli ingin melihat produkmu.", button: "Belanja Sekarang", layout: "split" };
    case "banners": return { items: [{ title: "Best Seller", subtitle: "Paling banyak dicari", bg: "#111111", bg2: "#3a3a3a" }, { title: "Promo Minggu Ini", subtitle: "Harga spesial", bg: "#c2255c", bg2: "#e64980" }] };
    case "categories": return { title: "Kategori", style: "icons" };
    case "flash_sale": return { title: "Flash Sale", limit: 10 };
    case "products": return { title: "Produk Pilihan", source: "all", limit: 12, layout: "grid" };
    case "vouchers": return { title: "Voucher Toko", items: [{ code: "", title: "Diskon 10%", text: "Min. belanja Rp100rb" }] };
    case "usp": return { items: [{ icon: "truck", title: "Gratis Ongkir", text: "S&K berlaku" }, { icon: "shield", title: "Bisa COD", text: "Bayar di tempat" }, { icon: "star", title: "Original", text: "Garansi uang kembali" }] };
    case "image_text": return { title: "Cerita produk kami", text: "Ceritakan bahan, proses, atau keunggulan produkmu.", button: "Lihat Produk" };
    case "text": return { title: "Judul", text: "Tulis teks di sini.", align: "center" };
    case "video": return { title: "Video Produk", video: "" };
    case "testimonials": return { title: "Kata Pembeli", items: [{ name: "", text: "", rating: 5 }] };
    case "about": return { title: "Tentang Kami", text: "Ceritakan tentang tokomu." };
    case "faq": return { title: "Pertanyaan Umum", items: [{ q: "", a: "" }] };
    case "contact": return { title: "Hubungi Kami" };
  }
}

function SectionsEditor({ sections, types, categories, products, onChange, onPatch }: {
  sections: StoreSection[]; types: SectionType[]; categories: string[]; products: Picker[]; onChange: (s: StoreSection[]) => void; onPatch: (i: number, p: Partial<StoreSection>) => void;
}) {
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [drag, setDrag] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const move = (from: number, to: number) => {
    if (from === to || to < 0 || to >= sections.length) return;
    const next = [...sections];
    const [x] = next.splice(from, 1);
    next.splice(to, 0, x);
    onChange(next);
  };
  const add = (type: SectionType) => {
    const id = uid();
    onChange([...sections, { id, type, enabled: true, ...starter(type) }]);
    setOpen(id);
    setAdding(false);
  };

  return (
    <div className="space-y-2">
      <p className="text-xs text-slate-500">Seret <GripVertical size={12} className="inline" /> untuk mengubah urutan. Klik blok untuk mengubah isinya.</p>
      {sections.map((sec, i) => (
        <div key={sec.id} draggable onDragStart={() => setDrag(i)} onDragEnd={() => { setDrag(null); setOver(null); }}
          onDragOver={(e) => { e.preventDefault(); setOver(i); }} onDrop={() => { if (drag !== null) move(drag, i); setDrag(null); setOver(null); }}
          className={`rounded-lg border bg-white transition ${open === sec.id ? "border-brand-300 shadow-sm" : "border-slate-200"} ${drag === i ? "opacity-40" : ""} ${over === i && drag !== null && drag !== i ? "ring-2 ring-brand-400" : ""}`}>
          <div className="flex items-center gap-0.5 px-1.5 py-2">
            <span className="cursor-grab px-0.5 text-slate-300 active:cursor-grabbing"><GripVertical size={15} /></span>
            <button onClick={() => setOpen(open === sec.id ? null : sec.id)} className="flex min-w-0 flex-1 items-center gap-2 px-1 text-left text-sm">
              <span className={`shrink-0 font-semibold ${sec.enabled ? "text-slate-800" : "text-slate-400 line-through"}`}>{SECTION_LABEL[sec.type] ?? sec.type}</span>
              {sec.title && <span className="truncate text-xs text-slate-400">{sec.title}</span>}
              <ChevronDown size={14} className={`ml-auto shrink-0 text-slate-400 transition ${open === sec.id ? "rotate-180" : ""}`} />
            </button>
            <button onClick={() => move(i, i - 1)} disabled={i === 0} className="rounded p-1 text-slate-400 hover:bg-slate-100 disabled:opacity-30" aria-label="Naik"><ArrowUp size={14} /></button>
            <button onClick={() => move(i, i + 1)} disabled={i === sections.length - 1} className="rounded p-1 text-slate-400 hover:bg-slate-100 disabled:opacity-30" aria-label="Turun"><ArrowDown size={14} /></button>
            <button onClick={() => onPatch(i, { enabled: !sec.enabled })} className="rounded p-1 text-slate-400 hover:bg-slate-100" aria-label={sec.enabled ? "Sembunyikan" : "Tampilkan"}>{sec.enabled ? <Eye size={14} /> : <EyeOff size={14} />}</button>
            <button onClick={async () => { if (await askConfirm(`Hapus blok "${SECTION_LABEL[sec.type]}"?`, { danger: true, confirmLabel: "Hapus" })) onChange(sections.filter((_, k) => k !== i)); }} className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label="Hapus"><Trash2 size={14} /></button>
          </div>
          {!sec.enabled && open !== sec.id && (sec.type === "testimonials" || sec.type === "vouchers") && (
            <p className="mx-3 mb-2 rounded bg-amber-50 px-2 py-1 text-[11px] text-amber-800">Disembunyikan: ganti dengan {sec.type === "testimonials" ? "ulasan asli pembeli" : "kode kupon yang benar-benar ada"} lalu tampilkan.</p>
          )}
          {open === sec.id && <div className="space-y-3 border-t border-slate-100 p-3"><SectionFields s={sec} categories={categories} products={products} onPatch={(p) => onPatch(i, p)} /></div>}
        </div>
      ))}
      {adding ? (
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-2">
          <div className="mb-1 flex items-center justify-between px-1"><p className="text-sm font-semibold text-slate-700">Pilih blok</p><button onClick={() => setAdding(false)} className="rounded p-1 text-slate-400 hover:bg-slate-200" aria-label="Tutup"><X size={14} /></button></div>
          <div className="grid gap-1">
            {types.map((t) => (
              <button key={t} onClick={() => add(t)} className="rounded-md bg-white px-3 py-2 text-left shadow-sm ring-1 ring-slate-200 hover:ring-brand-400">
                <span className="block text-sm font-semibold text-slate-800">{SECTION_LABEL[t]}</span>
                <span className="block text-xs text-slate-500">{SECTION_HINT[t]}</span>
              </button>
            ))}
          </div>
        </div>
      ) : <button onClick={() => setAdding(true)} className="btn-outline btn-sm w-full justify-center"><Plus size={14} />Tambah blok</button>}
    </div>
  );
}

const ICON_OPTS = [["truck", "Truk"], ["shield", "Perisai"], ["chat", "Chat"], ["leaf", "Daun"], ["box", "Kotak"], ["star", "Bintang"], ["tag", "Label harga"]];

function ColorField({ label, value, onChange, clearable }: { label: string; value?: string; onChange: (v: string | undefined) => void; clearable?: boolean }) {
  return (
    <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-2 py-1.5 text-xs">
      <input type="color" value={value || "#ffffff"} onChange={(e) => onChange(e.target.value)} className="h-6 w-6 cursor-pointer rounded border-0 bg-transparent p-0" />
      <span className="flex-1 truncate">{label}</span>
      {clearable && value && <button type="button" onClick={() => onChange(undefined)} className="text-slate-400 hover:text-rose-600" aria-label="Hapus warna"><X size={12} /></button>}
    </label>
  );
}

function ProductPicker({ value, products, onChange }: { value: number[]; products: Picker[]; onChange: (ids: number[]) => void }) {
  const [q, setQ] = useState("");
  const chosen = value.map((id) => products.find((p) => p.id === id)).filter(Boolean) as Picker[];
  const found = products.filter((p) => !value.includes(p.id) && p.name.toLowerCase().includes(q.toLowerCase())).slice(0, 8);
  return (
    <div className="space-y-2">
      {chosen.length > 0 && (
        <div className="space-y-1">
          {chosen.map((p, k) => (
            <div key={p.id} className="flex items-center gap-2 rounded-md bg-slate-50 px-2 py-1.5 text-xs">
              {p.image ? <img src={p.image} alt="" className="h-7 w-7 rounded object-cover" /> : <div className="h-7 w-7 rounded bg-slate-200" />}
              <span className="min-w-0 flex-1 truncate font-medium">{p.name}</span>
              <button type="button" disabled={k === 0} onClick={() => { const n = [...value]; [n[k - 1], n[k]] = [n[k], n[k - 1]]; onChange(n); }} className="text-slate-400 disabled:opacity-30" aria-label="Naik"><ArrowUp size={12} /></button>
              <button type="button" onClick={() => onChange(value.filter((id) => id !== p.id))} className="text-slate-400 hover:text-rose-600" aria-label="Hapus"><X size={13} /></button>
            </div>
          ))}
        </div>
      )}
      <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 text-sm"><Search size={14} className="text-slate-400" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari produk untuk ditambahkan" className="h-9 w-full outline-none" /></label>
      <div className="max-h-48 space-y-0.5 overflow-y-auto">
        {found.map((p) => (
          <button key={p.id} type="button" onClick={() => onChange([...value, p.id])} className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-xs hover:bg-slate-50">
            {p.image ? <img src={p.image} alt="" className="h-7 w-7 rounded object-cover" /> : <div className="h-7 w-7 rounded bg-slate-100" />}
            <span className="min-w-0 flex-1 truncate">{p.name}</span><span className="text-slate-500">{rupiah(p.price)}</span><Plus size={13} className="text-brand-600" />
          </button>
        ))}
        {!found.length && <p className="px-2 py-1 text-xs text-slate-400">Tidak ada produk lain.</p>}
      </div>
    </div>
  );
}

type ItemField = [keyof SectionItem, string, "text" | "area" | "icon" | "rating" | "image" | "colors" | "code"];
const ITEM_FIELDS: Partial<Record<SectionType, { label: string; fields: ItemField[] }>> = {
  slider: { label: "Slide", fields: [["image", "Gambar (opsional, 1600×500)", "image"], ["bg", "Warna latar (tanpa gambar)", "colors"], ["title", "Judul", "text"], ["subtitle", "Keterangan", "text"], ["button", "Teks tombol", "text"], ["link", "Link (opsional)", "text"]] },
  banners: { label: "Banner", fields: [["image", "Gambar (opsional)", "image"], ["bg", "Warna latar", "colors"], ["title", "Judul", "text"], ["subtitle", "Keterangan", "text"], ["link", "Link (opsional)", "text"]] },
  usp: { label: "Keunggulan", fields: [["icon", "Ikon", "icon"], ["title", "Judul", "text"], ["text", "Keterangan", "text"]] },
  vouchers: { label: "Voucher", fields: [["code", "Kode kupon", "code"], ["title", "Judul", "text"], ["text", "Syarat singkat", "text"]] },
  testimonials: { label: "Testimoni", fields: [["name", "Nama pembeli", "text"], ["text", "Ulasan", "area"], ["rating", "Bintang", "rating"], ["image", "Foto (opsional)", "image"]] },
  faq: { label: "Pertanyaan", fields: [["q", "Pertanyaan", "text"], ["a", "Jawaban", "area"]] },
};

function Choice<T extends string>({ label, value, options, onChange }: { label: string; value: T | undefined; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div>
      <p className="mb-1 text-xs font-semibold text-slate-600">{label}</p>
      <div className="flex flex-wrap gap-1">
        {options.map(([v, l]) => <button key={v} type="button" onClick={() => onChange(v)} className={`rounded-md border px-2.5 py-1 text-xs ${value === v ? "border-brand-500 bg-brand-50 font-semibold text-brand-700" : "border-slate-200"}`}>{l}</button>)}
      </div>
    </div>
  );
}

function SectionFields({ s, categories, products, onPatch }: { s: StoreSection; categories: string[]; products: Picker[]; onPatch: (p: Partial<StoreSection>) => void }) {
  const text = (k: "title" | "subtitle" | "text" | "button" | "link" | "video", label: string, area = false, placeholder = "") => (
    <label className="block text-sm"><span className="mb-1 block text-xs font-semibold text-slate-600">{label}</span>
      {area ? <textarea className="textarea" rows={3} value={s[k] ?? ""} placeholder={placeholder} onChange={(e) => onPatch({ [k]: e.target.value })} />
        : <input className="input" value={s[k] ?? ""} placeholder={placeholder} onChange={(e) => onPatch({ [k]: e.target.value })} />}
    </label>
  );
  const cfg = ITEM_FIELDS[s.type];
  const items = s.items ?? [];
  const setItem = (i: number, patch: Partial<SectionItem>) => onPatch({ items: items.map((x, k) => (k === i ? { ...x, ...patch } : x)) });
  const titled = !["announcement", "slider", "banners", "usp", "hero"].includes(s.type);

  return <>
    {titled && text("title", "Judul blok")}
    {s.type === "announcement" && <>{text("text", "Teks")}{text("link", "Link (opsional)", false, "https://…")}</>}
    {s.type === "hero" && <>
      {text("title", "Judul")}{text("subtitle", "Keterangan", true)}{text("button", "Teks tombol")}
      <Choice label="Tata letak" value={s.layout as "split" | "full" | "center" | undefined} options={[["split", "Teks + gambar"], ["full", "Gambar penuh"], ["center", "Teks di tengah"]]} onChange={(v) => onPatch({ layout: v })} />
      <ImageInput value={s.image} onChange={(v) => onPatch({ image: v ?? undefined })} label="Gambar (kosong = foto produk pertama)" />
    </>}
    {s.type === "categories" && <Choice label="Tampilan" value={s.style} options={[["icons", "Ikon bulat"], ["tiles", "Kotak bergambar"], ["chips", "Tombol"]]} onChange={(v) => onPatch({ style: v })} />}
    {s.type === "products" && <>
      <label className="block text-sm"><span className="mb-1 block text-xs font-semibold text-slate-600">Isi</span>
        <select className="input" value={s.source === "category" ? `c:${s.category ?? ""}` : s.source ?? "all"} onChange={(e) => {
          const v = e.target.value;
          onPatch(v.startsWith("c:") ? { source: "category", category: v.slice(2) } : { source: v as StoreSection["source"], category: undefined });
        }}>
          <option value="all">Semua produk</option><option value="bestseller">Terlaris</option><option value="newest">Terbaru</option><option value="discount">Sedang diskon</option><option value="picked">Pilih manual</option>
          {categories.map((c) => <option key={c} value={`c:${c}`}>Kategori: {c}</option>)}
        </select></label>
      {s.source === "picked" && <ProductPicker value={s.product_ids ?? []} products={products} onChange={(ids) => onPatch({ product_ids: ids })} />}
      <Choice label="Tampilan" value={s.layout as "grid" | "carousel" | undefined ?? "grid"} options={[["grid", "Grid"], ["carousel", "Geser (carousel)"]]} onChange={(v) => onPatch({ layout: v })} />
      <div className="grid grid-cols-2 items-end gap-2">
        <label className="block text-sm"><span className="mb-1 block text-xs font-semibold text-slate-600">Maksimal produk</span>
          <input className="input" type="number" min={1} max={100} value={s.limit ?? 24} onChange={(e) => onPatch({ limit: Number(e.target.value) || 1 })} /></label>
        {s.layout !== "carousel" && <Toggle checked={!!s.show_sort} onChange={(v) => onPatch({ show_sort: v })} label="Tombol urutkan" />}
      </div>
    </>}
    {s.type === "flash_sale" && <>
      <label className="block text-sm"><span className="mb-1 block text-xs font-semibold text-slate-600">Berakhir pada (kosong = hitung mundur setiap hari sampai 23.59)</span>
        <input type="datetime-local" className="input" value={s.ends_at ? new Date(new Date(s.ends_at).getTime() - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 16) : ""}
          onChange={(e) => onPatch({ ends_at: e.target.value ? new Date(e.target.value).toISOString() : undefined })} /></label>
      <p className="text-xs text-slate-500">Produk: otomatis yang punya harga diskon, atau pilih sendiri di bawah.</p>
      <ProductPicker value={s.product_ids ?? []} products={products} onChange={(ids) => onPatch({ product_ids: ids })} />
    </>}
    {s.type === "vouchers" && <p className="rounded-lg bg-sky-50 p-2 text-xs text-sky-800">Pakai kode yang sudah dibuat di <Link href="/others/coupons" className="font-semibold underline">Promosi → Kupon</Link>, supaya pembeli bisa memakainya saat checkout.</p>}
    {s.type === "image_text" && <>
      {text("text", "Isi", true)}{text("button", "Teks tombol (opsional)")}
      <ImageInput value={s.image} onChange={(v) => onPatch({ image: v ?? undefined })} />
      <Toggle checked={!!s.reverse} onChange={(v) => onPatch({ reverse: v })} label="Gambar di kanan" />
    </>}
    {s.type === "text" && <>{text("text", "Isi", true)}<Choice label="Rata" value={s.align} options={[["left", "Kiri"], ["center", "Tengah"]]} onChange={(v) => onPatch({ align: v })} /></>}
    {s.type === "about" && text("text", "Isi", true)}
    {s.type === "video" && text("video", "Link YouTube", false, "https://youtube.com/watch?v=…")}
    {s.type === "contact" && <p className="text-xs text-slate-500">Isi kontak diambil dari tab Info (WhatsApp, Instagram, TikTok, alamat).</p>}

    {cfg && <div className="space-y-2">
      {items.map((it, i) => (
        <div key={i} className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/60 p-2.5">
          <div className="flex items-center justify-between"><p className="text-xs font-bold text-slate-600">{cfg.label} {i + 1}</p>
            <div className="flex gap-1">
              <button type="button" disabled={i === 0} onClick={() => { const n = [...items]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; onPatch({ items: n }); }} className="rounded p-0.5 text-slate-400 disabled:opacity-30" aria-label="Naik"><ArrowUp size={13} /></button>
              <button type="button" onClick={() => onPatch({ items: items.filter((_, k) => k !== i) })} className="rounded p-0.5 text-slate-400 hover:text-rose-600" aria-label="Hapus"><Trash2 size={13} /></button>
            </div>
          </div>
          {cfg.fields.map(([k, label, kind]) => (
            kind === "image" ? <ImageInput key={k} label={label} value={it.image} onChange={(v) => setItem(i, { image: v ?? undefined })} />
            : kind === "colors" ? <div key={k} className="grid grid-cols-2 gap-1.5"><ColorField label="Warna 1" value={it.bg} onChange={(v) => setItem(i, { bg: v })} /><ColorField label="Warna 2 (gradasi)" value={it.bg2} onChange={(v) => setItem(i, { bg2: v })} clearable /></div>
            : <label key={k} className="block text-sm"><span className="mb-1 block text-xs font-semibold text-slate-600">{label}</span>
              {kind === "area" ? <textarea className="textarea" rows={2} value={(it[k] as string) ?? ""} onChange={(e) => setItem(i, { [k]: e.target.value })} />
                : kind === "icon" ? <select className="input" value={it.icon ?? "star"} onChange={(e) => setItem(i, { icon: e.target.value })}>{ICON_OPTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                : kind === "rating" ? <select className="input" value={it.rating ?? 5} onChange={(e) => setItem(i, { rating: Number(e.target.value) })}>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} bintang</option>)}</select>
                : <input className={`input ${kind === "code" ? "font-mono uppercase" : ""}`} value={(it[k] as string) ?? ""} onChange={(e) => setItem(i, { [k]: kind === "code" ? e.target.value.toUpperCase() : e.target.value })} />}
            </label>
          ))}
        </div>
      ))}
      {items.length < 20 && <button type="button" onClick={() => onPatch({ items: [...items, s.type === "slider" || s.type === "banners" ? { bg: "#334155", bg2: "#64748b", title: "Judul" } : {}] })} className="btn-outline btn-sm"><Plus size={14} />Tambah {cfg.label.toLowerCase()}</button>}
    </div>}

    {s.type !== "announcement" && s.type !== "slider" && (
      <div className="border-t border-slate-100 pt-3"><ColorField label="Warna latar blok (opsional)" value={s.background} onChange={(v) => onPatch({ background: v })} clearable /></div>
    )}
    {s.type === "announcement" && <ColorField label="Warna latar (kosong = warna utama)" value={s.background} onChange={(v) => onPatch({ background: v })} clearable />}
  </>;
}

/** Tiny sketch of a store style: header and a row of product cards, in the store's own colors. */
function StoreStyleThumb({ style, theme }: { style: StoreStyle; theme: StoreTheme }) {
  const dark = style === "bold";
  return (
    <span className="flex h-11 w-16 shrink-0 flex-col overflow-hidden rounded border border-slate-200 bg-white">
      <span className={`flex h-3 items-center gap-0.5 px-1 ${style === "butik" ? "justify-center" : ""}`} style={{ background: dark ? theme.text : "#fff", borderBottom: "1px solid #eee" }}>
        {style === "butik" ? <span className="h-1 w-5 rounded-full" style={{ background: theme.text }} /> : <>
          <span className="h-1.5 w-1.5 rounded-full" style={{ background: dark ? theme.accent : theme.primary }} />
          <span className="h-1.5 flex-1" style={{ borderRadius: style === "modern" ? 9 : 1, border: `1px solid ${dark ? "#fff" : theme.primary}`, background: style === "modern" ? "#f1f5f9" : undefined }} />
        </>}
      </span>
      <span className="mt-1 grid flex-1 grid-cols-3 gap-0.5 px-1 pb-1">
        {[0, 1, 2].map((i) => <span key={i} className="flex flex-col" style={{
          borderRadius: style === "modern" ? 4 : 0, border: dark ? `1.5px solid ${theme.text}` : style === "marketplace" ? "1px solid #e5e7eb" : 0,
          boxShadow: style === "modern" ? "0 1px 3px rgba(0,0,0,.18)" : dark ? `1.5px 1.5px 0 ${theme.text}` : undefined }}>
          <span className="flex-1" style={{ background: "#e2e8f0", borderRadius: style === "modern" ? 3 : 0 }} />
          <span className="m-0.5 h-0.5" style={{ background: style === "butik" ? theme.text : theme.primary }} />
        </span>)}
      </span>
    </span>
  );
}
