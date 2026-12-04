"use client";
import { Download, Share, X } from "lucide-react";
import { useEffect, useState } from "react";

/**
 * Ajakan instal PWA.
 * - Android/desktop (Chrome/Edge): tombol "Instal" memakai pop-up instal bawaan browser (beforeinstallprompt).
 * - iPhone/iPad (Safari): Apple tidak punya tombol instal, jadi tampilkan petunjuk Bagikan → Tambahkan ke Layar Utama.
 * Tampil di atas (di bawah header) agar tidak menutupi tombol chat. Tidak tampil bila sudah terpasang, dan bisa ditutup (diingat 14 hari).
 */

type BIPEvent = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };
const KEY = "pesanin.installDismissed";
const DAYS = 14;

export function InstallPrompt() {
  const [mode, setMode] = useState<"none" | "android" | "ios">("none");
  const [evt, setEvt] = useState<BIPEvent | null>(null);

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (standalone) return;
    try {
      const t = Number(localStorage.getItem(KEY) || 0);
      if (t && Date.now() - t < DAYS * 864e5) return;
    } catch { /* abaikan */ }

    const ua = navigator.userAgent;
    const ios = /iPhone|iPad|iPod/.test(ua) || (ua.includes("Macintosh") && navigator.maxTouchPoints > 1);
    if (ios) {
      // Di iOS hanya Safari (atau iOS 16.4+ lewat menu Bagikan browser lain) yang bisa "Tambahkan ke Layar Utama".
      setMode("ios");
      return;
    }
    const onPrompt = (e: Event) => { e.preventDefault(); setEvt(e as BIPEvent); setMode("android"); };
    const onInstalled = () => setMode("none");
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => { window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("appinstalled", onInstalled); };
  }, []);

  const dismiss = () => { try { localStorage.setItem(KEY, String(Date.now())); } catch { /* abaikan */ } setMode("none"); };
  const install = async () => {
    if (!evt) return;
    await evt.prompt();
    const { outcome } = await evt.userChoice;
    setEvt(null);
    if (outcome === "accepted") setMode("none"); else dismiss();
  };

  if (mode === "none") return null;
  return (
    <div className="fixed inset-x-3 top-[4.25rem] z-[60] mx-auto flex max-w-md items-start gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 shadow-2xl print:hidden">
      <img src="/icons/icon-192.png" alt="" className="h-11 w-11 shrink-0 rounded-xl" />
      <div className="min-w-0 flex-1 text-sm">
        <p className="font-semibold text-slate-800">Pasang aplikasi Pesanin</p>
        {mode === "ios" ? (
          <p className="mt-0.5 leading-snug text-slate-500">
            Di Safari, ketuk <Share size={14} className="-mt-0.5 inline text-[#0a84ff]" /> <b>Bagikan</b>, lalu pilih <b>Tambahkan ke Layar Utama</b>.
          </p>
        ) : (
          <>
            <p className="mt-0.5 leading-snug text-slate-500">Buka lebih cepat dari layar utama dan terima notifikasi pesanan.</p>
            <button onClick={install} className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-[#FE551B] px-3 py-1.5 text-xs font-semibold text-white">
              <Download size={14} /> Instal
            </button>
          </>
        )}
      </div>
      <button onClick={dismiss} className="rounded-full p-1 text-slate-400 hover:bg-slate-100" aria-label="Tutup"><X size={16} /></button>
    </div>
  );
}
