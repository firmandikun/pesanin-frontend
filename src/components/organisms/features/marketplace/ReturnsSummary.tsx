"use client";
import { useQuery } from "@tanstack/react-query";
import { ChevronDown, PackageX, Undo2, Wallet } from "lucide-react";
import { useState } from "react";
import { DateRangePicker } from "@/components/molecules/DatePicker";
import { api, rupiah } from "@/lib/api";

type Top = { name: string; variant: string | null; sku: string | null; image: string | null; qty: number; requests: number };
type Summary = {
  from: string; to: string; requests: number; cancelled: number; units: number; products: number;
  refund_total: number; return_cost: number; cost_pending: number; by_status: Record<string, number>; top: Top[];
};

const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const monthRange = () => { const n = new Date(); return { from: iso(new Date(n.getFullYear(), n.getMonth(), 1)), to: iso(n) }; };

/** Pengembalian tab: how many products came back and what the returns cost, for a chosen period (this month by default). */
export function ReturnsSummary({ shopId }: { shopId?: string }) {
  const [range, setRange] = useState(monthRange());
  const [open, setOpen] = useState(false);
  const q = new URLSearchParams({ ...range, ...(shopId ? { shop_id: shopId } : {}) }).toString();
  const { data: s, isFetching } = useQuery({ queryKey: ["marketplace-returns-summary", q], queryFn: () => api<Summary>(`/marketplace/returns/summary?${q}`) });

  const cards = [
    { icon: Undo2, label: "Pengajuan retur", value: s ? s.requests.toLocaleString("id-ID") : "…", sub: s?.cancelled ? `${s.cancelled} dibatalkan pembeli (tidak dihitung)` : "di luar yang dibatalkan", tone: "bg-slate-100 text-slate-600" },
    { icon: PackageX, label: "Produk diretur", value: s ? `${s.units.toLocaleString("id-ID")} pcs` : "…", sub: s ? `${s.products} jenis produk` : "", tone: "bg-orange-50 text-orange-600" },
    { icon: Wallet, label: "Dana dikembalikan ke pembeli", value: s ? rupiah(s.refund_total) : "…", sub: "total refund pengajuan", tone: "bg-rose-50 text-rose-600" },
    { icon: Wallet, label: "Biaya retur ditanggung toko", value: s ? rupiah(s.return_cost) : "…", sub: s?.cost_pending ? `${s.cost_pending} pesanan belum final dari Shopee` : "ongkir retur & potongan dari Shopee", tone: "bg-violet-50 text-violet-600" },
  ];

  return (
    <div className="mt-4 rounded-2xl bg-slate-50/70 p-3 ring-1 ring-slate-100 sm:p-4">
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-sm font-semibold text-navy">Ringkasan retur{isFetching && <span className="ml-2 text-xs font-normal text-slate-400">memuat…</span>}</p>
        <DateRangePicker value={range} onChange={(r) => setRange({ from: r.from, to: r.to })} />
      </div>
      <div className="mt-3 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
        {cards.map((c) => (
          <div key={c.label} className="flex items-start gap-3 rounded-xl bg-white p-3 ring-1 ring-slate-100">
            <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${c.tone}`}><c.icon size={17} /></span>
            <div className="min-w-0">
              <p className="text-xs text-slate-500">{c.label}</p>
              <p className="text-lg font-bold text-navy tabular-nums">{c.value}</p>
              <p className="text-[11px] leading-snug text-slate-400">{c.sub}</p>
            </div>
          </div>
        ))}
      </div>
      {!!s?.top.length && (
        <>
          <button onClick={() => setOpen(!open)} className="mt-3 flex items-center gap-1 text-sm font-semibold text-brand-600">
            Produk yang paling sering diretur<ChevronDown size={15} className={`transition ${open ? "rotate-180" : ""}`} />
          </button>
          {open && (
            <div className="mt-2 overflow-x-auto rounded-xl bg-white ring-1 ring-slate-100">
              <table className="w-full min-w-[520px] text-sm">
                <thead className="bg-slate-50 text-left text-[11px] uppercase tracking-wide text-slate-500">
                  <tr><th className="px-3 py-2 font-semibold">Produk</th><th className="px-3 py-2 text-right font-semibold">Jumlah diretur</th><th className="px-3 py-2 text-right font-semibold">Pengajuan</th></tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {s.top.map((t) => (
                    <tr key={`${t.name}|${t.variant}`}>
                      <td className="px-3 py-2">
                        <div className="flex items-center gap-2.5">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          {t.image ? <img src={t.image} alt="" className="h-9 w-9 shrink-0 rounded-lg object-cover ring-1 ring-slate-200" /> : <span className="h-9 w-9 shrink-0 rounded-lg bg-slate-100" />}
                          <div className="min-w-0">
                            <p className="line-clamp-1 font-medium text-navy" title={t.name}>{t.name}</p>
                            <p className="truncate text-[11px] text-slate-400">{[t.variant, t.sku && `SKU ${t.sku}`].filter(Boolean).join(" · ") || "–"}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-2 text-right font-semibold tabular-nums text-navy">{t.qty} pcs</td>
                      <td className="px-3 py-2 text-right tabular-nums text-slate-600">{t.requests}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}
