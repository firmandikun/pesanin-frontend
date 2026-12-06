/**
 * Midtrans Snap popup (https://docs.midtrans.com/docs/snap-snap-integration-guide): loads snap.js once with the
 * client key (public by design), then opens the payment window for a Snap token made by the backend.
 * Used for Pesanin subscriptions (Pesanin's keys) and buyer checkout (the seller's own keys).
 */
export type SnapConfig = { client_key: string | null; production: boolean };
export type SnapResult = "success" | "pending" | "closed" | "error";

type SnapWindow = Window & { snap?: { pay: (token: string, opts: Record<string, (r?: unknown) => void>) => void } };

let loading: Promise<void> | null = null;
let loadedKey: string | null = null;

export function loadSnap(cfg: SnapConfig): Promise<void> {
  if (typeof window === "undefined") return Promise.reject(new Error("Snap hanya berjalan di browser"));
  if (!cfg.client_key) return Promise.reject(new Error("Client key Midtrans belum diisi"));
  if ((window as SnapWindow).snap && loadedKey === cfg.client_key) return Promise.resolve();
  if (loading && loadedKey === cfg.client_key) return loading;
  document.getElementById("midtrans-snap")?.remove();
  loadedKey = cfg.client_key;
  loading = new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.id = "midtrans-snap";
    s.src = cfg.production ? "https://app.midtrans.com/snap/snap.js" : "https://app.sandbox.midtrans.com/snap/snap.js";
    s.setAttribute("data-client-key", cfg.client_key!);
    s.onload = () => resolve();
    s.onerror = () => { loading = null; reject(new Error("Midtrans tidak bisa dimuat. Periksa koneksi internet.")); };
    document.body.appendChild(s);
  });
  return loading;
}

/** Opens the Snap window; resolves when the buyer finishes, leaves it pending (e.g. VA issued) or closes it. */
export async function paySnap(cfg: SnapConfig, token: string): Promise<SnapResult> {
  await loadSnap(cfg);
  const snap = (window as SnapWindow).snap;
  if (!snap) throw new Error("Midtrans tidak bisa dimuat.");
  return new Promise<SnapResult>((resolve) => {
    snap.pay(token, {
      onSuccess: () => resolve("success"),
      onPending: () => resolve("pending"),
      onError: () => resolve("error"),
      onClose: () => resolve("closed"),
    });
  });
}
