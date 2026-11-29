"use client";
import {
  Box, Check, ChevronLeft, ChevronRight, Copy, Home, Leaf, MapPin, MessageCircle, Minus, Plus, Search, ShieldCheck, ShoppingBag, ShoppingCart, Star,
  Store as StoreIcon, Tag, Ticket, Trash2, Truck, UserRound, X, Zap,
} from "lucide-react";
import Link from "next/link";
import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { PAYMENT_LABEL, rupiah } from "@/lib/api";
import { buyerToken, CartLine, fontsHref, PublicStore, StoreProduct, StoreSection, StoreStyle, themeVars, unitPrice, useCart } from "@/lib/store";

/* ── Shared bits ─────────────────────────────────────────────────────────────── */

const ICONS = { truck: Truck, shield: ShieldCheck, chat: MessageCircle, leaf: Leaf, box: Box, star: Star, tag: Tag } as const;
const waLink = (phone: string, text = "") => {
  const d = phone.replace(/\D/g, "");
  return `https://wa.me/${d.startsWith("0") ? `62${d.slice(1)}` : d}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
};
const handle = (v: string) => v.replace(/^@/, "").replace(/^https?:\/\/(www\.)?[^/]+\//, "").replace(/\/$/, "");
const titleCase = (s: string) => s.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
const sold = (n: number) => (n >= 1000 ? `${(n / 1000).toLocaleString("id-ID", { maximumFractionDigits: 1 })}rb+` : String(n));
const off = (p: StoreProduct) => (p.sale_price && p.price > p.sale_price ? Math.round((1 - p.sale_price / p.price) * 100) : 0);
const gradient = (a?: string, b?: string) => `linear-gradient(120deg, ${a || "var(--s-primary)"} 0%, ${b || a || "var(--s-primary)"} 100%)`;

/** Base styles every store page shares; all colors come from the theme variables. */
const CSS = `
.s-h{font-family:var(--s-heading)}.s-r{border-radius:var(--s-radius)}.s-rs{border-radius:calc(var(--s-radius) * .6)}
.s-btn{background:var(--s-primary);color:var(--s-on-primary);border-radius:calc(var(--s-radius) * .6);transition:filter .15s}.s-btn:hover{filter:brightness(1.07)}
.s-out{border:1.5px solid var(--s-primary);color:var(--s-primary);border-radius:calc(var(--s-radius) * .6);background:color-mix(in srgb,var(--s-primary) 6%,transparent)}
.s-card{background:var(--s-surface)}.s-tint{background:color-mix(in srgb,var(--s-primary) 8%,var(--s-surface))}
.s-c-border{border:1px solid color-mix(in srgb,var(--s-text) 10%,transparent)}.s-c-shadow{box-shadow:0 1px 2px rgba(0,0,0,.04),0 6px 20px -10px rgba(0,0,0,.18)}
.s-lift{transition:transform .15s,box-shadow .15s}.s-lift:hover{transform:translateY(-2px);box-shadow:0 10px 28px -12px rgba(0,0,0,.28)}
.s-muted{color:color-mix(in srgb,var(--s-text) 55%,transparent)}.s-line{border-color:color-mix(in srgb,var(--s-text) 9%,transparent)}
.s-noscroll{scrollbar-width:none}.s-noscroll::-webkit-scrollbar{display:none}
/* Butik: airy, no card chrome, square buttons, tracked headings */
[data-store=butik] .s-btn,[data-store=butik] .s-out{border-radius:0;text-transform:uppercase;letter-spacing:.14em;font-size:.75rem}
[data-store=butik] .s-c-border,[data-store=butik] .s-c-shadow{box-shadow:none;border:0}
/* Modern: soft floating cards, pill buttons */
[data-store=modern] .s-btn,[data-store=modern] .s-out{border-radius:999px}
[data-store=modern] .s-pc{border-radius:20px;box-shadow:0 2px 6px rgba(0,0,0,.04),0 14px 34px -18px rgba(0,0,0,.28);border:0}
/* Bold: heavy lines, offset shadows, uppercase */
[data-store=bold] .s-h{text-transform:uppercase;letter-spacing:-.01em;font-weight:900}
[data-store=bold] .s-btn{border-radius:0;text-transform:uppercase;font-weight:900;box-shadow:3px 3px 0 var(--s-text)}
[data-store=bold] .s-out{border-radius:0;text-transform:uppercase;font-weight:900;border-width:2px}
[data-store=bold] .s-pc{border:2px solid var(--s-text)!important;border-radius:0!important;box-shadow:4px 4px 0 var(--s-text)}
[data-store=bold] .s-pc:hover{transform:translate(-2px,-2px);box-shadow:6px 6px 0 var(--s-text)}`;

const StoreStyleCtx = createContext<StoreStyle>("marketplace");

export type StoreCtx = { data: PublicStore; preview: boolean; href: (path?: string) => string; cardClass: string; style: StoreStyle };

export function storeCtx(data: PublicStore, preview: boolean): StoreCtx {
  const t = data.store.theme;
  return {
    data, preview,
    href: (path = "") => `/toko/${data.store.slug}${path}${preview ? `${path.includes("?") ? "&" : "?"}preview=1` : ""}`,
    cardClass: t.card === "shadow" ? "s-c-shadow" : t.card === "border" ? "s-c-border" : "",
    style: t.style ?? "marketplace",
  };
}

/* ── Page shell: announcement, header, footer, cart drawer ───────────────────── */

export function StoreShell({ ctx, children, query = "", onSearch, cart, onCheckout, hideFloat }: {
  ctx: StoreCtx; children: React.ReactNode; query?: string; onSearch?: (q: string) => void; cart: ReturnType<typeof useCart>; onCheckout: () => void; hideFloat?: boolean;
}) {
  const { data, href } = ctx;
  const { store } = data;
  const t = store.theme;
  const [q, setQ] = useState(query);
  const [drawer, setDrawer] = useState(false);
  useEffect(() => setQ(query), [query]);
  useEffect(() => {
    const open = () => setDrawer(true);
    window.addEventListener("store:cart", open);
    return () => window.removeEventListener("store:cart", open);
  }, []);
  const announce = store.sections.find((s) => s.enabled !== false && s.type === "announcement" && s.text);
  const submit = (e: React.FormEvent) => { e.preventDefault(); onSearch?.(q.trim()); };

  return (
    <StoreStyleCtx.Provider value={ctx.style}>
    <div data-store={ctx.style} style={{ ...themeVars(t), background: "var(--s-bg)", color: "var(--s-text)", fontFamily: "var(--s-font)" }} className="flex min-h-screen flex-col overflow-x-clip text-[15px]">
      {/* eslint-disable-next-line @next/next/no-page-custom-font */}
      <link rel="stylesheet" href={fontsHref(t)} />
      <style>{CSS}</style>
      {announce && (
        <div className="px-4 py-2 text-center text-[12.5px] font-medium" style={{ background: announce.background || "var(--s-primary)", color: announce.background ? undefined : "var(--s-on-primary)" }}>
          {announce.link ? <a href={announce.link} className="underline-offset-2 hover:underline">{announce.text}</a> : announce.text}
        </div>
      )}
      <StoreHeader ctx={ctx} q={q} setQ={setQ} submit={submit} count={cart.count} openCart={() => setDrawer(true)} />

      <main className="flex-1">{children}</main>

      <Footer ctx={ctx} />

      {store.settings.floating_whatsapp !== false && !hideFloat && (
        <Link href={href("/akun?tab=chat")} title={`Chat ${store.name}`}
          className="fixed bottom-5 right-5 z-30 flex h-14 w-14 items-center justify-center rounded-full shadow-lg transition hover:scale-105" style={{ background: "var(--s-primary)", color: "var(--s-on-primary)" }} aria-label="Chat dengan toko">
          <MessageCircle size={26} />
        </Link>
      )}
      {drawer && <CartDrawer ctx={ctx} cart={cart} onClose={() => setDrawer(false)} onCheckout={() => { setDrawer(false); onCheckout(); }} />}
    </div>
    </StoreStyleCtx.Provider>
  );
}

/** Header per style: marketplace (big search), butik (centered logo), modern (pill search), bold (black bar). */
function StoreHeader({ ctx, q, setQ, submit, count, openCart }: { ctx: StoreCtx; q: string; setQ: (v: string) => void; submit: (e: React.FormEvent) => void; count: number; openCart: () => void }) {
  const { data, href, style } = ctx;
  const { store } = data;
  const [searching, setSearching] = useState(false);
  const logo = (size = "h-10 w-10", light = false) => store.settings.logo ? <img src={store.settings.logo} alt="" className={`${size} rounded-full object-cover`} /> : (
    <span className={`s-h flex ${size} shrink-0 items-center justify-center rounded-full text-base font-bold`} style={{ background: light ? "var(--s-accent)" : "var(--s-primary)", color: light ? "var(--s-on-accent)" : "var(--s-on-primary)" }}>{store.name.slice(0, 1).toUpperCase()}</span>
  );
  const [signedIn, setSignedIn] = useState(false);
  useEffect(() => { setSignedIn(!ctx.preview && !!buyerToken(store.slug)); }, [ctx.preview, store.slug]);
  const cartBtn = (light = false) => (<>
    <Link href={href("/akun")} className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${light ? "hover:bg-white/10" : "hover:bg-black/5"}`} aria-label={signedIn ? "Akun saya" : "Masuk / Daftar"} title={signedIn ? "Akun saya" : "Masuk / Daftar"}>
      <UserRound size={21} />
      {signedIn && <span className="absolute bottom-1.5 right-1.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-emerald-500" />}
    </Link>
    <button onClick={openCart} className={`relative flex h-10 w-10 shrink-0 items-center justify-center rounded-full ${light ? "hover:bg-white/10" : "hover:bg-black/5"}`} aria-label="Keranjang">
      {style === "butik" ? <ShoppingBag size={21} /> : <ShoppingCart size={22} />}
      {count > 0 && <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-bold" style={{ background: light ? "var(--s-accent)" : "var(--s-primary)", color: light ? "var(--s-on-accent)" : "var(--s-on-primary)" }}>{count > 99 ? "99+" : count}</span>}
    </button>
  </>);
  const cats = (cls: string, linkCls: string) => data.categories.length > 0 && (
    <nav className={`s-noscroll mx-auto flex max-w-[1760px] overflow-x-auto px-4 sm:px-6 lg:px-[4vw] ${cls}`}>
      <Link href={href()} className={`shrink-0 ${linkCls}`}>Beranda</Link>
      {data.categories.map((c) => <Link key={c} href={href(`?kategori=${encodeURIComponent(c)}`)} className={`shrink-0 whitespace-nowrap ${linkCls}`}>{c}</Link>)}
    </nav>
  );

  if (style === "butik") return (
    <header className="s-line sticky top-0 z-30 border-b" style={{ background: "color-mix(in srgb, var(--s-bg) 94%, transparent)", backdropFilter: "blur(8px)" }}>
      <div className="mx-auto grid max-w-[1760px] grid-cols-[1fr_auto_1fr] items-center px-4 sm:px-6 lg:px-[4vw] py-4">
        <button onClick={() => setSearching(!searching)} className="flex h-10 w-10 items-center justify-center" aria-label="Cari"><Search size={19} /></button>
        <Link href={href()} className="flex min-w-0 flex-col items-center text-center">
          <span className="s-h truncate text-xl font-semibold tracking-wide sm:text-2xl">{store.name}</span>
          {store.settings.tagline && <span className="s-muted hidden text-[11px] uppercase tracking-[.2em] sm:block">{store.settings.tagline}</span>}
        </Link>
        <div className="flex justify-end">{cartBtn()}</div>
      </div>
      {(searching || q) && (
        <form onSubmit={submit} className="mx-auto max-w-xl px-4 pb-3"><input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Cari produk…" className="s-line w-full border-b bg-transparent py-2 text-center text-sm outline-none" /></form>
      )}
      {cats("justify-center gap-7 pb-3 text-[12px] uppercase tracking-[.16em]", "s-muted hover:opacity-100")}
    </header>
  );

  if (style === "bold") return (
    <header className="sticky top-0 z-30" style={{ background: "var(--s-text)", color: "#fff" }}>
      <div className="mx-auto flex max-w-[1760px] flex-wrap items-center gap-x-3 gap-y-2.5 px-4 sm:flex-nowrap sm:px-6 lg:px-[4vw] py-3 sm:gap-5">
        <Link href={href()} className="mr-auto flex min-w-0 items-center gap-2.5 sm:mr-0 sm:shrink-0">{logo("h-10 w-10", true)}<span className="s-h max-w-[220px] truncate text-lg">{store.name}</span></Link>
        <form onSubmit={submit} className="flex h-10 min-w-0 flex-1 items-center border-2 border-white/80 bg-white/5 order-last basis-full sm:order-none sm:basis-0">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="CARI PRODUK" className="h-full min-w-0 flex-1 bg-transparent px-3 text-sm font-bold uppercase tracking-wider text-white outline-none placeholder:text-white/50" />
          <button type="submit" className="flex h-full items-center px-4" style={{ background: "var(--s-accent)", color: "var(--s-on-accent)" }} aria-label="Cari"><Search size={17} /></button>
        </form>
        {cartBtn(true)}
      </div>
      {cats("gap-6 pb-2.5 text-[12px] font-black uppercase tracking-wider", "opacity-70 hover:opacity-100")}
    </header>
  );

  if (style === "modern") return (
    <header className="sticky top-0 z-30 px-3 pt-3 sm:px-6 lg:px-[4vw]">
      <div className="s-card mx-auto max-w-[1760px] rounded-[22px] shadow-[0_10px_30px_-18px_rgba(0,0,0,.35)]">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2.5 px-4 py-2.5 sm:flex-nowrap sm:gap-5">
          <Link href={href()} className="mr-auto flex min-w-0 items-center gap-2.5 sm:mr-0 sm:shrink-0">{logo()}<span className="s-h max-w-[200px] truncate text-[17px] font-bold">{store.name}</span></Link>
          <form onSubmit={submit} className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-full px-4 order-last basis-full sm:order-none sm:basis-0" style={{ background: "color-mix(in srgb, var(--s-primary) 7%, var(--s-bg))" }}>
            <Search size={17} className="s-muted shrink-0" />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Mau cari apa hari ini?" className="h-full min-w-0 flex-1 bg-transparent text-sm outline-none" />
          </form>
          {cartBtn()}
        </div>
        {cats("gap-2 pb-3 text-[13px]", "rounded-full border s-line px-3 py-1 hover:opacity-80")}
      </div>
    </header>
  );

  return (
    <header className="s-card s-line sticky top-0 z-30 border-b">
      <div className="mx-auto flex max-w-[1760px] flex-wrap items-center gap-x-3 gap-y-2.5 px-4 sm:flex-nowrap sm:px-6 lg:px-[4vw] py-3 sm:gap-5">
        <Link href={href()} className="mr-auto flex min-w-0 items-center gap-2.5 sm:mr-0 sm:shrink-0">
          {logo()}
          <span className="min-w-0">
            <span className="s-h block max-w-[220px] truncate text-[17px] font-bold leading-tight">{store.name}</span>
            {store.settings.tagline && <span className="s-muted block max-w-[220px] truncate text-xs">{store.settings.tagline}</span>}
          </span>
        </Link>
        <form onSubmit={submit} className="s-line flex h-10 min-w-0 flex-1 items-center overflow-hidden rounded-lg border-2 order-last basis-full sm:order-none sm:basis-0" style={{ borderColor: "var(--s-primary)" }}>
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Cari di ${store.name}`} className="h-full min-w-0 flex-1 bg-transparent px-3 text-sm outline-none" />
          <button type="submit" className="flex h-full items-center px-4" style={{ background: "var(--s-primary)", color: "var(--s-on-primary)" }} aria-label="Cari"><Search size={17} /></button>
        </form>
        {cartBtn()}
      </div>
      {cats("gap-5 pb-2.5 text-[13px]", "s-muted hover:opacity-100")}
    </header>
  );
}

function Footer({ ctx }: { ctx: StoreCtx }) {
  const { store, payment_methods, origin, watermark } = ctx.data;
  const s = store.settings;
  const social = [
    s.instagram && ["Instagram", `https://instagram.com/${handle(s.instagram)}`],
    s.tiktok && ["TikTok", `https://tiktok.com/@${handle(s.tiktok)}`],
    s.facebook && ["Facebook", `https://facebook.com/${handle(s.facebook)}`],
    s.whatsapp && ["WhatsApp", waLink(s.whatsapp)],
  ].filter(Boolean) as [string, string][];
  return (
    <footer className={`s-line mt-12 border-t ${ctx.style === "bold" ? "" : "s-card"} ${ctx.style === "butik" ? "text-center" : ""}`} style={ctx.style === "bold" ? { background: ctx.data.store.theme.text, color: "#fff", ["--s-text" as string]: "#ffffff" } : undefined}>
      <div className="mx-auto grid max-w-[1760px] gap-8 px-4 sm:px-6 lg:px-[4vw] py-10 text-sm sm:grid-cols-2 lg:grid-cols-4">
        <div className="lg:col-span-2">
          <p className="s-h text-base font-bold">{store.name}</p>
          {(s.seo_description || s.tagline) && <p className="s-muted mt-2 max-w-md leading-relaxed">{s.seo_description || s.tagline}</p>}
          {s.address && <p className="s-muted mt-3 flex gap-2"><MapPin size={15} className="mt-0.5 shrink-0" />{s.address}</p>}
        </div>
        <div>
          <p className="mb-3 font-semibold">Pembayaran & Pengiriman</p>
          <ul className="s-muted space-y-1.5">
            {payment_methods.map((m) => <li key={m}>{(PAYMENT_LABEL[m] ?? m).replace("Reguler — ", "")}</li>)}
            {origin && <li>Dikirim dari {titleCase(origin)}</li>}
          </ul>
        </div>
        {social.length > 0 && (
          <div>
            <p className="mb-3 font-semibold">Ikuti Kami</p>
            <ul className="space-y-1.5">{social.map(([l, u]) => <li key={l}><a href={ctx.preview ? undefined : u} target="_blank" rel="noreferrer" className="s-muted hover:underline">{l}</a></li>)}</ul>
          </div>
        )}
      </div>
      <div className="s-line s-muted border-t px-4 py-4 text-center text-xs">
        © {new Date().getFullYear()} {store.name}{watermark && <> · Dibuat dengan <a href="https://pesaninn.my.id" target="_blank" rel="noreferrer" className="font-semibold underline">Pesanin</a></>}
      </div>
    </footer>
  );
}

