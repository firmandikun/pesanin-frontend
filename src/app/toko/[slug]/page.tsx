"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, use, useEffect } from "react";
import { mergePixels, PixelScripts } from "@/components/templates/PixelScripts";
import { Storefront } from "@/components/organisms/features/store/Storefront";
import { useStoreData } from "@/components/organisms/features/store/useStoreData";
import { captureAttribution } from "@/lib/attribution";

function StorePage({ slug }: { slug: string }) {
  const router = useRouter();
  const preview = useSearchParams().get("preview") === "1";
  const { data, missing } = useStoreData(slug, preview);
  useEffect(() => { captureAttribution(); }, []);
  useEffect(() => {
    if (data) document.title = data.store.settings.tagline ? `${data.store.name} · ${data.store.settings.tagline}` : data.store.name;
  }, [data]);

  if (missing) return <div className="flex min-h-screen items-center justify-center p-6 text-center text-slate-500">Toko tidak ditemukan atau belum dibuka.</div>;
  if (!data) return <div className="flex min-h-screen items-center justify-center text-slate-400">Memuat toko…</div>;
  return (
    <>
      {!preview && <PixelScripts pixels={mergePixels(data.global_pixels)} kind="landing" />}
      {preview && !data.store.published && <div className="bg-amber-400 px-4 py-1.5 text-center text-xs font-semibold text-amber-950">Pratinjau: toko belum dibuka untuk umum.</div>}
      <Storefront data={data} preview={preview} onCheckout={() => router.push(`/toko/${slug}/checkout`)} />
    </>
  );
}

export default function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  return <Suspense><StorePage slug={slug} /></Suspense>;
}
