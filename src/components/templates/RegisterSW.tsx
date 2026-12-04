"use client";
import { useEffect } from "react";

/** Daftarkan service worker (/sw.js) untuk instal PWA, cache tampilan, dan notifikasi. Aman dipanggil berulang. */
export function RegisterSW() {
  useEffect(() => {
    if (!("serviceWorker" in navigator)) return;
    // Di mode dev, cache bisa membuat perubahan kode tidak langsung terlihat; daftar hanya di production.
    if (process.env.NODE_ENV !== "production") return;
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  }, []);
  return null;
}
