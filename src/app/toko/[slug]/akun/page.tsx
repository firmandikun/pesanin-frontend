"use client";
import { ArrowLeft, CheckCircle2, ImagePlus, Loader2, LogOut, Mail, MessageCircle, Package, Send, Truck, UserRound } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, use, useCallback, useEffect, useRef, useState } from "react";
import { StoreShell, storeCtx } from "@/components/organisms/features/store/Storefront";
import { useStoreData } from "@/components/organisms/features/store/useStoreData";
import { api, ApiError, PAYMENT_LABEL, rupiah, SHIPPING_LABEL } from "@/lib/api";
import { Buyer, buyerHeaders, buyerToken, setBuyerToken, StoreProduct, unitPrice, useCart } from "@/lib/store";

type Line = { name: string; variant: string | null; qty: number; price: number; image: string | null };
type BuyerOrder = {
  code: string; created_at: string | null; status: string; payment_status: string; payment_method: string; shipping_status: string; courier: string | null;
  tracking_number: string | null; items: Line[]; subtotal: number; shipping_cost: number; discount: number; cod_fee: number; total: number; payment_url: string | null;
};
type MsgProduct = { slug: string; name: string; variant: string | null; price: number; image: string | null; url?: string };
type Msg = { id: string; from_me: boolean; text: string; image?: string | null; product?: MsgProduct | null; at: string | null };

const firstError = (e: unknown) => e instanceof ApiError ? Object.values(e.errors ?? {}).flat()[0] ?? e.message : "Terjadi kesalahan, coba lagi.";
const date = (s: string | null) => s ? new Date(s).toLocaleString("id-ID", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }) : "";

/** Buyer-facing order status in plain words. */
function orderStatus(o: BuyerOrder): [string, string] {
  if (o.status === "cancelled") return ["Dibatalkan", "bg-slate-200 text-slate-600"];
  if (o.status === "refunded") return ["Dikembalikan", "bg-slate-200 text-slate-600"];
  if (o.shipping_status === "delivered" || o.status === "completed") return ["Selesai", "bg-emerald-100 text-emerald-700"];
  if (["picked_up", "in_transit"].includes(o.shipping_status)) return ["Dikirim", "bg-sky-100 text-sky-700"];
  if (o.payment_method !== "cod" && o.payment_status !== "paid") return ["Menunggu pembayaran", "bg-amber-100 text-amber-800"];
  return ["Dikemas", "bg-violet-100 text-violet-700"];
}

