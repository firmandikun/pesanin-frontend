"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Banknote, Goal, Loader2, Pencil, TrendingUp } from "lucide-react";
import type { LucideIcon } from "lucide-react";
import { useState } from "react";
import { api, ApiError, rupiah } from "@/lib/api";

type Status = "achieved" | "on_track" | "slightly_behind" | "behind" | null;
type Metric = { target: number | null; actual: number; today: number; progress: number | null; needed_per_day: number | null; avg_7d: number; projection: number; status: Status };
type Pace = {
  month: string; revenue_target: number | null; profit_target: number | null;
  suggest: { month: string; revenue_target: number | null; profit_target: number | null } | null;
  day: number; days_in_month: number; days_left: number; expected_progress: number;
  revenue: Metric; profit: Metric;
};

const STATUS: Record<Exclude<Status, null>, { label: string; chip: string; bar: string }> = {
  achieved: { label: "Tercapai", chip: "bg-emerald-50 text-emerald-700 ring-emerald-200", bar: "bg-emerald-500" },
  on_track: { label: "Sesuai jalur", chip: "bg-emerald-50 text-emerald-700 ring-emerald-200", bar: "bg-emerald-500" },
  slightly_behind: { label: "Sedikit tertinggal", chip: "bg-amber-50 text-amber-700 ring-amber-200", bar: "bg-amber-500" },
  behind: { label: "Tertinggal", chip: "bg-rose-50 text-rose-700 ring-rose-200", bar: "bg-rose-500" },
};

/** Same colours as the dashboard's "Omset & laba bersih" chart. */
const METRICS: { key: "revenue" | "profit"; label: string; icon: LucideIcon; tone: string; formula: string }[] = [
  { key: "revenue", label: "Omzet", icon: TrendingUp, tone: "bg-indigo-50 text-[#4263c9]", formula: "Harga barang terjual, sebelum potongan" },
  { key: "profit", label: "Laba bersih", icon: Banknote, tone: "bg-orange-50 text-[#e05510]", formula: "Omzet − admin − HPP − iklan − operasional" },
];

const monthLabel = (m: string) => new Date(`${m}-01T00:00:00`).toLocaleDateString("id-ID", { month: "long", year: "numeric" });
const digits = (v: string) => v.replace(/\D/g, "");
const grouped = (v: string) => (v ? Number(v).toLocaleString("id-ID") : "");
const pct = (n: number) => `${String(Math.round(n * 10) / 10).replace(".", ",")}%`;

function Stat({ label, value, warn, sub }: { label: string; value: string; warn?: boolean; sub?: string }) {
  return (
    <div className="min-w-0 rounded-lg bg-slate-50 px-2.5 py-2">
      <p className="truncate text-[11px] text-slate-500">{label}</p>
      <p className={`truncate text-[13px] font-bold ${warn ? "text-rose-600" : "text-slate-800"}`} title={value}>{value}</p>
      {sub && <p className="truncate text-[10px] text-slate-400">{sub}</p>}
    </div>
  );
}

/**
 * Dashboard → Target bulan ini: month-to-date omzet and laba bersih (always shown), and for each metric with a
 * target: progress against a straight-line "ideal today", what is needed per day vs the last 7 days' pace, and the
 * month-end projection. Same figures as the dashboard (all channels).
 */
