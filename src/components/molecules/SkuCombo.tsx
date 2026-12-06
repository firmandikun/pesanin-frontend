"use client";
import { Search } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";

export type MasterSku = { id: number; sku: string; name: string | null; stock: number; hpp: number | null };

export const normSku = (s: string) => s.trim().toLowerCase();
export const SKU_RE = /^[A-Za-z0-9._/-]+$/;

/**
 * SKU field with the seller's Stok Master SKUs as suggestions (instead of the browser's plain datalist). The list is
 * drawn in <body> at the field's position, so the table's scroll area can't clip it.
 */
export function SkuCombo({ value, invalid, masters, onChange }: { value: string; invalid: boolean; masters: MasterSku[]; onChange: (v: string) => void }) {
  const ref = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [pos, setPos] = useState<{ left: number; top: number; width: number } | null>(null);

  const q = normSku(value);
  const list = useMemo(() => masters
    .filter((m) => !q || normSku(m.sku).includes(q) || normSku(m.name ?? "").includes(q))
    .sort((a, b) => Number(!normSku(a.sku).startsWith(q)) - Number(!normSku(b.sku).startsWith(q)))
    .slice(0, 8), [masters, q]);
  const show = open && list.length > 0 && !(list.length === 1 && normSku(list[0].sku) === q);

  useEffect(() => {
    if (!open) return;
    const place = () => {
      const r = ref.current?.getBoundingClientRect();
      if (r) setPos({ left: r.left, top: r.bottom + 4, width: Math.max(r.width, 320) });
    };
    place();
    window.addEventListener("resize", place);
    window.addEventListener("scroll", place, true);
    return () => { window.removeEventListener("resize", place); window.removeEventListener("scroll", place, true); };
  }, [open]);
  useEffect(() => { setActive(0); }, [q]);

  const pick = (m: MasterSku) => { onChange(m.sku); setOpen(false); };

  return (
    <>
      <input ref={ref} value={value} placeholder="Isi SKU" autoComplete="off" spellCheck={false}
        onChange={(e) => { onChange(e.target.value.replace(/\s+/g, "-")); setOpen(true); }}
        onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (!show) return;
          if (e.key === "ArrowDown") { e.preventDefault(); setActive((a) => Math.min(a + 1, list.length - 1)); }
          else if (e.key === "ArrowUp") { e.preventDefault(); setActive((a) => Math.max(a - 1, 0)); }
          else if (e.key === "Enter") { e.preventDefault(); pick(list[active]); }
          else if (e.key === "Escape") setOpen(false);
        }}
        className={`input h-9 w-full px-2 font-mono text-xs uppercase ${invalid ? "border-rose-300" : ""}`} />
      {show && pos && createPortal(
        <div style={{ left: pos.left, top: pos.top, width: pos.width }} className="fixed z-[70] overflow-hidden rounded-xl bg-white shadow-xl ring-1 ring-slate-200">
          <p className="flex items-center gap-1.5 border-b border-slate-100 px-3 py-2 text-[11px] font-semibold uppercase tracking-wide text-slate-400"><Search size={11} />SKU di Stok Master</p>
          <ul className="max-h-60 overflow-y-auto py-1">
            {list.map((m, i) => (
              <li key={m.id}>
                <button type="button" onMouseDown={(e) => { e.preventDefault(); pick(m); }} onMouseEnter={() => setActive(i)}
                  className={`flex w-full items-center gap-3 px-3 py-2 text-left ${i === active ? "bg-brand-50" : ""}`}>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-mono text-xs font-semibold text-navy">{m.sku}</span>
                    {m.name && <span className="block truncate text-[11px] text-slate-500">{m.name}</span>}
                  </span>
                  <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">Stok {m.stock}</span>
                </button>
              </li>
            ))}
          </ul>
        </div>,
        document.body,
      )}
    </>
  );
}