function Account({ slug }: { slug: string }) {
  const router = useRouter();
  const sp = useSearchParams();
  const { data, missing } = useStoreData(slug, false);
  const cart = useCart(slug);
  const [buyer, setBuyer] = useState<Buyer | null | undefined>(undefined);
  const [tab, setTab] = useState<"orders" | "chat" | "profile">((sp.get("tab") as "chat") || "orders");
  const [unread, setUnread] = useState(0);

  const loadMe = useCallback(() => {
    if (!buyerToken(slug)) return setBuyer(null);
    api<{ buyer: Buyer; unread: number }>(`/public/stores/${slug}/account`, { headers: buyerHeaders(slug) })
      .then((r) => { setBuyer(r.buyer); setUnread(sp.get("tab") === "chat" ? 0 : r.unread); })
      .catch(() => { setBuyerToken(slug, null); setBuyer(null); });
  }, [slug]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { loadMe(); }, [loadMe]);
  useEffect(() => { if (data) document.title = `Akun saya · ${data.store.name}`; }, [data]);

  if (missing) return <div className="flex min-h-screen items-center justify-center p-6 text-center text-slate-500">Toko tidak ditemukan atau belum dibuka.</div>;
  if (!data || buyer === undefined) return <div className="flex min-h-screen items-center justify-center text-slate-400"><Loader2 className="animate-spin" /></div>;
  const ctx = storeCtx(data, false);
  const logout = async () => {
    await api(`/public/stores/${slug}/account/logout`, { method: "POST", headers: buyerHeaders(slug) }).catch(() => {});
    setBuyerToken(slug, null); setBuyer(null);
  };

  return (
    <StoreShell ctx={ctx} cart={cart} hideFloat onSearch={(q) => router.push(ctx.href(q ? `?q=${encodeURIComponent(q)}` : ""))} onCheckout={() => router.push(`/toko/${slug}/checkout`)}>
      <div className="mx-auto max-w-4xl px-4 py-8">
        {!buyer ? <AuthForms slug={slug} storeName={data.store.name} onDone={(b) => { setBuyer(b); setTab((sp.get("tab") as "chat") || "orders"); }} /> : (
          <>
            <div className="mb-5 flex flex-wrap items-center gap-3">
              <span className="flex h-12 w-12 items-center justify-center rounded-full text-lg font-bold" style={{ background: "var(--s-primary)", color: "var(--s-on-primary)" }}>{buyer.name.slice(0, 1).toUpperCase()}</span>
              <div className="mr-auto"><p className="s-h text-lg font-bold">Halo, {buyer.name}</p><p className="s-muted text-sm">{buyer.phone.replace(/^62/, "0")}</p></div>
              <button onClick={logout} className="s-line flex items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-semibold"><LogOut size={15} />Keluar</button>
            </div>
            <div className="s-line mb-5 flex gap-1 border-b">
              {([["orders", Package, "Pesanan Saya"], ["chat", MessageCircle, "Chat Toko"], ["profile", UserRound, "Profil"]] as const).map(([k, Icon, l]) => (
                <button key={k} onClick={() => { setTab(k); if (k === "chat") setUnread(0); }} className={`-mb-px flex items-center gap-1.5 border-b-2 px-4 py-2.5 text-sm font-semibold ${tab === k ? "" : "s-muted border-transparent"}`}
                  style={tab === k ? { borderColor: "var(--s-primary)", color: "var(--s-primary)" } : undefined}>
                  <Icon size={16} />{l}{k === "chat" && unread > 0 && <span className="rounded-full bg-rose-500 px-1.5 text-[10px] font-bold text-white">{unread}</span>}
                </button>
              ))}
            </div>
            {tab === "orders" && <Orders slug={slug} />}
            {tab === "chat" && <Chat slug={slug} storeName={data.store.name} product={data.products.find((p) => p.slug === sp.get("produk"))} variant={sp.get("varian")} />}
            {tab === "profile" && <Profile slug={slug} buyer={buyer} onSaved={setBuyer} />}
          </>
        )}
      </div>
    </StoreShell>
  );
}

function AuthForms({ slug, storeName, onDone }: { slug: string; storeName: string; onDone: (b: Buyer) => void }) {
  const [mode, setMode] = useState<"login" | "register" | "forgot">("login");
  const [f, setF] = useState({ name: "", phone: "", email: "", password: "" });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const input = "s-line w-full rounded-lg border bg-white px-3 py-2.5 text-sm outline-none focus:border-[var(--s-primary)]";
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setErr("");
    try {
      const r = await api<{ token: string; buyer: Buyer }>(`/public/stores/${slug}/account/${mode}`, { method: "POST", json: mode === "login" ? { phone: f.phone, password: f.password } : { ...f, email: f.email || undefined } });
      setBuyerToken(slug, r.token);
      onDone(r.buyer);
    } catch (e2) { setErr(firstError(e2)); } finally { setBusy(false); }
  };
  if (mode === "forgot") return <Forgot slug={slug} phone={f.phone} onBack={() => setMode("login")} onDone={onDone} />;
  return (
    <div className="s-card s-r s-line mx-auto max-w-md border p-6 sm:p-8">
      <h1 className="s-h text-2xl font-bold">{mode === "login" ? "Masuk" : "Daftar"}</h1>
      <p className="s-muted mt-1 text-sm">{mode === "login" ? `Masuk ke akunmu di ${storeName} untuk melihat pesanan dan chat dengan penjual.` : `Buat akun di ${storeName}: riwayat pesanan tersimpan dan bisa chat langsung dengan penjual.`}</p>
      <form onSubmit={submit} className="mt-5 space-y-3">
        {mode === "register" && <input required className={input} placeholder="Nama lengkap" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} autoComplete="name" />}
        <input required className={input} placeholder="No. WhatsApp (08…)" inputMode="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} autoComplete="tel" />
        {mode === "register" && <input className={input} type="email" placeholder="Email (opsional)" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} autoComplete="email" />}
        <input required className={input} type="password" minLength={mode === "register" ? 6 : undefined} placeholder={mode === "register" ? "Buat kata sandi (min. 6 karakter)" : "Kata sandi"} value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} autoComplete={mode === "register" ? "new-password" : "current-password"} />
        {mode === "login" && <button type="button" onClick={() => { setMode("forgot"); setErr(""); }} className="text-xs font-semibold underline" style={{ color: "var(--s-primary)" }}>Lupa kata sandi?</button>}
        {err && <p className="rounded-lg bg-rose-50 p-2.5 text-sm text-rose-700">{err}</p>}
        <button disabled={busy} className="s-btn flex w-full items-center justify-center gap-2 py-3 text-sm font-bold disabled:opacity-60">{busy && <Loader2 size={16} className="animate-spin" />}{mode === "login" ? "Masuk" : "Daftar"}</button>
      </form>
      <p className="s-muted mt-4 text-center text-sm">{mode === "login" ? "Belum punya akun? " : "Sudah punya akun? "}
        <button onClick={() => { setMode(mode === "login" ? "register" : "login"); setErr(""); }} className="font-semibold underline" style={{ color: "var(--s-primary)" }}>{mode === "login" ? "Daftar" : "Masuk"}</button></p>
    </div>
  );
}