export function SalesTargetCard() {
  const qc = useQueryClient();
  const { data: p, isError, error, refetch } = useQuery({ queryKey: ["sales-target"], queryFn: () => api<Pace>("/sales-target"), staleTime: 60_000, retry: 1 });
  const [edit, setEdit] = useState<{ revenue: string; profit: string } | null>(null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState("");

  if (isError) {
    return (
      <section className="flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white p-4 text-sm">
        <span className="flex items-center gap-2 text-slate-600"><Goal size={16} className="text-slate-400" />Target bulan ini belum bisa dimuat{error instanceof ApiError && error.message ? `: ${error.message}` : "."}</span>
        <button onClick={() => refetch()} className="rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50">Coba lagi</button>
      </section>
    );
  }
  if (!p) return <div className="h-48 animate-pulse rounded-2xl bg-white" />;

  const hasTarget = !!(p.revenue_target || p.profit_target);
  const open = () => {
    const src = hasTarget ? p : p.suggest;
    setErr("");
    setEdit({ revenue: src?.revenue_target ? String(src.revenue_target) : "", profit: src?.profit_target ? String(src.profit_target) : "" });
  };
  const save = async () => {
    if (!edit) return;
    setSaving(true); setErr("");
    try {
      const res = await api<Pace>("/sales-target", { method: "PUT", json: { revenue_target: Number(edit.revenue) || null, profit_target: Number(edit.profit) || null } });
      qc.setQueryData(["sales-target"], res);
      setEdit(null);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Target belum tersimpan. Coba lagi.");
    } finally {
      setSaving(false);
    }
  };
  const monthPct = (p.day / p.days_in_month) * 100;

  return (
    <section className="rounded-2xl bg-white p-4 sm:p-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#FE551B] to-[#ff8a4c] text-white shadow-sm"><Goal size={20} /></span>
          <div className="min-w-0">
            <h2 className="text-[15px] font-bold text-slate-800">Target {monthLabel(p.month)}</h2>
            <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
              <span className="h-1.5 w-20 overflow-hidden rounded-full bg-slate-100"><span className="block h-full rounded-full bg-slate-400" style={{ width: `${monthPct}%` }} /></span>
              Hari ke-{p.day} dari {p.days_in_month} · sisa {p.days_left} hari
            </div>
          </div>
        </div>
        {!edit && (
          <button
            onClick={open}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold ${hasTarget ? "border border-slate-200 text-slate-600 hover:bg-slate-50" : "bg-[#FE551B] text-white hover:bg-[#e94a12]"}`}
          >
            <Pencil size={12} />{hasTarget ? "Ubah target" : "Pasang target"}
          </button>
        )}
      </div>

      {edit ? (
        <div className="mt-4 rounded-xl border border-slate-100 bg-slate-50/60 p-4">
          <div className="grid gap-4 sm:grid-cols-2">
            {METRICS.map((m) => (
              <label key={m.key} className="block">
                <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700"><m.icon size={13} />Target {m.label.toLowerCase()}</span>
                <div className="mt-1.5 flex items-center rounded-lg border border-slate-300 bg-white focus-within:border-[#FE551B]">
                  <span className="pl-3 text-sm text-slate-400">Rp</span>
                  <input
                    inputMode="numeric"
                    value={grouped(edit[m.key])}
                    onChange={(e) => setEdit({ ...edit, [m.key]: digits(e.target.value) })}
                    placeholder={m.key === "revenue" ? "150.000.000" : "20.000.000"}
                    className="w-full bg-transparent px-2 py-2 text-sm outline-none"
                  />
                </div>
                <span className="mt-1 block text-[11px] text-slate-400">{m.formula}. Kosongkan kalau tidak dipakai.</span>
              </label>
            ))}
          </div>
          {!hasTarget && p.suggest && <p className="mt-3 text-[11px] text-slate-400">Diisi dari target {monthLabel(p.suggest.month)}.</p>}
          {err && <p className="mt-3 text-xs text-rose-600">{err}</p>}
          <div className="mt-4 flex gap-2">
            <button onClick={save} disabled={saving} className="inline-flex items-center gap-1.5 rounded-lg bg-[#FE551B] px-4 py-2 text-xs font-semibold text-white hover:bg-[#e94a12] disabled:opacity-60">
              {saving && <Loader2 size={13} className="animate-spin" />}Simpan target
            </button>
            <button onClick={() => setEdit(null)} className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs text-slate-600 hover:bg-slate-50">Batal</button>
          </div>
        </div>
      ) : (
        <div className="mt-4 grid gap-3 lg:grid-cols-2">
          {METRICS.map((def) => {
            const m = p[def.key];
            const st = m.target && m.status ? STATUS[m.status] : null;
            const projPct = m.target ? (m.projection / m.target) * 100 : 0;
            return (
              <div key={def.key} className="flex flex-col rounded-xl border border-slate-100 p-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className={`flex h-8 w-8 items-center justify-center rounded-lg ${def.tone}`}><def.icon size={16} /></span>
                    <div>
                      <p className="text-sm font-semibold text-slate-700">{def.label}</p>
                      <p className="text-[11px] text-slate-400">{def.formula}</p>
                    </div>
                  </div>
                  {st && <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${st.chip}`}>{st.label}</span>}
                </div>

                <p className={`mt-3 text-2xl font-bold ${m.actual < 0 ? "text-rose-600" : "text-slate-800"}`}>{rupiah(m.actual)}</p>
                <p className="text-xs text-slate-500">
                  {m.target ? <>dari target <b className="text-slate-700">{rupiah(m.target)}</b> · {pct(m.progress ?? 0)}</> : <>bulan ini, sampai sekarang</>}
                </p>

                {m.target ? (
                  <>
                    <div className="relative mt-3 h-2 rounded-full bg-slate-100">
                      <div className={`h-full rounded-full ${st?.bar ?? "bg-slate-400"}`} style={{ width: `${Math.max(1, Math.min(100, m.progress ?? 0))}%` }} />
                      <span className="absolute -top-1 h-4 w-0.5 rounded bg-slate-600" style={{ left: `${Math.min(100, p.expected_progress)}%` }} title={`Posisi ideal hari ini: ${pct(p.expected_progress)}`} />
                    </div>
                    <div className="mt-1 flex justify-between text-[10px] text-slate-400">
                      <span>Tercapai {pct(m.progress ?? 0)}</span>
                      <span>Ideal hari ini {pct(p.expected_progress)}</span>
                    </div>
                    <div className="mt-3 grid grid-cols-3 gap-2">
                      {m.status === "achieved" ? (
                        <Stat label="Lebih dari target" value={rupiah(m.actual - m.target)} />
                      ) : (
                        <Stat label="Perlu per hari" value={rupiah(m.needed_per_day ?? 0)} warn={(m.needed_per_day ?? 0) > m.avg_7d} />
                      )}
                      <Stat label="Rata-rata 7 hari" value={rupiah(m.avg_7d)} sub="per hari" />
                      <Stat label="Proyeksi akhir bulan" value={rupiah(m.projection)} sub={`${Math.round(projPct)}% dari target`} warn={projPct < 90} />
                    </div>
                  </>
                ) : (
                  <>
                    <div className="mt-3 grid grid-cols-3 gap-2">
                      <Stat label="Hari ini" value={rupiah(m.today)} />
                      <Stat label="Rata-rata 7 hari" value={rupiah(m.avg_7d)} sub="per hari" />
                      <Stat label="Proyeksi akhir bulan" value={rupiah(m.projection)} />
                    </div>
                    <button onClick={open} className="mt-3 self-start text-xs font-semibold text-[#FE551B] hover:underline">+ Pasang target {def.label.toLowerCase()}</button>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