/* ── Home: blocks in the seller's order, or search / category results ───────── */

export function Storefront({ data, preview = false, onCheckout }: { data: PublicStore; preview?: boolean; onCheckout?: () => void }) {
  const ctx = storeCtx(data, preview);
  const cart = useCart(preview ? `preview-${data.store.slug}` : data.store.slug);
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string | null>(null);
  useEffect(() => {
    const read = () => { const p = new URLSearchParams(location.search); setQ(p.get("q") ?? ""); setCat(p.get("kategori")); };
    read();
    window.addEventListener("popstate", read);
    // Category links are Next links on the same page: pick up the new query after client navigation.
    const t = setInterval(() => { const p = new URLSearchParams(location.search); setCat((c) => (c === p.get("kategori") ? c : p.get("kategori"))); setQ((v) => (v === (p.get("q") ?? "") ? v : p.get("q") ?? "")); }, 300);
    return () => { window.removeEventListener("popstate", read); clearInterval(t); };
  }, []);
  const search = (v: string) => {
    setQ(v); setCat(null);
    const u = new URL(location.href);
    u.searchParams.delete("kategori");
    if (v) u.searchParams.set("q", v); else u.searchParams.delete("q");
    history.pushState(null, "", u);
    window.scrollTo({ top: 0 });
  };
  const sections = data.store.sections.filter((s) => s.enabled !== false && s.type !== "announcement");
  const results = !!(q || cat);

  return (
    <StoreShell ctx={ctx} cart={cart} query={q} onSearch={search} onCheckout={() => (preview ? undefined : onCheckout?.())}>
      {results ? <Results ctx={ctx} q={q} cat={cat} onClear={() => search("")} /> : (
        <div className="space-y-4 pb-4 sm:space-y-6">
          {sections.map((s, i) => (
            <div key={s.id} style={s.background ? { background: s.background } : undefined} className={s.background ? "py-6" : i === 0 && s.type !== "slider" && s.type !== "hero" ? "pt-5" : ""}>
              <Block s={s} ctx={ctx} />
            </div>
          ))}
          {!sections.some((s) => s.type === "products") && <ProductBlock ctx={ctx} s={{ id: "all", type: "products", enabled: true, title: "Semua Produk", source: "all", limit: 40, show_sort: true }} />}
        </div>
      )}
    </StoreShell>
  );
}

