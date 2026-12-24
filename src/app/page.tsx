/* eslint-disable @next/next/no-img-element */
import type { Metadata } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import { WaLink } from "@/components/organisms/features/marketing/Contact";
import { Calculator, HeroProfit, HowItWorks, Pricing, StickyCta, Testimonials } from "@/components/organisms/features/landing/LandingClient";
import "./landing.css";

/* Landing page (pesanin-landing-prototype.html, rapikan): static HTML from the server, small client islands for the
   calculator, the "cara kerja" gallery, testimonials, pricing and the mobile CTA. Styles live in landing.css under .lp. */

const jakarta = Plus_Jakarta_Sans({ subsets: ["latin"], weight: ["400", "500", "600", "700", "800"], variable: "--font-jakarta", display: "swap" });

const TITLE = "Pesanin — Lihat Laba Bersih Toko Shopee-mu Setiap Hari";
const DESC = "Hitung otomatis 20+ potongan Shopee, HPP, dan biaya iklan per pesanan. Integrasi resmi Shopee. Gratis hingga 100 order/bulan.";
export const metadata: Metadata = { title: TITLE, description: DESC, openGraph: { title: TITLE, description: DESC } };

const REGISTER = "/register?track=marketplace&plan=gratis";
const SOCIAL = "/register?track=social&plan=gratis";

const Check = ({ size = 16, w = 2.6 }: { size?: number; w?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12l5 5L20 7" /></svg>
);
const WaIcon = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.3-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7.5-.1 1.5-.6 1.7-1.2.2-.6.2-1.1.2-1.2-.1-.1-.3-.2-.5-.3z" /></svg>
);
const Chrome = ({ url }: { url: string }) => <div className="chrome"><i /><i /><i /><span>{url}</span></div>;

function Step({ n, short, title, desc, dur, url, children }: { n: string; short: string; title: string; desc: string; dur: string; url: string; children: React.ReactNode }) {
  return (
    <>
      <div className="peek" aria-hidden="true"><span className="pn">{n}</span><span className="pt">{short}</span></div>
      <div className="p-inner">
        <div className="cap"><div className="cn">Langkah {n}</div><h3>{title}</h3><p>{desc}</p><span className="dur">{dur}</span></div>
        <div className="screen"><Chrome url={url} /><div className="scr">{children}</div></div>
      </div>
    </>
  );
}

const STEPS = [
  <Step key="1" n="01" short="Daftar" title="Daftar dengan Google" desc="Satu klik pakai akun Google. Tanpa kartu kredit, langsung masuk dashboard." dur="±30 detik" url="pesanin.id/register">
    <h4>Buat akun baru</h4>
    <p className="sub">Gratis hingga 100 order/bulan · Tanpa kartu kredit</p>
    <div className="g-btn">
      <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" /><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z" /><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2c-2 1.5-4.5 2.4-7.2 2.4-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" /><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" /></svg>
      Daftar dengan Google
      <svg className="cursor" width="22" height="22" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 3l14 8-6 1.5L10 19z" fill="#1a1f2e" stroke="#fff" strokeWidth="1.5" strokeLinejoin="round" /></svg>
    </div>
    <div className="or">atau</div>
    <div className="fake-input" /><div className="fake-input" /><div className="fake-input" style={{ marginBottom: 0 }} />
  </Step>,
  <Step key="2" n="02" short="Hubungkan Shopee" title="Hubungkan toko Shopee" desc="Izinkan akses lewat halaman otorisasi resmi Shopee. Kami tidak pernah meminta password-mu." dur="±1 menit" url="Halaman otorisasi resmi Shopee">
    <div className="perm-head"><div className="ap"><img src="/pesanin-logo.svg" alt="Pesanin" /></div><span className="lk">⇄</span><div className="sh">S</div></div>
    <h4>Izinkan Pesanin membaca data tokomu</h4>
    <p className="sub">Toko: <b>Gembok Jogja</b></p>
    <ul className="perm">
      {["Pesanan & status pengiriman", "Rincian dana & potongan", "Biaya iklan Shopee Ads", "Produk & stok"].map((t) => <li key={t}><Check />{t}</li>)}
    </ul>
    <div className="btn-row"><span className="no">Batal</span><span className="yes">Izinkan</span></div>
    <p className="safe"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M12 3l8 3v6c0 4.5-3.4 8.3-8 9-4.6-.7-8-4.5-8-9V6l8-3z" /></svg>Tanpa password. Akses bisa dicabut kapan saja dari Seller Centre.</p>
  </Step>,
  <Step key="3" n="03" short="Upload HPP" title="Upload HPP sekali" desc="Isi modal semua SKU sekaligus lewat template Excel. Cukup sekali, berikutnya otomatis." dur="±3 menit" url="pesanin.id/produk/hpp">
    <h4>Upload HPP massal</h4>
    <p className="sub">Template Excel · semua SKU sekaligus</p>
    <div className="file"><div className="xl">XLS</div><div><b>HPP_semua_SKU.xlsx</b><small>248 SKU · berhasil diimpor</small></div><span className="ok"><Check size={22} /></span></div>
    <div className="upbar"><i /></div>
    <table className="sku"><thead><tr><th>SKU</th><th>HPP</th></tr></thead><tbody>
      <tr><td>KAOS-OVS-HTM-L</td><td>Rp59.000</td></tr>
      <tr><td>KAOS-OVS-PTH-M</td><td>Rp57.500</td></tr>
      <tr><td>HOODIE-ZIP-NVY-XL</td><td>Rp112.000</td></tr>
    </tbody></table>
  </Step>,
  <Step key="4" n="04" short="Lihat laba" title="Laba bersih langsung terlihat" desc="Laba per pesanan dan per SKU muncul otomatis, tersinkron tiap 30 detik. Produk rugi langsung ditandai." dur="Otomatis" url="pesanin.id/dashboard">
    <h4>Laba bersih</h4>
    <p className="sub">Hari ini · semua toko Shopee</p>
    <div className="kpis">
      <div className="kpi main"><small>Laba bersih hari ini</small><b>Rp2.184.500</b><span className="up">margin 14,2%</span></div>
      <div className="kpi"><small>Pesanan</small><b>312</b></div>
      <div className="kpi warn"><small>SKU rugi</small><b>3 SKU</b></div>
    </div>
  </Step>,
];

