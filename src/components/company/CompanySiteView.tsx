"use client";
import {
  Award, BarChart3, BookOpen, Building2, CheckCircle2, ChevronRight, Clock, Cpu, Factory, FileText, FlaskConical, Globe, Heart, Home, Leaf, Mail, MapPin,
  Megaphone, Menu, MessageCircle, Phone, Plus, Quote, Ruler, ShieldCheck, Smile, Star, Stethoscope, Syringe, Target, Truck, Users, Wallet, X,
} from "lucide-react";
import { createContext, useContext, useEffect, useRef, useState } from "react";
import { anchor, CompanyBlock, CompanyStyle, CompanyTheme, PublicCompanySite } from "@/lib/company";
import { ink } from "@/lib/store";

const ICONS: Record<string, typeof Star> = {
  factory: Factory, globe: Globe, shield: ShieldCheck, truck: Truck, chart: BarChart3, wallet: Wallet, users: Users, megaphone: Megaphone, file: FileText,
  target: Target, building: Building2, home: Home, ruler: Ruler, stethoscope: Stethoscope, smile: Smile, flask: FlaskConical, syringe: Syringe, book: BookOpen,
  cpu: Cpu, star: Star, leaf: Leaf, check: CheckCircle2, heart: Heart, award: Award, clock: Clock, phone: Phone,
};

