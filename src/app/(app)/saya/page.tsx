"use client";
import { ChevronRight, Crown, LogOut } from "lucide-react";
import Link from "next/link";
import { useAuth } from "@/lib/auth";
import { canOpen } from "@/lib/roles";

/** Halaman "Saya" (HP): profil toko + semua menu sidebar dalam bentuk daftar, pengganti sidebar di layar kecil. */
export default function SayaPage() {
  const { user, logout } = useAuth();
  const member = user?.member ?? null;
  const groups = (user?.sidebar ?? [])
    .filter((g) => g.visible !== false)
    .map((g) => ({
      ...g,
      links: (g.children?.length ? g.children : g.href ? [{ label: g.label, href: g.href }] : [])
        .filter((c) => c.href && !c.href.startsWith("#") && canOpen(member, c.href)),
    }))
    .filter((g) => g.links.length);

  return (
    <div className="-mx-4 -mt-4 space-y-3 sm:mx-0 sm:mt-0">
      <section className="bg-gradient-to-br from-[#FE551B] to-[#ff8a4c] px-4 pb-5 pt-5 text-white">
        <div className="flex items-center gap-3">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-white text-xl font-bold text-[#FE551B]">{(user?.store_name || user?.name || "P").slice(0, 1).toUpperCase()}</span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-lg font-bold">{user?.store_name}</p>
            <p className="truncate text-sm text-white/85">{member ? `${member.name} · ${member.role_label}` : user?.email}</p>
          </div>
        </div>
        {!member && (
          <Link href="/settings/billing" className="mt-4 flex items-center gap-2 rounded-xl bg-white/15 px-3 py-2.5 text-sm font-semibold">
            <Crown size={16} /> Paket & Tagihan <ChevronRight size={16} className="ml-auto" />
          </Link>
        )}
      </section>

      {groups.map((g) => (
        <section key={g.key} className="mx-4 overflow-hidden rounded-2xl bg-white sm:mx-0">
          <p className="px-4 pb-1 pt-3 text-xs font-semibold uppercase tracking-wide text-slate-400">{g.label}</p>
          <ul className="divide-y divide-slate-100">
            {g.links.map((c, i) => (
              <li key={`${c.href}-${i}`}>
                <Link href={c.href} className="flex items-center justify-between px-4 py-3.5 text-[15px] text-slate-700 active:bg-slate-50">
                  {c.label}<ChevronRight size={17} className="text-slate-300" />
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <div className="px-4 pb-4 sm:px-0">
        <button onClick={logout} className="flex w-full items-center justify-center gap-2 rounded-2xl bg-white py-3.5 text-[15px] font-semibold text-rose-600">
          <LogOut size={18} /> Keluar
        </button>
      </div>
    </div>
  );
}
