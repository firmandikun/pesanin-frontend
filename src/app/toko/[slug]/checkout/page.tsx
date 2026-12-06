"use client";
import { ArrowLeft, CheckCircle2, Loader2, MessageCircle, Minus, Plus, ShoppingBag, Tag, Trash2 } from "lucide-react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, use, useEffect, useRef, useState } from "react";
import { mergePixels, PixelScripts } from "@/components/templates/PixelScripts";
import { RegionSelect } from "@/components/molecules/RegionSelect";
import { ShippingOptions } from "@/components/molecules/ShippingOptions";
import { api, ApiError, PAYMENT_LABEL, Rate, Region, rupiah } from "@/lib/api";
import { getAttribution, getMetaIds } from "@/lib/attribution";
import { Buyer, buyerHeaders, buyerToken, fontsHref, PublicStore, setBuyerToken, themeVars, unitPrice, useCart } from "@/lib/store";
import { BankLogo, EPAYMENT_CHANNELS } from "@/components/organisms/features/product-editor/Step2Panels";
import { paySnap, type SnapConfig } from "@/lib/midtrans";

type Line = { product_id: number; name: string; variant: string | null; qty: number; price: number; image: string | null };
type Quote = {
  lines: Line[]; subtotal: number; quantity: number; origin: string | null; rates: Rate[]; shipping: Rate | null; shipping_cost: number; shipping_error: string | null;
  coupon: { code: string } | null; coupon_error: string | null; discount: number; cod_fee: number; total: number;
  payment_methods: string[]; epayment_channels: string[];
};
type Result = {
  order: { code: string; customer_name: string; items: Line[]; subtotal: number; discount: number; shipping_cost: number; cod_fee: number; total: number; payment_method: string; courier: string | null; courier_service: string | null };
  bank_accounts: { bank: string; number: string; holder: string }[]; payment_url: string | null; whatsapp_url: string | null; cod_confirm_chat: boolean;
  /** E-Payment: Midtrans Snap popup on this page; payment_url (hosted page) is the fallback. */
  snap?: (SnapConfig & { token: string }) | null;
};

const firstError = (e: unknown) => e instanceof ApiError ? Object.values(e.errors ?? {}).flat()[0] ?? e.message : "Terjadi kesalahan, coba lagi.";

