"use client";
import { House, MessageCircle, Package, ShoppingBag, User } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { canOpen } from "@/lib/roles";

/** Menu bawah khusus HP (seperti aplikasi): Beranda, Pesanan, Chat, Produk, Saya. Desktop tetap memakai sidebar. */
export function MobileTabBar() {
  const { user } = useAuth();
  const pathname = usePathname();
  const member = user?.member ?? null;
  // Pesanan & Produk: default ke versi Marketplace; bila paket tidak mencakup Marketplace (halaman disembunyikan
  // untuk jalur paket ini, atau peran tim tidak boleh membukanya), arahkan ke Pesanan Media Sosial.
  const hidden = user?.hidden_paths ?? [];
  const blocked = (href: string) => hidden.some((h) => href === h || href.startsWith(h + "/")) || !canOpen(member, href);
  const ordersHref = blocked("/marketplace/orders") ? "/orders" : "/marketplace/orders";
  const productsHref = blocked("/marketplace/products") ? "/products" : "/marketplace/products";
  const tabs = [
    { href: "/dashboard", label: "Beranda", icon: House, match: ["/dashboard"] },
    { href: ordersHref, label: "Pesanan", icon: ShoppingBag, match: ["/orders", "/marketplace/orders"] },
    { href: "/chat", label: "Chat", icon: MessageCircle, match: ["/chat"] },
    { href: productsHref, label: "Produk", icon: Package, match: ["/products", "/marketplace/products"] },
    { href: "/saya", label: "Saya", icon: User, match: ["/saya"] },
  ].filter((t) => t.href === "/saya" || canOpen(member, t.href));
  const on = (m: string[]) => m.some((b) => pathname === b || pathname.startsWith(b + "/"));

  return (
    <nav className="print:hidden fixed inset-x-0 bottom-0 z-40 border-t border-slate-200 bg-white/95 backdrop-blur sm:hidden" style={{ paddingBottom: "env(safe-area-inset-bottom)" }}>
      <ul className="flex">
        {tabs.map((t) => {
          const active = on(t.match);
          return (
            <li key={t.href} className="flex-1">
              <Link href={t.href} onClick={() => window.dispatchEvent(new Event("pesanin:home"))} className={`flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium ${active ? "text-[#FE551B]" : "text-slate-500"}`}>
                <t.icon size={22} strokeWidth={active ? 2.2 : 1.7} />
                {t.label}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
