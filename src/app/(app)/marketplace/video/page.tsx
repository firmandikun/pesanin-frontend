"use client";
/* eslint-disable @next/next/no-img-element */
import { CalendarClock, CheckCircle2, Clapperboard, Download, Link2, Loader2, RefreshCcw, Send, Store, Trash2, Unplug, Video } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { Dialog, DialogActions, PageHead, Panel, SearchBox } from "@/components/organisms/features/kit";
import { api, ApiError, Paginated, rupiah } from "@/lib/api";

/* Video Shopee: video vertikal dari foto produk sendiri (template, dirender di server), lalu posting ke Shopee Video. */

type Account = { id: number; shop_id: number | null; shop_name: string; status: string; error: string | null };
type Template = { id: string; name: string; desc: string };
type Status = { configured: boolean; environment: "live" | "sandbox"; accounts: Account[]; templates: Template[] };
type Listing = { id: number; item_id: number; name: string; price: number; image: string | null; shop?: { shop_name: string } };
type VideoRow = {
  id: number; title: string; template: string; status: string; error: string | null; shop: { id: number; shop_name: string } | null;
  item_id: number | null; linked_item_ids: number[]; duration: number | null; file_url: string | null; download_url: string | null; thumbnail: string | null;
  caption: string | null; scheduled_at: string | null; posted_at: string | null; account_id: number | null; created_at: string;
};

const STATUS: Record<string, [string, string]> = {
  queued: ["Antre", "bg-slate-100 text-slate-600"], rendering: ["Dibuat…", "bg-sky-50 text-sky-700"], ready: ["Siap", "bg-emerald-50 text-emerald-700"],
  uploading: ["Dikirim ke Shopee…", "bg-sky-50 text-sky-700"], scheduled: ["Terjadwal", "bg-violet-50 text-violet-700"],
  posted: ["Tayang", "bg-brand-50 text-brand-700"], failed: ["Gagal", "bg-red-50 text-red-700"],
};
const BUSY = ["queued", "rendering", "uploading"];
const msg = (e: unknown, fb: string) => (e instanceof ApiError ? e.message : fb);
const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" }) : "");

export default function ShopeeVideoPage() {
  return <Suspense><VideoPage /></Suspense>;
}

