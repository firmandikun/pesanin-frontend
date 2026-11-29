"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { PublicStore } from "@/lib/store";

type Draft = Partial<PublicStore["store"]> & { product_ids?: number[] | null };

/**
 * The storefront data for /toko pages. In preview (the editor's iframe) it also takes the unsaved store the editor
 * posts, and applies the draft product selection, so every page of the preview follows the builder live.
 */
export function useStoreData(slug: string, preview: boolean) {
  const [data, setData] = useState<PublicStore | null>(null);
  const [missing, setMissing] = useState(false);
  const [draft, setDraft] = useState<Draft | null>(null);

  useEffect(() => {
    api<PublicStore>(`/public/stores/${slug}${preview ? "?preview=1" : ""}`).then(setData).catch(() => setMissing(true));
  }, [slug, preview]);

  useEffect(() => {
    if (!preview) return;
    const on = (e: MessageEvent) => { if (e.origin === location.origin && e.data?.type === "pesanin-store-draft") setDraft(e.data.store); };
    window.addEventListener("message", on);
    window.parent?.postMessage({ type: "pesanin-store-ready" }, location.origin);
    return () => window.removeEventListener("message", on);
  }, [preview]);

  if (!data || !preview) return { data, missing };
  const { product_ids, ...store } = draft ?? {};
  const ids = draft ? product_ids : data.selected_ids;
  const products = ids?.length ? data.products.filter((p) => ids.includes(p.id)) : data.products;
  return {
    data: { ...data, store: { ...data.store, ...store }, products, categories: [...new Set(products.map((p) => p.category).filter(Boolean) as string[])].sort() },
    missing,
  };
}
