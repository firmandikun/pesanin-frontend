"use client";
import {
  ArrowDown, ArrowUp, Check, ChevronDown, Copy, ExternalLink, Eye, EyeOff, GripVertical, Info, LayoutTemplate, Loader2, Monitor, Palette, Plus, Save,
  Smartphone, Building2, Trash2, Upload, X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { BuilderTabs } from "@/components/organisms/features/company/BuilderTabs";
import { askConfirm, showAlert } from "@/components/molecules/Dialogs";
import { Panel } from "@/components/organisms/features/kit";
import { Toggle } from "@/components/atoms/ui";
import { api, API_URL, ApiError, getToken } from "@/lib/api";
import { BLOCK_HINT, BLOCK_LABEL, COMPANY_ICONS, CompanyBlock, CompanyBlockType, CompanyItem, CompanySite, CompanyStyle, CompanyTheme, STYLE_INFO } from "@/lib/company";

type Template = { key: string; name: string; description: string; theme: CompanyTheme; image: string | null };
type Data = { site: CompanySite | null; url: string | null; templates: Template[]; fonts: string[]; section_types: CompanyBlockType[] };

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

function ImageInput({ value, onChange, label = "Gambar" }: { value?: string | null; onChange: (v: string | undefined) => void; label?: string }) {
  const [busy, setBusy] = useState(false);
  return (
    <div>
      <p className="mb-1 text-xs font-semibold text-slate-600">{label}</p>
      <div className="flex items-center gap-2">
        {value ? <img src={value} alt="" className="h-12 w-16 rounded-md object-cover" /> : <div className="h-12 w-16 rounded-md bg-slate-100" />}
        <label className="btn-outline btn-sm cursor-pointer"><Upload size={14} />{busy ? "Mengunggah…" : value ? "Ganti" : "Unggah"}
          <input type="file" accept="image/*" hidden onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            setBusy(true);
            try { onChange(await upload(f)); } catch (err) { showAlert((err as Error).message, "Gagal"); } finally { setBusy(false); e.target.value = ""; }
          }} /></label>
        {value && <button type="button" onClick={() => onChange(undefined)} className="text-xs font-semibold text-rose-600">Hapus</button>}
      </div>
    </div>
  );
}

function ColorField({ label, value, onChange, clearable }: { label: string; value?: string; onChange: (v: string | undefined) => void; clearable?: boolean }) {
  return (
    <label className="flex items-center gap-2 rounded-lg border border-slate-200 px-2.5 py-2 text-sm">
      <input type="color" value={value || "#ffffff"} onChange={(e) => onChange(e.target.value)} className="h-7 w-7 cursor-pointer rounded border-0 bg-transparent p-0" />
      <span className="flex-1 truncate">{label}</span>
      {clearable && value && <button type="button" onClick={() => onChange(undefined)} className="text-slate-400 hover:text-rose-600" aria-label="Hapus warna"><X size={13} /></button>}
    </label>
  );
}

function Choice<T extends string>({ label, value, options, onChange }: { label: string; value?: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <div>
      <p className="mb-1 text-xs font-semibold text-slate-600">{label}</p>
      <div className="flex flex-wrap gap-1">{options.map(([v, l]) => <button key={v} type="button" onClick={() => onChange(v)} className={`rounded-md border px-2.5 py-1 text-xs ${value === v ? "border-brand-500 bg-brand-50 font-semibold text-brand-700" : "border-slate-200"}`}>{l}</button>)}</div>
    </div>
  );
}