/** Lupa kata sandi: code by email, or the buyer sends a code from their WhatsApp to the store's WhatsApp. */
function Forgot({ slug, phone: initialPhone, onBack, onDone }: { slug: string; phone: string; onBack: () => void; onDone: (b: Buyer) => void }) {
  const [phone, setPhone] = useState(initialPhone);
  const [opts, setOpts] = useState<{ email: string | null; whatsapp: boolean } | null>(null);
  const [req, setReq] = useState<{ secret: string; channel: "email" | "whatsapp"; code?: string; wa_url?: string; email?: string } | null>(null);
  const [verified, setVerified] = useState(false);
  const [code, setCode] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const input = "s-line w-full rounded-lg border bg-white px-3 py-2.5 text-sm outline-none focus:border-[var(--s-primary)]";
  const call = async <T,>(path: string, json: object): Promise<T | null> => {
    setBusy(true); setErr("");
    try { return await api<T>(`/public/stores/${slug}/account/${path}`, { method: "POST", json }); }
    catch (e) { setErr(firstError(e)); return null; } finally { setBusy(false); }
  };
  // WhatsApp: wait for the buyer's message to reach the store.
  useEffect(() => {
    if (req?.channel !== "whatsapp" || verified) return;
    const t = setInterval(() => {
      api<{ verified: boolean }>(`/public/stores/${slug}/account/forgot/status`, { method: "POST", json: { secret: req.secret } }).then((r) => r.verified && setVerified(true)).catch(() => {});
    }, 3000);
    return () => clearInterval(t);
  }, [req, verified, slug]);

  return (
    <div className="s-card s-r s-line mx-auto max-w-md border p-6 sm:p-8">
      <button onClick={onBack} className="s-muted mb-3 flex items-center gap-1 text-sm"><ArrowLeft size={15} />Kembali ke Masuk</button>
      <h1 className="s-h text-2xl font-bold">Lupa kata sandi</h1>
      {!opts ? (
        <form onSubmit={async (e) => { e.preventDefault(); const r = await call<{ email: string | null; whatsapp: boolean }>("forgot/options", { phone }); if (r) setOpts(r); }} className="mt-4 space-y-3">
          <p className="s-muted text-sm">Masukkan nomor WhatsApp akunmu.</p>
          <input required className={input} placeholder="No. WhatsApp (08…)" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value)} />
          {err && <p className="rounded-lg bg-rose-50 p-2.5 text-sm text-rose-700">{err}</p>}
          <button disabled={busy} className="s-btn flex w-full items-center justify-center gap-2 py-3 text-sm font-bold disabled:opacity-60">{busy && <Loader2 size={16} className="animate-spin" />}Lanjut</button>
        </form>
      ) : !req ? (
        <div className="mt-4 space-y-2.5">
          <p className="s-muted text-sm">Pilih cara verifikasi:</p>
          {opts.whatsapp && (
            <button disabled={busy} onClick={async () => { const r = await call<NonNullable<typeof req>>("forgot", { phone, channel: "whatsapp" }); if (r) setReq(r); }} className="s-line flex w-full items-center gap-3 rounded-lg border p-3 text-left hover:opacity-80">
              <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[#25d366] text-white"><MessageCircle size={19} /></span>
              <span><b className="block text-sm">Lewat WhatsApp</b><span className="s-muted text-xs">Kirim kode dari WhatsApp nomormu ke toko</span></span>
            </button>
          )}
          {opts.email && (
            <button disabled={busy} onClick={async () => { const r = await call<NonNullable<typeof req>>("forgot", { phone, channel: "email" }); if (r) setReq(r); }} className="s-line flex w-full items-center gap-3 rounded-lg border p-3 text-left hover:opacity-80">
              <span className="flex h-10 w-10 items-center justify-center rounded-full" style={{ background: "var(--s-primary)", color: "var(--s-on-primary)" }}><Mail size={18} /></span>
              <span><b className="block text-sm">Lewat email</b><span className="s-muted text-xs">Kode dikirim ke {opts.email}</span></span>
            </button>
          )}
          {!opts.whatsapp && !opts.email && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">Akun ini belum punya email dan toko belum menghubungkan WhatsApp. Hubungi penjual untuk bantuan.</p>}
          {err && <p className="rounded-lg bg-rose-50 p-2.5 text-sm text-rose-700">{err}</p>}
        </div>
      ) : !verified ? (
        req.channel === "whatsapp" ? (
          <div className="mt-4 space-y-3 text-sm">
            <p>Kirim kode ini <b>dari WhatsApp nomor {phone}</b> ke WhatsApp toko:</p>
            <p className="rounded-lg py-3 text-center font-mono text-3xl font-bold tracking-[.3em]" style={{ background: "color-mix(in srgb, var(--s-primary) 8%, transparent)", color: "var(--s-primary)" }}>{req.code}</p>
            <a href={req.wa_url} target="_blank" rel="noreferrer" className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#25d366] py-3 font-bold text-white"><MessageCircle size={18} />Kirim lewat WhatsApp</a>
            <p className="s-muted flex items-center justify-center gap-2 text-xs"><Loader2 size={13} className="animate-spin" />Menunggu pesanmu masuk… halaman ini lanjut otomatis.</p>
          </div>
        ) : (
          <form onSubmit={async (e) => { e.preventDefault(); if (await call("forgot/verify", { secret: req.secret, code })) setVerified(true); }} className="mt-4 space-y-3">
            <p className="s-muted text-sm">Kode 6 angka sudah dikirim ke <b>{req.email}</b>. Cek juga folder spam.</p>
            <input required className={`${input} text-center font-mono text-xl tracking-[.3em]`} inputMode="numeric" maxLength={6} placeholder="••••••" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))} />
            {err && <p className="rounded-lg bg-rose-50 p-2.5 text-sm text-rose-700">{err}</p>}
            <button disabled={busy || code.length !== 6} className="s-btn flex w-full items-center justify-center gap-2 py-3 text-sm font-bold disabled:opacity-60">{busy && <Loader2 size={16} className="animate-spin" />}Verifikasi</button>
          </form>
        )
      ) : (
        <form onSubmit={async (e) => {
          e.preventDefault();
          const r = await call<{ token: string; buyer: Buyer }>("forgot/reset", { secret: req.secret, password });
          if (r) { setBuyerToken(slug, r.token); onDone(r.buyer); }
        }} className="mt-4 space-y-3">
          <p className="flex items-center gap-2 text-sm font-semibold text-emerald-700"><CheckCircle2 size={17} />Nomor terverifikasi. Buat kata sandi baru.</p>
          <input required type="password" minLength={6} className={input} placeholder="Kata sandi baru (min. 6 karakter)" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />
          {err && <p className="rounded-lg bg-rose-50 p-2.5 text-sm text-rose-700">{err}</p>}
          <button disabled={busy} className="s-btn flex w-full items-center justify-center gap-2 py-3 text-sm font-bold disabled:opacity-60">{busy && <Loader2 size={16} className="animate-spin" />}Simpan & masuk</button>
        </form>
      )}
    </div>
  );
}

