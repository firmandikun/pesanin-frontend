"use client";
import { useSearchParams } from "next/navigation";
import { Suspense, use, useEffect, useState } from "react";
import { CompanySiteView } from "@/components/organisms/features/company/CompanySiteView";
import { mergePixels, PixelScripts } from "@/components/templates/PixelScripts";
import { api } from "@/lib/api";
import { captureAttribution } from "@/lib/attribution";
import { PublicCompanySite } from "@/lib/company";

function Site({ slug }: { slug: string }) {
  const preview = useSearchParams().get("preview") === "1";
  const [data, setData] = useState<PublicCompanySite | null>(null);
  const [missing, setMissing] = useState(false);
  const [draft, setDraft] = useState<Partial<PublicCompanySite["site"]> | null>(null);
  useEffect(() => { captureAttribution(); }, []);
  useEffect(() => {
    api<PublicCompanySite>(`/public/sites/${slug}${preview ? "?preview=1" : ""}`).then(setData).catch(() => setMissing(true));
  }, [slug, preview]);
  // Builder live preview: the unsaved site arrives by postMessage (same origin only).
  useEffect(() => {
    if (!preview) return;
    const on = (e: MessageEvent) => { if (e.origin === location.origin && e.data?.type === "pesanin-site-draft") setDraft(e.data.site); };
    window.addEventListener("message", on);
    window.parent?.postMessage({ type: "pesanin-site-ready" }, location.origin);
    return () => window.removeEventListener("message", on);
  }, [preview]);
  const shown = data && draft ? { ...data, site: { ...data.site, ...draft } } : data;
  useEffect(() => {
    if (shown) document.title = shown.site.settings.tagline ? `${shown.site.name} · ${shown.site.settings.tagline}` : shown.site.name;
  }, [shown]);

  if (missing) return <div className="flex min-h-screen items-center justify-center p-6 text-center text-slate-500">Website tidak ditemukan atau belum diterbitkan.</div>;
  if (!shown) return <div className="flex min-h-screen items-center justify-center text-slate-400">Memuat…</div>;
  return (
    <>
      {!preview && <PixelScripts pixels={mergePixels(shown.global_pixels)} kind="landing" />}
      {preview && !shown.site.published && <div className="bg-amber-400 px-4 py-1.5 text-center text-xs font-semibold text-amber-950">Pratinjau: website belum diterbitkan.</div>}
      <CompanySiteView data={shown} preview={preview} />
    </>
  );
}

export default function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = use(params);
  return <Suspense><Site slug={slug} /></Suspense>;
}