function VideoPage() {
  const sp = useSearchParams();
  const [tab, setTab] = useState<"make" | "list">("make");
  const [st, setSt] = useState<Status | null>(null);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const loadStatus = useCallback(() => api<Status>("/shopee-video/status").then(setSt).catch((e) => setNote({ ok: false, text: msg(e, "Gagal memuat status Shopee Video") })), []);
  useEffect(() => { loadStatus(); }, [loadStatus]);
  useEffect(() => {
    const c = sp.get("connected"), e = sp.get("error");
    if (c) setNote({ ok: true, text: `${c} akun Shopee Video terhubung.` });
    if (e) setNote({ ok: false, text: e });
  }, [sp]);

  const connect = async () => {
    try { const r = await api<{ url: string }>("/shopee-video/authorize", { method: "POST" }); window.location.href = r.url; }
    catch (e) { setNote({ ok: false, text: msg(e, "Gagal membuka halaman otorisasi Shopee") }); }
  };
  const disconnect = async (a: Account) => {
    if (!confirm(`Putuskan Shopee Video untuk ${a.shop_name}? Video yang sudah tayang tetap di Shopee.`)) return;
    await api(`/shopee-video/accounts/${a.id}`, { method: "DELETE" }).catch(() => {});
    loadStatus();
  };

  return (
    <div className="space-y-4">
      <PageHead title="Video Shopee" crumbs={[["Marketplace"], ["Video Shopee"]]} />

      {note && <div className={`rounded-lg px-4 py-3 text-sm ${note.ok ? "bg-emerald-50 text-emerald-800" : "bg-red-50 text-red-700"}`}>{note.text}</div>}

      <Panel className="flex flex-wrap items-center gap-3 p-4">
        <div className="flex size-10 items-center justify-center rounded-lg bg-brand-50 text-brand-600"><Video size={20} /></div>
        <div className="min-w-0 flex-1">
          <p className="font-semibold text-navy">Koneksi Shopee Video {st?.environment === "sandbox" && <span className="ml-1 rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-semibold text-amber-700">Sandbox</span>}</p>
          {!st ? <p className="text-sm text-slate-500">Memuat…</p>
            : !st.configured ? <p className="text-sm text-slate-500">Belum dikonfigurasi di server (SHOPEE_VIDEO_PARTNER_ID dan SHOPEE_VIDEO_PARTNER_KEY).</p>
            : st.accounts.length === 0 ? <p className="text-sm text-slate-500">Hubungkan toko agar video bisa diposting langsung. Tanpa koneksi, video tetap bisa dibuat dan diunduh.</p>
            : <div className="mt-1 flex flex-wrap gap-2">{st.accounts.map((a) => (
                <span key={a.id} className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs ${a.status === "active" ? "bg-emerald-50 text-emerald-700" : "bg-red-50 text-red-700"}`} title={a.error ?? undefined}>
                  <Store size={12} />{a.shop_name}{a.status !== "active" && " · perlu dihubungkan ulang"}
                  <button onClick={() => disconnect(a)} aria-label={`Putuskan ${a.shop_name}`} className="ml-0.5 opacity-60 hover:opacity-100"><Unplug size={12} /></button>
                </span>))}</div>}
          <p className="mt-1 text-xs text-slate-400">Pastikan toko sudah menyetujui Syarat & Ketentuan Shopee Video di Seller Centre.</p>
        </div>
        {st?.configured && <button onClick={connect} className="flex h-10 items-center gap-2 rounded-lg border border-brand-600 px-4 text-sm font-semibold text-brand-600 hover:bg-brand-50"><Link2 size={15} />{st.accounts.length ? "Tambah toko" : "Hubungkan Shopee Video"}</button>}
      </Panel>

      <div className="flex gap-1 border-b border-slate-200">
        {([["make", "Buat Video"], ["list", "Daftar Video"]] as const).map(([k, l]) => (
          <button key={k} onClick={() => setTab(k)} className={`-mb-px border-b-2 px-4 py-2.5 text-sm font-semibold ${tab === k ? "border-brand-600 text-brand-600" : "border-transparent text-slate-500 hover:text-navy"}`}>{l}</button>
        ))}
      </div>

      {tab === "make" ? <MakeVideos templates={st?.templates ?? []} onMade={() => setTab("list")} /> : <VideoList accounts={st?.accounts.filter((a) => a.status === "active") ?? []} />}
    </div>
  );
}

function MakeVideos({ templates, onMade }: { templates: Template[]; onMade: () => void }) {
  const [q, setQ] = useState("");
  const [rows, setRows] = useState<Listing[]>([]);
  const [loading, setLoading] = useState(true);
  const [sel, setSel] = useState<Record<number, Listing>>({});
  const [template, setTemplate] = useState("showcase");
  const [texts, setTexts] = useState<Record<number, { original_price?: string; bullets?: string }>>({});
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  useEffect(() => {
    setLoading(true);
    const t = setTimeout(() => {
      api<{ listings: Paginated<Listing> }>(`/marketplace/listings?per_page=60${q ? `&search=${encodeURIComponent(q)}` : ""}`)
        .then((d) => setRows(d.listings.data.filter((l, i, a) => a.findIndex((x) => x.item_id === l.item_id) === i)))
        .catch((e) => setErr(msg(e, "Gagal memuat produk"))).finally(() => setLoading(false));
    }, 250);
    return () => clearTimeout(t);
  }, [q]);

  const chosen = Object.values(sel);
  const toggle = (l: Listing) => setSel((s) => { const n = { ...s }; if (n[l.id]) delete n[l.id]; else if (Object.keys(n).length < 20) n[l.id] = l; return n; });

  const make = async () => {
    setSaving(true); setErr("");
    try {
      const t: Record<number, { original_price?: number; bullets?: string[] }> = {};
      for (const l of chosen) {
        const x = texts[l.id] ?? {};
        t[l.id] = { original_price: x.original_price ? Number(x.original_price.replace(/\D/g, "")) : undefined, bullets: (x.bullets ?? "").split("\n").map((s) => s.trim()).filter(Boolean) };
      }
      await api("/shopee-video/videos", { method: "POST", json: { listing_ids: chosen.map((l) => l.id), template, texts: t } });
      setSel({}); setTexts({}); onMade();
    } catch (e) { setErr(msg(e, "Gagal membuat video")); } finally { setSaving(false); }
  };

  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
      <Panel className="p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <p className="font-semibold text-navy">1. Pilih produk <span className="font-normal text-slate-500">({chosen.length}/20)</span></p>
          <SearchBox value={q} onChange={setQ} placeholder="Cari nama atau SKU" />
        </div>
        {loading ? <p className="flex items-center gap-2 py-10 text-sm text-slate-500"><Loader2 size={16} className="animate-spin" />Memuat produk…</p>
          : rows.length === 0 ? <p className="py-10 text-center text-sm text-slate-500">Belum ada produk Shopee. Sinkronkan toko di Daftar Toko.</p>
          : <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-4">
              {rows.map((l) => {
                const on = !!sel[l.id];
                return (
                  <button key={l.id} onClick={() => toggle(l)} className={`overflow-hidden rounded-lg border text-left transition ${on ? "border-brand-500 ring-2 ring-brand-200" : "border-slate-200 hover:border-slate-300"}`}>
                    <div className="relative aspect-square bg-slate-100">
                      {l.image && <img src={l.image} alt="" className="size-full object-cover" loading="lazy" />}
                      {on && <CheckCircle2 size={22} className="absolute right-2 top-2 rounded-full bg-white text-brand-600" />}
                    </div>
                    <div className="p-2"><p className="line-clamp-2 text-xs font-medium text-slate-800">{l.name}</p><p className="mt-1 text-xs font-semibold text-brand-600">{rupiah(l.price)}</p></div>
                  </button>
                );
              })}
            </div>}
      </Panel>

      <div className="space-y-4">
        <Panel className="p-4">
          <p className="mb-3 font-semibold text-navy">2. Pilih template</p>
          <div className="space-y-2">
            {templates.map((t) => (
              <label key={t.id} className={`flex cursor-pointer gap-3 rounded-lg border p-3 ${template === t.id ? "border-brand-500 bg-brand-50/50" : "border-slate-200"}`}>
                <input type="radio" name="tpl" className="mt-1 accent-brand-600" checked={template === t.id} onChange={() => setTemplate(t.id)} />
                <span><b className="text-sm text-navy">{t.name}</b><span className="block text-xs text-slate-500">{t.desc}</span></span>
              </label>
            ))}
          </div>
          <p className="mt-3 text-xs text-slate-500">Video vertikal 9:16, ±10–15 detik, dari foto produk Shopee-mu (hingga 5 foto). Bukan konten AI.</p>
        </Panel>

        {chosen.length > 0 && (template === "promo" || template === "fitur") && (
          <Panel className="space-y-3 p-4">
            <p className="font-semibold text-navy">3. Teks tambahan</p>
            {chosen.map((l) => (
              <div key={l.id} className="space-y-1.5 border-t border-slate-100 pt-3 first:border-0 first:pt-0">
                <p className="line-clamp-1 text-xs font-medium text-slate-700">{l.name}</p>
                {template === "promo" && <input className="input h-9 w-full text-sm" inputMode="numeric" placeholder={`Harga sebelum diskon (sekarang ${rupiah(l.price)})`} value={texts[l.id]?.original_price ?? ""} onChange={(e) => setTexts({ ...texts, [l.id]: { ...texts[l.id], original_price: e.target.value } })} />}
                {template === "fitur" && <textarea className="input min-h-20 w-full py-2 text-sm" placeholder={"Satu keunggulan per baris, maks. 5\nmis. Bahan katun adem"} value={texts[l.id]?.bullets ?? ""} onChange={(e) => setTexts({ ...texts, [l.id]: { ...texts[l.id], bullets: e.target.value } })} />}
              </div>
            ))}
          </Panel>
        )}

        {err && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
        <button onClick={make} disabled={!chosen.length || saving} className="flex h-11 w-full items-center justify-center gap-2 rounded-lg bg-brand-600 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50">
          {saving ? <Loader2 size={16} className="animate-spin" /> : <Clapperboard size={16} />}Buat {chosen.length || ""} Video
        </button>
      </div>
    </div>
  );
}

function VideoList({ accounts }: { accounts: Account[] }) {
  const [data, setData] = useState<Paginated<VideoRow> | null>(null);
  const [page, setPage] = useState(1);
  const [publishing, setPublishing] = useState<VideoRow | null>(null);
  const [err, setErr] = useState("");

  const load = useCallback(() => api<Paginated<VideoRow>>(`/shopee-video/videos?page=${page}`).then(setData).catch((e) => setErr(msg(e, "Gagal memuat video"))), [page]);
  useEffect(() => { load(); }, [load]);
  const busy = useMemo(() => (data?.data ?? []).some((v) => BUSY.includes(v.status)), [data]);
  useEffect(() => { if (!busy) return; const t = setInterval(load, 4000); return () => clearInterval(t); }, [busy, load]);

  const act = async (v: VideoRow, kind: "render" | "delete") => {
    if (kind === "delete" && !confirm("Hapus video ini dari Pesanin? Video yang sudah tayang tetap ada di Shopee.")) return;
    try { await api(kind === "render" ? `/shopee-video/videos/${v.id}/render` : `/shopee-video/videos/${v.id}`, { method: kind === "render" ? "POST" : "DELETE" }); load(); }
    catch (e) { setErr(msg(e, "Gagal")); }
  };

  const rows = data?.data ?? [];
  return (
    <>
      {err && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</p>}
      {data && rows.length === 0 && <Panel className="py-14 text-center text-sm text-slate-500">Belum ada video. Buat dari tab Buat Video.</Panel>}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {rows.map((v) => {
          const [label, tone] = STATUS[v.status] ?? [v.status, "bg-slate-100 text-slate-600"];
          return (
            <Panel key={v.id} className="flex flex-col overflow-hidden">
              <div className="relative aspect-[9/16] bg-slate-900">
                {v.file_url ? <video src={v.file_url} controls preload="metadata" playsInline className="size-full object-contain" />
                  : <div className="flex size-full flex-col items-center justify-center gap-2 text-sm text-slate-300">{BUSY.includes(v.status) ? <Loader2 size={22} className="animate-spin" /> : <Video size={22} />}{BUSY.includes(v.status) ? "Sedang dibuat…" : "Belum ada file"}</div>}
                <span className={`absolute left-2 top-2 rounded-full px-2 py-0.5 text-[11px] font-semibold ${tone}`}>{label}</span>
              </div>
              <div className="flex flex-1 flex-col gap-1 p-3 text-xs">
                <p className="line-clamp-2 text-sm font-medium text-slate-800">{v.title}</p>
                <p className="text-slate-500">{v.shop?.shop_name} · {v.template}{v.duration ? ` · ${v.duration} dtk` : ""}</p>
                {v.status === "scheduled" && <p className="text-violet-700"><CalendarClock size={12} className="mr-1 inline" />Tayang {when(v.scheduled_at)}</p>}
                {v.status === "posted" && <p className="text-brand-700">Diposting {when(v.posted_at)}</p>}
                {v.error && <p className="text-red-600">{v.error}</p>}
                <div className="mt-auto flex flex-wrap gap-2 pt-2">
                  {(v.status === "ready" || (v.status === "failed" && v.file_url)) && (
                    <button onClick={() => setPublishing(v)} disabled={!accounts.length} title={accounts.length ? undefined : "Hubungkan Shopee Video dulu"} className="flex h-8 items-center gap-1.5 rounded-lg bg-brand-600 px-3 font-semibold text-white disabled:opacity-50"><Send size={13} />Posting</button>
                  )}
                  {v.download_url && <a href={v.download_url} className="flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 px-3 font-semibold text-slate-700 hover:bg-slate-50"><Download size={13} />Unduh</a>}
                  {v.status === "failed" && !v.file_url && <button onClick={() => act(v, "render")} className="flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 px-3 font-semibold text-slate-700"><RefreshCcw size={13} />Buat ulang</button>}
                  {!["uploading"].includes(v.status) && <button onClick={() => act(v, "delete")} aria-label="Hapus video" className="ml-auto flex h-8 items-center rounded-lg px-2 text-slate-400 hover:text-red-600"><Trash2 size={14} /></button>}
                </div>
              </div>
            </Panel>
          );
        })}
      </div>
      {data && data.last_page > 1 && (
        <div className="flex justify-center gap-2">
          <button disabled={page <= 1} onClick={() => setPage(page - 1)} className="h-9 rounded-lg border border-slate-200 px-3 text-sm disabled:opacity-40">Sebelumnya</button>
          <span className="px-2 py-2 text-sm text-slate-500">{page} / {data.last_page}</span>
          <button disabled={page >= data.last_page} onClick={() => setPage(page + 1)} className="h-9 rounded-lg border border-slate-200 px-3 text-sm disabled:opacity-40">Berikutnya</button>
        </div>
      )}
      {publishing && <PublishDialog video={publishing} accounts={accounts} onClose={() => setPublishing(null)} onDone={() => { setPublishing(null); load(); }} />}
    </>
  );
}

function PublishDialog({ video, accounts, onClose, onDone }: { video: VideoRow; accounts: Account[]; onClose: () => void; onDone: () => void }) {
  const [account, setAccount] = useState(String(accounts.find((a) => a.shop_id === video.shop?.id)?.id ?? accounts[0]?.id ?? ""));
  const [caption, setCaption] = useState(video.caption ?? video.title.slice(0, 150));
  const [items, setItems] = useState((video.linked_item_ids ?? []).join(", "));
  const [schedule, setSchedule] = useState(false);
  const [at, setAt] = useState("");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  const submit = async (e: React.FormEvent) => {
    e.preventDefault(); setSaving(true); setErr("");
    try {
      const ids = items.split(/[\s,]+/).map(Number).filter((n) => n > 0).slice(0, 6);
      await api(`/shopee-video/videos/${video.id}/publish`, { method: "POST", json: { account_id: Number(account), caption, item_ids: ids, scheduled_at: schedule && at ? new Date(at).toISOString() : null } });
      onDone();
    } catch (e2) { setErr(msg(e2, "Gagal mengirim video")); } finally { setSaving(false); }
  };

  return (
    <Dialog title="Posting ke Shopee Video" icon={Send} onClose={onClose}>
      <form onSubmit={submit} className="space-y-3 text-sm">
        <label className="block"><span className="mb-1 block font-medium text-slate-700">Akun toko</span>
          <select className="input h-10 w-full" value={account} onChange={(e) => setAccount(e.target.value)}>{accounts.map((a) => <option key={a.id} value={a.id}>{a.shop_name}</option>)}</select></label>
        <label className="block"><span className="mb-1 flex justify-between font-medium text-slate-700">Caption <span className="font-normal text-slate-400">{caption.length}/150</span></span>
          <textarea className="input min-h-20 w-full py-2" maxLength={150} value={caption} onChange={(e) => setCaption(e.target.value)} /></label>
        <label className="block"><span className="mb-1 block font-medium text-slate-700">ID produk yang ditautkan (maks. 6)</span>
          <input className="input h-10 w-full" value={items} onChange={(e) => setItems(e.target.value)} placeholder="mis. 12345, 67890" /></label>
        <label className="flex items-center gap-2"><input type="checkbox" className="accent-brand-600" checked={schedule} onChange={(e) => setSchedule(e.target.checked)} />Jadwalkan (min. 15 menit, maks. 30 hari)</label>
        {schedule && <input type="datetime-local" className="input h-10 w-full" value={at} onChange={(e) => setAt(e.target.value)} required />}
        <p className="text-xs text-slate-500">Video diunggah ke Shopee lalu {schedule ? "tayang sesuai jadwal" : "langsung diposting"}. Label AI tidak dipasang karena video dibuat dari foto produkmu sendiri.</p>
        {err && <p className="rounded-lg bg-red-50 px-3 py-2 text-red-700">{err}</p>}
        <DialogActions onCancel={onClose} saving={saving} label={schedule ? "Jadwalkan" : "Posting Sekarang"} />
      </form>
    </Dialog>
  );
}