function Orders({ slug }: { slug: string }) {
  const [orders, setOrders] = useState<BuyerOrder[] | null>(null);
  useEffect(() => { api<{ orders: BuyerOrder[] }>(`/public/stores/${slug}/account/orders`, { headers: buyerHeaders(slug) }).then((r) => setOrders(r.orders)).catch(() => setOrders([])); }, [slug]);
  if (!orders) return <p className="py-10 text-center"><Loader2 className="mx-auto animate-spin opacity-40" /></p>;
  if (!orders.length) return (
    <div className="s-card s-r py-14 text-center"><Package size={36} className="mx-auto opacity-25" /><p className="mt-3 font-semibold">Belum ada pesanan</p>
      <p className="s-muted mt-1 text-sm">Pesanan yang kamu buat saat masuk ke akun ini akan muncul di sini.</p>
      <Link href={`/toko/${slug}`} className="s-btn mt-5 inline-block px-5 py-2.5 text-sm font-bold">Mulai belanja</Link></div>
  );
  return (
    <div className="space-y-3">
      {orders.map((o) => {
        const [label, cls] = orderStatus(o);
        return (
          <div key={o.code} className="s-card s-r s-line border p-4 sm:p-5">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <b>{o.code}</b><span className="s-muted">{date(o.created_at)}</span>
              <span className={`ml-auto rounded-full px-2.5 py-0.5 text-xs font-semibold ${cls}`}>{label}</span>
            </div>
            <div className="mt-3 space-y-2">
              {o.items.map((l, k) => (
                <div key={k} className="flex items-center gap-3 text-sm">
                  {l.image ? <img src={l.image} alt="" className="h-12 w-12 rounded-lg object-cover" /> : <div className="h-12 w-12 rounded-lg bg-black/5" />}
                  <span className="min-w-0 flex-1"><span className="line-clamp-1">{l.name}</span><span className="s-muted text-xs">{l.variant ? `${l.variant} · ` : ""}{l.qty} × {rupiah(l.price)}</span></span>
                </div>
              ))}
            </div>
            <div className="s-line mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 border-t pt-3 text-sm">
              <span className="s-muted">{(PAYMENT_LABEL[o.payment_method] ?? o.payment_method).replace("Reguler — ", "")}</span>
              {o.courier && <span className="s-muted flex items-center gap-1"><Truck size={14} />{o.courier}{o.tracking_number ? ` · ${o.tracking_number}` : ""}</span>}
              {o.tracking_number && <span className="s-muted">{SHIPPING_LABEL[o.shipping_status] ?? o.shipping_status}</span>}
              <span className="ml-auto">Total <b style={{ color: "var(--s-primary)" }}>{rupiah(o.total)}</b></span>
            </div>
            {o.payment_url && <a href={o.payment_url} className="s-btn mt-3 inline-block px-4 py-2 text-sm font-bold">Bayar sekarang</a>}
          </div>
        );
      })}
    </div>
  );
}

