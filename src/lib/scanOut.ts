import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from "pdf-lib";

export type ScanStatus = "ok" | "unknown" | "duplicate" | "not_resi" | "invalid";
export type Parcel = {
  id: number; code: string; matched: boolean; shop_name: string | null; courier: string | null; order_sn: string | null;
  customer_name: string | null; items_summary: string | null; scanned_by: string | null; scanned_at: string; expedition?: string;
};
export type Count = { name: string; count: number };
export type Summary = { total: number; unknown: number; by_shop: Count[]; by_expedition: Count[]; by_staff?: Count[] };
export type ScanSession = {
  id: number; status: "open" | "closed"; scanned_by: string | null; started_at: string; finished_at: string | null;
  expires_at: string; open: boolean; token?: string;
};
export type ScanPayload = { session: ScanSession; store_name: string | null; parcels: Parcel[]; summary: Summary };
export type ScanResult = { status: ScanStatus; message: string; parcel: Parcel | null; summary?: Summary; order?: import("@/components/organisms/features/scanout/PackCheck").PackOrder | null };

export const scanTime = (s: string, withDate = false) =>
  new Date(s).toLocaleString("id-ID", withDate ? { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" } : { hour: "2-digit", minute: "2-digit", second: "2-digit" });

/** Standard PDF fonts only know WinAnsi: drop emoji / non-Latin characters instead of crashing. */
const safe = (s: string | null | undefined) => (s ?? "").replace(/[‘’]/g, "'").replace(/[“”]/g, '"').replace(/[–—]/g, "-").replace(/…/g, "...").replace(/[^\x20-\x7E\xA0-\xFF]/g, "");

function fit(text: string, font: PDFFont, size: number, width: number) {
  let t = safe(text);
  if (font.widthOfTextAtSize(t, size) <= width) return t;
  while (t.length > 1 && font.widthOfTextAtSize(t + "...", size) > width) t = t.slice(0, -1);
  return t + "...";
}

/**
 * "Bukti Serah Terima Paket". Page 1: totals per expedition and per shop. Then one section per expedition (each on its
 * own page, so every courier gets their own sheet): its resi with the shop, and signature lines for that courier.
 */
export async function scanOutPdf(d: ScanPayload): Promise<Blob> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const W = 595, H = 842, M = 40;
  const ink = rgb(0.12, 0.16, 0.23), muted = rgb(0.42, 0.46, 0.52), line = rgb(0.85, 0.87, 0.9), zebra = rgb(0.96, 0.97, 0.98), warn = rgb(0.75, 0.4, 0.05), brand = rgb(0.93, 0.3, 0.18);
  let page: PDFPage = doc.addPage([W, H]);
  let y = H - M;
  const text = (t: string, x: number, size = 9, f = font, color = ink) => page.drawText(safe(t), { x, y, size, font: f, color });
  const newPage = () => { page = doc.addPage([W, H]); y = H - M; };
  const need = (h: number) => { if (y - h < M + 20) { newPage(); return true; } return false; };
  const { session: s, summary } = d;

  const head = (sub: string) => {
    text("BUKTI SERAH TERIMA PAKET", M, 16, bold); y -= 18;
    text(`${d.store_name ?? "Toko"} - Scan Out #${s.id}${sub ? ` - ${sub}` : ""}`, M, 10, font, muted); y -= 20;
  };
  const box = (title: string, rows: Count[], x: number, top: number, w: number) => {
    let yy = top;
    page.drawText(title, { x, y: yy, size: 10, font: bold, color: ink }); yy -= 6;
    page.drawLine({ start: { x, y: yy }, end: { x: x + w, y: yy }, thickness: 0.6, color: line }); yy -= 13;
    rows.forEach((r) => {
      page.drawText(fit(r.name, font, 9, w - 60), { x, y: yy, size: 9, font, color: ink });
      const c = `${r.count} paket`;
      page.drawText(c, { x: x + w - bold.widthOfTextAtSize(c, 9), y: yy, size: 9, font: bold, color: ink });
      yy -= 13;
    });
    return yy;
  };

  // Page 1: summary.
  head("");
  const meta: [string, string][] = [
    ["Mulai", scanTime(s.started_at, true)], ["Selesai", s.finished_at ? scanTime(s.finished_at, true) : "Belum selesai"],
    ["Petugas", s.scanned_by ?? "-"], ["Total paket", `${summary.total} paket`],
  ];
  meta.forEach(([k, v]) => { text(k, M, 9, font, muted); text(`: ${v}`, M + 70, 9, k === "Total paket" ? bold : font); y -= 13; });
  if (summary.unknown) { text(`* ${summary.unknown} resi tidak ditemukan di pesanan Pesanin (tetap dihitung).`, M, 8, font, warn); y -= 13; }
  y -= 8;
  const colW = (W - 2 * M - 20) / 2;
  need(30 + 13 * Math.max(summary.by_shop.length, summary.by_expedition.length));
  const top = y;
  y = Math.min(box("Per Ekspedisi", summary.by_expedition, M, top, colW), box("Per Toko", summary.by_shop, M + colW + 20, top, colW)) - 12;

  // One section per expedition.
  const cols = [{ h: "No", w: 32 }, { h: "Resi", w: 190 }, { h: "Toko", w: 220 }, { h: "Jam", w: 73 }];
  const tableHead = () => {
    page.drawRectangle({ x: M, y: y - 5, width: W - 2 * M, height: 17, color: rgb(0.13, 0.2, 0.33) });
    let x = M + 4;
    cols.forEach((c) => { page.drawText(c.h, { x, y, size: 8.5, font: bold, color: rgb(1, 1, 1) }); x += c.w; });
    y -= 17;
  };
  const groups = summary.by_expedition.map((e) => ({ name: e.name, rows: d.parcels.filter((p) => (p.expedition ?? "Ekspedisi lain") === e.name).sort((a, b) => a.scanned_at.localeCompare(b.scanned_at)) }));
  groups.forEach((g) => {
    newPage();
    head(g.name);
    page.drawRectangle({ x: M, y: y - 6, width: W - 2 * M, height: 22, color: rgb(1, 0.95, 0.93) });
    text(`${g.name}`, M + 8, 12, bold, brand);
    const cnt = `${g.rows.length} paket`;
    page.drawText(cnt, { x: W - M - 8 - bold.widthOfTextAtSize(cnt, 12), y, size: 12, font: bold, color: brand });
    y -= 26;
    const byShop = Object.entries(g.rows.reduce<Record<string, number>>((a, p) => { const k = p.shop_name ?? "Tidak dikenal"; a[k] = (a[k] ?? 0) + 1; return a; }, {}));
    text(byShop.map(([k, n]) => `${k}: ${n}`).join("   |   "), M, 8.5, font, muted); y -= 16;
    tableHead();
    g.rows.forEach((p, i) => {
      if (need(15)) { head(`${g.name} (lanjutan)`); tableHead(); }
      if (i % 2) page.drawRectangle({ x: M, y: y - 4, width: W - 2 * M, height: 14, color: zebra });
      const vals = [String(i + 1), p.code, p.shop_name ?? "Tidak dikenal", scanTime(p.scanned_at)];
      let x = M + 4;
      vals.forEach((v, k) => {
        page.drawText(fit(v, k === 1 ? bold : font, 8, cols[k].w - 6), { x, y, size: 8, font: k === 1 ? bold : font, color: !p.matched && k === 2 ? warn : ink });
        x += cols[k].w;
      });
      y -= 14;
    });
    need(110);
    y -= 30;
    const sigW = 180;
    ([["Diserahkan oleh (Toko)", M], [`Diterima oleh (Kurir ${g.name})`, W - M - sigW]] as const).forEach(([label, x]) => {
      page.drawText(fit(label, font, 9, sigW), { x, y, size: 9, font, color: muted });
      page.drawLine({ start: { x, y: y - 55 }, end: { x: x + sigW, y: y - 55 }, thickness: 0.6, color: ink });
      page.drawText(`Nama & tanda tangan · ${g.rows.length} paket`, { x, y: y - 67, size: 7.5, font, color: muted });
    });
  });
  if (!groups.length) { text("Belum ada resi yang di-scan.", M, 9, font, muted); }

  const pages = doc.getPages();
  pages.forEach((pg, i) => pg.drawText(safe(`Dibuat dengan Pesanin - ${scanTime(new Date().toISOString(), true)} - Hal ${i + 1}/${pages.length}`), { x: M, y: 22, size: 7, font, color: muted }));
  return new Blob([(await doc.save()) as BlobPart], { type: "application/pdf" });
}

export async function downloadScanPdf(d: ScanPayload) {
  const url = URL.createObjectURL(await scanOutPdf(d));
  const a = Object.assign(document.createElement("a"), { href: url, download: `scan-out-${d.session.id}-${d.session.started_at.slice(0, 10)}.pdf` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Short beep + vibration on the phone: green = high, duplicate = low double buzz. */
export function feedback(status: ScanStatus) {
  try {
    const Ctx = window.AudioContext || (window as any).webkitAudioContext;
    const ctx = new Ctx();
    const tone = (freq: number, at: number, dur: number) => {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.frequency.value = freq; o.connect(g); g.connect(ctx.destination);
      g.gain.setValueAtTime(0.25, ctx.currentTime + at); g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + at + dur);
      o.start(ctx.currentTime + at); o.stop(ctx.currentTime + at + dur);
    };
    if (status === "ok") tone(1200, 0, 0.12);
    else if (status === "unknown") tone(700, 0, 0.18);
    else { tone(300, 0, 0.18); tone(300, 0.24, 0.18); }
    setTimeout(() => ctx.close(), 800);
  } catch { /* no audio */ }
  navigator.vibrate?.(status === "ok" ? 80 : status === "unknown" ? [80, 60, 80] : [250, 100, 250]);
}

export const STATUS_STYLE: Record<ScanStatus, { box: string; label: string }> = {
  ok: { box: "bg-emerald-50 text-emerald-800 ring-emerald-200", label: "Tercatat" },
  unknown: { box: "bg-amber-50 text-amber-800 ring-amber-200", label: "Tidak dikenal" },
  duplicate: { box: "bg-rose-50 text-rose-800 ring-rose-200", label: "DOBEL!" },
  not_resi: { box: "bg-rose-50 text-rose-800 ring-rose-200", label: "BUKAN RESI" },
  invalid: { box: "bg-slate-100 text-slate-700 ring-slate-200", label: "Tidak valid" },
};
