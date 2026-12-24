"use client";
import { useEffect, useRef, useState } from "react";
import { CATALOG, yearlyPerMonth } from "@/lib/plans";

/* Interactive parts of the landing page; everything else is static HTML rendered on the server. */

const rp = (n: number) => (n < 0 ? "−" : "") + "Rp" + Math.round(Math.abs(n)).toLocaleString("id-ID");
const REGISTER = "/register?track=marketplace&plan=";

/** Hero: net profit counts down from the selling price as each deduction appears. */
export function HeroProfit() {
  const [v, setV] = useState(6200);
  useEffect(() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const steps = [100000, 85500, 77500, 65200, 6200];
    let cur = steps[0], raf = 0;
    setV(cur);
    const timers = steps.slice(1).map((to, i) => setTimeout(() => {
      const from = cur, t0 = performance.now();
      const f = (now: number) => { const p = Math.min(1, (now - t0) / 320); setV(from + (to - from) * (1 - (1 - p) ** 3)); if (p < 1) raf = requestAnimationFrame(f); else cur = to; };
      raf = requestAnimationFrame(f);
    }, 800 + i * 200));
    return () => { timers.forEach(clearTimeout); cancelAnimationFrame(raf); };
  }, []);
  return <span className="pos">{rp(v)}</span>;
}

export function Calculator() {
  const [price, setPrice] = useState(100000), [hpp, setHpp] = useState(59000), [feePct, setFeePct] = useState(22.5), [adsBase, setAds] = useState(11000);
  const fee = (price * feePct) / 100, ads = adsBase * 1.11, profit = price - fee - ads - hpp, margin = price ? (profit / price) * 100 : 0;
  const [cls, msg] = profit < 0 ? ["bad", `Rugi ${rp(Math.abs(profit))} per pesanan. Makin laku, makin besar ruginya.`]
    : margin < 10 ? ["warn", "Tipis. Satu voucher tambahan bisa membuat pesanan ini rugi."] : ["good", "Sehat. Pastikan semua SKU lain juga begini."];
  const num = (set: (n: number) => void) => (e: React.ChangeEvent<HTMLInputElement>) => set(Math.max(0, +e.target.value || 0));
  return (
    <div className="calc-grid">
      <div className="panel">
        <div className="field"><label htmlFor="c-price">Harga jual per pesanan <span>Rp</span></label><input id="c-price" type="number" inputMode="numeric" min={0} step={1000} value={price} onChange={num(setPrice)} /></div>
        <div className="field"><label htmlFor="c-hpp">HPP / modal barang <span>Rp</span></label><input id="c-hpp" type="number" inputMode="numeric" min={0} step={1000} value={hpp} onChange={num(setHpp)} /></div>
        <div className="field">
          <label htmlFor="c-fee">Potongan Shopee (admin, layanan, program) <span>{feePct.toLocaleString("id-ID")}%</span></label>
          <input id="c-fee" type="range" min={5} max={35} step={0.5} value={feePct} onChange={(e) => setFeePct(+e.target.value)} />
          <p className="hint">Perkiraan. Persentase sebenarnya berbeda per kategori dan program yang kamu ikuti.</p>
        </div>
        <div className="field" style={{ marginBottom: 0 }}>
          <label htmlFor="c-ads">Biaya iklan per pesanan, sebelum PPN <span>Rp</span></label>
          <input id="c-ads" type="number" inputMode="numeric" min={0} step={500} value={adsBase} onChange={num(setAds)} />
          <p className="hint">PPN 11% atas biaya iklan ikut dihitung.</p>
        </div>
      </div>
      <div className="panel" style={{ display: "flex", flexDirection: "column" }}>
        <p style={{ fontWeight: 600, color: "var(--muted)" }}>Perkiraan laba bersih per pesanan</p>
        <div className="result-big" aria-live="polite" style={{ color: profit < 0 ? "var(--red)" : margin < 10 ? "#9a6500" : "var(--green)" }}>{rp(profit)}</div>
        <p className="result-sub">Margin {margin.toLocaleString("id-ID", { maximumFractionDigits: 1 })}% dari harga jual</p>
        <div className={`verdict ${cls}`}>{msg}</div>
        <div className="rows" style={{ marginBottom: 22 }}>
          <div className="row"><span className="lbl">Potongan Shopee</span><span className="neg">{rp(-fee)}</span></div>
          <div className="row"><span className="lbl">Iklan + PPN</span><span className="neg">{rp(-ads)}</span></div>
          <div className="row" style={{ borderBottom: 0 }}><span className="lbl">HPP</span><span className="neg">{rp(-hpp)}</span></div>
        </div>
        <a className="btn btn-primary btn-block" style={{ marginTop: "auto" }} href={REGISTER + "gratis"}>Hitung semua pesananku otomatis</a>
        <p className="hint center" style={{ marginTop: 10 }}>Gratis hingga 100 order/bulan · Tanpa kartu kredit</p>
      </div>
    </div>
  );
}