const wrap = "mx-auto max-w-[1760px] px-4 sm:px-6 lg:px-[4vw]";

function Heading({ title, right }: { title?: string; right?: React.ReactNode }) {
  const style = useContext(StoreStyleCtx);
  if (!title && !right) return null;
  if (style === "butik") return (
    <div className="mb-6 text-center">
      {title && <h2 className="s-h text-xl font-semibold uppercase tracking-[.18em] sm:text-2xl">{title}</h2>}
      <span className="mx-auto mt-3 block h-px w-12" style={{ background: "var(--s-text)", opacity: 0.4 }} />
      {right && <div className="mt-4 flex justify-center">{right}</div>}
    </div>
  );
  if (style === "bold") return (
    <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
      {title && <h2 className="s-h border-l-[6px] pl-3 text-2xl leading-none sm:text-3xl" style={{ borderColor: "var(--s-accent)" }}>{title}</h2>}
      {right}
    </div>
  );
  return (
    <div className="mb-3 flex items-end justify-between gap-3">
      {title && <h2 className="s-h text-lg font-bold sm:text-xl">{title}</h2>}
      {right}
    </div>
  );
}

function Block({ s, ctx }: { s: StoreSection; ctx: StoreCtx }) {
  const { data, cardClass } = ctx;
  switch (s.type) {
    case "slider": return <Slider s={s} ctx={ctx} />;
    case "hero": return <Hero s={s} ctx={ctx} />;
    case "banners": return (
      <section className={wrap}>
        <div className={`grid gap-3 ${(s.items?.length ?? 0) >= 3 ? "sm:grid-cols-3" : "sm:grid-cols-2"}`}>
          {(s.items ?? []).map((b, k) => {
            const inner = (
              <div className="s-r relative flex aspect-[2.4/1] items-center overflow-hidden p-5 sm:p-6" style={{ background: b.image ? `linear-gradient(90deg, rgba(0,0,0,.62) 0%, rgba(0,0,0,.28) 50%, rgba(0,0,0,0) 80%), center 30%/cover url(${b.image}), ${gradient(b.bg, b.bg2)}` : gradient(b.bg, b.bg2) }}>
                {(b.title || b.subtitle) && <div className="relative max-w-[75%]" style={{ color: b.image ? "#fff" : "#fff", textShadow: b.image ? "0 1px 10px rgba(0,0,0,.5)" : undefined }}>
                  <p className="s-h text-lg font-bold leading-tight sm:text-2xl">{b.title}</p>
                  {b.subtitle && <p className="mt-1 text-sm opacity-90">{b.subtitle}</p>}
                </div>}
              </div>
            );
            return b.link ? <a key={k} href={b.link} className="s-lift block">{inner}</a> : <div key={k}>{inner}</div>;
          })}
        </div>
      </section>
    );
    case "categories": return <Categories s={s} ctx={ctx} />;
    case "flash_sale": return <FlashSale s={s} ctx={ctx} />;
    case "products": return <ProductBlock s={s} ctx={ctx} />;
    case "vouchers": return <Vouchers s={s} ctx={ctx} />;
    case "usp": return (
      <section className={wrap}>
        <div className={`s-card s-r grid grid-cols-1 overflow-hidden min-[400px]:grid-cols-2 ${cardClass} ${(s.items?.length ?? 0) >= 4 ? "lg:grid-cols-4" : "sm:grid-cols-3"}`}>
          {(s.items ?? []).map((i, k) => {
            const Icon = ICONS[(i.icon ?? "star") as keyof typeof ICONS] ?? Star;
            return (
              <div key={k} className="flex items-center gap-3 px-3.5 py-2.5 min-[400px]:py-3.5 sm:p-4">
                <span className="flex h-9 w-9 shrink-0 sm:h-10 sm:w-10 items-center justify-center rounded-full" style={{ background: "color-mix(in srgb, var(--s-primary) 12%, transparent)", color: "var(--s-primary)" }}><Icon size={19} /></span>
                <div className="min-w-0"><p className="text-sm font-bold leading-tight">{i.title}</p><p className="s-muted mt-0.5 text-xs leading-tight">{i.text}</p></div>
              </div>
            );
          })}
        </div>
      </section>
    );
    case "image_text": {
      const img = s.image || data.products.find((p) => p.images[0])?.images[0];
      return (
        <section className={wrap}>
          <div className={`s-card s-r grid items-center overflow-hidden md:grid-cols-2 ${cardClass}`}>
            {img ? <img src={img} alt="" className={`aspect-[4/3] h-full w-full object-cover ${s.reverse ? "md:order-2" : ""}`} /> : <div className="s-tint aspect-[4/3]" />}
            <div className="p-6 sm:p-10">
              <h2 className="s-h text-2xl font-bold sm:text-3xl">{s.title}</h2>
              <p className="s-muted mt-3 whitespace-pre-line leading-relaxed">{s.text}</p>
              {s.button && <a href={s.link || "#produk"} className="s-btn mt-6 inline-block px-6 py-2.5 text-sm font-bold">{s.button}</a>}
            </div>
          </div>
        </section>
      );
    }
    case "text": return (
      <section className={`${wrap} ${s.align === "center" ? "text-center" : ""}`}>
        <div className="mx-auto max-w-3xl py-4">
          {s.title && <h2 className="s-h mb-3 text-2xl font-bold">{s.title}</h2>}
          <p className="whitespace-pre-line leading-relaxed opacity-85">{s.text}</p>
        </div>
      </section>
    );
    case "video": {
      const id = /(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/.exec(s.video ?? "")?.[1];
      if (!id) return null;
      return (
        <section className={wrap}>
          <Heading title={s.title} />
          <div className="s-r aspect-video overflow-hidden bg-black"><iframe src={`https://www.youtube-nocookie.com/embed/${id}`} title={s.title || "Video"} className="h-full w-full" allow="encrypted-media; picture-in-picture" allowFullScreen /></div>
        </section>
      );
    }
    case "testimonials":
      if (!s.items?.length) return null;
      return (
        <section className={wrap}>
          <Heading title={s.title} />
          <div className="grid gap-3 md:grid-cols-3">
            {s.items.map((i, k) => (
              <figure key={k} className={`s-card s-r p-5 ${cardClass}`}>
                <div className="flex gap-0.5 text-amber-400">{Array.from({ length: i.rating ?? 5 }, (_, n) => <Star key={n} size={14} fill="currentColor" />)}</div>
                <blockquote className="mt-2.5 text-sm leading-relaxed">“{i.text}”</blockquote>
                <figcaption className="mt-3 flex items-center gap-2 text-sm font-semibold">
                  {i.image ? <img src={i.image} alt="" className="h-7 w-7 rounded-full object-cover" /> : <span className="s-tint flex h-7 w-7 items-center justify-center rounded-full text-xs" style={{ color: "var(--s-primary)" }}>{(i.name ?? "?").slice(0, 1)}</span>}
                  {i.name}
                </figcaption>
              </figure>
            ))}
          </div>
        </section>
      );
    case "about": return (
      <section className={wrap}>
        <div className={`s-card s-r mx-auto max-w-3xl p-6 text-center sm:p-10 ${cardClass}`}>
          <h2 className="s-h text-2xl font-bold">{s.title}</h2>
          <p className="s-muted mt-3 whitespace-pre-line leading-relaxed">{s.text}</p>
        </div>
      </section>
    );
    case "faq":
      if (!s.items?.length) return null;
      return (
        <section className="mx-auto max-w-3xl px-4">
          <Heading title={s.title} />
          <div className={`s-card s-r s-line divide-y overflow-hidden ${cardClass}`}>
            {s.items.map((i, k) => (
              <details key={k} className="group s-line px-5 py-4">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-semibold">{i.q}<Plus size={16} className="shrink-0 transition group-open:rotate-45" /></summary>
                <p className="s-muted mt-2 whitespace-pre-line text-sm leading-relaxed">{i.a}</p>
              </details>
            ))}
          </div>
        </section>
      );
    case "contact": {
      const st = data.store.settings;
      const rows = [
        st.whatsapp && ["WhatsApp", st.whatsapp, waLink(st.whatsapp)], st.instagram && ["Instagram", `@${handle(st.instagram)}`, `https://instagram.com/${handle(st.instagram)}`],
        st.tiktok && ["TikTok", `@${handle(st.tiktok)}`, `https://tiktok.com/@${handle(st.tiktok)}`], st.facebook && ["Facebook", handle(st.facebook), `https://facebook.com/${handle(st.facebook)}`],
      ].filter(Boolean) as [string, string, string][];
      if (!rows.length && !st.address) return null;
      return (
        <section className="mx-auto max-w-3xl px-4 text-center">
          <Heading title={s.title} />
          <div className="flex flex-wrap justify-center gap-2">
            {rows.map(([l, v, u]) => <a key={l} href={ctx.preview ? undefined : u} target="_blank" rel="noreferrer" className={`s-card s-rs px-4 py-2.5 text-sm ${cardClass}`}><span className="s-muted">{l}</span> <b>{v}</b></a>)}
          </div>
          {st.address && <p className="s-muted mt-3 flex justify-center gap-2 text-sm"><MapPin size={15} className="mt-0.5" />{st.address}</p>}
        </section>
      );
    }
    default: return null;
  }
}

function Slider({ s, ctx }: { s: StoreSection; ctx: StoreCtx }) {
  const slides = s.items ?? [];
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (slides.length < 2 || paused) return;
    const t = setInterval(() => setI((x) => (x + 1) % slides.length), 5000);
    return () => clearInterval(t);
  }, [slides.length, paused]);
  if (!slides.length) return null;
  return (
    <section className={`${wrap} pt-4`} onMouseEnter={() => setPaused(true)} onMouseLeave={() => setPaused(false)}>
      <div className="s-r relative overflow-hidden">
        <div className="flex transition-transform duration-500 ease-out" style={{ transform: `translateX(-${(i % slides.length) * 100}%)` }}>
          {slides.map((b, k) => (
            <a key={k} href={b.link || (ctx.preview ? undefined : "#produk")} className="block w-full shrink-0">
              <div className="relative flex aspect-[16/10] w-full items-center overflow-hidden min-[480px]:aspect-[2/1] sm:aspect-[3.2/1]" style={{ background: b.image ? `linear-gradient(90deg, rgba(0,0,0,.62) 0%, rgba(0,0,0,.28) 50%, rgba(0,0,0,0) 80%), center 30%/cover url(${b.image}), ${gradient(b.bg, b.bg2)}` : gradient(b.bg, b.bg2) }}>
                {!b.image && <><div className="absolute -right-16 -top-20 h-64 w-64 rounded-full bg-white/10" /><div className="absolute -bottom-24 right-24 h-56 w-56 rounded-full bg-white/10" /></>}
                {(b.title || b.subtitle) && (
                  <div className="relative max-w-[85%] px-5 text-white sm:max-w-[60%] sm:px-12" style={{ textShadow: b.image ? "0 1px 12px rgba(0,0,0,.45)" : undefined }}>
                    <p className="s-h text-lg font-extrabold leading-tight min-[400px]:text-xl sm:text-4xl">{b.title}</p>
                    {b.subtitle && <p className="mt-1.5 text-xs opacity-90 sm:mt-3 sm:text-base">{b.subtitle}</p>}
                    {b.button && <span className="mt-3 inline-block rounded-full bg-white px-4 py-1.5 text-xs font-bold sm:mt-5 sm:px-6 sm:py-2.5 sm:text-sm" style={{ color: b.image ? "#111" : b.bg || "var(--s-primary)" }}>{b.button}</span>}
                  </div>
                )}
              </div>
            </a>
          ))}
        </div>
        {slides.length > 1 && <>
          <button onClick={() => setI((x) => (x - 1 + slides.length) % slides.length)} className="absolute left-2 top-1/2 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/80 text-slate-800 shadow sm:flex" aria-label="Sebelumnya"><ChevronLeft size={18} /></button>
          <button onClick={() => setI((x) => (x + 1) % slides.length)} className="absolute right-2 top-1/2 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/80 text-slate-800 shadow sm:flex" aria-label="Berikutnya"><ChevronRight size={18} /></button>
          <div className="absolute bottom-3 left-1/2 flex -translate-x-1/2 gap-1.5">
            {slides.map((_, k) => <button key={k} onClick={() => setI(k)} className={`h-1.5 rounded-full transition-all ${k === i % slides.length ? "w-5 bg-white" : "w-1.5 bg-white/55"}`} aria-label={`Slide ${k + 1}`} />)}
          </div>
        </>}
      </div>
    </section>
  );
}