const TESTI = [
  { img: "/landing/seller-dwiky.webp", name: "Dwiky", shop: "Gembok Jogja", q: "Nggak perlu rekap Excel lagi tiap akhir bulan. Potongan Shopee langsung kebaca, untungnya kelihatan." },
  { img: "/landing/seller-firman.webp", name: "Firman", shop: "Mstoreku", q: "Baru sadar ada produk yang marginnya tipis banget setelah lihat laba per SKU di Pesanin." },
  { img: "/landing/seller-tio.webp", name: "Tio", shop: "Pusatotomtifkita", q: "ROAS di Shopee kelihatan bagus, tapi setelah dihitung sama PPN-nya baru tahu iklan mana yang benar-benar untung." },
];

const FAQ: [string, React.ReactNode][] = [
  ["Apakah data dan akun Shopee saya aman?", "Pesanin terhubung lewat integrasi resmi Shopee Open Platform. Kami tidak pernah meminta password Shopee-mu, dan kamu bisa mencabut akses kapan saja dari Seller Centre."],
  ["Seakurat apa dibanding Rincian Dana di Seller Centre?", "Angka laba diambil langsung dari rincian resmi transaksi lewat API Shopee, termasuk 20+ jenis potongan, dari estimasi hingga dana cair."],
  ["Berapa lama sampai saya bisa melihat laba bersih?", "Sekitar 5 menit: daftar, hubungkan toko Shopee, lalu upload HPP. Setelah itu data pesanan tersinkron otomatis tiap 30 detik."],
  ["Bagaimana cara mengisi HPP jika produk saya ada ratusan SKU?", "Upload sekaligus lewat template Excel. Cukup sekali; laba setiap pesanan dan varian berikutnya terhitung otomatis."],
  ["Apa bedanya dengan rekap di Excel atau aplikasi lain?", "Excel harus diperbarui manual setiap hari dan rawan salah hitung potongan. Pesanin membaca potongan langsung dari Shopee, memotong biaya iklan plus PPN, dan menghitung laba per SKU otomatis."],
  ["Bagaimana cara berhenti berlangganan?", "Kamu bisa berhenti kapan saja dari halaman pengaturan akun."],
  ["Saya jualan di Instagram, TikTok, atau WhatsApp, bukan Shopee. Bisa?", <>Bisa, lewat jalur Social &amp; Web: landing page builder, checkout COD/QRIS dengan ongkir otomatis, tracking pixel, dan laporan laba setelah iklan. Kamu tidak perlu membayar fitur marketplace yang tidak terpakai. <a href={SOCIAL} style={{ color: "var(--orange)", fontWeight: 600 }}>Lihat jalur Social &amp; Web →</a></>],
];