function Checkout({ slug }: { slug: string }) {
  const returned = useSearchParams().get("order");
  const [data, setData] = useState<PublicStore | null>(null);
  const [missing, setMissing] = useState(false);
  const cart = useCart(slug);
  const [form, setForm] = useState({ customer_name: "", phone: "", email: "", address: "", notes: "", coupon_code: "" });
  // Buyer account: signed in = the order goes to "Pesanan Saya"; otherwise one can be made with this order.
  const [buyer, setBuyer] = useState<Buyer | null>(null);
  const [makeAccount, setMakeAccount] = useState(false);
  const [password, setPassword] = useState("");
  useEffect(() => {
    if (!buyerToken(slug)) return;
    api<{ buyer: Buyer }>(`/public/stores/${slug}/account`, { headers: buyerHeaders(slug) }).then((r) => {
      setBuyer(r.buyer);
      setForm((f) => ({ ...f, customer_name: f.customer_name || r.buyer.name, phone: f.phone || r.buyer.phone.replace(/^62/, "0"), email: f.email || (r.buyer.email ?? "") }));
    }).catch(() => setBuyerToken(slug, null));
  }, [slug]);
  const [region, setRegion] = useState<Region | null>(null);
  const [courier, setCourier] = useState<string | undefined>();
  const [method, setMethod] = useState<string>("");
  const [channel, setChannel] = useState<string>("");
  const [coupon, setCoupon] = useState("");
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteErr, setQuoteErr] = useState("");
  const [quoting, setQuoting] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  const [result, setResult] = useState<Result | null>(null);
  const [paid, setPaid] = useState<{ code: string; total: number; payment_status: string; payment_url: string | null } | null>(null);
  const seq = useRef(0);

  useEffect(() => {
    api<PublicStore>(`/public/stores/${slug}`).then((d) => {
      setData(d);
      setMethod((m) => m || d.payment_methods[0]);
      document.title = `Checkout · ${d.store.name}`;
    }).catch(() => setMissing(true));
  }, [slug]);
  useEffect(() => {
    if (returned) api(`/public/orders/${encodeURIComponent(returned)}/payment`).then(setPaid).catch(() => {});
  }, [returned]);

  // Re-price on every change of cart, destination, courier, payment or coupon.
  const items = cart.lines.map((l) => ({ product_id: l.product_id, variant: l.variant, qty: l.qty }));
  const key = JSON.stringify([items, region?.id, courier, method, coupon]);
  useEffect(() => {
    if (!data || !items.length) return setQuote(null);
    const n = ++seq.current;
    setQuoting(true);
    const t = setTimeout(() => {
      api<Quote>(`/public/stores/${slug}/quote`, { method: "POST", json: { items, region_id: region?.id, courier, payment_method: method, coupon_code: coupon || undefined, phone: form.phone || undefined } })
        .then((q) => {
          if (n !== seq.current) return;
          setQuote(q); setQuoteErr("");
          // The cart decides what can be used (each product's payment settings).
          if (q.payment_methods.length && !q.payment_methods.includes(method)) setMethod(q.payment_methods[0]);
          if (channel && !q.epayment_channels.includes(channel)) setChannel("");
        })
        .catch((e) => { if (n === seq.current) { setQuote(null); setQuoteErr(firstError(e)); } })
        .finally(() => { if (n === seq.current) setQuoting(false); });
    }, 250);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, data]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr("");
    if (!region) return setErr("Pilih Kota / Kecamatan tujuan.");
    setBusy(true);
    try {
      const res = await api<Result & { buyer_token?: string }>(`/public/stores/${slug}/checkout`, { method: "POST", headers: buyerHeaders(slug), json: {
        ...(!buyer && makeAccount ? { create_account: true, password } : {}),
        ...form, email: form.email || undefined, notes: form.notes || undefined, coupon_code: coupon || undefined,
        items, region_id: region.id, courier: quote?.shipping?.code ?? courier, payment_method: method,
        payment_channel: method === "epayment" && channel ? channel : undefined, ...getAttribution(), ...getMetaIds(),
      } });
      window.dispatchEvent(new CustomEvent("formku:purchase", { detail: res.order }));
      cart.clear();
      if (res.buyer_token) { setBuyerToken(slug, res.buyer_token); setBuyer({ id: 0, name: form.customer_name, phone: form.phone, email: form.email || null, since: null }); }
      setResult(res);
      window.scrollTo({ top: 0 });
      if (res.snap) {
        // Pay in the Snap popup, then the order page (?order=CODE) shows the payment status.
        try { await paySnap(res.snap, res.snap.token); location.href = `/toko/${slug}/checkout?order=${encodeURIComponent(res.order.code)}`; }
        catch { if (res.payment_url) location.href = res.payment_url; }
      } else if (res.payment_url) location.href = res.payment_url;
    } catch (e2) { setErr(firstError(e2)); } finally { setBusy(false); }
  };

  if (missing) return <div className="flex min-h-screen items-center justify-center p-6 text-center text-slate-500">Toko tidak ditemukan atau belum dibuka.</div>;
  if (!data) return <div className="flex min-h-screen items-center justify-center text-slate-400">Memuat…</div>;
  const t = data.store.theme;
  const shell = (children: React.ReactNode) => (
    <div style={{ ...themeVars(t), background: "var(--s-bg)", color: "var(--s-text)", fontFamily: "var(--s-font)" }} className="min-h-screen">
      {/* eslint-disable-next-line @next/next/no-page-custom-font */}
      <link rel="stylesheet" href={fontsHref(t)} />
      <style>{`.s-h{font-family:var(--s-heading)}.s-r{border-radius:var(--s-radius)}.s-btn{background:var(--s-primary);color:var(--s-on-primary);border-radius:var(--s-radius)}.s-card{background:var(--s-surface);border-radius:var(--s-radius);border:1px solid rgba(0,0,0,.08)}`}</style>
      <PixelScripts pixels={mergePixels(data.global_pixels)} kind="checkout" />
      <header className="border-b border-black/5" style={{ background: "var(--s-surface)" }}>
        <div className="mx-auto flex max-w-5xl items-center gap-3 px-4 py-3">
          <Link href={`/toko/${slug}`} className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-black/5" aria-label="Kembali ke toko"><ArrowLeft size={18} /></Link>
          <p className="s-h font-bold">{data.store.name}</p>
        </div>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">{children}</main>
    </div>
  );

  if (paid) return shell(
    <div className="s-card mx-auto max-w-lg p-6 text-center">
      <CheckCircle2 size={44} className="mx-auto" style={{ color: paid.payment_status === "paid" ? "#16a34a" : "var(--s-accent)" }} />
      <h1 className="s-h mt-3 text-xl font-bold">{paid.payment_status === "paid" ? "Pembayaran berhasil" : "Menunggu pembayaran"}</h1>
      <p className="mt-1 text-sm opacity-70">Pesanan {paid.code} · {rupiah(paid.total)}</p>
      {paid.payment_url && paid.payment_status !== "paid" && <a href={paid.payment_url} className="s-btn mt-5 inline-block px-6 py-3 text-sm font-bold">Lanjutkan pembayaran</a>}
      <Link href={`/toko/${slug}`} className="mt-4 block text-sm font-semibold underline">Kembali ke toko</Link>
    </div>,
  );

  if (result) {
    const o = result.order;
    return shell(
      <div className="s-card mx-auto max-w-lg p-6">
        <div className="text-center">
          <CheckCircle2 size={44} className="mx-auto text-emerald-600" />
          <h1 className="s-h mt-3 text-xl font-bold">Terima kasih, {o.customer_name}!</h1>
          <p className="mt-1 text-sm opacity-70">Pesanan <b>{o.code}</b> sudah kami terima.</p>
        </div>
        <div className="mt-5 space-y-1.5 border-t border-black/10 pt-4 text-sm">
          {o.items.map((l, k) => <div key={k} className="flex justify-between gap-3"><span>{l.name}{l.variant ? ` (${l.variant})` : ""} × {l.qty}</span><span>{rupiah(l.price * l.qty)}</span></div>)}
          <div className="flex justify-between opacity-70"><span>Ongkir {o.courier} {o.courier_service}</span><span>{rupiah(o.shipping_cost)}</span></div>
          {o.discount > 0 && <div className="flex justify-between text-emerald-700"><span>Diskon</span><span>-{rupiah(o.discount)}</span></div>}
          {o.cod_fee > 0 && <div className="flex justify-between opacity-70"><span>Biaya COD</span><span>{rupiah(o.cod_fee)}</span></div>}
          <div className="flex justify-between border-t border-black/10 pt-2 text-base font-bold"><span>Total</span><span>{rupiah(o.total)}</span></div>
          <p className="pt-1 text-xs opacity-60">{PAYMENT_LABEL[o.payment_method] ?? o.payment_method}</p>
        </div>
        {result.bank_accounts.length > 0 && (
          <div className="mt-4 rounded-lg bg-black/[.03] p-4 text-sm">
            <p className="mb-2 font-semibold">Transfer ke salah satu rekening:</p>
            {result.bank_accounts.map((b) => <p key={b.number}>{b.bank} <b>{b.number}</b> a.n. {b.holder}</p>)}
          </div>
        )}
        {result.payment_url && <a href={result.payment_url} className="s-btn mt-5 block py-3 text-center text-sm font-bold">Bayar sekarang</a>}
        {result.whatsapp_url && (
          <a href={result.whatsapp_url} target="_blank" rel="noreferrer" className="mt-3 flex items-center justify-center gap-2 rounded-[var(--s-radius)] bg-[#25d366] py-3 text-sm font-bold text-white">
            <MessageCircle size={18} />{result.cod_confirm_chat ? "Konfirmasi pesanan via WhatsApp" : "Chat penjual via WhatsApp"}
          </a>
        )}
        {buyer && <Link href={`/toko/${slug}/akun`} className="mt-3 block text-center text-sm font-semibold" style={{ color: "var(--s-primary)" }}>Lihat di Pesanan Saya · chat penjual</Link>}
        <Link href={`/toko/${slug}`} className="mt-4 block text-center text-sm font-semibold underline">Belanja lagi</Link>
      </div>,
    );
  }

  if (!cart.lines.length) return shell(
    <div className="s-card mx-auto max-w-md p-10 text-center">
      <ShoppingBag size={40} className="mx-auto opacity-30" />
      <p className="mt-3 font-semibold">Keranjang masih kosong</p>
      <Link href={`/toko/${slug}`} className="s-btn mt-5 inline-block px-6 py-3 text-sm font-bold">Lihat produk</Link>
    </div>,
  );

  const set = (k: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => setForm({ ...form, [k]: e.target.value });
  const input = "s-r w-full border border-black/15 bg-white px-3 py-2.5 text-sm outline-none focus:border-[var(--s-primary)]";

  return shell(
    <form onSubmit={submit} className="grid gap-5 lg:grid-cols-[1fr_380px]">
      <input name="website" className="hidden" tabIndex={-1} autoComplete="off" />
      <div className="space-y-5">
        <section className="s-card p-5">
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <h2 className="s-h mr-auto text-lg font-bold">Data Penerima</h2>
            {buyer ? <span className="text-xs opacity-70">Masuk sebagai <b>{buyer.name}</b> · <button type="button" className="underline" onClick={() => { setBuyerToken(slug, null); setBuyer(null); }}>bukan kamu?</button></span>
              : <Link href={`/toko/${slug}/akun`} className="text-xs font-semibold underline" style={{ color: "var(--s-primary)" }}>Sudah punya akun? Masuk</Link>}
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <input required className={input} placeholder="Nama lengkap" value={form.customer_name} onChange={set("customer_name")} autoComplete="name" />
            <input required className={input} placeholder="No. WhatsApp (08…)" inputMode="tel" value={form.phone} onChange={set("phone")} autoComplete="tel" />
            <input className={`${input} sm:col-span-2`} placeholder="Email (opsional)" type="email" value={form.email} onChange={set("email")} autoComplete="email" />
            <div className="sm:col-span-2"><RegionSelect value={region?.id} label={region?.label} onChange={(r) => { setRegion(r); setCourier(undefined); }} /></div>
            <textarea required className={`${input} sm:col-span-2`} rows={3} placeholder="Alamat lengkap (jalan, no. rumah, RT/RW, patokan)" value={form.address} onChange={set("address")} autoComplete="street-address" />
            <textarea className={`${input} sm:col-span-2`} rows={2} placeholder="Catatan untuk penjual (opsional)" value={form.notes} onChange={set("notes")} />
            {!buyer && (
              <div className="sm:col-span-2 rounded-lg p-3 text-sm" style={{ background: "color-mix(in srgb, var(--s-primary) 6%, transparent)" }}>
                <label className="flex cursor-pointer items-start gap-2.5">
                  <input type="checkbox" className="mt-0.5" checked={makeAccount} onChange={(e) => setMakeAccount(e.target.checked)} style={{ accentColor: "var(--s-primary)" }} />
                  <span><b>Buat akun sekalian</b><span className="block text-xs opacity-70">Lihat riwayat & status pesanan, dan chat langsung dengan penjual.</span></span>
                </label>
                {makeAccount && <input type="password" required minLength={6} className={`${input} mt-2.5`} placeholder="Buat kata sandi (min. 6 karakter)" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" />}
              </div>
            )}
          </div>
        </section>
        <section className="s-card p-5">
          <h2 className="s-h mb-4 text-lg font-bold">Pengiriman</h2>
          {!region ? <p className="text-sm opacity-60">Pilih kota / kecamatan tujuan untuk melihat ongkir.</p>
            : quoting && !quote ? <p className="flex items-center gap-2 text-sm opacity-60"><Loader2 size={15} className="animate-spin" />Menghitung ongkir…</p>
            : quote && <ShippingOptions origin={quote.origin} rates={quote.rates} selected={quote.shipping?.code} onSelect={setCourier} error={quote.shipping_error} />}
        </section>
        <section className="s-card p-5">
          <h2 className="s-h mb-4 text-lg font-bold">Pembayaran</h2>
          {quote && !quote.payment_methods.length ? (
            <p className="rounded-lg bg-rose-50 p-3 text-sm text-rose-700">Produk di keranjang tidak punya metode pembayaran yang sama. Pesan produknya secara terpisah, ya.</p>
          ) : (
            <div className="space-y-2">
              {(quote?.payment_methods ?? data.payment_methods).map((m) => (
                <label key={m} className={`s-r flex cursor-pointer items-center gap-3 border px-3 py-3 text-sm ${method === m ? "border-[var(--s-primary)]" : "border-black/10"}`}>
                  <input type="radio" name="pm" checked={method === m} onChange={() => setMethod(m)} style={{ accentColor: "var(--s-primary)" }} />
                  <span className="font-semibold">{PAYMENT_LABEL[m] ?? m}</span>
                </label>
              ))}
            </div>
          )}
          {method === "epayment" && (quote?.epayment_channels.length ?? 0) > 0 && (
            <div className="mt-3">
              <p className="mb-2 text-sm font-semibold">Pilih cara bayar</p>
              <div className="grid grid-cols-2 gap-2">
                {EPAYMENT_CHANNELS.filter(([k]) => quote!.epayment_channels.includes(k)).map(([k, label, logo]) => (
                  <label key={k} className={`s-r flex cursor-pointer items-center gap-2 border px-2.5 py-2.5 text-xs font-semibold ${channel === k ? "border-[var(--s-primary)]" : "border-black/10"}`}>
                    <input type="radio" name="channel" checked={channel === k} onChange={() => setChannel(k)} style={{ accentColor: "var(--s-primary)" }} />
                    <BankLogo bank={logo} small />{label}
                  </label>
                ))}
              </div>
              <p className="mt-2 text-xs opacity-60">Kosongkan untuk memilih nanti di halaman pembayaran.</p>
            </div>
          )}
        </section>
      </div>

      <aside className="s-card h-fit p-5 lg:sticky lg:top-4">
        <h2 className="s-h mb-3 text-lg font-bold">Ringkasan ({cart.count} barang)</h2>
        <div className="space-y-3">
          {cart.lines.map((l, i) => {
            const p = data.products.find((x) => x.id === l.product_id);
            if (!p) return <div key={i} className="flex items-center justify-between text-sm text-rose-600">Produk sudah tidak dijual<button type="button" onClick={() => cart.setQty(i, 0)}><Trash2 size={15} /></button></div>;
            const img = p.variants.find((v) => v.name === l.variant)?.image || p.images[0];
            return (
              <div key={`${l.product_id}-${l.variant}`} className="flex gap-3">
                {img ? <img src={img} alt="" className="s-r h-14 w-14 shrink-0 object-cover" /> : <div className="s-r h-14 w-14 shrink-0 bg-black/5" />}
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold">{p.name}</p>
                  {l.variant && <p className="text-xs opacity-60">{l.variant}</p>}
                  <div className="mt-1 flex items-center">
                    <button type="button" onClick={() => cart.setQty(i, l.qty - 1 < p.min_purchase ? 0 : l.qty - 1)} className="flex h-6 w-6 items-center justify-center rounded-full border border-black/15" aria-label="Kurangi">{l.qty <= p.min_purchase ? <Trash2 size={11} /> : <Minus size={11} />}</button>
                    <span className="w-7 text-center text-xs font-semibold">{l.qty}</span>
                    <button type="button" onClick={() => cart.setQty(i, l.qty + 1)} className="flex h-6 w-6 items-center justify-center rounded-full border border-black/15" aria-label="Tambah"><Plus size={11} /></button>
                    <span className="ml-auto text-sm font-semibold">{rupiah(unitPrice(p, l.variant, l.qty) * l.qty)}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <div className="mt-4 flex gap-2">
          <label className="s-r flex flex-1 items-center gap-2 border border-black/15 bg-white px-3 text-sm"><Tag size={14} className="opacity-50" />
            <input value={form.coupon_code} onChange={set("coupon_code")} placeholder="Kode kupon" className="w-full bg-transparent py-2 uppercase outline-none" /></label>
          <button type="button" onClick={() => setCoupon(form.coupon_code.trim())} className="s-r border border-black/15 px-3 text-sm font-semibold">Pakai</button>
        </div>
        {coupon && quote?.coupon_error && <p className="mt-1 text-xs text-rose-600">{quote.coupon_error}</p>}
        {quote?.coupon && <p className="mt-1 text-xs text-emerald-700">Kupon {quote.coupon.code} dipakai.</p>}

        <div className="mt-4 space-y-1.5 border-t border-black/10 pt-4 text-sm">
          {quoteErr ? <p className="text-rose-600">{quoteErr}</p> : quote ? <>
            <div className="flex justify-between"><span>Subtotal</span><span>{rupiah(quote.subtotal)}</span></div>
            <div className="flex justify-between"><span>Ongkir</span><span>{region ? (quote.shipping ? rupiah(quote.shipping_cost) : "–") : "Pilih alamat"}</span></div>
            {quote.discount > 0 && <div className="flex justify-between text-emerald-700"><span>Diskon</span><span>-{rupiah(quote.discount)}</span></div>}
            {quote.cod_fee > 0 && <div className="flex justify-between"><span>Biaya COD</span><span>{rupiah(quote.cod_fee)}</span></div>}
            <div className="flex justify-between border-t border-black/10 pt-2 text-base font-bold"><span>Total</span><span style={{ color: "var(--s-primary)" }}>{rupiah(quote.total)}</span></div>
          </> : <p className="flex items-center gap-2 opacity-60"><Loader2 size={14} className="animate-spin" />Menghitung…</p>}
        </div>
        {err && <p className="mt-3 rounded-lg bg-rose-50 p-2.5 text-sm text-rose-700">{err}</p>}
        <button type="submit" disabled={busy || !!quoteErr || !quote || (!!region && !quote.shipping) || !quote.payment_methods.length} className="s-btn mt-4 flex w-full items-center justify-center gap-2 py-3.5 text-sm font-bold disabled:opacity-50">
          {busy && <Loader2 size={16} className="animate-spin" />}Buat Pesanan
        </button>
      </aside>
    </form>,
  );
}

export default function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  return <Suspense><Checkout slug={slug} /></Suspense>;
}
