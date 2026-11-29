"use client";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, use, useEffect } from "react";
import { mergePixels, PixelScripts } from "@/components/templates/PixelScripts";
import { ProductPage } from "@/components/organisms/features/store/Storefront";
import { useStoreData } from "@/components/organisms/features/store/useStoreData";
import { captureAttribution } from "@/lib/attribution";

function Product({ slug, product }: { slug: string; product: string }) {
  const router = useRouter();
  const preview = useSearchParams().get("preview") === "1";
  const { data, missing } = useStoreData(slug, preview);
  useEffect(() => { captureAttribution(); }, []);

  if (missing) return <div className="flex min-h-screen items-center justify-center p-6 text-center text-slate-500">Toko tidak ditemukan atau belum dibuka.</div>;
  if (!data) return <div className="flex min-h-screen items-center justify-center text-slate-400">Memuat…</div>;
  return (
    <>
      {!preview && <PixelScripts pixels={mergePixels(data.global_pixels)} kind="landing" />}
      <ProductPage data={data} preview={preview} productSlug={product} onCheckout={() => router.push(`/toko/${slug}/checkout`)} />
    </>
  );
}

export default function Page({ params }: { params: Promise<{ slug: string; product: string }> }) {
  const { slug, product } = use(params);
  return <Suspense><Product slug={slug} product={product} /></Suspense>;
}
