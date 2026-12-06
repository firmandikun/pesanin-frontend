"use client";
import { Banknote, Bell, Blocks, ChevronRight, ChevronUp, ClipboardCheck, Clock, Goal, LayoutGrid, Megaphone, MessageCircle, Package, Printer, ShoppingBag, Store, TrendingUp, Truck, Wallet } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Logo } from "@/components/atoms/Logo";

/**
 * Landing hero: the Pesanin dashboard drawn in code (instead of a screenshot), at a fixed design width and scaled
 * to fit, so it stays sharp and its numbers are easy to change. The figures are illustrative but consistent with
 * each other the way the real app computes them:
 * - laba bersih = omzet − (HPP + potongan) − biaya iklan; ROAS = omzet ÷ biaya iklan; rata-rata = omzet ÷ pesanan
 * - ~10.700 pesanan/bln (≈ 535/hari, typical Shopee basket ≈ Rp45rb): the open "perlu dikirim / siap cetak"
 *   backlog is about 2 days of orders; plan Pro (30.000 pesanan/bln), since Bisnis stops at 10.000
 * - target: day 20 of 31 (12 days left incl. today); perlu/hari = (target − tercapai) ÷ 12;
 *   proyeksi = sampai kemarin + rata-rata 7 hari × 12.
 */
const W = 1180; // design width (px)

const rp = (n: number) => "Rp" + n.toLocaleString("id-ID");

const ACTIONS: [number, string, LucideIcon, string][] = [
  [1248, "Pesanan Shopee perlu dikirim", Truck, "bg-orange-50 text-[#ee4d2d]"],
  [1036, "Resi Shopee siap dicetak", Printer, "bg-sky-50 text-sky-600"],
  [86, "Pesanan web tertunda", Clock, "bg-amber-50 text-amber-600"],
  [42, "Transfer perlu dikonfirmasi", Banknote, "bg-emerald-50 text-emerald-600"],
];

const KPI: [LucideIcon, string, string, string, boolean?][] = [
  [Wallet, "Omset", rp(482_750_000), "12.904 item terjual"],
  [Banknote, "Laba bersih", rp(96_540_000), "Margin 20%", true],
  [ShoppingBag, "Pesanan", "10.728", "Rata-rata Rp44.999"],
  [Megaphone, "Biaya iklan", rp(38_620_000), "ROAS 12,5x"],
  [Package, "HPP + potongan", rp(347_590_000), "HPP 271,6 jt · admin 76 jt"],
];

/** Same menu as the app's sidebar today: top items, then groups opened with their sub-menus. */
const SIDEBAR: { icon: LucideIcon; label: string; active?: boolean; children?: string[] }[] = [
  { icon: Megaphone, label: "Info Terbaru" },
  { icon: LayoutGrid, label: "Dashboard", active: true },
  { icon: Package, label: "Produk" },
  { icon: Blocks, label: "Dropship Pesanin" },
  { icon: Store, label: "Marketplace", children: ["Daftar Toko", "Pesanan Shopee", "Iklan Shopee", "Cek Margin", "Stok Master"] },
  { icon: ClipboardCheck, label: "Pesanan Media Sosial", children: ["Semua Pesanan Medsos", "Checkout Ditinggalkan", "Konfirmasi Pembayaran", "Cek Ongkir"] },
  { icon: MessageCircle, label: "Chat", children: ["Kotak Masuk", "Broadcast", "Template WhatsApp", "Pelanggan"] },
];

function Stat({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="rounded-lg bg-slate-50 px-3 py-2.5">
      <p className="text-[12px] text-slate-500">{label}</p>
      <p className="text-[15px] font-bold text-slate-800">{value}</p>
      {sub && <p className="text-[11px] text-slate-400">{sub}</p>}
    </div>
  );
}