export default function Home() {
  return (
    <div className={`lp ${jakarta.variable}`}>
      <div className="announce">Integrasi resmi Shopee Open Platform · Data sinkron otomatis tiap 30 detik</div>

      <header className="site">
        <div className="wrap nav">
          <a className="logo" href="#top"><img src="/landing/logo-wordmark.webp" alt="Pesanin" width={121} height={26} /></a>
          <nav className="nav-links" aria-label="Navigasi utama">
            <a href="#cara-kerja">Cara kerja</a><a href="#hitung">Hitung laba</a><a href="#harga">Harga</a><a href="#faq">FAQ</a>
          </nav>
          <div className="nav-right">
            <a className="textlink nav-login" href="/login">Masuk</a>
            <a className="btn btn-primary btn-sm" href={REGISTER}>Coba Gratis</a>
          </div>
        </div>
      </header>

      <main>
        <section className="hero" id="top">
          <img className="hero-swoosh" src="/landing/hero-swoosh.webp" alt="" aria-hidden="true" width={630} height={694} />
          <div className="wrap hero-grid">
            <div>
              <h1>Omzet besar belum tentu untung. Lihat <span className="accent">laba bersihmu</span> setiap hari.</h1>
              <p className="lead">Pesanin menghitung otomatis 20+ potongan Shopee, HPP, dan biaya iklan di setiap pesanan. Kamu langsung tahu produk mana yang cuan dan mana yang diam-diam boncos.</p>
              <div className="hero-cta">
                <a className="btn btn-primary" href={REGISTER}>Cek Laba Tokoku — Gratis
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg></a>
                <WaLink className="textlink" text="Halo tim Pesanin, saya mau tanya dulu" target="_blank" rel="noopener"><WaIcon />Tanya dulu via WhatsApp</WaLink>
              </div>
              <div className="micro">
                {["Terhubung dalam 5 menit", "Gratis hingga 100 order/bulan", "Tanpa kartu kredit"].map((t) => <span key={t}><Check />{t}</span>)}
              </div>
              <div className="adoption">
                <div className="avatars" aria-hidden="true"><i>R</i><i>A</i><i>D</i></div>
                <div className="adoption-pill">Dipercaya oleh <b>20+ Seller Shopee</b></div>
              </div>
            </div>

            <div>
              <div className="order-card" aria-label="Contoh rincian laba satu pesanan">
                <div className="order-top">
                  <div><div className="order-id">Pesanan #240987 · Varian Hitam, L</div><div className="order-prod">Kaos Oversize Cotton Combed</div></div>
                  <span className="tag tag-shopee">Shopee</span>
                </div>
                <div className="rows">
                  <div className="row"><span className="lbl">Harga jual</span><span className="pos">Rp100.000</span></div>
                  <div className="row"><span className="lbl">Biaya admin &amp; layanan</span><span className="neg">−Rp14.500</span></div>
                  <div className="row"><span className="lbl">Program gratis ongkir &amp; voucher</span><span className="neg">−Rp8.000</span></div>
                  <div className="row"><span className="lbl">Iklan Shopee + PPN 11%</span><span className="neg">−Rp12.300</span></div>
                  <div className="row"><span className="lbl">HPP (modal barang)</span><span className="neg">−Rp59.000</span></div>
                  <div className="row total"><span><b>Laba bersih</b></span><HeroProfit /></div>
                </div>
                <div className="bar" aria-hidden="true">
                  {[["59%", "#8a90a2"], ["14.5%", "#fe551b"], ["8%", "#ffa07a"], ["12.3%", "#d63b2f"], ["6.2%", "#0f8a4f"]].map(([w, c]) => <span key={c} style={{ width: w, background: c }} />)}
                </div>
                <div className="legend">
                  {[["#8a90a2", "HPP"], ["#fe551b", "Admin & layanan"], ["#ffa07a", "Ongkir & voucher"], ["#d63b2f", "Iklan"], ["#0f8a4f", "Laba"]].map(([c, t]) => <span key={t}><i style={{ background: c }} />{t}</span>)}
                </div>
                <p className="card-note">Contoh ilustrasi. Angka di dashboard diambil dari rincian dana resmi tiap pesananmu.</p>
                <div className="float-alert">
                  <div className="dot">!</div>
                  <div><b>3 SKU rugi minggu ini</b><br /><span style={{ color: "var(--muted)" }}>Total −Rp412.000 setelah iklan</span></div>
                </div>
              </div>
            </div>
          </div>
        </section>

        <section className="calc" id="hitung">
          <div className="wrap">
            <div className="section-head">
              <span className="eyebrow">Hitung sendiri dalam 10 detik</span>
              <h2>Dari Rp100.000 yang dibayar pembeli, berapa yang benar-benar jadi milikmu?</h2>
              <p className="lead">Geser angkanya sesuai produkmu. Pesanin menghitung hal yang sama otomatis untuk <b>setiap</b> pesanan dan SKU.</p>
            </div>
            <Calculator />
          </div>
        </section>

        <section id="manfaat">
          <div className="wrap">
            <div className="section-head">
              <span className="eyebrow">Kenapa seller pakai Pesanin</span>
              <h2>Berhenti rekap Excel. Mulai ambil keputusan dari angka yang benar.</h2>
            </div>
            <div className="lcards">
              <article className="lcard c1">
                <div className="lvis" aria-hidden="true">
                  <div className="mini">
                    <div className="mini-h">Laba per SKU <small>Hari ini</small></div>
                    {[["#ffe1d3", "Kaos Oversize · L", "g", "+Rp6.200"], ["#ffeccc", "Hoodie Zip · XL", "g", "+Rp18.400"], ["#ffdfe3", "Tote Canvas", "r", "−Rp1.300"]].map(([bg, nm, c, v]) => (
                      <div className="sk-row" key={nm}><span className="thumb" style={{ background: bg }} /><span className="nm">{nm}</span><span className={`val ${c}`}>{v}</span></div>
                    ))}
                    <div className="tog"><span className="sw" />20+ potongan terbaca otomatis</div>
                  </div>
                </div>
                <div className="lbody"><div className="lt"><h3>Laba per SKU</h3></div><p>Semua potongan Shopee terbaca dari rincian dana resmi. Laba tiap pesanan dan varian langsung terlihat, tanpa rekap.</p></div>
              </article>
              <article className="lcard c2">
                <div className="lvis" aria-hidden="true">
                  <div className="pills">
                    <div className="pill hl">Iklan Hoodie Zip · ROAS 5,1x<small>Laba setelah iklan +Rp1,2 jt</small><span className="ck"><Check w={3} /></span></div>
                    <div className="pill dim">Iklan Tote Canvas · ROAS 8,2x<small>Ternyata rugi −Rp240 rb</small></div>
                    <div className="pill sk"><i /></div>
                  </div>
                </div>
                <div className="lbody"><div className="lt"><h3>Iklan yang cuan</h3></div><p>Biaya Shopee Ads plus PPN 11% dipotong dari laba tiap produk. ROAS tinggi belum tentu untung; di sini bedanya terlihat.</p></div>
              </article>
              <article className="lcard c3">
                <div className="lvis" aria-hidden="true">
                  <div className="mini">
                    <div className="al-h"><span className="bell"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M6 8a6 6 0 1 1 12 0c0 7 3 9 3 9H3s3-2 3-9" /><path d="M10 21h4" /></svg></span><b>Peringatan Pesanin</b><span className="badge-s">PERLU CEK</span></div>
                    <p className="al-q">3 SKU mulai rugi minggu ini</p>
                    <div className="al-box"><span className="dot">!</span><div className="ln"><span>HPP belum diisi: 4 SKU</span><i /><i style={{ width: "70%" }} /></div></div>
                  </div>
                </div>
                <div className="lbody"><div className="lt"><h3>Alarm boncos</h3></div><p>Dapat peringatan saat produk mulai rugi, HPP belum diisi, atau dana belum cair, sebelum kerugiannya membesar.</p></div>
              </article>
            </div>
            <p className="more-link">Jualan lewat Instagram, TikTok, atau WhatsApp juga? <a href={SOCIAL}>Lihat Pesanin untuk Sosmed &amp; Web →</a></p>
          </div>
        </section>

        <section className="how" id="cara-kerja">
          <div className="wrap">
            <HowItWorks
              head={<div><span className="eyebrow">Cara kerja</span><h2>Lihat laba pertamamu dalam 5 menit.<span>Empat langkah, tanpa input pesanan manual.</span></h2></div>}
              panels={STEPS}
            />
          </div>
        </section>

        <section className="proof" id="bukti">
          <div className="wrap">
            <div className="section-head"><span className="eyebrow">Hasil seller</span><h2>Yang ditemukan seller setelah melihat laba bersihnya</h2></div>
            <div className="stats">
              <div className="stat"><div className="ico"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 7l6 6 4-4 8 8" /><path d="M15 17h6v-6" /></svg></div><div className="num">7<small>SKU</small></div><p>produk rugi ditemukan rata-rata di minggu pertama</p></div>
              <div className="stat"><div className="ico"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg></div><div className="num">6<small>jam</small></div><p>waktu rekap Excel yang dihemat setiap minggu</p></div>
              <div className="stat"><div className="ico"><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" /><path d="M9 8h6M9 12h6" /></svg></div><div className="num"><small>Rp</small>4,8<small>miliar</small></div><p>nilai pesanan yang sudah dihitung laba bersihnya</p></div>
            </div>
            <p className="stats-note">Rata-rata dari seller Shopee yang memakai Pesanin.</p>
            <Testimonials>
              {TESTI.map((t) => (
                <figure className="t-card" key={t.name}>
                  <div className="t-head"><img src={t.img} alt={`Foto ${t.name}`} width={70} height={72} /><div><b>{t.name}</b><small>{t.shop}</small></div></div>
                  <blockquote>{t.q}</blockquote>
                </figure>
              ))}
            </Testimonials>
          </div>
        </section>

        <section style={{ padding: "64px 0" }}>
          <div className="wrap">
            <div className="band">
              <div><h2>Cari tahu produk mana yang diam-diam rugi.</h2><p>Hubungkan toko Shopee-mu, lihat laba bersih hari ini. Gratis hingga 100 order/bulan.</p></div>
              <a className="btn btn-primary" href={REGISTER}>Cek Laba Tokoku — Gratis</a>
            </div>
          </div>
        </section>

        <section id="harga" style={{ paddingTop: 24 }}>
          <div className="wrap">
            <div className="section-head"><span className="eyebrow">Harga</span><h2>Bayar sesuai jumlah pesananmu</h2><p className="lead">Mulai gratis. Naik paket hanya saat tokomu tumbuh.</p></div>
            <Pricing />
            <div className="enterprise" id="enterprise">
              <div>
                <h3>Scale &amp; Enterprise</h3>
                <p>Untuk big seller, brand, dan agensi dengan 50.000–100.000+ order/bulan: unlimited toko &amp; multi-gudang, deteksi anomali penuh, dedicated account manager, dan SLA prioritas.</p>
              </div>
              <WaLink className="btn btn-ghost" text="Halo tim Pesanin, saya tertarik paket Scale & Enterprise" target="_blank" rel="noopener">Hubungi Tim Sales</WaLink>
            </div>
            <p className="fine">Biaya payment gateway (Midtrans) dan ongkir (RajaOngkir) dibayar langsung sesuai tarif resmi mitra, tanpa markup.</p>
          </div>
        </section>

        <section id="faq" style={{ background: "var(--bg-2)" }}>
          <div className="wrap">
            <div className="section-head"><h2>Pertanyaan yang sering diajukan</h2></div>
            <div className="faq">
              {FAQ.map(([q, a], i) => <details key={q} open={i === 0}><summary>{q}</summary><div className="ans">{a}</div></details>)}
            </div>
          </div>
        </section>

        <section className="final">
          <div className="wrap">
            <h2>Berhenti menebak untung.<br />Lihat angkanya hari ini.</h2>
            <p className="lead">Hubungkan tokomu dalam 5 menit dan temukan laba bersih dari setiap pesanan.</p>
            <a className="btn btn-primary" href={REGISTER}>Cek Laba Tokoku — Gratis</a>
            <div className="micro" style={{ justifyContent: "center" }}><span>Gratis hingga 100 order/bulan</span><span>·</span><span>Tanpa kartu kredit</span><span>·</span><span>Integrasi resmi Shopee</span></div>
          </div>
        </section>
      </main>

      <footer>
        <div className="wrap">
          <div className="foot">
            <div>
              <a className="logo" href="#top"><img src="/landing/logo-wordmark.webp" alt="Pesanin" width={121} height={26} /></a>
              <p style={{ marginTop: 12, maxWidth: 320 }}>Hitung laba bersih otomatis untuk seller Shopee: potongan marketplace, HPP, dan iklan dalam satu dashboard.</p>
            </div>
            <div><h4>Produk</h4><a href="#manfaat">Manfaat</a><a href="#hitung">Kalkulator laba</a><a href="#harga">Harga</a><a href={SOCIAL}>Untuk Sosmed &amp; Web</a><a href="/blog">Blog</a></div>
            <div><h4>Akun</h4><a href="/login">Masuk</a><a href={REGISTER}>Coba Gratis</a><WaLink target="_blank" rel="noopener">WhatsApp Support</WaLink></div>
            <div><h4>Kontak &amp; Legal</h4><a href="mailto:admin@pesanin.id">admin@pesanin.id</a><a href="/privacy-policy">Kebijakan Privasi</a><a href="/terms-of-service">Ketentuan Layanan</a></div>
          </div>
          <p className="copy">© {new Date().getFullYear()} Pesanin (pesanin.id)</p>
        </div>
      </footer>

      <StickyCta />
    </div>
  );
}