function Hero({ s, ctx }: { s: StoreSection; ctx: StoreCtx }) {
  const img = s.image || ctx.data.products.find((p) => p.images[0])?.images[0];
  const layout = s.layout ?? ctx.data.store.theme.hero ?? "split";
  const btn = s.button && <a href={s.link || "#produk"} className="s-btn mt-6 inline-block px-7 py-3 text-sm font-bold">{s.button}</a>;
  if (layout === "full") return (
    <section className="relative flex min-h-[360px] items-center justify-center overflow-hidden px-4 py-16 text-center text-white sm:min-h-[480px]"
      style={{ background: img ? `linear-gradient(rgba(0,0,0,.42),rgba(0,0,0,.42)), center/cover url(${img})` : gradient() }}>
      <div className="max-w-2xl">
        <h1 className="s-h text-3xl font-bold leading-tight sm:text-5xl">{s.title}</h1>
        {s.subtitle && <p className="mt-4 text-base opacity-90 sm:text-lg">{s.subtitle}</p>}
        {s.button && <a href={s.link || "#produk"} className="mt-7 inline-block bg-white px-8 py-3 text-sm font-bold text-slate-900" style={{ borderRadius: "calc(var(--s-radius) * .6)" }}>{s.button}</a>}
      </div>
    </section>
  );
  if (layout === "center") return (
    <section className={`${wrap} py-12 text-center sm:py-16`}>
      <h1 className="s-h mx-auto max-w-3xl text-3xl font-bold leading-tight sm:text-5xl">{s.title}</h1>
      {s.subtitle && <p className="s-muted mx-auto mt-4 max-w-xl text-base sm:text-lg">{s.subtitle}</p>}
      {btn}
    </section>
  );
  return (
    <section className={`${wrap} pt-4`}>
      <div className={`s-card s-r grid items-center overflow-hidden md:grid-cols-2 ${ctx.cardClass}`}>
        <div className="p-7 sm:p-12">
          <h1 className="s-h text-3xl font-bold leading-tight sm:text-[42px]">{s.title}</h1>
          {s.subtitle && <p className="s-muted mt-4 text-base sm:text-lg">{s.subtitle}</p>}
          {btn}
        </div>
        {img ? <img src={img} alt="" className="aspect-[4/3] h-full w-full object-cover" /> : <div className="s-tint aspect-[4/3]" />}
      </div>
    </section>
  );
}