function TargetMetric({ icon: Icon, tone, label, formula, actual, target, avg, needed, projection }: {
  icon: LucideIcon; tone: string; label: string; formula: string; actual: number; target: number; avg: number; needed: number; projection: number;
}) {
  const pct = (actual / target) * 100;
  const ideal = (19 / 31) * 100;
  const fmtPct = (n: number) => `${(Math.round(n * 10) / 10).toString().replace(".", ",")}%`;
  return (
    <div className="flex-1 rounded-xl border border-slate-100 p-4">
      <div className="flex items-start justify-between">
        <div className="flex items-center gap-2.5">
          <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${tone}`}><Icon size={17} /></span>
          <div><p className="text-[14px] font-semibold text-slate-700">{label}</p><p className="text-[11px] text-slate-400">{formula}</p></div>
        </div>
        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">Sesuai jalur</span>
      </div>
      <p className="mt-3 text-[26px] font-bold text-slate-800">{rp(actual)}</p>
      <p className="text-[12px] text-slate-500">dari target <b className="text-slate-700">{rp(target)}</b> · {fmtPct(pct)}</p>
      <div className="relative mt-3 h-2 rounded-full bg-slate-100">
        <div className="h-full rounded-full bg-emerald-500" style={{ width: `${pct}%` }} />
        <span className="absolute -top-1 h-4 w-0.5 rounded bg-slate-600" style={{ left: `${ideal}%` }} />
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-slate-400"><span>Tercapai {fmtPct(pct)}</span><span>Ideal hari ini {fmtPct(ideal)}</span></div>
      <div className="mt-3 grid grid-cols-3 gap-2">
        <Stat label="Perlu per hari" value={rp(needed)} />
        <Stat label="Rata-rata 7 hari" value={rp(avg)} sub="per hari" />
        <Stat label="Proyeksi akhir bulan" value={rp(projection)} sub={`${Math.round((projection / target) * 100)}% dari target`} />
      </div>
    </div>
  );
}

export function HeroDashboard() {
  const box = useRef<HTMLDivElement>(null);
  const inner = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.55);
  const [h, setH] = useState(0);
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const fit = () => { setScale(el.clientWidth / W); setH(inner.current?.offsetHeight ?? 0); };
    fit();
    const ro = new ResizeObserver(fit);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return (
    <div ref={box} className="relative w-full overflow-hidden rounded-[12px] bg-[#f4f6f9]" style={{ height: h ? h * scale : undefined, aspectRatio: h ? undefined : "1180 / 820" }}>
      <div ref={inner} aria-label="Dashboard Pesanin" className="absolute left-0 top-0 origin-top-left select-none text-left" style={{ width: W, transform: `scale(${scale})` }}>
        {/* Top bar */}
        <div className="flex h-14 items-center justify-between border-b border-slate-200 bg-white px-5">
          <Logo />
          <div className="flex items-center gap-4 text-[13px] text-slate-600">
            <span className="rounded-full bg-orange-50 px-3 py-1 font-semibold text-[#fe551b]">Pro</span>
            <Bell size={17} />
            <span className="font-medium text-slate-800">Toko Kamu</span>
          </div>
        </div>
        <div className="flex">
          {/* Sidebar */}
          <div className="w-[220px] shrink-0 bg-[#ec6436] px-3 py-4 text-[14px] text-white">
            {SIDEBAR.map(({ icon: Icon, label, active, children }) => (
              <div key={label} className="mb-0.5">
                <div className={`flex items-center gap-3 rounded-lg px-3 py-2.5 ${active ? "bg-white/20 font-semibold" : ""}`}>
                  <Icon size={17} className="shrink-0" />
                  <span className="flex-1 truncate">{label}</span>
                  {children && <ChevronUp size={14} className="opacity-80" />}
                </div>
                {children?.map((c) => <div key={c} className="truncate py-[7px] pl-[46px] pr-3 text-[13px] text-white/90">{c}</div>)}
              </div>
            ))}
          </div>
          {/* Main */}
          <div className="flex-1 space-y-4 p-6">
            <div>
              <p className="text-[24px] font-bold text-slate-900">Dashboard</p>
              <p className="text-[13px] text-slate-500">Ringkasan semua channel bulan ini: Shopee, checkout web, dan input manual.</p>
            </div>
            <div className="grid grid-cols-4 gap-3">
              {ACTIONS.map(([n, label, Icon, tone]) => (
                <div key={label} className="flex items-center gap-3 rounded-xl bg-white p-3">
                  <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${tone}`}><Icon size={17} /></span>
                  <span className="flex-1"><b className="block text-[18px] leading-tight text-slate-900">{n.toLocaleString("id-ID")}</b><span className="text-[11px] leading-tight text-slate-500">{label}</span></span>
                  <ChevronRight size={14} className="text-slate-300" />
                </div>
              ))}
            </div>
            <div className="grid grid-cols-5 gap-3">
              {KPI.map(([Icon, label, value, hint, dark]) => (
                <div key={label} className={`rounded-xl p-4 ${dark ? "bg-[#111a33] text-white" : "bg-white"}`}>
                  <p className={`flex items-center gap-1.5 text-[13px] ${dark ? "text-white/80" : "text-slate-500"}`}><Icon size={14} />{label}</p>
                  <p className={`mt-1.5 text-[19px] font-bold ${dark ? "text-white" : "text-slate-900"}`}>{value}</p>
                  <p className={`text-[11px] ${dark ? "text-white/60" : "text-slate-400"}`}>{hint}</p>
                </div>
              ))}
            </div>
            <div className="rounded-2xl bg-white p-5">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-gradient-to-br from-[#FE551B] to-[#ff8a4c] text-white"><Goal size={20} /></span>
                <div>
                  <p className="text-[15px] font-bold text-slate-800">Target Desember 2026</p>
                  <p className="flex items-center gap-2 text-[12px] text-slate-500"><span className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100"><span className="block h-full w-[64%] rounded-full bg-slate-400" /></span>Hari ke-20 dari 31 · sisa 12 hari</p>
                </div>
              </div>
              <div className="mt-4 flex gap-3">
                <TargetMetric icon={TrendingUp} tone="bg-indigo-50 text-[#4263c9]" label="Omzet" formula="Harga barang terjual, sebelum potongan"
                  actual={482_750_000} target={700_000_000} avg={25_100_000} needed={18_104_167} projection={762_650_000} />
                <TargetMetric icon={Banknote} tone="bg-orange-50 text-[#e05510]" label="Laba bersih" formula="Omzet − admin − HPP − iklan − operasional"
                  actual={96_540_000} target={130_000_000} avg={5_020_000} needed={2_788_334} projection={152_520_000} />
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
