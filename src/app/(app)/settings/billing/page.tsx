"use client";
import { AlertTriangle, Building2, Check, Clock, Eye, Loader2, Megaphone, Receipt, Store } from "lucide-react";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { CheckoutDialog, InvoiceDialog, PayDialog } from "@/components/organisms/features/billing/Dialogs";
import { Billing, fmtDay, Invoice, INVOICE_STATUS, LIMIT_LABEL, METHOD, otherTrack, PlanInfo, Track, TRACK_SHORT, yearlyOf } from "@/components/organisms/features/billing/types";
import { WaLink } from "@/components/organisms/features/marketing/Contact";
import { EmptyState, PageHead, Toggle } from "@/components/organisms/features/kit";
import { api, ApiError, rupiah } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { paySnap } from "@/lib/midtrans";

function Meter({ label, used, limit }: { label: string; used: number; limit: number | null }) {
  const pct = limit === null ? 0 : limit === 0 ? 100 : Math.min(100, (used / limit) * 100);
  const tone = pct >= 100 ? "bg-rose-500" : pct >= 80 ? "bg-amber-500" : "bg-slate-800";
  return (
    <div>
      <div className="flex items-baseline justify-between text-sm">
        <span className="text-slate-600">{label}</span>
        <span className="tabular-nums text-slate-800">{used.toLocaleString("id-ID")}<span className="text-slate-400"> / {limit === null ? "tanpa batas" : limit.toLocaleString("id-ID")}</span></span>
      </div>
      {limit !== null && (
        <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100">
          <div className={`h-full rounded-full ${tone}`} style={{ width: `${Math.max(pct, used ? 2 : 0)}%` }} />
        </div>
      )}
    </div>
  );
}