function Chat({ slug, storeName, product, variant }: { slug: string; storeName: string; product?: StoreProduct; variant?: string | null }) {
  const [msgs, setMsgs] = useState<Msg[] | null>(null);
  // From a product page: the product is attached to the next message, so the seller sees exactly what is asked about.
  const [attach, setAttach] = useState<MsgProduct | null>(product ? {
    slug: product.slug, name: product.name, variant: product.variants.some((v) => v.name === variant) ? variant ?? null : null,
    price: unitPrice(product, variant ?? null, 1), image: product.variants.find((v) => v.name === variant)?.image || product.images[0] || null,
  } : null);
  const [text, setText] = useState(product ? "Halo kak, saya mau tanya produk ini." : "");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const end = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const sendImage = async (file?: File) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) { setErr("Gambar maksimal 5 MB."); return; }
    setBusy(true); setErr("");
    try {
      const fd = new FormData(); fd.append("image", file);
      const r = await api<{ message: Msg }>(`/public/stores/${slug}/account/messages/image`, { method: "POST", headers: buyerHeaders(slug), body: fd });
      setMsgs((m) => [...(m ?? []), r.message]);
    } catch (e2) { setErr(firstError(e2)); } finally { setBusy(false); if (fileRef.current) fileRef.current.value = ""; }
  };
  const load = useCallback(() => api<{ messages: Msg[] }>(`/public/stores/${slug}/account/messages`, { headers: buyerHeaders(slug) }).then((r) => setMsgs(r.messages)).catch(() => {}), [slug]);
  useEffect(() => { load(); const t = setInterval(load, 5000); return () => clearInterval(t); }, [load]);
  useEffect(() => { end.current?.scrollIntoView({ block: "end" }); }, [msgs?.length]);
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim()) return;
    setBusy(true); setErr("");
    try {
      const r = await api<{ message: Msg }>(`/public/stores/${slug}/account/messages`, { method: "POST", headers: buyerHeaders(slug),
        json: { text, ...(attach ? { product: attach.slug, variant: attach.variant ?? undefined } : {}) } });
      setMsgs((m) => [...(m ?? []), r.message]); setText(""); setAttach(null);
    } catch (e2) { setErr(firstError(e2)); } finally { setBusy(false); }
  };
  return (
    <div className="s-card s-r s-line flex h-[min(70vh,560px)] flex-col overflow-hidden border">
      <div className="s-line border-b px-4 py-3 text-sm"><b>{storeName}</b><span className="s-muted"> · biasanya membalas di jam kerja</span></div>
      <div className="flex-1 space-y-2 overflow-y-auto p-4" style={{ background: "color-mix(in srgb, var(--s-primary) 3%, var(--s-bg))" }}>
        {!msgs ? <Loader2 className="mx-auto mt-10 animate-spin opacity-40" /> : !msgs.length ? <p className="s-muted mt-10 text-center text-sm">Tanya stok, ukuran, atau status pesanan. Penjual akan membalas di sini.</p>
          : msgs.map((m) => (
            <div key={m.id} className={`flex ${m.from_me ? "justify-end" : "justify-start"}`}>
              <div className={`max-w-[80%] rounded-2xl px-3.5 py-2 text-sm ${m.from_me ? "rounded-br-sm" : "s-card rounded-bl-sm shadow-sm"}`} style={m.from_me ? { background: "var(--s-primary)", color: "var(--s-on-primary)" } : undefined}>
                {m.product && <ProductChip p={m.product} href={`/toko/${slug}/p/${m.product.slug}`} />}
                {m.image && <a href={m.image} target="_blank" rel="noreferrer"><img src={m.image} alt="Gambar" className="mb-1 max-h-64 rounded-xl object-cover" /></a>}
                {m.text && <p className="whitespace-pre-line break-words">{m.text}</p>}
                <p className="mt-0.5 text-right text-[10px] opacity-60">{m.at ? new Date(m.at).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }) : ""}</p>
              </div>
            </div>
          ))}
        <div ref={end} />
      </div>
      {err && <p className="bg-rose-50 px-4 py-2 text-xs text-rose-700">{err}</p>}
      {attach && (
        <div className="s-line flex items-center gap-2 border-t px-3 pt-2.5">
          <span className="s-muted shrink-0 text-[11px] font-semibold">Tanya produk:</span>
          <div className="min-w-0 flex-1"><ProductChip p={attach} compact /></div>
          <button type="button" onClick={() => setAttach(null)} className="s-muted shrink-0 px-1 text-lg leading-none" aria-label="Lepas produk">×</button>
        </div>
      )}
      <form onSubmit={send} className={`s-line flex gap-2 p-3 ${attach ? "" : "border-t"}`}>
        <input ref={fileRef} type="file" accept="image/*" hidden onChange={(e) => sendImage(e.target.files?.[0])} />
        <button type="button" disabled={busy} onClick={() => fileRef.current?.click()} className="s-line flex h-10 w-10 shrink-0 items-center justify-center rounded-full border disabled:opacity-40" aria-label="Kirim gambar" title="Kirim gambar"><ImagePlus size={17} /></button>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} placeholder="Tulis pesan…" className="s-line min-w-0 flex-1 rounded-full border bg-white px-4 py-2.5 text-sm outline-none focus:border-[var(--s-primary)]" />
        <button disabled={busy || !text.trim()} className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full disabled:opacity-40" style={{ background: "var(--s-primary)", color: "var(--s-on-primary)" }} aria-label="Kirim">{busy ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}</button>
      </form>
    </div>
  );
}

