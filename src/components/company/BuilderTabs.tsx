"use client";
import { Building2, FileText } from "lucide-react";
import Link from "next/link";

/** Switch between the Landing Page builder (unchanged) and the Web Company builder. */
export function BuilderTabs({ active }: { active: "landing" | "company" }) {
  const tabs = [["landing", "/landing-pages", "Landing Page", FileText], ["company", "/landing-pages/company", "Web Company", Building2]] as const;
  return (
    <div className="flex gap-1 border-b border-slate-200">
      {tabs.map(([k, href, label, Icon]) => (
        <Link key={k} href={href} className={`-mb-px flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-semibold transition ${active === k ? "border-brand-600 text-brand-700" : "border-transparent text-slate-500 hover:text-slate-700"}`}>
          <Icon size={16} />{label}
        </Link>
      ))}
    </div>
  );
}