const Seg = <T extends string>({ value, options, onChange }: { value: T; options: [T, React.ReactNode][]; onChange: (v: T) => void }) => (
  <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
    {options.map(([k, label]) => (
      <button key={k} type="button" onClick={() => onChange(k)} className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm transition ${value === k ? "bg-slate-900 font-semibold text-white" : "text-slate-600 hover:text-slate-900"}`}>{label}</button>
    ))}
  </div>
);

export default function BillingPage() {
  const [d, setD] = useState<Billing | null>(null);
  const [period, setPeriod] = useState<"monthly" | "yearly">("monthly");
  const [buy, setBuy] = useState<PlanInfo | null>(null);
  const [viewTrack, setViewTrack] = useState<Track | null>(null);
  const [addon, setAddon] = useState(false);
  const [pay, setPay] = useState<Invoice | null>(null);
  const [view, setView] = useState<Invoice | null>(null);
  const [paying, setPaying] = useState<number | null>(null);
  const [notice, setNotice] = useState<{ tone: "ok" | "warn" | "err"; text: string } | null>(null);
  const { user, setUser } = useAuth();
  const params = useSearchParams();
  const opened = useRef(false);
  const load = useCallback(() => api<Billing>("/billing").then((b) => {
    setD(b);
    if (b.billing === "monthly" || b.billing === "yearly") setPeriod(b.billing);
    setViewTrack((v) => v ?? b.track);
    setAddon((a) => a || b.addon);
    // Keep the header plan badge and the trial/lock state in sync after a payment.
    if (user && (user.active_plan !== b.plan || user.subscription?.status !== b.subscription.status)) setUser({ ...user, active_plan: b.plan as NonNullable<typeof user.active_plan>, subscription: b.subscription });
    return b;
  }), [user, setUser]);
  useEffect(() => { load(); }, [load]);
  // Arriving from the plan picker (/langganan): open checkout for the chosen plan right away.
  useEffect(() => {
    const want = params.get("buy");
    if (!d || opened.current || !want) return;
    opened.current = true;
    const p = d.plans.find((x) => x.id === want && x.monthly > 0);
    if (p) { const per = params.get("period"); if (per === "monthly" || per === "yearly") setPeriod(per); setBuy(p); }
  }, [d, params]);

  /**
   * Pay an invoice: Midtrans Snap popup when Pesanin's Midtrans is configured, otherwise the old payment-code
   * dialog. After the popup the page re-reads the billing a few times: the plan turns active as soon as Midtrans
   * confirms the payment (notification, or the status check the billing endpoint does).
   */
  const payInvoice = async (inv: Invoice) => {
    if (!d?.midtrans || inv.method !== "midtrans") { setPay(inv); return; }
    setPaying(inv.id); setNotice(null);
    try {
      const token = inv.snap_token ?? (await api<Invoice>(`/billing/invoices/${inv.id}/pay`, { method: "POST" })).snap_token;
      if (!token) throw new Error("Link pembayaran belum tersedia.");
      const result = await paySnap(d.midtrans, token);
      if (result === "success" || result === "pending") {
        setNotice({ tone: "ok", text: result === "success" ? "Pembayaran diterima. Paket diaktifkan dalam beberapa detik." : "Menunggu pembayaran. Selesaikan sesuai instruksi Midtrans (mis. transfer ke nomor VA); paket aktif otomatis setelah dibayar." });
        for (let i = 0; i < 6; i++) {
          const b = await load();
          if (b.invoices.find((x) => x.id === inv.id)?.status === "paid") { setNotice({ tone: "ok", text: `Pembayaran lunas. Paket ${b.effective.name} sudah aktif.` }); break; }
          await new Promise((r) => setTimeout(r, 2500));
        }
      } else if (result === "error") {
        setNotice({ tone: "err", text: "Pembayaran gagal di Midtrans. Coba lagi atau pilih metode lain." });
      }
    } catch (e) {
      setNotice({ tone: "err", text: e instanceof ApiError || e instanceof Error ? e.message : "Pembayaran belum bisa dibuka." });
    } finally {
      setPaying(null);
    }
  };

  if (!d) return <div className="py-24 text-center text-sm text-slate-400">Memuat paket…</div>;

  const current = d.plans.find((p) => p.id === d.plan)!;
  const vt: Track = viewTrack ?? d.track;
  const limits = d.effective.limits;
  const priceOf = (p: PlanInfo) => p.monthly + (addon && d.addon_on_sale ? p.addon_monthly ?? 0 : 0);
  const paidMonthly = d.effective.monthly + (d.addon && d.plan !== "enterprise" ? current.addon_monthly ?? 0 : 0);
  const switchFree = async (t: Track) => { await api("/billing/track", { method: "PUT", json: { track: t } }); load(); };
  const unpaid = d.invoices.find((i) => i.status === "unpaid");
  const daysLeft = d.expires_at ? Math.max(0, Math.ceil((new Date(d.expires_at).getTime() - Date.now()) / 864e5)) : null;
  const total = d.billing === "yearly" ? 365 : d.billing === "trial" ? d.trial_days : 30;
  const toggleRenew = async (v: boolean) => { setD({ ...d, auto_renew: v }); await api("/billing/auto-renew", { method: "PUT", json: { auto_renew: v } }); };
  const near = LIMIT_LABEL.filter(([k]) => { const l = limits[k]; return l != null && l > 0 && (d.usage[k] ?? 0) / l >= 0.8; });
  const planName = (id: string) => d.plans.find((p) => p.id === id)?.name ?? id;
  // "Segera hadir": a track not on sale yet (a store already on it can still renew).
  const soon = (t: Track) => (d.coming_soon ?? []).includes(t) && d.track !== t;

  return (
    <div className="space-y-5">
      <PageHead title="Paket & Tagihan" tutorial={false} crumbs={[["Settings"], ["Paket & Tagihan"]]} />

      {notice && (
        <p className={`rounded-xl px-4 py-3 text-sm ${notice.tone === "ok" ? "bg-emerald-50 text-emerald-800" : notice.tone === "warn" ? "bg-amber-50 text-amber-800" : "bg-rose-50 text-rose-700"}`}>{notice.text}</p>
      )}
      {unpaid && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
          <Clock size={18} className="shrink-0 text-amber-600" />
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-semibold text-slate-800">Tagihan {planName(unpaid.plan)} menunggu pembayaran · {rupiah(unpaid.total)}</p>
            <p className="text-slate-600">{unpaid.method === "midtrans" ? "QRIS, Virtual Account, atau e-wallet" : METHOD[unpaid.method]?.label} · bayar sebelum {new Date(unpaid.due_at).toLocaleString("id-ID", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</p>
          </div>
          <button onClick={() => payInvoice(unpaid)} disabled={paying !== null} className="inline-flex h-10 items-center gap-2 rounded-lg bg-brand-500 px-5 text-sm font-semibold text-white hover:bg-brand-600 disabled:opacity-60">
            {paying === unpaid.id && <Loader2 size={15} className="animate-spin" />}Bayar sekarang
          </button>
        </div>
      )}
      {d.subscription.status === "expired" && (
        <div className="flex items-start gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700"><AlertTriangle size={18} className="mt-0.5 shrink-0" />{d.subscription.reason === "trial" ? "Masa trial sudah berakhir." : "Masa paket dan masa tenggang sudah berakhir."} Dashboard dikunci sampai kamu memilih paket di bawah. Data kamu tetap tersimpan.</div>
      )}

      {/* Paket kamu + pemakaian */}
      <div className="grid gap-5 lg:grid-cols-2">
        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-start justify-between gap-3">
            <div>
              <p className="text-xs font-medium uppercase tracking-wide text-slate-400">Paket kamu</p>
              <h2 className="mt-1 text-2xl font-bold text-slate-900">{d.effective.name} <span className="text-base font-medium text-slate-500">· {TRACK_SHORT[d.track]}{d.addon ? ` + ${TRACK_SHORT[otherTrack(d.track)]}` : ""}</span></h2>
              <p className="mt-0.5 text-sm text-slate-600">
                {d.billing === "trial" ? `Trial ${d.trial_days} hari, semua fitur Bisnis terbuka` : paidMonthly ? `${rupiah(d.billing === "yearly" ? yearlyOf(paidMonthly, d.yearly_discount) : paidMonthly)} per ${d.billing === "yearly" ? "tahun" : "bulan"} · belum termasuk PPN` : "Gratis"}
              </p>
            </div>
            {d.billing && d.billing !== "trial" && <span className="rounded-md bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600">{d.billing === "yearly" ? "Tahunan" : "Bulanan"}</span>}
          </div>

          {d.expires_at && daysLeft !== null && (
            <div className="mt-5">
              <div className="flex justify-between text-sm"><span className="text-slate-500">{d.billing === "trial" ? "Trial berakhir" : d.auto_renew ? "Diperpanjang" : "Berakhir"} {fmtDay(d.expires_at)}</span><span className="font-semibold text-slate-800">{daysLeft} hari lagi</span></div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-brand-500" style={{ width: `${Math.min(100, (daysLeft / total) * 100)}%` }} /></div>
            </div>
          )}
          {d.billing === "trial" ? (
            <p className="mt-4 text-sm text-slate-500">Setelah trial berakhir, dashboard dikunci sampai kamu memilih paket. Tidak ada tagihan otomatis.</p>
          ) : d.expires_at ? (
            <label className="mt-4 flex items-center justify-between gap-4 border-t border-slate-100 pt-4 text-sm">
              <span><span className="block font-medium text-slate-800">Perpanjang otomatis</span><span className="text-slate-500">Tagihan baru dibuat 3 hari sebelum masa aktif habis</span></span>
              <Toggle checked={d.auto_renew} onChange={toggleRenew} />
            </label>
          ) : null}
          <div className="mt-5 flex flex-wrap gap-2">
            {current.monthly > 0 && current.self_serve && (
              <button onClick={() => { setViewTrack(d.track); setAddon(d.addon); setBuy(current); }} className="h-10 rounded-lg bg-slate-900 px-4 text-sm font-semibold text-white hover:bg-slate-800">{d.billing === "trial" ? `Langganan ${current.name}` : "Perpanjang"}</button>
            )}
            <a href="#paket" className="flex h-10 items-center rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-700 hover:bg-slate-50">{current.rank < 3 ? "Bandingkan & upgrade" : "Lihat paket"}</a>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-5">
          <div className="flex items-baseline justify-between">
            <h2 className="font-semibold text-slate-900">Pemakaian</h2>
            <span className="text-xs text-slate-400">Pesanan dihitung ulang tiap tanggal 1</span>
          </div>
          <div className="mt-4 space-y-3.5">
            {LIMIT_LABEL.filter(([k]) => limits[k] !== 0 || (d.usage[k] ?? 0) > 0).map(([k, l]) => <Meter key={k} label={l} used={d.usage[k] ?? 0} limit={limits[k] ?? null} />)}
          </div>
          {near.length > 0 && (
            <p className="mt-4 flex gap-2 rounded-lg bg-amber-50 p-3 text-xs text-amber-800"><AlertTriangle size={14} className="mt-px shrink-0" />{near.map(([, l]) => l).join(", ")} hampir mencapai batas paket. Pesanan pembeli tetap diterima walau kuota habis.</p>
          )}
        </section>
      </div>

      {/* Pilih paket: the same plans, copy and prices as the website (database) */}
      <section id="paket" className="scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-slate-900">Pilih paket</h2>
            <p className="text-sm text-slate-500">Harga belum termasuk PPN {d.tax_percent}%.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Seg value={vt} onChange={setViewTrack} options={[["marketplace", <><Store size={14} />Seller Shopee</>], ["social", <><Megaphone size={14} />Sosial Media & Web</>]]} />
            <Seg value={period} onChange={setPeriod} options={[["monthly", "Bulanan"], ["yearly", <>Tahunan <span className={`text-xs ${period === "yearly" ? "text-white/70" : "text-brand-600"}`}>−{d.yearly_discount}%</span></>]]} />
          </div>
        </div>

        {d.addon_on_sale && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3 text-sm">
          <label className="flex items-start gap-2.5">
            <input type="checkbox" className="mt-0.5 h-4 w-4 accent-brand-500" checked={addon} onChange={(e) => setAddon(e.target.checked)} />
            <span><span className="font-medium text-slate-800">Tambah jalur {TRACK_SHORT[otherTrack(vt)]}</span> <span className="text-slate-500">· add-on hemat {d.addon_discount}%, untuk yang jualan di Shopee sekaligus Meta Ads / WhatsApp</span></span>
          </label>
          {vt !== d.track && ["free", "trial"].includes(d.subscription.status) && !soon(vt) && (
            <button onClick={() => switchFree(vt)} className="text-xs font-semibold text-brand-600 hover:underline">Pakai jalur {TRACK_SHORT[vt]} sekarang</button>
          )}
        </div>}
        {soon(vt) && (
          <p className="mt-4 rounded-xl bg-slate-50 px-4 py-3 text-sm text-slate-600"><span className="font-medium text-slate-800">{d.tracks[vt]} segera hadir.</span> Harga & fitur di bawah sebagai gambaran; paketnya belum bisa dibeli.</p>
        )}

        <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          {d.catalog[vt].filter((x) => x.id !== "enterprise").map((p) => {
            const isCurrent = p.id === d.plan && vt === d.track && (d.addon === addon || !p.monthly);
            const monthly = priceOf(p);
            const perMonth = period === "yearly" && monthly ? yearlyOf(monthly, d.yearly_discount) / 12 : monthly;
            const cs = soon(vt);
            const cta = cs ? "Segera hadir" : isCurrent ? (p.monthly ? "Perpanjang" : "Paket saat ini") : p.rank > current.rank ? `Upgrade ke ${p.name}` : p.monthly ? `Pindah ke ${p.name}` : "Paket dasar";
            return (
              <div key={p.id} className={`flex flex-col rounded-xl border p-5 ${isCurrent ? "border-slate-900" : p.highlight ? "border-brand-400" : "border-slate-200"}`}>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-semibold text-slate-900">{p.name}</h3>
                  {isCurrent ? <span className="text-xs font-semibold text-slate-900">Paket kamu</span> : p.highlight ? <span className="text-xs font-semibold text-brand-600">Paling banyak dipilih</span> : null}
                </div>
                <p className="mt-1 min-h-[40px] text-sm leading-snug text-slate-500">{p.desc}</p>
                <p className="mt-4 flex items-baseline gap-1">
                  <span className="text-2xl font-bold tabular-nums text-slate-900">{rupiah(Math.round(perMonth))}</span>
                  <span className="text-sm text-slate-500">/bulan</span>
                </p>
                <p className="min-h-[16px] text-xs text-slate-500">
                  {!monthly ? "Gratis selamanya" : period === "yearly" ? <><s className="text-slate-400">{rupiah(monthly)}</s> · ditagih {rupiah(yearlyOf(monthly, d.yearly_discount))}/tahun</> : addon ? `Termasuk add-on ${rupiah(p.addon_monthly ?? 0)}` : "Ditagih bulanan"}
                </p>
                <button disabled={!p.monthly || cs} onClick={() => setBuy(p)}
                  className={`mt-4 h-10 rounded-lg text-sm font-semibold transition disabled:cursor-default ${!p.monthly || cs ? "bg-slate-100 text-slate-400" : p.rank > current.rank || (p.highlight && !isCurrent) ? "bg-brand-500 text-white hover:bg-brand-600" : "border border-slate-300 text-slate-800 hover:bg-slate-50"}`}>
                  {cta}
                </button>
                <ul className="mt-5 space-y-2 border-t border-slate-100 pt-4 text-sm text-slate-600">
                  {p.features.map((f) => <li key={f} className="flex gap-2"><Check size={15} className="mt-0.5 shrink-0 text-brand-500" />{f}</li>)}
                  {addon && d.addon_on_sale && p.monthly > 0 && <li className="flex gap-2 font-medium text-slate-800"><Check size={15} className="mt-0.5 shrink-0 text-brand-500" />Plus jalur {TRACK_SHORT[otherTrack(vt)]}</li>}
                </ul>
              </div>
            );
          })}
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-4 rounded-xl border border-slate-200 p-4">
          <Building2 size={20} className="shrink-0 text-slate-500" />
          <div className="min-w-0 flex-1 text-sm">
            <p className="font-semibold text-slate-900">Enterprise{d.plan === "enterprise" && <span className="ml-2 text-xs font-semibold text-brand-600">Paket kamu</span>}</p>
            <p className="text-slate-500">{d.catalog[vt].find((x) => x.id === "enterprise")?.desc} Pesanan, toko & tim tanpa batas, kedua jalur, kontrak tahunan.</p>
          </div>
          <WaLink text="Halo tim Pesanin, saya mau jadwalkan demo & audit sistem untuk paket Enterprise" target="_blank" rel="noopener noreferrer" className="flex h-10 items-center rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-800 hover:bg-slate-50">Hubungi tim</WaLink>
        </div>
        <p className="mt-3 text-xs text-slate-400">Pelanggan lama tetap membayar harga lama sampai masa aktifnya habis; harga baru berlaku di tagihan berikutnya.</p>
      </section>

      {/* Riwayat tagihan */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
        <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-4">
          <Receipt size={16} className="text-slate-400" />
          <h2 className="font-semibold text-slate-900">Riwayat tagihan</h2>
        </div>
        {d.invoices.length === 0 ? <EmptyState text="Belum ada tagihan" sub="Tagihan muncul di sini setelah kamu memilih paket berbayar." variant="money" /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead><tr className="text-left text-xs text-slate-500">{["No. tagihan", "Tanggal", "Paket", "Masa aktif", "Metode", "Total", "Status", ""].map((h) => <th key={h} className="px-5 py-3 font-medium">{h}</th>)}</tr></thead>
              <tbody>
                {d.invoices.map((inv) => {
                  const [label, cls] = INVOICE_STATUS[inv.status];
                  return (
                    <tr key={inv.id} className="border-t border-slate-100">
                      <td className="px-5 py-3 font-mono text-xs text-slate-700">{inv.number}</td>
                      <td className="px-5 py-3 text-slate-600">{new Date(inv.created_at).toLocaleDateString("id-ID", { day: "2-digit", month: "short", year: "numeric" })}</td>
                      <td className="px-5 py-3 text-slate-800">{planName(inv.plan)}<span className="text-xs text-slate-500">{inv.track ? ` · ${TRACK_SHORT[inv.track]}${inv.addon ? " + add-on" : ""}` : ""} · {inv.billing === "yearly" ? "Tahunan" : "Bulanan"}</span></td>
                      <td className="px-5 py-3 text-slate-600">{new Date(inv.period_start).toLocaleDateString("id-ID", { day: "numeric", month: "short" })} – {new Date(inv.period_end).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "2-digit" })}</td>
                      <td className="px-5 py-3 text-slate-600">{inv.method === "midtrans" ? "Midtrans" : METHOD[inv.method]?.label ?? inv.method}</td>
                      <td className="px-5 py-3 font-medium tabular-nums text-slate-800">{rupiah(inv.total)}</td>
                      <td className="px-5 py-3"><span className={`whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium ${cls}`}>{label}</span></td>
                      <td className="px-5 py-3 text-right">
                        {inv.status === "unpaid"
                          ? <button onClick={() => payInvoice(inv)} disabled={paying !== null} className="inline-flex items-center gap-1 font-semibold text-brand-600 hover:underline disabled:opacity-60">{paying === inv.id && <Loader2 size={13} className="animate-spin" />}Bayar</button>
                          : <button onClick={() => setView(inv)} className="inline-flex items-center gap-1 text-slate-500 hover:text-slate-900"><Eye size={15} />Lihat</button>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {buy && <CheckoutDialog plan={buy} billing={period} data={d} track={vt} addon={addon && !!d.addon_on_sale} onClose={() => setBuy(null)} onCreated={(inv) => { setBuy(null); load(); payInvoice(inv); }} />}
      {pay && <PayDialog invoice={pay} canSimulate={d.can_simulate} onClose={() => setPay(null)} onChanged={load} />}
      {view && <InvoiceDialog invoice={view} plans={d.plans} onClose={() => setView(null)} />}
    </div>
  );
}