function Categories({ s, ctx }: { s: StoreSection; ctx: StoreCtx }) {
  const { data, href, cardClass } = ctx;
  if (!data.categories.length) return null;
  const cover = (c: string) => data.products.find((p) => p.category === c && p.images[0])?.images[0];
  const style = s.style ?? "icons";
  return (
    <section className={wrap}>
      <div className={`s-card s-r p-4 sm:p-5 ${cardClass}`}>
        <Heading title={s.title} />
        {style === "chips" ? (
          <div className="flex flex-wrap gap-2">
            {data.categories.map((c) => <Link key={c} href={href(`?kategori=${encodeURIComponent(c)}`)} className="s-line rounded-full border px-4 py-2 text-sm font-semibold hover:opacity-80">{c}</Link>)}
          </div>
        ) : style === "tiles" ? (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
            {data.categories.map((c) => (
              <Link key={c} href={href(`?kategori=${encodeURIComponent(c)}`)} className="s-r s-lift relative block aspect-[4/3] overflow-hidden" style={{ background: cover(c) ? `center/cover url(${cover(c)})` : gradient() }}>
                <span className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent" />
                <span className="s-h absolute bottom-3 left-3 text-base font-bold text-white">{c}</span>
              </Link>
            ))}
          </div>
        ) : (
          <div className="s-noscroll grid auto-cols-[76px] grid-flow-col gap-2 overflow-x-auto sm:auto-cols-auto sm:grid-flow-row sm:grid-cols-6 lg:grid-cols-8">
            {data.categories.map((c) => (
              <Link key={c} href={href(`?kategori=${encodeURIComponent(c)}`)} className="group flex flex-col items-center gap-2 rounded-lg p-1.5 text-center hover:bg-black/[.03]">
                <span className="s-tint flex h-14 w-14 items-center justify-center overflow-hidden rounded-2xl">
                  {cover(c) ? <img src={cover(c)} alt="" className="h-full w-full object-cover transition group-hover:scale-105" /> : <span className="s-h text-lg font-bold" style={{ color: "var(--s-primary)" }}>{c.slice(0, 1)}</span>}
                </span>
                <span className="line-clamp-2 text-xs leading-tight">{c}</span>
              </Link>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}

/** Time left until `ends` (or the end of today, so a daily flash sale never runs out). */
function useCountdown(ends?: string) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => { setNow(Date.now()); const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  const day = now === null ? 0 : new Date(now).getDate();
  const end = useMemo(() => {
    if (ends) return new Date(ends).getTime();
    const d = new Date(); d.setHours(23, 59, 59, 999); return d.getTime();
  }, [ends, day]); // eslint-disable-line react-hooks/exhaustive-deps
  const left = Math.max(0, end - (now ?? end));
  return { left, ready: now !== null, parts: [Math.floor(left / 3.6e6), Math.floor(left / 6e4) % 60, Math.floor(left / 1e3) % 60].map((n) => String(n).padStart(2, "0")) };
}

function FlashSale({ s, ctx }: { s: StoreSection; ctx: StoreCtx }) {
  const { data, cardClass } = ctx;
  const { left, ready, parts } = useCountdown(s.ends_at);
  const picked = s.product_ids?.length ? s.product_ids.map((id) => data.products.find((p) => p.id === id)).filter(Boolean) as StoreProduct[] : [];
  const list = (picked.length ? picked : data.products.filter((p) => off(p) > 0).sort((a, b) => off(b) - off(a))).slice(0, s.limit ?? 10);
  if (!list.length || (ready && s.ends_at && left <= 0 && !ctx.preview)) return null;
  return (
    <section className={wrap}>
      <div className={`s-card s-r overflow-hidden ${cardClass}`}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3" style={{ background: gradient("var(--s-primary)", "color-mix(in srgb, var(--s-primary) 65%, var(--s-accent))"), color: "var(--s-on-primary)" }}>
          <p className="s-h flex items-center gap-1.5 text-lg font-extrabold italic tracking-tight"><Zap size={20} fill="currentColor" />{s.title || "Flash Sale"}</p>
          <div className="flex items-center gap-1 text-sm font-bold">
            <span className="mr-1 text-xs font-medium opacity-90">Berakhir dalam</span>
            {parts.map((p, k) => <span key={k} className="flex items-center gap-1">{k > 0 && ":"}<span className="min-w-[28px] rounded bg-black/80 px-1.5 py-0.5 text-center tabular-nums text-white">{p}</span></span>)}
          </div>
        </div>
        <Row ctx={ctx} products={list} flash />
      </div>
    </section>
  );
}

function Vouchers({ s, ctx }: { s: StoreSection; ctx: StoreCtx }) {
  const [copied, setCopied] = useState<string | null>(null);
  const items = (s.items ?? []).filter((v) => v.code);
  if (!items.length) return null;
  return (
    <section className={wrap}>
      <Heading title={s.title} />
      <div className="s-noscroll flex gap-3 overflow-x-auto pb-1">
        {items.map((v, k) => (
          <div key={k} className={`s-card s-rs relative flex min-w-[270px] items-stretch overflow-hidden ${ctx.cardClass || "s-c-border"}`}>
            <div className="flex w-20 shrink-0 flex-col items-center justify-center gap-1 p-2 text-center" style={{ background: "var(--s-primary)", color: "var(--s-on-primary)" }}>
              <Ticket size={22} /><span className="text-[10px] font-bold uppercase leading-tight">Voucher</span>
            </div>
            <div className="flex min-w-0 flex-1 items-center gap-2 p-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-bold">{v.title}</p>
                {v.text && <p className="s-muted truncate text-xs">{v.text}</p>}
                <p className="mt-1 font-mono text-xs font-bold tracking-wider" style={{ color: "var(--s-primary)" }}>{v.code}</p>
              </div>
              <button onClick={() => { navigator.clipboard?.writeText(v.code!); setCopied(v.code!); setTimeout(() => setCopied(null), 1500); }} className="s-btn flex shrink-0 items-center gap-1 px-3 py-1.5 text-xs font-bold">
                {copied === v.code ? <Check size={13} /> : <Copy size={13} />}{copied === v.code ? "Tersalin" : "Salin"}
              </button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

const SORTS = [["", "Terkait"], ["newest", "Terbaru"], ["bestseller", "Terlaris"], ["price_asc", "Harga ↑"], ["price_desc", "Harga ↓"]] as const;
function sortProducts(list: StoreProduct[], sort: string) {
  const a = [...list];
  if (sort === "newest") a.sort((x, y) => (y.created_at ?? "").localeCompare(x.created_at ?? ""));
  if (sort === "bestseller") a.sort((x, y) => y.sold - x.sold);
  if (sort === "price_asc") a.sort((x, y) => x.selling_price - y.selling_price);
  if (sort === "price_desc") a.sort((x, y) => y.selling_price - x.selling_price);
  if (sort === "discount") a.sort((x, y) => off(y) - off(x));
  return a;
}

function ProductBlock({ s, ctx }: { s: StoreSection; ctx: StoreCtx }) {
  const { data } = ctx;
  const [sort, setSort] = useState("");
  let list = data.products;
  if (s.source === "category") list = list.filter((p) => p.category === s.category);
  if (s.source === "picked") list = (s.product_ids ?? []).map((id) => list.find((p) => p.id === id)).filter(Boolean) as StoreProduct[];
  if (s.source === "discount") list = sortProducts(list.filter((p) => off(p) > 0), "discount");
  if (s.source === "bestseller" || s.source === "newest") list = sortProducts(list, s.source);
  list = sortProducts(list, sort).slice(0, s.limit ?? 40);
  if (!list.length && s.source && s.source !== "all") return null;
  const carousel = s.layout === "carousel";

  return (
    <section id={s.show_sort ? "produk" : undefined} className={`${wrap} scroll-mt-28`}>
      <Heading title={s.title} right={s.show_sort && !carousel ? (
        <div className="s-noscroll flex gap-1 overflow-x-auto text-xs">
          {SORTS.map(([k, l]) => <button key={k} onClick={() => setSort(k)} className={`shrink-0 rounded-full px-3 py-1.5 font-semibold ${sort === k ? "" : "s-muted hover:opacity-100"}`} style={sort === k ? { background: "var(--s-primary)", color: "var(--s-on-primary)" } : undefined}>{l}</button>)}
        </div>
      ) : undefined} />
      {!list.length ? <p className="s-card s-r s-muted py-14 text-center text-sm">Belum ada produk.</p>
        : carousel ? <div className={`s-card s-r overflow-hidden ${ctx.cardClass}`}><Row ctx={ctx} products={list} /></div>
        : <Grid ctx={ctx} products={list} />}
    </section>
  );
}

export function Grid({ ctx, products }: { ctx: StoreCtx; products: StoreProduct[] }) {
  const cols = { 2: "md:grid-cols-2", 3: "md:grid-cols-3", 4: "md:grid-cols-4", 5: "md:grid-cols-4 lg:grid-cols-5", 6: "md:grid-cols-4 lg:grid-cols-6" }[ctx.data.store.theme.columns] ?? "md:grid-cols-4";
  return <div className={`grid grid-cols-2 gap-2 sm:grid-cols-3 sm:gap-3 ${cols}`}>{products.map((p) => <ProductCard key={p.id} p={p} ctx={ctx} />)}</div>;
}

function Row({ ctx, products, flash }: { ctx: StoreCtx; products: StoreProduct[]; flash?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const scroll = (d: number) => ref.current?.scrollBy({ left: d * ref.current.clientWidth * 0.8, behavior: "smooth" });
  return (
    <div className="group/row relative">
      <div ref={ref} className="s-noscroll flex snap-x gap-2 overflow-x-auto p-3 sm:gap-3">
        {products.map((p) => <div key={p.id} className="w-[44%] shrink-0 snap-start sm:w-[30%] md:w-[23%] lg:w-[18.5%]"><ProductCard p={p} ctx={ctx} flash={flash} /></div>)}
      </div>
      {products.length > 4 && <>
        <button onClick={() => scroll(-1)} className="absolute left-1 top-1/2 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white text-slate-800 opacity-0 shadow-md transition group-hover/row:opacity-100 md:flex" aria-label="Geser kiri"><ChevronLeft size={18} /></button>
        <button onClick={() => scroll(1)} className="absolute right-1 top-1/2 hidden h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white text-slate-800 opacity-0 shadow-md transition group-hover/row:opacity-100 md:flex" aria-label="Geser kanan"><ChevronRight size={18} /></button>
      </>}
    </div>
  );
}

export function ProductCard({ p, ctx, flash }: { p: StoreProduct; ctx: StoreCtx; flash?: boolean }) {
  const pct = off(p);
  const cod = ctx.data.payment_methods.includes("cod");
  if (ctx.style === "butik") return (
    <Link href={ctx.href(`/p/${p.slug}`)} className="group flex h-full flex-col text-center">
      <div className="relative aspect-[4/5] w-full overflow-hidden bg-black/[.04]">
        {p.images[0] ? <img src={p.images[0]} alt={p.name} loading="lazy" className="h-full w-full object-cover transition duration-700 group-hover:scale-105" /> : <ShoppingBag className="absolute inset-0 m-auto opacity-15" size={40} />}
        {pct > 0 && <span className="absolute left-0 top-3 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-widest" style={{ background: "var(--s-text)", color: "var(--s-bg)" }}>Sale</span>}
        {!p.in_stock && <span className="absolute inset-x-0 bottom-0 bg-white/85 py-2 text-[11px] font-semibold uppercase tracking-widest text-slate-800">Habis</span>}
      </div>
      <p className="mt-3 line-clamp-2 px-1 text-[13.5px] leading-snug">{p.name}</p>
      <p className="mt-1 text-sm font-semibold">{pct > 0 && <span className="s-muted mr-2 font-normal line-through">{rupiah(p.price)}</span>}{rupiah(p.selling_price)}</p>
    </Link>
  );
  if (ctx.style === "modern") return (
    <Link href={ctx.href(`/p/${p.slug}`)} className="s-card s-pc s-lift group flex h-full flex-col overflow-hidden p-2">
      <div className="relative aspect-square w-full overflow-hidden rounded-[14px] bg-black/[.04]">
        {p.images[0] ? <img src={p.images[0]} alt={p.name} loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.04]" /> : <ShoppingBag className="absolute inset-0 m-auto opacity-15" size={40} />}
        {pct > 0 && <span className="absolute left-2 top-2 rounded-full px-2 py-0.5 text-[11px] font-bold" style={{ background: "var(--s-accent)", color: "var(--s-on-accent)" }}>-{pct}%</span>}
        {!p.in_stock && <span className="absolute inset-0 flex items-center justify-center bg-black/40"><span className="rounded-full bg-black/70 px-3 py-1 text-xs font-semibold text-white">Stok habis</span></span>}
      </div>
      <div className="flex flex-1 flex-col px-1.5 pb-1 pt-2.5">
        <p className="line-clamp-2 text-[13.5px] font-medium leading-snug">{p.name}</p>
        <div className="mt-auto flex items-end justify-between gap-2 pt-2">
          <div><p className="text-[15px] font-bold" style={{ color: "var(--s-primary)" }}>{rupiah(p.selling_price)}</p>{pct > 0 && <p className="s-muted text-[11px] line-through">{rupiah(p.price)}</p>}</div>
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full transition group-hover:scale-110" style={{ background: "var(--s-primary)", color: "var(--s-on-primary)" }}><Plus size={16} /></span>
        </div>
        {p.sold > 0 && <p className="s-muted mt-1 text-[11px]">{sold(p.sold)} terjual</p>}
      </div>
    </Link>
  );
  return (
    <Link href={ctx.href(`/p/${p.slug}`)} className={`s-card s-pc s-rs s-lift group flex h-full flex-col overflow-hidden ${ctx.cardClass}`}>
      <div className="relative aspect-square w-full overflow-hidden bg-black/[.04]">
        {p.images[0] ? <img src={p.images[0]} alt={p.name} loading="lazy" className="h-full w-full object-cover transition duration-300 group-hover:scale-[1.04]" />
          : <ShoppingBag className="absolute inset-0 m-auto opacity-15" size={40} />}
        {pct > 0 && <span className="absolute right-0 top-0 rounded-bl-lg px-1.5 py-1 text-center text-[11px] font-bold leading-none" style={{ background: "var(--s-accent)", color: "var(--s-on-accent)" }}>{pct}%<span className="block text-[9px] font-semibold">OFF</span></span>}
        {!p.in_stock && <span className="absolute inset-0 flex items-center justify-center bg-black/40"><span className="rounded-full bg-black/70 px-3 py-1 text-xs font-semibold text-white">Stok habis</span></span>}
      </div>
      <div className="flex flex-1 flex-col p-2.5">
        <p className="line-clamp-2 min-h-[2.5em] text-[13px] leading-[1.25]">{p.name}</p>
        <p className="mt-1.5 text-[15px] font-bold" style={{ color: "var(--s-primary)" }}>{rupiah(p.selling_price)}</p>
        {pct > 0 && <p className="s-muted text-[11px] line-through">{rupiah(p.price)}</p>}
        <div className="mt-auto flex flex-wrap items-center gap-1 pt-1.5">
          {cod && <span className="rounded border px-1 text-[10px] font-semibold leading-4" style={{ borderColor: "var(--s-primary)", color: "var(--s-primary)" }}>COD</span>}
          {p.is_preorder && <span className="rounded bg-amber-100 px-1 text-[10px] font-semibold leading-4 text-amber-800">PO</span>}
          {p.wholesale_prices.length > 0 && <span className="rounded bg-emerald-50 px-1 text-[10px] font-semibold leading-4 text-emerald-700">Grosir</span>}
        </div>
        {flash ? (
          <div className="relative mt-1.5 h-4 overflow-hidden rounded-full" style={{ background: "color-mix(in srgb, var(--s-primary) 22%, transparent)" }}>
            {p.sold > 0 && <div className="h-full rounded-full" style={{ width: `${Math.min(92, 20 + p.sold)}%`, background: "var(--s-primary)" }} />}
            <span className="absolute inset-0 text-center text-[10px] font-bold leading-4 text-white" style={{ textShadow: "0 0 3px rgba(0,0,0,.55), 0 0 1px rgba(0,0,0,.6)" }}>{p.sold > 0 ? `${sold(p.sold)} TERJUAL` : "SEGERA DAPATKAN"}</span>
          </div>
        ) : (p.sold > 0 || ctx.data.origin) && (
          <p className="s-muted mt-1 flex items-center justify-between gap-1 text-[11px]">
            <span>{p.sold > 0 ? `${sold(p.sold)} terjual` : ""}</span>
            {ctx.data.origin && <span className="truncate">{titleCase(ctx.data.origin.replace(/^(KAB\.?|KOTA)\s+/i, ""))}</span>}
          </p>
        )}
      </div>
    </Link>
  );
}

/* ── Search / category results ───────────────────────────────────────────────── */

function Results({ ctx, q, cat, onClear }: { ctx: StoreCtx; q: string; cat: string | null; onClear: () => void }) {
  const { data, href } = ctx;
  const [sort, setSort] = useState("");
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  const list = sortProducts(data.products.filter((p) => (!cat || p.category === cat) && words.every((w) => `${p.name} ${p.category ?? ""}`.toLowerCase().includes(w))), sort);
  return (
    <div className={`${wrap} grid gap-4 py-5 lg:grid-cols-[220px_1fr]`}>
      <aside className="hidden lg:block">
        <div className={`s-card s-r sticky top-32 p-4 ${ctx.cardClass}`}>
          <p className="mb-2 text-sm font-bold">Kategori</p>
          <ul className="space-y-0.5 text-sm">
            <li><Link href={href()} onClick={onClear} className={`block rounded px-2 py-1.5 ${!cat ? "font-semibold" : "s-muted"}`} style={!cat ? { color: "var(--s-primary)" } : undefined}>Semua produk</Link></li>
            {data.categories.map((c) => <li key={c}><Link href={href(`?kategori=${encodeURIComponent(c)}`)} className={`block rounded px-2 py-1.5 ${cat === c ? "font-semibold" : "s-muted"}`} style={cat === c ? { color: "var(--s-primary)" } : undefined}>{c}</Link></li>)}
          </ul>
        </div>
      </aside>
      <div>
        <div className="mb-3 flex flex-wrap items-center gap-2">
          <p className="mr-auto text-sm">
            <Link href={href()} onClick={onClear} className="s-muted inline-flex items-center gap-1 hover:underline"><Home size={13} />Beranda</Link>
            <span className="s-muted"> / </span><b>{q ? `"${q}"` : cat}</b><span className="s-muted"> · {list.length} produk</span>
          </p>
          <div className={`s-card s-rs s-noscroll flex max-w-full gap-0.5 overflow-x-auto p-1 text-xs ${ctx.cardClass}`}>
            {SORTS.map(([k, l]) => <button key={k} onClick={() => setSort(k)} className={`shrink-0 rounded px-2.5 py-1.5 font-semibold ${sort === k ? "" : "s-muted"}`} style={sort === k ? { background: "var(--s-primary)", color: "var(--s-on-primary)" } : undefined}>{l}</button>)}
          </div>
        </div>
        {list.length ? <Grid ctx={ctx} products={list} /> : (
          <div className={`s-card s-r py-16 text-center ${ctx.cardClass}`}>
            <Search size={36} className="mx-auto opacity-20" />
            <p className="mt-3 font-semibold">Produk tidak ditemukan</p>
            <p className="s-muted mt-1 text-sm">Coba kata kunci lain atau lihat semua produk.</p>
            <Link href={href()} onClick={onClear} className="s-btn mt-5 inline-block px-5 py-2 text-sm font-bold">Lihat semua produk</Link>
          </div>
        )}
      </div>
    </div>
  );
}

/* ── Cart drawer ─────────────────────────────────────────────────────────────── */

function CartDrawer({ ctx, cart, onClose, onCheckout }: { ctx: StoreCtx; cart: ReturnType<typeof useCart>; onClose: () => void; onCheckout: () => void }) {
  const products = ctx.data.products;
  const rows = cart.lines.map((l, i) => ({ l, i, p: products.find((p) => p.id === l.product_id) })).filter((r) => r.p) as { l: CartLine; i: number; p: StoreProduct }[];
  const total = rows.reduce((t, r) => t + unitPrice(r.p, r.l.variant, r.l.qty) * r.l.qty, 0);
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={onClose}>
      <aside className="s-card flex h-full w-full max-w-md flex-col" onClick={(e) => e.stopPropagation()}>
        <div className="s-line flex items-center border-b px-5 py-4">
          <p className="s-h mr-auto text-lg font-bold">Keranjang <span className="s-muted text-sm font-normal">({cart.count})</span></p>
          <button onClick={onClose} className="flex h-9 w-9 items-center justify-center rounded-full hover:bg-black/5" aria-label="Tutup"><X size={18} /></button>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto p-5">
          {!rows.length && <div className="py-16 text-center"><ShoppingCart className="mx-auto opacity-25" size={40} /><p className="mt-3 font-semibold">Keranjang masih kosong</p><p className="s-muted text-sm">Yuk, pilih produk favoritmu.</p></div>}
          {rows.map(({ l, i, p }) => {
            const img = p.variants.find((v) => v.name === l.variant)?.image || p.images[0];
            return (
              <div key={`${l.product_id}-${l.variant}`} className="flex gap-3">
                {img ? <img src={img} alt="" className="s-rs h-[72px] w-[72px] shrink-0 object-cover" /> : <div className="s-rs h-[72px] w-[72px] shrink-0 bg-black/5" />}
                <div className="min-w-0 flex-1">
                  <Link href={ctx.href(`/p/${p.slug}`)} onClick={onClose} className="line-clamp-2 text-sm leading-snug hover:underline">{p.name}</Link>
                  {l.variant && <p className="s-muted text-xs">Varian: {l.variant}</p>}
                  <div className="mt-1.5 flex items-center gap-2">
                    <Stepper value={l.qty} min={p.min_purchase} onChange={(n) => cart.setQty(i, n)} small />
                    <span className="ml-auto text-sm font-bold">{rupiah(unitPrice(p, l.variant, l.qty) * l.qty)}</span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
        {rows.length > 0 && (
          <div className="s-line border-t p-5">
            <div className="mb-3 flex items-end justify-between"><span className="s-muted text-sm">Subtotal</span><b className="text-lg" style={{ color: "var(--s-primary)" }}>{rupiah(total)}</b></div>
            <button onClick={onCheckout} className="s-btn w-full py-3 text-sm font-bold">{ctx.preview ? "Checkout (nonaktif di pratinjau)" : `Checkout (${cart.count})`}</button>
            <p className="s-muted mt-2 text-center text-xs">Ongkir & biaya COD dihitung di halaman checkout.</p>
          </div>
        )}
      </aside>
    </div>
  );
}

export function Stepper({ value, min = 1, onChange, small }: { value: number; min?: number; onChange: (n: number) => void; small?: boolean }) {
  const h = small ? "h-7 w-7" : "h-9 w-9";
  return (
    <div className="s-line inline-flex items-center rounded-md border">
      <button type="button" onClick={() => onChange(value - 1 < min ? 0 : value - 1)} className={`flex ${h} items-center justify-center`} aria-label="Kurangi">{small && value <= min ? <Trash2 size={13} /> : <Minus size={small ? 13 : 15} />}</button>
      <span className={`s-line border-x text-center font-semibold ${small ? "w-8 text-xs leading-7" : "w-11 text-sm leading-9"}`}>{value}</span>
      <button type="button" onClick={() => onChange(Math.min(1000, value + 1))} className={`flex ${h} items-center justify-center`} aria-label="Tambah"><Plus size={small ? 13 : 15} /></button>
    </div>
  );
}

/* ── Product page ────────────────────────────────────────────────────────────── */

export function ProductPage({ data, preview, productSlug, onCheckout }: { data: PublicStore; preview: boolean; productSlug: string; onCheckout: () => void }) {
  const ctx = storeCtx(data, preview);
  const cart = useCart(preview ? `preview-${data.store.slug}` : data.store.slug);
  const p = data.products.find((x) => x.slug === productSlug);
  const [img, setImg] = useState(0);
  const [variant, setVariant] = useState<string | null>(null);
  const [qty, setQty] = useState(1);
  const [err, setErr] = useState("");
  const [toast, setToast] = useState(false);
  useEffect(() => {
    if (!p) return;
    setVariant(p.variants.length === 1 ? p.variants[0].name : null);
    setQty(p.min_purchase); setImg(0); setErr("");
    document.title = `${p.name} · ${data.store.name}`;
  }, [p, data.store.name]);

  const search = (q: string) => { location.href = ctx.href(q ? `?q=${encodeURIComponent(q)}` : ""); };
  if (!p) return (
    <StoreShell ctx={ctx} cart={cart} onSearch={search} onCheckout={onCheckout}>
      <div className={`${wrap} py-20 text-center`}><p className="font-semibold">Produk tidak ditemukan</p><Link href={ctx.href()} className="s-btn mt-4 inline-block px-5 py-2 text-sm font-bold">Kembali ke toko</Link></div>
    </StoreShell>
  );

  const vImg = p.variants.find((v) => v.name === variant)?.image;
  const images = vImg ? [vImg, ...p.images.filter((i) => i !== vImg)] : p.images;
  const price = unitPrice(p, variant, qty);
  const pct = p.price > price ? Math.round((1 - price / p.price) * 100) : 0;
  const related = [...data.products.filter((x) => x.id !== p.id && x.category && x.category === p.category), ...data.products.filter((x) => x.id !== p.id && (!x.category || x.category !== p.category))].slice(0, 12);
  const go = (buy: boolean) => {
    if (p.variants.length && !variant) { setErr("Pilih varian terlebih dahulu."); return; }
    cart.add(p.id, p.variants.length ? variant : null, qty);
    if (buy) { if (!preview) onCheckout(); return; }
    setToast(true);
    setTimeout(() => setToast(false), 2200);
  };
  const actions = (cls = "") => (
    <div className={`grid grid-cols-2 gap-2 ${cls}`}>
      <button disabled={!p.in_stock} onClick={() => go(false)} className="s-out flex items-center justify-center gap-1.5 py-3 text-sm font-bold disabled:opacity-40"><ShoppingCart size={16} />Keranjang</button>
      <button disabled={!p.in_stock} onClick={() => go(true)} className="s-btn py-3 text-sm font-bold disabled:opacity-40">{p.in_stock ? "Beli Sekarang" : "Stok Habis"}</button>
    </div>
  );

  return (
    <StoreShell ctx={ctx} cart={cart} onSearch={search} onCheckout={onCheckout} hideFloat>
      <div className={`${wrap} py-4 pb-28 lg:pb-6`}>
        <p className="s-muted mb-3 flex flex-wrap items-center gap-1 text-xs">
          <Link href={ctx.href()} className="hover:underline">Beranda</Link>
          {p.category && <><ChevronRight size={12} /><Link href={ctx.href(`?kategori=${encodeURIComponent(p.category)}`)} className="hover:underline">{p.category}</Link></>}
          <ChevronRight size={12} /><span className="truncate">{p.name}</span>
        </p>
        <div className={`s-card s-r grid grid-cols-[minmax(0,1fr)] gap-6 p-4 sm:p-6 lg:grid-cols-[minmax(0,440px)_minmax(0,1fr)] ${ctx.cardClass}`}>
          <div className="min-w-0">
            <div className="s-rs relative aspect-square overflow-hidden bg-black/[.04]">
              {images.length ? <img src={images[img % images.length]} alt={p.name} className="h-full w-full object-cover" /> : <ShoppingBag className="absolute inset-0 m-auto opacity-15" size={56} />}
              {images.length > 1 && <>
                <button onClick={() => setImg((i) => (i - 1 + images.length) % images.length)} className="absolute left-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-slate-800 shadow" aria-label="Foto sebelumnya"><ChevronLeft size={18} /></button>
                <button onClick={() => setImg((i) => (i + 1) % images.length)} className="absolute right-2 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-full bg-white/85 text-slate-800 shadow" aria-label="Foto berikutnya"><ChevronRight size={18} /></button>
              </>}
            </div>
            {images.length > 1 && (
              <div className="s-noscroll mt-2 flex gap-2 overflow-x-auto">
                {images.map((src, k) => <button key={src + k} onClick={() => setImg(k)} className="s-rs h-16 w-16 shrink-0 overflow-hidden border-2" style={{ borderColor: k === img % images.length ? "var(--s-primary)" : "transparent" }}><img src={src} alt="" className="h-full w-full object-cover" /></button>)}
              </div>
            )}
          </div>

          <div className="min-w-0">
            <h1 className="text-xl font-semibold leading-snug sm:text-2xl">{p.name}</h1>
            <p className="s-muted mt-1.5 flex flex-wrap items-center gap-x-3 text-sm">
              {p.sold > 0 && <span>Terjual <b style={{ color: "var(--s-text)" }}>{sold(p.sold)}</b></span>}
              {p.category && <span>{p.category}</span>}
              {p.is_preorder && <span className="rounded bg-amber-100 px-1.5 text-xs font-semibold text-amber-800">Pre-order</span>}
            </p>
            <div className="s-tint s-rs mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1 px-4 py-3.5">
              <span className="text-3xl font-bold" style={{ color: "var(--s-primary)" }}>{rupiah(price)}</span>
              {pct > 0 && <><span className="s-muted text-sm line-through">{rupiah(p.price)}</span><span className="rounded px-1.5 py-0.5 text-xs font-bold" style={{ background: "var(--s-primary)", color: "var(--s-on-primary)" }}>-{pct}%</span></>}
            </div>
            {p.wholesale_prices.length > 0 && (
              <div className="mt-3 flex flex-wrap gap-2 text-xs">
                <span className="s-muted py-1">Harga grosir:</span>
                {[...p.wholesale_prices].sort((a, b) => a.min_qty - b.min_qty).map((w) => <span key={w.min_qty} className="s-line rounded border px-2 py-1">≥{w.min_qty} pcs · <b>{rupiah(w.price)}</b></span>)}
              </div>
            )}

            <dl className="mt-5 grid grid-cols-[76px_minmax(0,1fr)] gap-x-2 gap-y-4 text-sm sm:grid-cols-[96px_minmax(0,1fr)]">
              <dt className="s-muted">Pengiriman</dt>
              <dd className="flex items-start gap-2"><Truck size={16} className="mt-0.5 shrink-0" style={{ color: "var(--s-primary)" }} /><span>{data.origin ? <>Dikirim dari <b>{titleCase(data.origin)}</b></> : "Ongkir dihitung saat checkout"}</span></dd>
              <dt className="s-muted">Pembayaran</dt>
              <dd className="flex flex-wrap gap-1.5">{data.payment_methods.map((m) => <span key={m} className="s-line rounded border px-2 py-0.5 text-xs">{m === "cod" ? "COD (Bayar di Tempat)" : m === "bank_transfer" ? "Transfer Bank" : "QRIS / VA / E-Wallet"}</span>)}</dd>
              {p.variants.length > 0 && <>
                <dt className="s-muted pt-2">Varian</dt>
                <dd className="flex flex-wrap gap-2">
                  {p.variants.map((v) => (
                    <button key={v.name} disabled={!v.available} onClick={() => { setVariant(v.name); setErr(""); setImg(0); }}
                      className={`s-rs flex items-center gap-2 border px-3 py-2 text-sm transition disabled:cursor-not-allowed disabled:opacity-35 ${variant === v.name ? "font-semibold" : "s-line"}`}
                      style={variant === v.name ? { borderColor: "var(--s-primary)", color: "var(--s-primary)", background: "color-mix(in srgb, var(--s-primary) 6%, transparent)" } : undefined}>
                      {v.image && <img src={v.image} alt="" className="h-6 w-6 rounded object-cover" />}{v.name}
                    </button>
                  ))}
                </dd>
              </>}
              <dt className="s-muted pt-2">Jumlah</dt>
              <dd className="flex items-center gap-3"><Stepper value={qty} min={p.min_purchase} onChange={(n) => setQty(Math.max(p.min_purchase, n))} />
                {p.min_purchase > 1 && <span className="s-muted text-xs">Min. pembelian {p.min_purchase}</span>}</dd>
            </dl>
            {err && <p className="mt-3 text-sm font-semibold text-rose-600">{err}</p>}
            {actions("mt-6 hidden max-w-md lg:grid")}

            <div className="s-line mt-6 flex items-center gap-3 border-t pt-5">
              {data.store.settings.logo ? <img src={data.store.settings.logo} alt="" className="h-11 w-11 rounded-full object-cover" /> : <span className="flex h-11 w-11 items-center justify-center rounded-full" style={{ background: "var(--s-primary)", color: "var(--s-on-primary)" }}><StoreIcon size={20} /></span>}
              <div className="min-w-0 flex-1"><p className="truncate font-semibold">{data.store.name}</p>{data.origin && <p className="s-muted truncate text-xs">{titleCase(data.origin)}</p>}</div>
              <Link href={ctx.href(`/akun?tab=chat&produk=${encodeURIComponent(p.slug)}${variant ? `&varian=${encodeURIComponent(variant)}` : ""}`)} className="s-out flex items-center gap-1.5 px-3 py-2 text-xs font-bold"><MessageCircle size={14} />Chat</Link>
            </div>
          </div>
        </div>

        {(p.description || p.features.length > 0) && (
          <div className={`s-card s-r mt-4 p-5 sm:p-6 ${ctx.cardClass}`}>
            <h2 className="mb-3 text-base font-bold">Deskripsi Produk</h2>
            {p.features.length > 0 && <ul className="mb-4 space-y-1.5 text-sm">{p.features.map((f, k) => <li key={k} className="flex gap-2"><Check size={16} className="mt-0.5 shrink-0" style={{ color: "var(--s-primary)" }} />{f}</li>)}</ul>}
            {p.description && <div className="whitespace-pre-line text-sm leading-relaxed opacity-85">{p.description.replace(/<br\s*\/?>/gi, "\n").replace(/<\/p>/gi, "\n").replace(/<[^>]+>/g, "")}</div>}
          </div>
        )}

        {related.length > 0 && <div className="mt-6"><Heading title="Produk Lainnya" /><Grid ctx={ctx} products={related} /></div>}
      </div>

      {/* Mobile: the buy bar stays in reach. */}
      <div className="s-card s-line fixed inset-x-0 bottom-0 z-30 flex items-center gap-2 border-t p-2.5 lg:hidden">
        <Link href={ctx.href(`/akun?tab=chat&produk=${encodeURIComponent(p.slug)}${variant ? `&varian=${encodeURIComponent(variant)}` : ""}`)} className="s-line flex h-11 w-12 shrink-0 flex-col items-center justify-center rounded-md border text-[10px]" aria-label="Chat dengan toko"><MessageCircle size={17} />Chat</Link>
        {actions("flex-1")}
      </div>
      {toast && (
        <div className="fixed left-1/2 top-1/2 z-50 flex -translate-x-1/2 -translate-y-1/2 flex-col items-center gap-2 rounded-xl bg-black/80 px-6 py-5 text-center text-sm font-semibold text-white">
          <Check size={28} />Berhasil ditambahkan ke keranjang
          <button onClick={() => window.dispatchEvent(new Event("store:cart"))} className="mt-1 text-xs underline">Lihat keranjang</button>
        </div>
      )}
    </StoreShell>
  );
}