/** Web Company builder: pick a template (or start blank), then edit the look, blocks and company info with a live preview. */
export default function CompanyBuilder() {
  const [d, setD] = useState<Data | null>(null);
  const [s, setS] = useState<CompanySite | null>(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [tab, setTab] = useState<"blocks" | "look" | "info">("blocks");
  const [device, setDevice] = useState<"mobile" | "desktop">("desktop");
  const [creating, setCreating] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const frame = useRef<HTMLIFrameElement>(null);

  const load = useCallback(() => api<Data>("/company-site").then((r) => { setD(r); setS(r.site); setDirty(false); }), []);
  useEffect(() => { load(); }, [load]);

  const edit = (fn: (x: CompanySite) => CompanySite) => { setS((x) => (x ? fn(x) : x)); setDirty(true); };
  const theme = (k: keyof CompanyTheme, v: string) => edit((x) => ({ ...x, theme: { ...x.theme, [k]: v } }));
  const setting = (k: keyof CompanySite["settings"], v: unknown) => edit((x) => ({ ...x, settings: { ...x.settings, [k]: v } }));
  const patch = (i: number, p: Partial<CompanyBlock>) => edit((x) => ({ ...x, sections: x.sections.map((b, k) => (k === i ? { ...b, ...p } : b)) }));

  const post = useCallback(() => {
    if (!s) return;
    frame.current?.contentWindow?.postMessage({ type: "pesanin-site-draft", site: { name: s.name, theme: s.theme, sections: s.sections, settings: s.settings, published: s.is_published } }, location.origin);
  }, [s]);
  useEffect(() => { post(); }, [post]);
  useEffect(() => {
    const on = (e: MessageEvent) => { if (e.origin === location.origin && e.data?.type === "pesanin-site-ready") post(); };
    window.addEventListener("message", on);
    return () => window.removeEventListener("message", on);
  }, [post]);

  const create = async (template: string) => {
    setCreating(template);
    try { await api("/company-site", { method: "POST", json: { template } }); await load(); } catch (e) { showAlert(firstError(e), "Gagal"); } finally { setCreating(null); }
  };
  const switchTemplate = async (template: string) => {
    if (!s || template === s.template) return;
    const replace = await askConfirm("Ganti juga isi halaman (teks, foto, blok) dengan contoh dari template ini? Pilih Batal untuk hanya mengganti warna & font.", { title: "Ganti template", confirmLabel: "Ganti isi juga" });
    if (dirty && !(await askConfirm("Perubahan yang belum disimpan akan hilang. Lanjutkan?"))) return;
    try { const r = await api<CompanySite>("/company-site/template", { method: "POST", json: { template, replace_sections: replace } }); setS(r); setDirty(false); }
    catch (e) { showAlert(firstError(e), "Gagal"); }
  };
  const save = async (publish?: boolean) => {
    if (!s) return;
    setSaving(true);
    try {
      const r = await api<CompanySite>("/company-site", { method: "PUT", json: { ...s, is_published: publish ?? s.is_published } });
      setS(r); setDirty(false);
      setD((x) => (x ? { ...x, url: x.url?.replace(/\/web\/[^/]+$/, `/web/${r.slug}`) ?? null } : x));
      frame.current?.contentWindow?.location.reload();
    } catch (e) { showAlert(firstError(e), "Gagal menyimpan"); } finally { setSaving(false); }
  };

  if (!d) return <div className="space-y-5"><BuilderTabs active="company" /><p className="py-20 text-center text-slate-400"><Loader2 className="mx-auto animate-spin" /></p></div>;

  if (!s) return (
    <div className="space-y-5">
      <BuilderTabs active="company" />
      <div>
        <h1 className="text-[28px] font-bold text-slate-800">Web Company</h1>
        <p className="mt-1 text-sm text-slate-600">Website profil perusahaan: tentang kami, layanan, portofolio, tim, dan kontak dengan peta. Pilih template lalu sesuaikan, atau susun sendiri dari kosong.</p>
      </div>
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-4">
        {d.templates.map((t) => (
          <button key={t.key} onClick={() => create(t.key)} disabled={!!creating} className="group overflow-hidden rounded-2xl border border-slate-200 bg-white text-left transition hover:-translate-y-0.5 hover:border-brand-400 hover:shadow-lg disabled:opacity-60">
            <div className="relative aspect-[16/10] overflow-hidden" style={{ background: t.image ? `linear-gradient(100deg, rgba(5,12,25,.75), rgba(5,12,25,.2)), center/cover url(${t.image})` : `linear-gradient(135deg, ${t.theme.primary}, ${t.theme.accent})` }}>
              <div className="absolute inset-x-0 top-0 flex items-center gap-1.5 bg-white/95 px-3 py-2">
                <span className="h-3 w-3 rounded" style={{ background: t.theme.primary }} /><span className="h-1.5 w-12 rounded-full bg-slate-300" />
                <span className="ml-auto flex gap-1">{[0, 1, 2].map((i) => <span key={i} className="h-1.5 w-6 rounded-full bg-slate-200" />)}</span>
              </div>
              <div className="absolute bottom-4 left-4 right-4">
                <div className="h-2.5 w-3/4 rounded-full bg-white/90" /><div className="mt-1.5 h-2 w-1/2 rounded-full bg-white/60" />
                <div className="mt-3 h-5 w-20 rounded" style={{ background: t.theme.primary }} />
              </div>
              {creating === t.key && <div className="absolute inset-0 flex items-center justify-center bg-white/60"><Loader2 className="animate-spin text-brand-600" /></div>}
            </div>
            <div className="p-4">
              <p className="flex items-center gap-2 font-bold text-navy">{t.name}<span className="rounded bg-slate-100 px-1.5 py-0.5 text-[10px] font-semibold text-slate-500">{STYLE_INFO[t.theme.style ?? "modern"][0]}</span></p>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-500">{t.description}</p>
            </div>
          </button>
        ))}
      </div>
    </div>
  );

  return (
    <div className="space-y-4">
      <BuilderTabs active="company" />
      <div className="flex flex-wrap items-center gap-3">
        <div className="mr-auto min-w-0">
          <h1 className="text-2xl font-bold text-slate-800">Web Company</h1>
          <p className="flex flex-wrap items-center gap-x-3 text-sm text-slate-500">
            <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold ${s.is_published ? "bg-emerald-50 text-emerald-700" : "bg-slate-100 text-slate-600"}`}>
              <span className={`h-1.5 w-1.5 rounded-full ${s.is_published ? "bg-emerald-500" : "bg-slate-400"}`} />{s.is_published ? "Terbit" : "Draft"}</span>
            {d.url && <span className="truncate">{d.url}</span>}<span>{s.views.toLocaleString("id-ID")} kunjungan</span>
            {dirty && <span className="font-semibold text-amber-600">Ada perubahan belum disimpan</span>}
          </p>
        </div>
        {d.url && s.is_published && <>
          <button onClick={() => { navigator.clipboard.writeText(d.url!); setCopied(true); setTimeout(() => setCopied(false), 1500); }} className="btn-outline btn-sm">{copied ? <Check size={14} /> : <Copy size={14} />}{copied ? "Tersalin" : "Salin link"}</button>
          <a href={`/web/${s.slug}`} target="_blank" rel="noreferrer" className="btn-outline btn-sm"><ExternalLink size={14} />Buka</a>
        </>}
        {s.is_published ? <button onClick={() => save(false)} disabled={saving} className="btn-outline btn-sm"><EyeOff size={14} />Jadikan draft</button>
          : <button onClick={() => save(true)} disabled={saving} className="btn-outline btn-sm"><Eye size={14} />Terbitkan</button>}
        <button onClick={() => save()} disabled={saving || !dirty} className="btn-primary btn-sm">{saving ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />}Simpan</button>
      </div>

      <div className="grid gap-4 xl:grid-cols-[420px_1fr]">
        <Panel className="overflow-hidden">
          <div className="grid grid-cols-3 border-b border-slate-100 text-xs font-semibold">
            {([["blocks", LayoutTemplate, "Blok"], ["look", Palette, "Tampilan"], ["info", Building2, "Info Perusahaan"]] as const).map(([k, Icon, l]) => (
              <button key={k} onClick={() => setTab(k)} className={`flex flex-col items-center gap-1 py-3 ${tab === k ? "border-b-2 border-brand-600 text-brand-700" : "text-slate-500 hover:text-slate-700"}`}><Icon size={17} />{l}</button>
            ))}
          </div>
          <div className="max-h-[calc(100vh-250px)] space-y-4 overflow-y-auto p-4">
            {tab === "blocks" && <BlocksEditor blocks={s.sections} types={d.section_types} onChange={(sections) => edit((x) => ({ ...x, sections }))} onPatch={patch} />}

            {tab === "look" && <>
              <div>
                <p className="mb-2 text-sm font-semibold text-slate-700">Template</p>
                <div className="grid grid-cols-2 gap-2">
                  {d.templates.map((t) => (
                    <button key={t.key} onClick={() => switchTemplate(t.key)} className={`flex items-center gap-2 rounded-lg border p-2 text-left text-xs ${s.template === t.key ? "border-brand-500 bg-brand-50/60 font-semibold" : "border-slate-200 hover:border-slate-300"}`}>
                      <span className="flex shrink-0">{[t.theme.primary, t.theme.accent].map((c) => <span key={c} className="-ml-1 h-5 w-5 rounded-full border-2 border-white first:ml-0" style={{ background: c }} />)}</span>
                      <span className="truncate">{t.name}</span>
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <p className="mb-1 text-sm font-semibold text-slate-700">Gaya desain</p>
                <p className="mb-2 text-xs text-slate-500">Mengubah bentuk header, banner, judul, kartu, tombol, dan footer. Isi website tetap.</p>
                <div className="grid gap-1.5">
                  {(Object.keys(STYLE_INFO) as CompanyStyle[]).map((k) => {
                    const on = (s.theme.style ?? "modern") === k;
                    return (
                      <button key={k} onClick={() => edit((x) => ({ ...x, theme: { ...x.theme, style: k } }))} className={`flex items-center gap-3 rounded-lg border px-3 py-2 text-left ${on ? "border-brand-500 bg-brand-50/60" : "border-slate-200 hover:border-slate-300"}`}>
                        <StyleThumb style={k} theme={s.theme} />
                        <span className="min-w-0"><span className={`block text-sm ${on ? "font-bold text-brand-700" : "font-semibold text-slate-800"}`}>{STYLE_INFO[k][0]}</span><span className="block text-xs text-slate-500">{STYLE_INFO[k][1]}</span></span>
                        {on && <Check size={16} className="ml-auto shrink-0 text-brand-600" />}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <p className="mb-2 text-sm font-semibold text-slate-700">Warna</p>
                <div className="grid grid-cols-2 gap-2">
                  {([["primary", "Utama"], ["accent", "Aksen"], ["background", "Latar"], ["surface", "Latar selang-seling"], ["text", "Teks"]] as const).map(([k, l]) => (
                    <ColorField key={k} label={l} value={s.theme[k]} onChange={(v) => v && theme(k, v)} />
                  ))}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                {([["heading_font", "Font judul"], ["font", "Font teks"]] as const).map(([k, l]) => (
                  <label key={k} className="text-sm"><span className="mb-1 block font-semibold text-slate-700">{l}</span>
                    <select className="input" value={s.theme[k]} onChange={(e) => theme(k, e.target.value)}>{d.fonts.map((f) => <option key={f}>{f}</option>)}</select></label>
                ))}
              </div>
              <Choice label="Sudut" value={s.theme.radius} options={[["none", "Tajam"], ["md", "Sedang"], ["lg", "Bulat"], ["full", "Sangat bulat"]]} onChange={(v) => theme("radius", v)} />
            </>}

            {tab === "info" && <>
              <label className="block text-sm"><span className="mb-1 block font-semibold text-slate-700">Nama perusahaan</span><input className="input" value={s.name} onChange={(e) => edit((x) => ({ ...x, name: e.target.value }))} /></label>
              <label className="block text-sm"><span className="mb-1 block font-semibold text-slate-700">Alamat website</span>
                <span className="flex items-center rounded-xl border border-slate-200 pl-3 text-slate-400"><span className="shrink-0 text-xs">/web/</span>
                  <input className="h-10 w-full rounded-xl px-1 text-sm text-slate-800 outline-none" value={s.slug} onChange={(e) => edit((x) => ({ ...x, slug: e.target.value.toLowerCase().replace(/[^a-z0-9-]/g, "") }))} /></span></label>
              <label className="block text-sm"><span className="mb-1 block font-semibold text-slate-700">Slogan</span><input className="input" maxLength={160} value={s.settings.tagline ?? ""} onChange={(e) => setting("tagline", e.target.value)} /></label>
              <ImageInput label="Logo" value={s.settings.logo} onChange={(v) => setting("logo", v ?? null)} />
              <div className="grid grid-cols-2 gap-3">
                {([["whatsapp", "WhatsApp", "0812…"], ["phone", "Telepon kantor", "021…"], ["email", "Email", "info@…"], ["hours", "Jam operasional", "Senin–Jumat 08.00–17.00"]] as const).map(([k, l, ph]) => (
                  <label key={k} className={`block text-sm ${k === "hours" || k === "email" ? "col-span-2" : ""}`}><span className="mb-1 block font-semibold text-slate-700">{l}</span><input className="input" placeholder={ph} value={s.settings[k] ?? ""} onChange={(e) => setting(k, e.target.value)} /></label>
                ))}
              </div>
              <label className="block text-sm"><span className="mb-1 block font-semibold text-slate-700">Alamat kantor</span><textarea className="textarea" rows={2} value={s.settings.address ?? ""} onChange={(e) => setting("address", e.target.value)} /></label>
              <label className="block text-sm"><span className="mb-1 block font-semibold text-slate-700">Google Maps</span>
                <textarea className="textarea" rows={2} placeholder="Kosongkan untuk memakai alamat kantor, atau tempel kode 'Sematkan peta' dari Google Maps" value={s.settings.maps ?? ""} onChange={(e) => setting("maps", e.target.value)} />
                <span className="mt-1 block text-xs text-slate-500">Di Google Maps: Bagikan → Sematkan peta → Salin HTML, lalu tempel di sini.</span></label>
              <div className="grid grid-cols-2 gap-3">
                {([["instagram", "Instagram"], ["facebook", "Facebook"], ["linkedin", "LinkedIn"], ["tiktok", "TikTok"], ["youtube", "YouTube"]] as const).map(([k, l]) => (
                  <label key={k} className="block text-sm"><span className="mb-1 block font-semibold text-slate-700">{l}</span><input className="input" placeholder="@akun atau link" value={s.settings[k] ?? ""} onChange={(e) => setting(k, e.target.value)} /></label>
                ))}
              </div>
              <Toggle checked={s.settings.floating_whatsapp !== false} onChange={(v) => setting("floating_whatsapp", v)} label="Tombol WhatsApp melayang" />
              <label className="block text-sm"><span className="mb-1 block font-semibold text-slate-700">Deskripsi untuk Google & footer</span><textarea className="textarea" rows={2} maxLength={300} value={s.settings.seo_description ?? ""} onChange={(e) => setting("seo_description", e.target.value)} /></label>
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
            <iframe ref={frame} src={`/web/${s.slug}?preview=1`} title="Pratinjau website" onLoad={post}
              className={`h-[calc(100vh-270px)] min-h-[520px] rounded-lg border border-slate-200 bg-white shadow-sm transition-all ${device === "mobile" ? "w-[390px]" : "w-full"}`} />
          </div>
        </Panel>
      </div>
    </div>
  );
}

/* ── Blocks ──────────────────────────────────────────────────────────────────── */

function starter(type: CompanyBlockType): Partial<CompanyBlock> {
  switch (type) {
    case "hero": return { layout: "split", subtitle: "Nama bidang usaha", title: "Judul utama perusahaan Anda", text: "Satu-dua kalimat tentang apa yang Anda kerjakan dan untuk siapa.", button: "Hubungi Kami" };
    case "about": return { nav: "Tentang", subtitle: "Tentang Kami", title: "Tentang Perusahaan", text: "Ceritakan sejarah, keahlian, dan nilai perusahaan Anda.", items: [{ title: "Poin keunggulan 1" }, { title: "Poin keunggulan 2" }] };
    case "vision": return { title: "Visi & Misi", text: "Tulis visi perusahaan di sini.", items: [{ text: "Misi pertama" }, { text: "Misi kedua" }] };
    case "services": return { nav: "Layanan", subtitle: "Layanan", title: "Layanan Kami", items: [{ icon: "check", title: "Layanan 1", text: "Penjelasan singkat." }, { icon: "star", title: "Layanan 2", text: "Penjelasan singkat." }, { icon: "shield", title: "Layanan 3", text: "Penjelasan singkat." }] };
    case "stats": return { items: [{ title: "10+", text: "Tahun pengalaman" }, { title: "100+", text: "Klien" }, { title: "250", text: "Proyek" }, { title: "24/7", text: "Dukungan" }] };
    case "gallery": return { nav: "Galeri", title: "Galeri", items: [{}, {}, {}] };
    case "clients": return { title: "Klien & Mitra", items: [{ name: "Logo klien" }, { name: "Logo klien" }, { name: "Logo klien" }] };
    case "team": return { nav: "Tim", title: "Tim Kami", items: [{ name: "Nama Lengkap", title: "Jabatan" }, { name: "Nama Lengkap", title: "Jabatan" }, { name: "Nama Lengkap", title: "Jabatan" }] };
    case "process": return { title: "Alur Kerja", items: [{ title: "Langkah 1", text: "Penjelasan." }, { title: "Langkah 2", text: "Penjelasan." }, { title: "Langkah 3", text: "Penjelasan." }] };
    case "testimonials": return { title: "Apa Kata Klien", items: [{ name: "", title: "", text: "", rating: 5 }] };
    case "certificates": return { title: "Sertifikat & Legalitas", items: [{ title: "NIB", text: "Nomor Induk Berusaha" }] };
    case "cta": return { title: "Siap Bekerja Sama?", text: "Hubungi kami hari ini.", button: "Hubungi via WhatsApp" };
    case "faq": return { nav: "FAQ", title: "Pertanyaan Umum", items: [{ q: "", a: "" }] };
    case "contact": return { nav: "Kontak", title: "Hubungi Kami" };
    case "image_text": return { title: "Judul", text: "Isi cerita.", button: "" };
    case "text": return { title: "Judul", text: "Tulis teks di sini.", align: "center" };
    case "video": return { title: "Video Profil", video: "" };
  }
}

type Field = [keyof CompanyItem, string, "text" | "area" | "icon" | "rating" | "image"];
const ITEMS: Partial<Record<CompanyBlockType, { label: string; fields: Field[] }>> = {
  about: { label: "Poin", fields: [["title", "Poin", "text"]] },
  vision: { label: "Misi", fields: [["text", "Misi", "text"]] },
  services: { label: "Layanan", fields: [["icon", "Ikon", "icon"], ["image", "Foto (opsional, menggantikan ikon)", "image"], ["title", "Nama", "text"], ["text", "Keterangan", "area"]] },
  stats: { label: "Angka", fields: [["title", "Angka", "text"], ["text", "Keterangan", "text"]] },
  gallery: { label: "Foto", fields: [["image", "Foto", "image"], ["title", "Judul (opsional)", "text"], ["text", "Keterangan (opsional)", "text"]] },
  clients: { label: "Klien", fields: [["image", "Logo", "image"], ["name", "Nama klien", "text"]] },
  team: { label: "Anggota", fields: [["image", "Foto", "image"], ["name", "Nama", "text"], ["title", "Jabatan", "text"]] },
  process: { label: "Langkah", fields: [["title", "Judul", "text"], ["text", "Keterangan", "area"]] },
  testimonials: { label: "Testimoni", fields: [["name", "Nama", "text"], ["title", "Jabatan / perusahaan", "text"], ["text", "Ulasan", "area"], ["rating", "Bintang", "rating"], ["image", "Foto (opsional)", "image"]] },
  certificates: { label: "Sertifikat", fields: [["image", "Logo/gambar (opsional)", "image"], ["title", "Nama", "text"], ["text", "Keterangan", "text"]] },
  faq: { label: "Pertanyaan", fields: [["q", "Pertanyaan", "text"], ["a", "Jawaban", "area"]] },
};
const CHECK_FIRST: CompanyBlockType[] = ["stats", "team", "clients", "testimonials", "certificates"];

function BlocksEditor({ blocks, types, onChange, onPatch }: { blocks: CompanyBlock[]; types: CompanyBlockType[]; onChange: (b: CompanyBlock[]) => void; onPatch: (i: number, p: Partial<CompanyBlock>) => void }) {
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [drag, setDrag] = useState<number | null>(null);
  const [over, setOver] = useState<number | null>(null);
  const move = (from: number, to: number) => {
    if (from === to || to < 0 || to >= blocks.length) return;
    const n = [...blocks]; const [x] = n.splice(from, 1); n.splice(to, 0, x); onChange(n);
  };
  const add = (type: CompanyBlockType) => { const id = uid(); onChange([...blocks, { id, type, enabled: true, ...starter(type) }]); setOpen(id); setAdding(false); };

  return (
    <div className="space-y-2">
      <p className="text-xs text-slate-500">Seret <GripVertical size={12} className="inline" /> untuk mengurutkan. Blok yang punya <b>Label menu</b> muncul di menu atas website.</p>
      {blocks.map((b, i) => (
        <div key={b.id} draggable onDragStart={() => setDrag(i)} onDragEnd={() => { setDrag(null); setOver(null); }} onDragOver={(e) => { e.preventDefault(); setOver(i); }}
          onDrop={() => { if (drag !== null) move(drag, i); setDrag(null); setOver(null); }}
          className={`rounded-lg border bg-white transition ${open === b.id ? "border-brand-300 shadow-sm" : "border-slate-200"} ${drag === i ? "opacity-40" : ""} ${over === i && drag !== null && drag !== i ? "ring-2 ring-brand-400" : ""}`}>
          <div className="flex items-center gap-0.5 px-1.5 py-2">
            <span className="cursor-grab px-0.5 text-slate-300"><GripVertical size={15} /></span>
            <button onClick={() => setOpen(open === b.id ? null : b.id)} className="flex min-w-0 flex-1 items-center gap-2 px-1 text-left text-sm">
              <span className={`shrink-0 font-semibold ${b.enabled ? "text-slate-800" : "text-slate-400 line-through"}`}>{BLOCK_LABEL[b.type] ?? b.type}</span>
              {b.nav && <span className="shrink-0 rounded bg-slate-100 px-1.5 text-[10px] font-semibold text-slate-500">menu: {b.nav}</span>}
              <span className="truncate text-xs text-slate-400">{b.title}</span>
              <ChevronDown size={14} className={`ml-auto shrink-0 text-slate-400 transition ${open === b.id ? "rotate-180" : ""}`} />
            </button>
            <button onClick={() => move(i, i - 1)} disabled={i === 0} className="rounded p-1 text-slate-400 hover:bg-slate-100 disabled:opacity-30" aria-label="Naik"><ArrowUp size={14} /></button>
            <button onClick={() => move(i, i + 1)} disabled={i === blocks.length - 1} className="rounded p-1 text-slate-400 hover:bg-slate-100 disabled:opacity-30" aria-label="Turun"><ArrowDown size={14} /></button>
            <button onClick={() => onPatch(i, { enabled: !b.enabled })} className="rounded p-1 text-slate-400 hover:bg-slate-100" aria-label={b.enabled ? "Sembunyikan" : "Tampilkan"}>{b.enabled ? <Eye size={14} /> : <EyeOff size={14} />}</button>
            <button onClick={async () => { if (await askConfirm(`Hapus blok "${BLOCK_LABEL[b.type]}"?`, { danger: true, confirmLabel: "Hapus" })) onChange(blocks.filter((_, k) => k !== i)); }} className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600" aria-label="Hapus"><Trash2 size={14} /></button>
          </div>
          {CHECK_FIRST.includes(b.type) && open !== b.id && (
            <p className="mx-3 mb-2 flex items-start gap-1.5 rounded bg-amber-50 px-2 py-1 text-[11px] text-amber-800"><Info size={12} className="mt-0.5 shrink-0" />
              {b.type === "testimonials" ? (b.enabled ? "Pastikan ulasannya asli." : "Disembunyikan: isi dengan ulasan asli klien lalu tampilkan.") : "Ganti isi contoh dengan data asli perusahaan sebelum terbit."}</p>
          )}
          {open === b.id && <div className="space-y-3 border-t border-slate-100 p-3"><BlockFields b={b} onPatch={(p) => onPatch(i, p)} /></div>}
        </div>
      ))}
      {adding ? (
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-2">
          <div className="mb-1 flex items-center justify-between px-1"><p className="text-sm font-semibold text-slate-700">Pilih blok</p><button onClick={() => setAdding(false)} className="rounded p-1 text-slate-400 hover:bg-slate-200" aria-label="Tutup"><X size={14} /></button></div>
          <div className="grid gap-1">
            {types.map((t) => (
              <button key={t} onClick={() => add(t)} className="rounded-md bg-white px-3 py-2 text-left shadow-sm ring-1 ring-slate-200 hover:ring-brand-400">
                <span className="block text-sm font-semibold text-slate-800">{BLOCK_LABEL[t]}</span><span className="block text-xs text-slate-500">{BLOCK_HINT[t]}</span>
              </button>
            ))}
          </div>
        </div>
      ) : <button onClick={() => setAdding(true)} className="btn-outline btn-sm w-full justify-center"><Plus size={14} />Tambah blok</button>}
    </div>
  );
}

function BlockFields({ b, onPatch }: { b: CompanyBlock; onPatch: (p: Partial<CompanyBlock>) => void }) {
  const text = (k: "title" | "subtitle" | "text" | "button" | "link" | "button2" | "link2" | "video" | "nav", label: string, area = false, ph = "") => (
    <label className="block text-sm"><span className="mb-1 block text-xs font-semibold text-slate-600">{label}</span>
      {area ? <textarea className="textarea" rows={3} placeholder={ph} value={b[k] ?? ""} onChange={(e) => onPatch({ [k]: e.target.value })} />
        : <input className="input" placeholder={ph} value={b[k] ?? ""} onChange={(e) => onPatch({ [k]: e.target.value })} />}
    </label>
  );
  const cfg = ITEMS[b.type];
  const items = b.items ?? [];
  const setItem = (i: number, p: Partial<CompanyItem>) => onPatch({ items: items.map((x, k) => (k === i ? { ...x, ...p } : x)) });
  const hasEyebrow = ["hero", "about", "services", "gallery", "image_text", "team", "process", "testimonials", "certificates", "faq", "contact", "video", "vision"].includes(b.type);

  return <>
    {b.type !== "stats" && text("title", b.type === "hero" ? "Judul besar" : "Judul blok")}
    {hasEyebrow && text("subtitle", "Label kecil di atas judul (opsional)")}
    {["hero", "about", "cta", "image_text", "text", "vision", "services"].includes(b.type) && text("text", b.type === "vision" ? "Visi" : b.type === "services" ? "Catatan di bawah (opsional)" : "Isi", true)}
    {b.type === "hero" && <Choice label="Tata letak" value={b.layout ?? "full"} options={[["full", "Foto penuh"], ["split", "Teks + foto"], ["center", "Teks tengah"]]} onChange={(v) => onPatch({ layout: v })} />}
    {["hero", "about", "image_text"].includes(b.type) && <ImageInput label="Foto" value={b.image} onChange={(v) => onPatch({ image: v })} />}
    {b.type === "image_text" && <Toggle checked={!!b.reverse} onChange={(v) => onPatch({ reverse: v })} label="Foto di kanan" />}
    {b.type === "text" && <Choice label="Rata" value={b.align ?? "left"} options={[["left", "Kiri"], ["center", "Tengah"]]} onChange={(v) => onPatch({ align: v })} />}
    {["hero", "cta", "image_text"].includes(b.type) && <div className="grid grid-cols-2 gap-2">
      {text("button", "Tombol utama")}{text("link", "Link tombol (kosong = WhatsApp)", false, "https://…")}
      {b.type === "hero" && <>{text("button2", "Tombol kedua")}{text("link2", "Link tombol kedua", false, "#layanan")}</>}
    </div>}
    {b.type === "video" && text("video", "Link YouTube", false, "https://youtube.com/watch?v=…")}
    {b.type === "contact" && <p className="rounded-lg bg-sky-50 p-2 text-xs text-sky-800">Alamat, telepon, WhatsApp, email, jam buka, dan peta diambil dari tab <b>Info Perusahaan</b>.</p>}

    {cfg && <div className="space-y-2">
      {items.map((it, i) => (
        <div key={i} className="space-y-2 rounded-lg border border-slate-200 bg-slate-50/60 p-2.5">
          <div className="flex items-center justify-between"><p className="text-xs font-bold text-slate-600">{cfg.label} {i + 1}</p>
            <div className="flex gap-1">
              <button type="button" disabled={i === 0} onClick={() => { const n = [...items]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; onPatch({ items: n }); }} className="rounded p-0.5 text-slate-400 disabled:opacity-30" aria-label="Naik"><ArrowUp size={13} /></button>
              <button type="button" onClick={() => onPatch({ items: items.filter((_, k) => k !== i) })} className="rounded p-0.5 text-slate-400 hover:text-rose-600" aria-label="Hapus"><Trash2 size={13} /></button>
            </div>
          </div>
          {cfg.fields.map(([k, label, kind]) => kind === "image" ? <ImageInput key={k} label={label} value={it.image} onChange={(v) => setItem(i, { image: v })} /> : (
            <label key={k} className="block text-sm"><span className="mb-1 block text-xs font-semibold text-slate-600">{label}</span>
              {kind === "area" ? <textarea className="textarea" rows={2} value={(it[k] as string) ?? ""} onChange={(e) => setItem(i, { [k]: e.target.value })} />
                : kind === "icon" ? <select className="input" value={it.icon ?? "check"} onChange={(e) => setItem(i, { icon: e.target.value })}>{COMPANY_ICONS.map((v) => <option key={v} value={v}>{v}</option>)}</select>
                : kind === "rating" ? <select className="input" value={it.rating ?? 5} onChange={(e) => setItem(i, { rating: Number(e.target.value) })}>{[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} bintang</option>)}</select>
                : <input className="input" value={(it[k] as string) ?? ""} onChange={(e) => setItem(i, { [k]: e.target.value })} />}
            </label>
          ))}
        </div>
      ))}
      {items.length < 24 && <button type="button" onClick={() => onPatch({ items: [...items, {}] })} className="btn-outline btn-sm"><Plus size={14} />Tambah {cfg.label.toLowerCase()}</button>}
    </div>}

    <div className="grid grid-cols-2 gap-2 border-t border-slate-100 pt-3">
      {text("nav", "Label menu (opsional)", false, "mis. Layanan")}
      <div className="pt-5"><ColorField label="Warna latar" value={b.background} onChange={(v) => onPatch({ background: v })} clearable /></div>
    </div>
  </>;
}

/** Tiny sketch of a design style: header bar, heading and two cards, in the site's own colors. */
function StyleThumb({ style, theme }: { style: CompanyStyle; theme: CompanyTheme }) {
  const dark = style === "bold";
  const r = style === "elegan" ? 6 : style === "modern" ? 3 : 0;
  return (
    <span className="flex h-11 w-16 shrink-0 flex-col overflow-hidden rounded border border-slate-200 bg-white">
      <span className={`flex h-2.5 items-center px-1 ${style === "elegan" ? "justify-center" : ""}`} style={{ background: dark ? theme.text : style === "klasik" ? theme.primary : "#fff", borderBottom: "1px solid #eee" }}>
        <span className="h-1 w-3 rounded-full" style={{ background: dark ? theme.accent : style === "klasik" ? "#fff" : theme.primary }} />
      </span>
      <span className={`mt-1 h-1.5 ${style === "minimal" || style === "bold" ? "ml-1 w-8" : "mx-auto w-8"}`} style={{ background: theme.text, opacity: dark ? 1 : 0.7, height: dark ? 4 : 3 }} />
      <span className="mt-1 flex gap-1 px-1">
        {[0, 1].map((i) => <span key={i} className="h-3.5 flex-1" style={{ borderRadius: r, background: style === "elegan" ? theme.surface : "#fff", border: style === "minimal" ? "0" : dark ? `1.5px solid ${theme.text}` : "1px solid #e5e7eb", borderTop: style === "klasik" ? `2px solid ${theme.primary}` : style === "minimal" ? "1px solid #d1d5db" : undefined, boxShadow: style === "modern" ? "0 1px 3px rgba(0,0,0,.15)" : dark ? `2px 2px 0 ${theme.text}` : undefined }} />)}
      </span>
    </span>
  );
}