/** Cara kerja: the active panel widens; on desktop it moves on by itself (CSS progress bar, no animation loop). */
export function HowItWorks({ head, panels }: { head: React.ReactNode; panels: React.ReactNode[] }) {
  const [cur, setCur] = useState(0), [hold, setHold] = useState(false), [seen, setSeen] = useState(false);
  const sec = useRef<HTMLDivElement>(null), gal = useRef<HTMLDivElement>(null);
  const n = panels.length, go = (i: number) => setCur((i + n) % n);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => setSeen(e.isIntersecting), { threshold: 0.4 });
    if (sec.current) io.observe(sec.current);
    return () => io.disconnect();
  }, []);
  const mobile = () => matchMedia("(max-width:900px)").matches;
  const pick = (i: number) => {
    go(i);
    const g = gal.current, p = g?.children[(i + n) % n] as HTMLElement | undefined;
    if (g && p && mobile()) g.scrollTo({ left: p.offsetLeft - g.offsetLeft - parseFloat(getComputedStyle(g).paddingLeft), behavior: "smooth" });
  };
  const G = [12, 1.9, 0.9, 0.25];
  return (
    <div ref={sec} className={!seen || hold ? "hold" : ""} onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)} onFocus={() => setHold(true)} onBlur={() => setHold(false)}>
      <div className="how-top">
      {head}
      <div className="arrows">
        <button type="button" aria-label="Langkah sebelumnya" onClick={() => pick(cur - 1)}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M19 12H5M11 6l-6 6 6 6" /></svg></button>
        <button type="button" aria-label="Langkah berikutnya" onClick={() => pick(cur + 1)}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12h14M13 6l6 6-6 6" /></svg></button>
      </div>
      </div>
      <div className="gal" ref={gal}>
        {panels.map((p, k) => {
          const d = Math.abs(k - cur);
          return (
            <div key={k} className={`gpanel p${k + 1}${d === 0 ? " active" : ""}${d >= 3 ? " far" : ""}`} style={{ "--g": G[Math.min(d, 3)] } as React.CSSProperties}
              tabIndex={0} role="button" aria-current={d === 0 ? "step" : undefined}
              onClick={() => { if (!mobile()) go(k); }} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); pick(k); } }}>
              {p}
            </div>
          );
        })}
      </div>
      <div className="how-foot">
        <div className="segs" aria-label="Pilih langkah">
          {panels.map((_, k) => (
            <button key={k} type="button" aria-label={`Langkah ${k + 1}`} className={k < cur ? "done" : k === cur ? "cur" : ""} onClick={() => pick(k)}>
              <i key={k === cur ? `c${cur}` : k} onAnimationEnd={() => go(cur + 1)} />
            </button>
          ))}
          <span className="how-total">Total <b>±5 menit</b></span>
        </div>
        <a className="btn btn-primary" href={REGISTER + "gratis"}>Mulai hubungkan tokoku</a>
      </div>
    </div>
  );
}

export function Testimonials({ children }: { children: React.ReactNode[] }) {
  const track = useRef<HTMLDivElement>(null), [cur, setCur] = useState(0);
  const cards = () => [...(track.current?.children ?? [])] as HTMLElement[];
  const onScroll = () => {
    const t = track.current; if (!t) return;
    const cs = cards(); let i = cs.reduce((b, c, k) => (Math.abs(c.offsetLeft - t.offsetLeft - t.scrollLeft) < Math.abs(cs[b].offsetLeft - t.offsetLeft - t.scrollLeft) ? k : b), 0);
    if (t.scrollLeft >= t.scrollWidth - t.clientWidth - 4) i = cs.length - 1;
    setCur(i);
  };
  return (
    <div className="t-wrap">
      <div className="t-track" ref={track} onScroll={onScroll}>{children}</div>
      <div className="t-dots" aria-label="Pilih testimoni">
        {children.map((_, i) => (
          <button key={i} type="button" aria-label={`Testimoni ${i + 1}`} aria-current={i === cur}
            onClick={() => { const t = track.current, c = cards()[i]; if (t && c) t.scrollTo({ left: c.offsetLeft - t.offsetLeft, behavior: "smooth" }); }} />
        ))}
      </div>
    </div>
  );
}