/** The product a chat message is about: photo, name, variant and price. */
function ProductChip({ p, href, compact }: { p: MsgProduct; href?: string; compact?: boolean }) {
  const body = (
    <span className={`flex items-center gap-2.5 rounded-xl bg-white text-left text-slate-800 ring-1 ring-black/10 ${compact ? "p-1.5" : "mb-1.5 p-2"}`}>
      {p.image ? <img src={p.image} alt="" className={`${compact ? "h-9 w-9" : "h-12 w-12"} shrink-0 rounded-lg object-cover`} /> : <span className={`${compact ? "h-9 w-9" : "h-12 w-12"} shrink-0 rounded-lg bg-slate-100`} />}
      <span className="min-w-0 text-xs">
        <span className="line-clamp-1 font-semibold">{p.name}</span>
        {p.variant && <span className="block text-slate-500">Varian: {p.variant}</span>}
        <span className="block font-bold" style={{ color: "var(--s-primary)" }}>{rupiah(p.price)}</span>
      </span>
    </span>
  );
  return href ? <Link href={href} className="block">{body}</Link> : body;
}

function Profile({ slug, buyer, onSaved }: { slug: string; buyer: Buyer; onSaved: (b: Buyer) => void }) {
  const [f, setF] = useState({ name: buyer.name, email: buyer.email ?? "", password: "" });
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<[boolean, string] | null>(null);
  const input = "s-line w-full rounded-lg border bg-white px-3 py-2.5 text-sm outline-none focus:border-[var(--s-primary)]";
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true); setMsg(null);
    try {
      const r = await api<{ buyer: Buyer }>(`/public/stores/${slug}/account`, { method: "PUT", headers: buyerHeaders(slug), json: { name: f.name, email: f.email || null, password: f.password || null } });
      onSaved(r.buyer); setF({ ...f, password: "" }); setMsg([true, "Profil disimpan."]);
    } catch (e2) { setMsg([false, firstError(e2)]); } finally { setBusy(false); }
  };
  return (
    <form onSubmit={save} className="s-card s-r s-line max-w-md space-y-3 border p-5">
      <label className="block text-sm"><span className="mb-1 block font-semibold">Nama</span><input required className={input} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></label>
      <label className="block text-sm"><span className="mb-1 block font-semibold">No. WhatsApp</span><input disabled className={`${input} opacity-60`} value={buyer.phone.replace(/^62/, "0")} /></label>
      <label className="block text-sm"><span className="mb-1 block font-semibold">Email</span><input type="email" className={input} value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></label>
      <label className="block text-sm"><span className="mb-1 block font-semibold">Kata sandi baru</span><input type="password" minLength={6} className={input} placeholder="Kosongkan jika tidak diganti" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} autoComplete="new-password" /></label>
      {msg && <p className={`rounded-lg p-2.5 text-sm ${msg[0] ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700"}`}>{msg[1]}</p>}
      <button disabled={busy} className="s-btn px-5 py-2.5 text-sm font-bold disabled:opacity-60">Simpan</button>
    </form>
  );
}

export default function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  return <Suspense><Account slug={slug} /></Suspense>;
}