const radius = (r: CompanyTheme["radius"]) => ({ none: "0px", md: "10px", lg: "18px", full: "28px" }[r] ?? "10px");
const waLink = (phone: string, text = "") => {
  const d = phone.replace(/\D/g, "");
  return `https://wa.me/${d.startsWith("0") ? `62${d.slice(1)}` : d}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
};
const handle = (v: string) => v.replace(/^@/, "").replace(/^https?:\/\/(www\.)?[^/]+\//, "").replace(/\/$/, "");
const fonts = (t: CompanyTheme) =>
  `https://fonts.googleapis.com/css2?${[...new Set([t.font, t.heading_font].filter(Boolean))].map((f) => `family=${encodeURIComponent(f).replace(/%20/g, "+")}:wght@400;500;600;700;800`).join("&")}&display=swap`;

const CSS = `
.c-h{font-family:var(--c-heading);letter-spacing:-.015em}.c-r{border-radius:var(--c-radius)}.c-rs{border-radius:calc(var(--c-radius)*.6)}
.c-btn{display:inline-flex;align-items:center;gap:.5rem;background:var(--c-primary);color:var(--c-on-primary);border-radius:calc(var(--c-radius)*.6);padding:.8rem 1.5rem;font-weight:700;font-size:.9rem;transition:filter .15s,transform .15s}.c-btn:hover{filter:brightness(1.08);transform:translateY(-1px)}
.c-btn2{display:inline-flex;align-items:center;gap:.5rem;border:1.5px solid currentColor;border-radius:calc(var(--c-radius)*.6);padding:.75rem 1.4rem;font-weight:700;font-size:.9rem}
.c-muted{color:color-mix(in srgb,var(--c-text) 62%,transparent)}.c-soft{background:var(--c-surface)}.c-line{border-color:color-mix(in srgb,var(--c-text) 10%,transparent)}
.c-eyebrow{color:var(--c-primary);font-size:.78rem;font-weight:800;letter-spacing:.14em;text-transform:uppercase}
.c-tint{background:color-mix(in srgb,var(--c-primary) 10%,transparent);color:var(--c-primary)}
.c-card{background:var(--c-bg);border:1px solid color-mix(in srgb,var(--c-text) 8%,transparent);box-shadow:0 1px 2px rgba(0,0,0,.03),0 10px 30px -18px rgba(0,0,0,.25)}
html{scroll-behavior:smooth}
.c-nav{position:relative;transition:color .15s,opacity .15s}
.c-nav::after{content:"";position:absolute;left:0;right:0;bottom:-7px;height:2px;border-radius:2px;background:currentColor;transform:scaleX(0);transition:transform .2s}
.c-nav[data-active]{color:var(--c-primary)!important;opacity:1!important}.c-nav[data-active]::after{transform:scaleX(1)}
.c-nav-m{border-left:3px solid transparent;padding-left:.75rem}.c-nav-m[data-active]{color:var(--c-primary);border-left-color:var(--c-primary)}
[data-style=bold] .c-nav[data-active],[data-style=bold] .c-nav-m[data-active]{color:var(--c-accent)!important;border-left-color:var(--c-accent)}
[data-style=elegan] .c-nav::after{height:1px;bottom:-6px}
[data-style=minimal] .c-nav[data-active]{color:var(--c-text)!important}
/* Klasik: formal, ornamented headings, bordered cards, uppercase tracked buttons */
[data-style=klasik] .c-card{box-shadow:none;border:1px solid color-mix(in srgb,var(--c-text) 14%,transparent);border-top:3px solid var(--c-primary)}
[data-style=klasik] .c-btn,[data-style=klasik] .c-btn2{text-transform:uppercase;letter-spacing:.1em;font-size:.78rem;border-radius:2px}
[data-style=klasik] .c-eyebrow{font-family:var(--c-heading);font-style:italic;text-transform:none;letter-spacing:0;font-size:1rem;font-weight:600;color:var(--c-accent)}
[data-style=klasik] .c-h{letter-spacing:0}
/* Minimal: whitespace, no shadows, hairlines, left-aligned */
[data-style=minimal] .c-card{box-shadow:none;border:0;border-top:1px solid color-mix(in srgb,var(--c-text) 14%,transparent);border-radius:0!important;background:transparent}
[data-style=minimal] .c-card>div{padding-left:0;padding-right:0}
[data-style=minimal] .c-tint{background:transparent;color:var(--c-text)}
[data-style=minimal] .c-btn{border-radius:0;padding:.85rem 1.6rem;font-weight:600}
[data-style=minimal] .c-btn2{border-radius:0;border-width:0 0 1.5px;padding:.75rem .2rem}
[data-style=minimal] .c-eyebrow{color:var(--c-text);opacity:.55;letter-spacing:.2em;font-weight:600}
[data-style=minimal] .c-h{letter-spacing:-.035em;font-weight:700!important}
/* Bold: heavy uppercase type, offset shadows, accent bars */
[data-style=bold] .c-h{text-transform:uppercase;letter-spacing:-.02em;font-weight:900!important}
[data-style=bold] .c-card{box-shadow:6px 6px 0 var(--c-text);border:2px solid var(--c-text);border-radius:0!important}
[data-style=bold] .c-btn{border-radius:0;text-transform:uppercase;letter-spacing:.06em;font-weight:900;box-shadow:4px 4px 0 var(--c-text)}
[data-style=bold] .c-btn:hover{transform:translate(-2px,-2px);box-shadow:6px 6px 0 var(--c-text)}
[data-style=bold] .c-btn2{border-radius:0;text-transform:uppercase;font-weight:900;border-width:2px}
[data-style=bold] .c-eyebrow{background:var(--c-accent);color:var(--c-on-accent);display:inline-block;padding:.2rem .6rem;letter-spacing:.12em}
[data-style=bold] .c-tint{background:var(--c-accent);color:var(--c-on-accent)}
/* Elegan: centered, serif, soft surfaces, pill buttons */
[data-style=elegan] .c-card{box-shadow:none;border:0;background:var(--c-surface)}
[data-style=elegan] .c-btn,[data-style=elegan] .c-btn2{border-radius:999px;text-transform:uppercase;letter-spacing:.16em;font-size:.72rem;padding:.9rem 1.8rem}
[data-style=elegan] .c-eyebrow{font-family:var(--c-heading);font-style:italic;text-transform:none;letter-spacing:.02em;font-size:1.15rem;font-weight:500;color:var(--c-accent)}
[data-style=elegan] .c-h{font-weight:600!important;letter-spacing:0}`;

const StyleCtx = createContext<CompanyStyle>("modern");

/** Menu item of the block on screen: set on click, then followed while scrolling (scrollspy). */
function useActiveSection(ids: string[]) {
  const [active, setActive] = useState<string | null>(null);
  const lock = useRef(0);
  const key = ids.join("|");
  useEffect(() => {
    const els = ids.map((id) => document.getElementById(id)).filter(Boolean) as HTMLElement[];
    if (!els.length || typeof IntersectionObserver === "undefined") return;
    const seen = new Map<string, boolean>();
    const io = new IntersectionObserver((entries) => {
      entries.forEach((e) => seen.set(e.target.id, e.isIntersecting));
      if (Date.now() < lock.current) return; // smooth scroll after a click passes other blocks
      const found = ids.find((id) => seen.get(id));
      if (found) setActive(found);
      else if (window.scrollY < 200) setActive(null);
    }, { rootMargin: "-40% 0px -55% 0px" });
    els.forEach((el) => io.observe(el));
    const top = () => { if (window.scrollY < 120 && Date.now() >= lock.current) setActive(null); };
    window.addEventListener("scroll", top, { passive: true });
    return () => { io.disconnect(); window.removeEventListener("scroll", top); };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  const pick = (id: string) => { lock.current = Date.now() + 900; setActive(id); };
  return [active, pick] as const;
}

type Ctx = { data: PublicCompanySite; preview: boolean; cta: string; style: CompanyStyle };

/** A company-profile website: header with menu, the seller's blocks in order, footer. Used on /web/[slug] and in the builder preview. */
export function CompanySiteView({ data, preview = false }: { data: PublicCompanySite; preview?: boolean }) {
  const { site } = data;
  const t = site.theme;
  const s = site.settings;
  const [open, setOpen] = useState(false);
  const blocks = site.sections.filter((b) => b.enabled !== false);
  const nav = blocks.filter((b) => b.nav);
  const cta = s.whatsapp ? waLink(s.whatsapp, `Halo ${site.name}, saya ingin bertanya.`) : "#kontak";
  const ctx: Ctx = { data, preview, cta, style: t.style ?? "modern" };
  const vars = {
    "--c-primary": t.primary, "--c-on-primary": ink(t.primary), "--c-accent": t.accent, "--c-on-accent": ink(t.accent), "--c-bg": t.background,
    "--c-surface": t.surface, "--c-text": t.text, "--c-radius": radius(t.radius), "--c-font": `"${t.font}", system-ui, sans-serif`, "--c-heading": `"${t.heading_font || t.font}", system-ui, sans-serif`,
  } as React.CSSProperties;
  const style: CompanyStyle = t.style ?? "modern";

  return (
    <StyleCtx.Provider value={style}>
    <div data-style={style} style={{ ...vars, background: "var(--c-bg)", color: "var(--c-text)", fontFamily: "var(--c-font)" }} className="min-h-screen text-[15.5px] leading-relaxed">
      {/* eslint-disable-next-line @next/next/no-page-custom-font */}
      <link rel="stylesheet" href={fonts(t)} />
      <style>{CSS}</style>

      <Header data={data} nav={nav} cta={cta} preview={preview} open={open} setOpen={setOpen} />

      <main id="top">
        {blocks.map((b, i) => (
          <section key={b.id} id={anchor(b)} className="scroll-mt-16" style={b.background ? { background: b.background } : undefined}>
            <Block b={b} ctx={ctx} alt={i % 2 === 1} />
          </section>
        ))}
      </main>

      <Footer data={data} nav={nav} />

      {s.whatsapp && s.floating_whatsapp !== false && (
        <a href={preview ? undefined : cta} target="_blank" rel="noreferrer" className="fixed bottom-5 right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-[#25d366] text-white shadow-lg transition hover:scale-105" aria-label="WhatsApp">
          <MessageCircle size={26} />
        </a>
      )}
    </div>
    </StyleCtx.Provider>
  );
}

function Logo({ data, light }: { data: PublicCompanySite; light?: boolean }) {
  const { site } = data;
  return (
    <a href="#top" className="flex min-w-0 items-center gap-2.5">
      {site.settings.logo ? <img src={site.settings.logo} alt="" className="h-9 w-auto max-w-[150px] object-contain" /> : (
        <span className="c-h flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-base font-extrabold" style={{ background: light ? "var(--c-accent)" : "var(--c-primary)", color: light ? "var(--c-on-accent)" : "var(--c-on-primary)" }}>{site.name.slice(0, 1).toUpperCase()}</span>
      )}
      <span className="c-h truncate text-[17px] font-extrabold">{site.name}</span>
    </a>
  );
}

/** Header per style: modern (logo · menu · button), klasik (info bar on top), minimal (text links), bold (dark), elegan (centered logo). */
function Header({ data, nav, cta, preview, open, setOpen }: { data: PublicCompanySite; nav: CompanyBlock[]; cta: string; preview: boolean; open: boolean; setOpen: (v: boolean) => void }) {
  const style = useContext(StyleCtx);
  const s = data.site.settings;
  const href = preview ? undefined : cta;
  const [active, pick] = useActiveSection(nav.map(anchor));
  const links = (cls: string, mobile = false) => nav.map((b) => {
    const id = anchor(b);
    const on = active === id;
    return <a key={b.id} href={`#${id}`} aria-current={on ? "location" : undefined} data-active={on || undefined}
      onClick={() => { pick(id); setOpen(false); }} className={`${mobile ? "c-nav-m" : "c-nav"} ${cls}`}>{b.nav}</a>;
  });
  const burger = nav.length > 0 && <button onClick={() => setOpen(!open)} className="flex h-10 w-10 shrink-0 items-center justify-center md:hidden" aria-label="Menu">{open ? <X size={22} /> : <Menu size={22} />}</button>;
  const mobile = open && (
    <nav className="c-line border-t px-5 py-3 md:hidden" style={{ background: style === "bold" ? "var(--c-text)" : "var(--c-bg)" }}>
      {links("block py-2.5 font-semibold", true)}
      <a href={href} className="c-btn mt-2 w-full justify-center">Hubungi Kami</a>
    </nav>
  );

  if (style === "elegan") return (
    <header className="c-line sticky top-0 z-40 border-b" style={{ background: "color-mix(in srgb, var(--c-bg) 94%, transparent)", backdropFilter: "blur(8px)" }}>
      <div className="mx-auto flex max-w-[1760px] items-center justify-between px-5 sm:px-8 lg:px-[4vw] py-4 md:flex-col md:gap-3">
        <span className="md:hidden" />
        <div className="text-center"><Logo data={data} />{s.tagline && <p className="c-muted mt-0.5 hidden text-xs italic md:block">{s.tagline}</p>}</div>
        <nav className="hidden items-center gap-8 text-[13px] font-medium uppercase tracking-[.18em] md:flex">{links("c-muted hover:opacity-100")}</nav>
        {burger}
      </div>
      {mobile}
    </header>
  );

  if (style === "bold") return (
    <header className="sticky top-0 z-40" style={{ background: "var(--c-text)", color: "#fff" }}>
      <div className="mx-auto flex h-16 max-w-[1760px] items-center gap-4 px-5 sm:px-8 lg:px-[4vw]">
        <div className="mr-auto min-w-0"><Logo data={data} light /></div>
        <nav className="hidden items-center gap-7 text-[13px] font-black uppercase tracking-wider md:flex">{links("opacity-75 hover:opacity-100")}</nav>
        <span className="hidden sm:block"><a href={href} target="_blank" rel="noreferrer" className="c-btn !px-4 !py-2" style={{ background: "var(--c-accent)", color: "var(--c-on-accent)", boxShadow: "none" }}>Hubungi</a></span>
        {burger}
      </div>
      {mobile}
    </header>
  );

  if (style === "minimal") return (
    <header className="sticky top-0 z-40" style={{ background: "color-mix(in srgb, var(--c-bg) 92%, transparent)", backdropFilter: "blur(8px)" }}>
      <div className="mx-auto flex h-20 max-w-[1760px] items-center gap-4 px-5 sm:px-8 lg:px-[4vw]">
        <div className="mr-auto min-w-0"><Logo data={data} /></div>
        <nav className="hidden items-center gap-8 text-sm md:flex">{links("c-muted hover:opacity-100")}</nav>
        <a href={href} target="_blank" rel="noreferrer" className="hidden items-center gap-1 border-b-[1.5px] pb-0.5 text-sm font-semibold sm:inline-flex" style={{ borderColor: "var(--c-text)" }}>Hubungi kami <ChevronRight size={14} /></a>
        {burger}
      </div>
      {mobile}
    </header>
  );

  if (style === "klasik") return (
    <header className="sticky top-0 z-40">
      {(s.phone || s.whatsapp || s.email || s.hours) && (
        <div className="hidden text-xs md:block" style={{ background: "var(--c-primary)", color: "var(--c-on-primary)" }}>
          <div className="mx-auto flex max-w-[1760px] items-center gap-6 px-5 sm:px-8 lg:px-[4vw] py-2">
            {(s.phone || s.whatsapp) && <span className="flex items-center gap-1.5"><Phone size={13} />{s.phone || s.whatsapp}</span>}
            {s.email && <span className="flex items-center gap-1.5"><Mail size={13} />{s.email}</span>}
            {s.hours && <span className="ml-auto flex items-center gap-1.5"><Clock size={13} />{s.hours}</span>}
          </div>
        </div>
      )}
      <div className="c-line border-b-2" style={{ background: "var(--c-bg)" }}>
        <div className="mx-auto flex h-[72px] max-w-[1760px] items-center gap-4 px-5 sm:px-8 lg:px-[4vw]">
          <div className="mr-auto min-w-0"><Logo data={data} /></div>
          <nav className="hidden items-center gap-7 text-sm font-semibold uppercase tracking-wide md:flex">{links("hover:opacity-70")}</nav>
          <span className="hidden sm:block"><a href={href} target="_blank" rel="noreferrer" className="c-btn !px-4 !py-2.5">Hubungi Kami</a></span>
          {burger}
        </div>
      </div>
      {mobile}
    </header>
  );

  return (
    <header className="c-line sticky top-0 z-40 border-b backdrop-blur" style={{ background: "color-mix(in srgb, var(--c-bg) 90%, transparent)" }}>
      <div className="mx-auto flex h-16 max-w-[1760px] items-center gap-4 px-5 sm:px-8 lg:px-[4vw]">
        <div className="mr-auto min-w-0"><Logo data={data} /></div>
        <nav className="hidden items-center gap-6 text-sm font-semibold md:flex">{links("c-muted transition hover:opacity-100")}</nav>
        <span className="hidden sm:block"><a href={href} target="_blank" rel="noreferrer" className="c-btn !px-4 !py-2">Hubungi Kami</a></span>
        {burger}
      </div>
      {mobile}
    </header>
  );
}

const wrap = "mx-auto max-w-[1760px] px-5 sm:px-8 lg:px-[4vw]";
const pad = "py-16 sm:py-24";

function Head({ b }: { b: CompanyBlock }) {
  const style = useContext(StyleCtx);
  if (!b.title && !b.subtitle) return null;
  if (style === "minimal") return (
    <div className="c-line mb-12 grid gap-4 border-t pt-6 sm:grid-cols-[200px_1fr]">
      <p className="c-eyebrow">{b.subtitle || b.nav || ""}</p>
      {b.title && <h2 className="c-h max-w-2xl text-3xl leading-tight sm:text-5xl">{b.title}</h2>}
    </div>
  );
  if (style === "bold") return (
    <div className="mb-12 max-w-3xl">
      {b.subtitle && <p className="c-eyebrow mb-4 text-xs">{b.subtitle}</p>}
      {b.title && <h2 className="c-h text-4xl leading-[.95] sm:text-6xl">{b.title}</h2>}
      <span className="mt-5 block h-2 w-24" style={{ background: "var(--c-accent)" }} />
    </div>
  );
  if (style === "klasik" || style === "elegan") return (
    <div className="mx-auto mb-12 max-w-2xl text-center">
      {b.subtitle && <p className="c-eyebrow mb-2">{b.subtitle}</p>}
      {b.title && <h2 className="c-h text-3xl leading-tight sm:text-[42px]">{b.title}</h2>}
      <div className="mt-5 flex items-center justify-center gap-3" style={{ color: style === "klasik" ? "var(--c-accent)" : "var(--c-primary)" }}>
        <span className="h-px w-14 bg-current opacity-60" /><span className={style === "klasik" ? "h-2 w-2 rotate-45 bg-current" : "h-1.5 w-1.5 rounded-full bg-current"} /><span className="h-px w-14 bg-current opacity-60" />
      </div>
    </div>
  );
  return (
    <div className="mx-auto mb-10 max-w-2xl text-center sm:mb-14">
      {b.subtitle && <p className="c-eyebrow mb-3">{b.subtitle}</p>}
      {b.title && <h2 className="c-h text-3xl font-extrabold leading-tight sm:text-[40px]">{b.title}</h2>}
    </div>
  );
}

function Buttons({ b, ctx, light }: { b: CompanyBlock; ctx: Ctx; light?: boolean }) {
  if (!b.button && !b.button2) return null;
  const href = (l?: string) => (ctx.preview && l && !l.startsWith("#") ? undefined : l);
  return (
    <div className="mt-8 flex flex-wrap gap-3">
      {b.button && <a href={href(b.link || ctx.cta)} target={(b.link || ctx.cta).startsWith("#") ? undefined : "_blank"} rel="noreferrer" className="c-btn">{b.button}<ChevronRight size={16} /></a>}
      {b.button2 && <a href={href(b.link2 || "#kontak")} className="c-btn2" style={{ color: light ? "#fff" : "var(--c-text)" }}>{b.button2}</a>}
    </div>
  );
}

function Pic({ src, className = "" }: { src?: string; className?: string }) {
  return src ? <img src={src} alt="" loading="lazy" className={`object-cover ${className}`} />
    : <div className={`c-tint flex items-center justify-center ${className}`}><Building2 size={40} className="opacity-40" /></div>;
}

function Block({ b, ctx, alt }: { b: CompanyBlock; ctx: Ctx; alt: boolean }) {
  const items = b.items ?? [];
  const soft = alt && !b.background ? "c-soft" : "";
  switch (b.type) {
    case "hero": {
      const layout = b.layout ?? "full";
      const style = ctx.style;
      const photo = (dark: number) => b.image ? `linear-gradient(rgba(5,10,20,${dark}),rgba(5,10,20,${dark})), center/cover url(${b.image})` : "linear-gradient(120deg, var(--c-primary), color-mix(in srgb, var(--c-primary) 55%, #000))";
      if (style === "minimal" && layout !== "center") return (
        <div className={`${wrap} pb-10 pt-16 sm:pt-24`}>
          {b.subtitle && <p className="c-eyebrow mb-6">{b.subtitle}</p>}
          <div className="grid items-end gap-8 lg:grid-cols-[3fr_2fr]">
            <h1 className="c-h text-5xl leading-[1.02] sm:text-7xl">{b.title}</h1>
            <div>{b.text && <p className="c-muted text-lg">{b.text}</p>}<Buttons b={b} ctx={ctx} /></div>
          </div>
          {b.image && <img src={b.image} alt="" className="mt-14 aspect-[21/9] w-full object-cover" />}
        </div>
      );
      if (style === "bold" && layout === "full") return (
        <div className="relative overflow-hidden text-white" style={{ background: photo(0.62), clipPath: "polygon(0 0,100% 0,100% 92%,0 100%)" }}>
          <div className={`${wrap} relative py-28 sm:py-36`}>
            {b.subtitle && <p className="c-eyebrow mb-6 text-xs">{b.subtitle}</p>}
            <h1 className="c-h max-w-4xl text-5xl leading-[.92] sm:text-[88px]">{b.title}</h1>
            <span className="mt-6 block h-2.5 w-32" style={{ background: "var(--c-accent)" }} />
            {b.text && <p className="mt-6 max-w-xl text-lg opacity-90">{b.text}</p>}
            <Buttons b={b} ctx={ctx} light />
          </div>
        </div>
      );
      if ((style === "elegan" || style === "klasik") && layout === "full") return (
        <div className="relative flex min-h-[560px] items-center justify-center px-5 py-24 text-center text-white sm:min-h-[660px]" style={{ background: photo(0.5) }}>
          <div className={style === "klasik" ? "max-w-3xl border border-white/40 bg-black/25 px-8 py-12 backdrop-blur-[2px] sm:px-14" : "max-w-3xl"}>
            {b.subtitle && <p className="c-h mb-4 text-lg italic opacity-90 sm:text-xl">{b.subtitle}</p>}
            <h1 className="c-h text-4xl leading-[1.12] sm:text-6xl">{b.title}</h1>
            <div className="mx-auto mt-6 flex items-center justify-center gap-3 opacity-80"><span className="h-px w-16 bg-white" /><span className="h-1.5 w-1.5 rotate-45 bg-white" /><span className="h-px w-16 bg-white" /></div>
            {b.text && <p className="mx-auto mt-6 max-w-xl text-lg opacity-90">{b.text}</p>}
            <div className="flex justify-center"><Buttons b={b} ctx={ctx} light /></div>
          </div>
        </div>
      );
      if (layout === "full") return (
        <div className="relative flex min-h-[560px] items-center overflow-hidden text-white sm:min-h-[640px]" style={{ background: b.image ? `linear-gradient(100deg, rgba(5,12,25,.82) 0%, rgba(5,12,25,.55) 45%, rgba(5,12,25,.15) 100%), center/cover url(${b.image})` : "linear-gradient(120deg, var(--c-primary), color-mix(in srgb, var(--c-primary) 55%, #000))" }}>
          <div className={`${wrap} relative w-full py-24`}>
            <div className="max-w-2xl">
              {b.subtitle && <p className="mb-4 inline-block rounded-full px-3 py-1 text-xs font-bold uppercase tracking-widest" style={{ background: "var(--c-accent)", color: "var(--c-on-accent)" }}>{b.subtitle}</p>}
              <h1 className="c-h text-4xl font-extrabold leading-[1.1] sm:text-6xl">{b.title}</h1>
              {b.text && <p className="mt-5 max-w-xl text-lg opacity-90">{b.text}</p>}
              <Buttons b={b} ctx={ctx} light />
            </div>
          </div>
        </div>
      );
      if (layout === "center") return (
        <div className={`${wrap} py-24 text-center sm:py-32`}>
          {b.subtitle && <p className="c-eyebrow mb-4">{b.subtitle}</p>}
          <h1 className="c-h mx-auto max-w-3xl text-4xl font-extrabold leading-[1.1] sm:text-6xl">{b.title}</h1>
          {b.text && <p className="c-muted mx-auto mt-5 max-w-xl text-lg">{b.text}</p>}
          <div className="flex justify-center"><Buttons b={b} ctx={ctx} /></div>
          {b.image && <img src={b.image} alt="" className="c-r mx-auto mt-14 aspect-[16/7] w-full object-cover shadow-xl" />}
        </div>
      );
      return (
        <div className="c-soft overflow-hidden">
          <div className={`${wrap} grid items-center gap-12 py-16 sm:py-24 lg:grid-cols-2`}>
            <div>
              {b.subtitle && <p className="c-eyebrow mb-4">{b.subtitle}</p>}
              <h1 className="c-h text-4xl font-extrabold leading-[1.1] sm:text-[52px]">{b.title}</h1>
              {b.text && <p className="c-muted mt-5 text-lg">{b.text}</p>}
              <Buttons b={b} ctx={ctx} />
            </div>
            <div className="relative">
              <div className="c-r absolute -bottom-4 -right-4 h-full w-full" style={{ background: "var(--c-accent)", opacity: 0.85 }} />
              <Pic src={b.image} className="c-r relative aspect-[4/3] w-full shadow-xl" />
            </div>
          </div>
        </div>
      );
    }
    case "about": return (
      <div className={`${soft}`}>
        <div className={`${wrap} ${pad} grid items-center gap-12 lg:grid-cols-2`}>
          <div className="relative order-2 lg:order-1">
            <Pic src={b.image} className="c-r aspect-[4/3] w-full shadow-lg" />
            <div className="c-r absolute -bottom-6 -right-2 hidden px-6 py-4 shadow-lg sm:block" style={{ background: "var(--c-primary)", color: "var(--c-on-primary)" }}>
              <p className="c-h text-lg font-extrabold">{ctx.data.site.name}</p>
            </div>
          </div>
          <div className="order-1 lg:order-2">
            {b.subtitle && <p className="c-eyebrow mb-3">{b.subtitle}</p>}
            <h2 className="c-h text-3xl font-extrabold leading-tight sm:text-[40px]">{b.title}</h2>
            <p className="c-muted mt-5 whitespace-pre-line">{b.text}</p>
            {items.length > 0 && <ul className="mt-6 space-y-3">{items.map((it, k) => <li key={k} className="flex items-start gap-3 font-semibold"><CheckCircle2 size={20} className="mt-0.5 shrink-0" style={{ color: "var(--c-primary)" }} />{it.title || it.text}</li>)}</ul>}
          </div>
        </div>
      </div>
    );
    case "vision": return (
      <div className={soft}>
        <div className={`${wrap} ${pad}`}>
          <Head b={b} />
          <div className="grid gap-6 lg:grid-cols-[2fr_3fr]">
            <div className="c-r p-8 sm:p-10" style={{ background: "var(--c-primary)", color: "var(--c-on-primary)" }}>
              <Target size={30} className="opacity-80" />
              <p className="mt-4 text-sm font-bold uppercase tracking-widest opacity-80">Visi</p>
              <p className="c-h mt-3 text-2xl font-bold leading-snug">{b.text}</p>
            </div>
            <div className="c-card c-r p-8 sm:p-10">
              <p className="c-eyebrow">Misi</p>
              <ol className="mt-5 space-y-4">{items.map((it, k) => <li key={k} className="flex gap-4"><span className="c-tint flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-extrabold">{k + 1}</span><span className="pt-1">{it.text || it.title}</span></li>)}</ol>
            </div>
          </div>
        </div>
      </div>
    );
    case "services": return (
      <div className={soft}>
        <div className={`${wrap} ${pad}`}>
          <Head b={b} />
          <div className={`grid gap-5 sm:grid-cols-2 ${items.length % 3 === 0 ? "lg:grid-cols-3" : "lg:grid-cols-4"}`}>
            {items.map((it, k) => {
              const Icon = ICONS[it.icon ?? ""] ?? CheckCircle2;
              return (
                <div key={k} className="c-card c-r group overflow-hidden transition hover:-translate-y-1">
                  {it.image && <Pic src={it.image} className="aspect-[4/3] w-full" />}
                  <div className="p-6">
                    {!it.image && <span className="c-tint mb-5 flex h-12 w-12 items-center justify-center rounded-xl transition group-hover:scale-105"><Icon size={24} /></span>}
                    <h3 className="c-h text-lg font-bold">{it.title}</h3>
                    {it.text && <p className="c-muted mt-2 text-[15px]">{it.text}</p>}
                  </div>
                </div>
              );
            })}
          </div>
          {b.text && <p className="c-muted mx-auto mt-10 max-w-2xl text-center">{b.text}</p>}
        </div>
      </div>
    );
    case "stats": {
      const style = ctx.style;
      if (style === "minimal") return (
        <div className={`${wrap} py-14`}>
          <div className="c-line grid grid-cols-2 border-y lg:grid-cols-4">
            {items.map((it, k) => <div key={k} className={`c-line px-2 py-8 ${k > 0 ? "lg:border-l" : ""} ${k % 2 ? "border-l" : ""}`}><p className="c-h text-4xl sm:text-5xl">{it.title}</p><p className="c-muted mt-2 text-sm">{it.text}</p></div>)}
          </div>
        </div>
      );
      if (style === "elegan" || style === "klasik") return (
        <div className={soft || "c-soft"}>
          <div className={`${wrap} grid grid-cols-2 gap-8 py-16 text-center lg:grid-cols-4`}>
            {items.map((it, k) => <div key={k}><p className="c-h text-4xl sm:text-5xl" style={{ color: "var(--c-primary)" }}>{it.title}</p><span className="mx-auto my-3 block h-px w-10" style={{ background: "var(--c-accent)" }} /><p className="c-muted text-sm uppercase tracking-widest">{it.text}</p></div>)}
          </div>
        </div>
      );
      const dark = style === "bold";
      return (
        <div style={{ background: b.background || (dark ? "var(--c-text)" : "var(--c-primary)"), color: b.background ? undefined : dark ? "#fff" : "var(--c-on-primary)" }}>
          <div className={`${wrap} grid grid-cols-2 gap-8 py-14 text-center lg:grid-cols-4`}>
            {items.map((it, k) => <div key={k}><p className="c-h text-4xl font-extrabold sm:text-5xl" style={dark ? { color: "var(--c-accent)" } : undefined}>{it.title}</p><p className="mt-2 text-sm font-medium opacity-85">{it.text}</p></div>)}
          </div>
        </div>
      );
    }
    case "gallery": return (
      <div className={soft}>
        <div className={`${wrap} ${pad}`}>
          <Head b={b} />
          <div className={`grid gap-4 sm:grid-cols-2 ${items.length >= 4 ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
            {items.map((it, k) => (
              <figure key={k} className={`c-r group relative overflow-hidden ${items.length >= 4 && k === 0 ? "sm:col-span-2 sm:row-span-2" : ""}`}>
                <Pic src={it.image} className="aspect-[4/3] h-full w-full transition duration-500 group-hover:scale-105" />
                {(it.title || it.text) && (
                  <figcaption className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 to-transparent p-4 text-white">
                    <p className="font-bold">{it.title}</p>{it.text && <p className="text-sm opacity-85">{it.text}</p>}
                  </figcaption>
                )}
              </figure>
            ))}
          </div>
        </div>
      </div>
    );
    case "clients": return (
      <div className={soft}>
        <div className={`${wrap} py-14`}>
          {b.title && <p className="c-muted mb-8 text-center text-sm font-bold uppercase tracking-widest">{b.title}</p>}
          <div className="flex flex-wrap items-center justify-center gap-x-10 gap-y-6">
            {items.map((it, k) => it.image
              ? <img key={k} src={it.image} alt={it.name ?? ""} className="h-10 w-auto max-w-[140px] object-contain opacity-70 grayscale transition hover:opacity-100 hover:grayscale-0" />
              : <span key={k} className="c-line c-muted flex h-12 min-w-[130px] items-center justify-center rounded-lg border-2 border-dashed px-4 text-sm font-bold">{it.name || "Logo"}</span>)}
          </div>
        </div>
      </div>
    );
    case "team": return (
      <div className={soft}>
        <div className={`${wrap} ${pad}`}>
          <Head b={b} />
          <div className={`grid gap-6 sm:grid-cols-2 ${items.length >= 4 ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
            {items.map((it, k) => (
              <div key={k} className="c-card c-r overflow-hidden text-center">
                {it.image ? <img src={it.image} alt="" className="aspect-square w-full object-cover" /> : (
                  <div className="c-tint flex aspect-square w-full items-center justify-center"><span className="c-h text-5xl font-extrabold opacity-60">{(it.name ?? "?").replace(/^(dr|drg)\.?\s*/i, "").slice(0, 1)}</span></div>
                )}
                <div className="p-5"><p className="c-h font-bold">{it.name}</p><p className="c-muted text-sm">{it.title}</p></div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
    case "process": return (
      <div className={soft}>
        <div className={`${wrap} ${pad}`}>
          <Head b={b} />
          <div className={`grid gap-8 sm:grid-cols-2 ${items.length >= 4 ? "lg:grid-cols-4" : "lg:grid-cols-3"}`}>
            {items.map((it, k) => (
              <div key={k} className="relative">
                <span className="c-h flex h-14 w-14 items-center justify-center rounded-full text-xl font-extrabold" style={{ background: "var(--c-primary)", color: "var(--c-on-primary)" }}>{String(k + 1).padStart(2, "0")}</span>
                {k < items.length - 1 && <span className="c-line absolute left-16 right-0 top-7 hidden border-t-2 border-dashed lg:block" />}
                <h3 className="c-h mt-5 text-lg font-bold">{it.title}</h3>
                <p className="c-muted mt-1.5 text-[15px]">{it.text}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
    case "testimonials": return (
      <div className={soft}>
        <div className={`${wrap} ${pad}`}>
          <Head b={b} />
          <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
            {items.map((it, k) => (
              <figure key={k} className="c-card c-r flex flex-col p-7">
                <Quote size={28} style={{ color: "var(--c-accent)" }} />
                <blockquote className="mt-4 flex-1 text-[15.5px]">{it.text}</blockquote>
                <div className="mt-3 flex gap-0.5 text-amber-400">{Array.from({ length: it.rating ?? 5 }, (_, n) => <Star key={n} size={14} fill="currentColor" />)}</div>
                <figcaption className="mt-4 flex items-center gap-3">
                  {it.image ? <img src={it.image} alt="" className="h-11 w-11 rounded-full object-cover" /> : <span className="c-tint flex h-11 w-11 items-center justify-center rounded-full font-bold">{(it.name ?? "?").slice(0, 1)}</span>}
                  <span><span className="block font-bold">{it.name}</span><span className="c-muted text-sm">{it.title}</span></span>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </div>
    );
    case "certificates": return (
      <div className={soft}>
        <div className={`${wrap} ${pad}`}>
          <Head b={b} />
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {items.map((it, k) => (
              <div key={k} className="c-card c-r flex items-center gap-4 p-5">
                {it.image ? <img src={it.image} alt="" className="h-14 w-14 shrink-0 object-contain" /> : <span className="c-tint flex h-14 w-14 shrink-0 items-center justify-center rounded-xl"><Award size={26} /></span>}
                <div className="min-w-0"><p className="c-h font-bold">{it.title}</p>{it.text && <p className="c-muted text-sm">{it.text}</p>}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
    case "cta": return (
      <div className={`${wrap} py-14`}>
        <div className="c-r relative overflow-hidden px-8 py-14 text-center sm:px-16" style={{ background: b.background || "linear-gradient(120deg, var(--c-primary), color-mix(in srgb, var(--c-primary) 60%, #000))", color: "#fff" }}>
          <div className="absolute -right-20 -top-20 h-64 w-64 rounded-full bg-white/10" /><div className="absolute -bottom-24 -left-10 h-64 w-64 rounded-full bg-white/5" />
          <h2 className="c-h relative text-3xl font-extrabold sm:text-4xl">{b.title}</h2>
          {b.text && <p className="relative mx-auto mt-3 max-w-xl text-lg opacity-90">{b.text}</p>}
          {b.button && <a href={ctx.preview ? undefined : b.link || ctx.cta} target="_blank" rel="noreferrer" className="relative mt-8 inline-flex items-center gap-2 rounded-full bg-white px-7 py-3.5 text-sm font-extrabold text-slate-900 transition hover:scale-[1.03]"><MessageCircle size={18} />{b.button}</a>}
        </div>
      </div>
    );
    case "faq": return (
      <div className={soft}>
        <div className={`mx-auto max-w-3xl px-5 ${pad}`}>
          <Head b={b} />
          <div className="space-y-3">
            {items.map((it, k) => (
              <details key={k} className="c-card c-rs group px-6 py-5">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-bold">{it.q}<Plus size={18} className="shrink-0 transition group-open:rotate-45" style={{ color: "var(--c-primary)" }} /></summary>
                <p className="c-muted mt-3 whitespace-pre-line">{it.a}</p>
              </details>
            ))}
          </div>
        </div>
      </div>
    );
    case "contact": return <Contact b={b} ctx={ctx} soft={soft} />;
    case "image_text": return (
      <div className={soft}>
        <div className={`${wrap} ${pad} grid items-center gap-12 lg:grid-cols-2`}>
          <Pic src={b.image} className={`c-r aspect-[4/3] w-full shadow-lg ${b.reverse ? "lg:order-2" : ""}`} />
          <div>
            {b.subtitle && <p className="c-eyebrow mb-3">{b.subtitle}</p>}
            <h2 className="c-h text-3xl font-extrabold leading-tight sm:text-[38px]">{b.title}</h2>
            <p className="c-muted mt-5 whitespace-pre-line">{b.text}</p>
            <Buttons b={b} ctx={ctx} />
          </div>
        </div>
      </div>
    );
    case "text": return (
      <div className={soft}>
        <div className={`mx-auto max-w-3xl px-5 py-14 ${b.align === "center" ? "text-center" : ""}`}>
          {b.title && <h2 className="c-h mb-4 text-3xl font-extrabold">{b.title}</h2>}
          <p className="c-muted whitespace-pre-line text-[16.5px]">{b.text}</p>
        </div>
      </div>
    );
    case "video": {
      const id = /(?:youtu\.be\/|v=|embed\/|shorts\/)([\w-]{11})/.exec(b.video ?? "")?.[1];
      if (!id) return null;
      return (
        <div className={soft}>
          <div className={`${wrap} ${pad}`}>
            <Head b={b} />
            <div className="c-r mx-auto aspect-video max-w-4xl overflow-hidden bg-black shadow-xl"><iframe src={`https://www.youtube-nocookie.com/embed/${id}`} title={b.title || "Video"} className="h-full w-full" allow="encrypted-media; picture-in-picture" allowFullScreen /></div>
          </div>
        </div>
      );
    }
    default: return null;
  }
}

function mapSrc(maps?: string | null, address?: string | null) {
  const m = (maps ?? "").trim();
  if (/^https:\/\/(www\.)?google\.[a-z.]+\/maps\/embed/.test(m)) return m;
  const src = m.match(/src="([^"]+)"/)?.[1]; // pasted <iframe> code from Google Maps "Sematkan peta"
  if (src && /^https:\/\/(www\.)?google\.[a-z.]+\/maps\/embed/.test(src)) return src;
  const q = m && !/^https?:/.test(m) ? m : address;
  return q ? `https://maps.google.com/maps?q=${encodeURIComponent(q)}&z=15&output=embed` : null;
}

function Contact({ b, ctx, soft }: { b: CompanyBlock; ctx: Ctx; soft: string }) {
  const s = ctx.data.site.settings;
  const map = mapSrc(s.maps, s.address);
  const rows = [
    s.address && { icon: MapPin, label: "Alamat", value: s.address, href: null },
    s.whatsapp && { icon: MessageCircle, label: "WhatsApp", value: s.whatsapp, href: waLink(s.whatsapp) },
    s.phone && { icon: Phone, label: "Telepon", value: s.phone, href: `tel:${s.phone.replace(/[^\d+]/g, "")}` },
    s.email && { icon: Mail, label: "Email", value: s.email, href: `mailto:${s.email}` },
    s.hours && { icon: Clock, label: "Jam operasional", value: s.hours, href: null },
  ].filter(Boolean) as { icon: typeof MapPin; label: string; value: string; href: string | null }[];
  return (
    <div id={anchor(b) === "kontak" ? undefined : "kontak"} className={soft}>
      <div className={`${wrap} ${pad}`}>
        <Head b={b} />
        <div className={`grid gap-6 ${map ? "lg:grid-cols-[2fr_3fr]" : "mx-auto max-w-xl"}`}>
          <div className="c-card c-r space-y-5 p-7">
            {rows.map((r) => (
              <div key={r.label} className="flex gap-4">
                <span className="c-tint flex h-11 w-11 shrink-0 items-center justify-center rounded-xl"><r.icon size={20} /></span>
                <div className="min-w-0"><p className="c-muted text-xs font-bold uppercase tracking-wider">{r.label}</p>
                  {r.href ? <a href={ctx.preview ? undefined : r.href} target="_blank" rel="noreferrer" className="break-words font-semibold hover:underline">{r.value}</a> : <p className="whitespace-pre-line break-words font-semibold">{r.value}</p>}</div>
              </div>
            ))}
            {!rows.length && <p className="c-muted text-sm">Isi alamat, WhatsApp, dan jam operasional di tab Info.</p>}
            {s.whatsapp && <a href={ctx.preview ? undefined : ctx.cta} target="_blank" rel="noreferrer" className="c-btn w-full justify-center"><MessageCircle size={18} />Chat WhatsApp</a>}
          </div>
          {map && <div className="c-r min-h-[340px] overflow-hidden shadow-sm"><iframe src={map} title="Peta lokasi" className="h-full min-h-[340px] w-full border-0" loading="lazy" referrerPolicy="no-referrer-when-downgrade" /></div>}
        </div>
      </div>
    </div>
  );
}

function Footer({ data, nav }: { data: PublicCompanySite; nav: CompanyBlock[] }) {
  const { site, watermark } = data;
  const s = site.settings;
  const social = [
    s.instagram && ["Instagram", `https://instagram.com/${handle(s.instagram)}`], s.facebook && ["Facebook", `https://facebook.com/${handle(s.facebook)}`],
    s.linkedin && ["LinkedIn", /^https?:/.test(s.linkedin) ? s.linkedin : `https://linkedin.com/company/${handle(s.linkedin)}`],
    s.tiktok && ["TikTok", `https://tiktok.com/@${handle(s.tiktok)}`], s.youtube && ["YouTube", /^https?:/.test(s.youtube) ? s.youtube : `https://youtube.com/@${handle(s.youtube)}`],
  ].filter(Boolean) as [string, string][];
  const style = useContext(StyleCtx);
  const copy = <>© {new Date().getFullYear()} {site.name}. Hak cipta dilindungi.{watermark && <> · Dibuat dengan <a href="https://pesaninn.my.id" target="_blank" rel="noreferrer" className="font-semibold underline">Pesanin</a></>}</>;
  if (style === "minimal") return (
    <footer className="c-line border-t">
      <div className={`${wrap} flex flex-col gap-6 py-12 text-sm md:flex-row md:items-end md:justify-between`}>
        <div><p className="c-h text-2xl">{site.name}</p>{(s.address || s.email) && <p className="c-muted mt-2">{[s.address, s.email, s.phone].filter(Boolean).join(" · ")}</p>}</div>
        <div className="flex flex-wrap gap-x-6 gap-y-2">{nav.map((b) => <a key={b.id} href={`#${anchor(b)}`} className="c-muted hover:opacity-100">{b.nav}</a>)}{social.map(([l, u]) => <a key={l} href={u} target="_blank" rel="noreferrer" className="c-muted hover:opacity-100">{l}</a>)}</div>
      </div>
      <p className={`${wrap} c-muted pb-8 text-xs`}>{copy}</p>
    </footer>
  );
  if (style === "elegan") return (
    <footer className="c-soft text-center">
      <div className={`${wrap} py-16`}>
        <p className="c-h text-3xl">{site.name}</p>
        {s.tagline && <p className="c-muted mt-2 italic">{s.tagline}</p>}
        <div className="my-6 flex items-center justify-center gap-3" style={{ color: "var(--c-accent)" }}><span className="h-px w-14 bg-current" /><span className="h-1.5 w-1.5 rounded-full bg-current" /><span className="h-px w-14 bg-current" /></div>
        <nav className="flex flex-wrap justify-center gap-x-8 gap-y-2 text-xs uppercase tracking-[.18em]">{nav.map((b) => <a key={b.id} href={`#${anchor(b)}`} className="c-muted hover:opacity-100">{b.nav}</a>)}</nav>
        {(s.address || s.phone || s.hours) && <p className="c-muted mx-auto mt-6 max-w-xl text-sm">{[s.address, s.phone, s.hours].filter(Boolean).join(" · ")}</p>}
        {social.length > 0 && <div className="mt-5 flex justify-center gap-4 text-sm">{social.map(([l, u]) => <a key={l} href={u} target="_blank" rel="noreferrer" className="underline-offset-4 hover:underline">{l}</a>)}</div>}
      </div>
      <p className="c-line c-muted border-t px-5 py-5 text-xs">{copy}</p>
    </footer>
  );
  if (style === "bold") return (
    <footer style={{ background: "var(--c-text)", color: "#fff" }}>
      <div className={`${wrap} py-14`}>
        <p className="c-h text-5xl leading-none sm:text-8xl" style={{ color: "var(--c-accent)" }}>{site.name}</p>
        <div className="mt-10 grid gap-8 text-sm sm:grid-cols-3">
          <div className="space-y-1 text-white/70">{s.address && <p>{s.address}</p>}{s.phone && <p>{s.phone}</p>}{s.email && <p>{s.email}</p>}</div>
          <div className="flex flex-wrap gap-x-5 gap-y-2 font-black uppercase tracking-wider">{nav.map((b) => <a key={b.id} href={`#${anchor(b)}`} className="hover:text-[var(--c-accent)]">{b.nav}</a>)}</div>
          <div className="flex flex-wrap gap-x-5 gap-y-2 text-white/70 sm:justify-end">{social.map(([l, u]) => <a key={l} href={u} target="_blank" rel="noreferrer" className="hover:text-white">{l}</a>)}</div>
        </div>
      </div>
      <p className="border-t border-white/15 px-5 py-5 text-center text-xs text-white/50">{copy}</p>
    </footer>
  );
  return (
    <footer style={{ background: style === "klasik" ? "var(--c-primary)" : "color-mix(in srgb, var(--c-text) 94%, #000)", color: "#e5e7eb" }}>
      <div className={`${wrap} grid gap-10 py-14 text-sm sm:grid-cols-2 lg:grid-cols-4`}>
        <div className="lg:col-span-2">
          <p className="c-h text-xl font-extrabold text-white">{site.name}</p>
          {(s.seo_description || s.tagline) && <p className="mt-3 max-w-md leading-relaxed text-white/65">{s.seo_description || s.tagline}</p>}
          {social.length > 0 && <div className="mt-5 flex flex-wrap gap-2">{social.map(([l, u]) => <a key={l} href={u} target="_blank" rel="noreferrer" className="rounded-full border border-white/15 px-3 py-1.5 text-xs font-semibold text-white/80 hover:bg-white/10">{l}</a>)}</div>}
        </div>
        {nav.length > 0 && <div><p className="mb-4 font-bold text-white">Menu</p><ul className="space-y-2 text-white/65">{nav.map((b) => <li key={b.id}><a href={`#${anchor(b)}`} className="hover:text-white">{b.nav}</a></li>)}</ul></div>}
        <div>
          <p className="mb-4 font-bold text-white">Kontak</p>
          <ul className="space-y-2 text-white/65">
            {s.address && <li>{s.address}</li>}{s.phone && <li>{s.phone}</li>}{s.whatsapp && <li>WA {s.whatsapp}</li>}{s.email && <li>{s.email}</li>}
          </ul>
        </div>
      </div>
      <div className="border-t border-white/10 px-5 py-5 text-center text-xs text-white/50">
        {copy}
      </div>
    </footer>
  );
}