const VOLUMES: [string, string][] = [["gratis", "≤ 100"], ["starter", "101 – 1.500"], ["bisnis", "1.501 – 10.000"], ["pro", "10.001 – 30.000"], ["enterprise", "> 30.000"]];
const FOR: Record<string, string> = {
  gratis: "Untuk mengecek akurasi potongan & laba bersih pertamamu.",
  starter: "Untuk solo seller aktif yang ingin berhenti rekap manual.",
  bisnis: "Untuk UMKM yang bertumbuh dengan tim operasional.",
  pro: "Untuk seller volume tinggi dengan banyak toko & tim.",
};

export function Pricing() {
  const [plan, setPlan] = useState("bisnis"), [yearly, setYearly] = useState(false);
  const pick = (p: string) => { setPlan(p); if (p === "enterprise") document.getElementById("enterprise")?.scrollIntoView({ behavior: "smooth", block: "center" }); };
  return (
    <>
      <div className="vol">
        <div className="vol-q">Berapa pesanan tokomu per bulan?</div>
        <div className="seg" role="group" aria-label="Jumlah pesanan per bulan">
          {VOLUMES.map(([id, label]) => <button key={id} type="button" aria-pressed={plan === id} onClick={() => pick(id)}>{label}</button>)}
        </div>
        <div className="billing">
          <span>Bulanan</span>
          <button type="button" className="switch" role="switch" aria-checked={yearly} aria-label="Tagihan tahunan" onClick={() => setYearly(!yearly)} />
          <span>Tahunan</span><span className="save">Hemat 20%</span>
        </div>
      </div>
      <p className="offer"><b>Semua paket berbayar bisa dicoba 7 hari.</b> Setelah itu akunmu otomatis pindah ke paket Gratis bila tidak berlangganan, tanpa tagihan otomatis.</p>
      <div className="plans">
        {CATALOG.marketplace.map((p) => {
          const price = yearly && p.monthly ? yearlyPerMonth(p.monthly) : p.monthly;
          return (
            <article key={p.id} className={`plan${plan === p.id ? " match" : ""}`}>
              <span className="badge">Cocok untuk tokomu</span>
              {p.highlight && <span className="pop">Terpopuler</span>}
              <h3>{p.name}</h3>
              <p className="for">{FOR[p.id] ?? p.tagline}</p>
              <div className="price">{rp(price)} <small>/ bulan{yearly && p.monthly ? ", ditagih tahunan" : ""}</small></div>
              <p className="price-note">{p.monthly ? "Belum termasuk PPN 11% · Bisa berhenti kapan saja" : "Gratis selamanya"}</p>
              <ul>
                <li><b>Maks. {(p.orders ?? 0).toLocaleString("id-ID")} order/bln</b></li>
                {p.features.map((f) => <li key={f}>{f}</li>)}
              </ul>
              <a className={`btn ${p.monthly ? "btn-primary" : "btn-ghost"} btn-block`} href={REGISTER + p.id}>{p.monthly ? "Coba Gratis 7 Hari" : "Mulai Gratis"}</a>
            </article>
          );
        })}
      </div>
    </>
  );
}

/** Mobile: a small CTA bar once the hero is out of view. */
export function StickyCta() {
  const [show, setShow] = useState(false);
  useEffect(() => {
    const hero = document.getElementById("top");
    if (!hero) return;
    const io = new IntersectionObserver(([e]) => setShow(!e.isIntersecting));
    io.observe(hero);
    return () => io.disconnect();
  }, []);
  return (
    <div className={`sticky-cta${show ? " show" : ""}`} aria-hidden={!show}>
      <div className="t"><b>Lihat laba bersih tokomu</b>Gratis · Terhubung 5 menit</div>
      <a className="btn btn-primary btn-sm" href={REGISTER + "gratis"} tabIndex={show ? 0 : -1}>Coba Gratis</a>
    </div>
  );
}
