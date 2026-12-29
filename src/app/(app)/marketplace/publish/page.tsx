"use client";
import { CheckCircle2, ChevronRight, Circle, Film, FolderTree, ImagePlus, Loader2, Megaphone, MessageCircle, Plus, RotateCcw, Search, ShoppingCart, Target, Trash2, X, XCircle } from "lucide-react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { ShopeeMark } from "@/components/atoms/ChannelBadge";
import { DateTimePicker } from "@/components/molecules/DatePicker";
import { Dialog, PageHead, Panel, Toggle } from "@/components/organisms/features/kit";
import { Select } from "@/components/atoms/Select";
import { api, ApiError, rupiah } from "@/lib/api";
import { PhotoDesigner } from "@/components/organisms/features/marketplace/PhotoDesigner";

type Cat = { id: number; name: string; path: string };
type Attr = { id: number; name: string; mandatory: boolean; input_type: number; validation: number; units: string[]; values: { id: number; name: string }[] };
type Limits = {
  images_min: number; images_max: number; name_min: number; name_max: number; description_max: number; price_min: number;
  dts_min: number; dts_max: number; dts_normal: number; weight_mandatory: boolean; dimension_mandatory: boolean; gtin_rule: "Mandatory" | "Flexible" | "Optional" | string
};
type CatInfo = { attributes: Attr[]; brands: { mandatory: boolean; list: { id: number; name: string }[] }; limits: Limits };
type ShopOpt = { id: number; shop_id: number; name: string; channels: { id: number; name: string }[]; error: string | null };
type Img = { id: string; url: string; name: string };
type VideoUpload = { video_upload_id: string; name: string; size: number };
type Answer = { value_ids: number[]; text: string; unit: string; custom?: boolean };
type Tier = { name: string; options: string[]; option_images?: (Img | null)[] };
type Model = { index: number[]; price: number; stock: number; cost_price?: number; sku: string; model_id?: number };
type Wholesale = { min: number; max: number; price: number };
type CopySource = {
  source: { shop_id: number; shop_name: string; item_id: number }; name: string; description: string; category: Cat | null; brand_id: number; images: string[];
  image_ids?: string[]; item_status?: string | null; video?: { url: string; thumbnail_url: string | null; duration: number } | null;
  attributes: { id: number; value_ids: number[]; text: string; unit: string }[]; price: number; stock: number; sku: string; cost_price?: number | null;
  tiers: (Tier & { option_image_urls?: (string | null)[] })[]; models: Model[]; wholesale: Wholesale[]; weight: number; dims: { length: string; width: string; height: string };
  condition: "NEW" | "USED"; dangerous: boolean; pre_order: boolean; days_to_ship: number; gtin: string | null;
};
/** Shopee image URL → its image_id (last path segment), so "Ubah produk" keeps photos without uploading them again. */
const shopeeImg = (url: string, id?: string): Img => ({ id: id || (url.split("/").pop() ?? "").split(/[?_]/)[0], url, name: "foto" });
type Result = { state: "wait" | "run" | "ok" | "fail"; message?: string; item_id?: number; status?: string; shopee_status?: string; seller_centre_url?: string; checking?: boolean };
/** Isian form yang disimpan ke Kotak Koleksi (meta.form), dipulihkan saat dibuka lagi. */
type CollectForm = {
  images: Img[]; cat: Cat | null; brandId: number; answers: Record<number, Answer>; gtin: string; noGtin: boolean;
  tiers: Tier[]; models: Model[]; wholesale: Wholesale[]; dims: { length: string; width: string; height: string };
  dangerous: boolean; offChannels: string[]; preOrder: boolean; dts: number; condition: "NEW" | "USED";
  video: VideoUpload | null; videoPreview: string | null; maxPurchase?: number; minPurchase?: number;
};
type Live = { item_id: number; status?: string; shopee_status?: string; seller_centre_url?: string };
/** Shopee's item_status in the seller's words, with a tone. */
const SHOPEE_STATUS: Record<string, [string, string]> = {
  NORMAL: ["Tayang di Shopee", "text-emerald-600"], UNLIST: ["Diarsipkan (belum tampil ke pembeli)", "text-amber-600"],
  REVIEWING: ["Sedang diperiksa Shopee", "text-amber-600"], BANNED: ["Diblokir Shopee", "text-rose-600"],
  SHOPEE_DELETE: ["Dihapus Shopee", "text-rose-600"], SELLER_DELETE: ["Dihapus", "text-rose-600"], NOT_FOUND: ["Belum ditemukan di Shopee, cek lagi sebentar", "text-amber-600"],
};
type Prod = {
  id: number; name: string; description: string | null; price: number; stock: number | null; sku: string | null; weight: number | null; images: string[] | null;
  variants: { name: string; price: number; stock?: number; sku?: string }[] | null; variant_options: { type: string; values: string[] }[] | null
};

/** yyyy-mm-dd in the browser's timezone (toISOString would shift WIB midnight back a day). */
const localDay = (ts: number) => { const d = new Date(ts * 1000); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
const MULTI = (a: Attr) => a.input_type === 4 || a.input_type === 5;
const CUSTOM_OK = (a: Attr) => a.input_type === 2 || a.input_type === 3 || a.input_type === 5;
const clean = (n: string) => n.replace(/^Sandbox-|\(Don't modify\)/g, "").trim();

const SECTIONS = [["info", "Informasi Produk"], ["spec", "Spesifikasi"], ["sales", "Informasi Penjualan"], ["ship", "Pengiriman"], ["other", "Lainnya"]] as const;

/** Every combination of the tiers' options, as index arrays: [[0,0],[0,1],[1,0],…]. */
/** Shopee lists variations in no particular order: show them grouped by option, like the tiers (Warna, then Ukuran). */
const sortByOption = (a: { index: number[] }, b: { index: number[] }) => {
  for (let k = 0; k < Math.max(a.index.length, b.index.length); k++) if ((a.index[k] ?? 0) !== (b.index[k] ?? 0)) return (a.index[k] ?? 0) - (b.index[k] ?? 0);
  return 0;
};
const combos = (tiers: Tier[]): number[][] =>
  tiers.reduce<number[][]>((acc, t) => acc.flatMap((c) => t.options.map((_, i) => [...c, i])), [[]]).filter((c) => c.length === tiers.length);

/** Foto/video yang belum di Shopee (Kotak Koleksi): disimpan sebagai link, baru diunggah ke Shopee saat diterbitkan. */
const PENDING = "pending:";
const isPending = (id?: string | null) => !!id && id.startsWith(PENDING);
const pendingImg = (url: string): Img => ({ id: PENDING + url, url, name: url.split("/").pop() || "foto" });
/** Video dari perangkat: disimpan di server (publish-videos/…), lalu diunggah ke Shopee per toko saat diterbitkan. */
const STORED = "stored:";
/** "Ubah produk": the video already on this Shopee item, kept as it is unless the seller removes or replaces it. */
const EXISTING = "existing:";

/** Pekerjaan lama (foto/video ke Shopee, Deskripsi AI) jalan di antrean server; halaman menunggu hasilnya. */
type Job<T> = { id: string; status: "queued" | "running" | "done" | "failed"; progress?: [number, number]; result?: T; error?: string };
async function runJob<T>(kind: "images" | "video" | "ai", payload: Record<string, unknown>, onProgress?: (j: Job<T>) => void): Promise<T> {
  let j = await api<Job<T>>("/marketplace/publish/jobs", { method: "POST", json: { kind, ...payload } });
  const until = Date.now() + 10 * 60 * 1000;
  while (j.status === "queued" || j.status === "running") {
    if (Date.now() > until) throw new ApiError(408, "Proses terlalu lama. Coba lagi.");
    onProgress?.(j);
    await new Promise((r) => setTimeout(r, 2000));
    j = await api<Job<T>>(`/marketplace/publish/jobs/${j.id}`);
  }
  if (j.status === "failed") throw new ApiError(422, j.error || "Proses gagal");
  return j.result as T;
}

export default function PublishPage() {
  return <Suspense fallback={null}><Publish /></Suspense>;
}

/** Tambah Produk Baru ke Shopee, bagian-bagiannya mengikuti Seller Centre; bisa ke banyak toko sekaligus. */
function Publish() {
  const sp = useSearchParams();
  const [products, setProducts] = useState<Prod[]>([]);
  const [productId, setProductId] = useState(sp.get("product") ?? "");
  const [name, setName] = useState("");
  const [desc, setDesc] = useState("");
  const [images, setImages] = useState<Img[]>([]);
  const [uploading, setUploading] = useState(false);
  const [editing, setEditing] = useState<number | null>(null);
  const [video, setVideo] = useState<VideoUpload | null>(null);
  const [videoPreview, setVideoPreview] = useState("");
  const [uploadingVideo, setUploadingVideo] = useState(false);
  const [videoError, setVideoError] = useState("");

  // Informasi Penjualan
  const [price, setPrice] = useState(0);
  const [stock, setStock] = useState(0);
  const [costPrice, setCostPrice] = useState(0);
  const [tiers, setTiers] = useState<Tier[]>([]);
  const [models, setModels] = useState<Model[]>([]);
  const [bulk, setBulk] = useState({ price: "", stock: "", cost_price: "", sku: "" });
  const [uploadingOpt, setUploadingOpt] = useState<string | null>(null);
  const [wholesale, setWholesale] = useState<Wholesale[]>([]);
  const [maxPurchase, setMaxPurchase] = useState(0); // 0 = tanpa batas
  const [minPurchase, setMinPurchase] = useState(1);
  const [aiBusy, setAiBusy] = useState(false);
  const [aiErr, setAiErr] = useState("");
  const [mediaStep, setMediaStep] = useState("");
  const [aiDraft, setAiDraft] = useState(""); // hasil Deskripsi AI menunggu konfirmasi ganti
  const [dimsNeeded, setDimsNeeded] = useState(false); // Shopee menolak tanpa ukuran paket

  // Kategori, GTIN & Spesifikasi
  const [cats, setCats] = useState<Cat[] | null>(null);
  const [cat, setCat] = useState<Cat | null>(null);
  const [catOpen, setCatOpen] = useState(false);
  const [recs, setRecs] = useState<Cat[]>([]);
  const [info, setInfo] = useState<CatInfo | null>(null);
  const [answers, setAnswers] = useState<Record<number, Answer>>({});
  const [brandId, setBrandId] = useState(0);
  const [moreAttrs, setMoreAttrs] = useState(false);
  const [gtin, setGtin] = useState("");
  const [noGtin, setNoGtin] = useState(true);

  // Pengiriman
  const [weight, setWeight] = useState(0);
  const [dims, setDims] = useState({ length: "", width: "", height: "" });
  const [dangerous, setDangerous] = useState(false);
  const [offChannels, setOffChannels] = useState<string[]>([]);
  const [preOrder, setPreOrder] = useState(false);
  const [dts, setDts] = useState(7);

  // Lainnya
  const [condition, setCondition] = useState<"NEW" | "USED">("NEW");
  const [schedule, setSchedule] = useState(false);
  const [publishAt, setPublishAt] = useState<string | null>(null);
  const [sku, setSku] = useState("");

  const [shops, setShops] = useState<ShopOpt[] | null>(null);
  const [picked, setPicked] = useState<number[]>([]);
  const [results, setResults] = useState<Record<number, Result>>({});
  const [running, setRunning] = useState(false);
  const router = useRouter();
  // Success modal: every target shop got the product → summary, then back to the product list.
  const [success, setSuccess] = useState<{ shop: string; r: Result }[] | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const nextUrlRef = useRef("/marketplace/products");
  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) { window.location.assign(nextUrlRef.current); return; }
    const t = setTimeout(() => setCountdown(countdown - 1), 1000);
    return () => clearTimeout(t);
  }, [countdown, router]);
  const [err, setErr] = useState("");
  const [section, setSection] = useState<string>("info");
  const [tried, setTried] = useState(false);

  // Kotak Koleksi: ?collect=<id>&queue=<id,id> → isi form dari produk koleksi, setelah terbit lanjut ke antrean berikutnya.
  const collectId = Number(sp.get("collect") || 0);
  const editMode = !!collectId && sp.get("edit") === "1";
  const [savingCollect, setSavingCollect] = useState(false);
  // Shopee API tidak bisa dihubungi (mis. belum ada toko terhubung): tampilkan pesan, bukan spinner terus-menerus.
  const [shopeeOff, setShopeeOff] = useState("");
  const [infoErr, setInfoErr] = useState("");
  const queue = (sp.get("queue") || "").split(",").map(Number).filter(Boolean);
  const [collectFrom, setCollectFrom] = useState<{ site: string | null; url: string } | null>(null);
  const nextUrl = queue.length ? `/marketplace/publish?collect=${queue[0]}${queue.length > 1 ? `&queue=${queue.slice(1).join(",")}` : ""}` : collectId ? "/marketplace/collect" : "/marketplace/products";
  useEffect(() => {
    if (!collectId) return;
    type Meta = {
      category_id?: number; category_path?: string; brand_id?: number; condition?: "NEW" | "USED"; pre_order?: boolean; days_to_ship?: number;
      attributes?: { id: number; value_ids: number[]; text: string }[];
      tiers?: { name: string; options: string[]; images?: (string | null)[] }[];
      models?: { index: number[]; price: number | null; stock: number }[];
      video?: string | null;
      form?: CollectForm;
    };
    api<{ name: string; description: string | null; price: number; cost_price: number; stock: number; weight: number; sku: string | null; images: string[] | null; source_site: string | null; source_url: string; meta: Meta | null }>(`/collect-box/${collectId}`).then((c) => {
      setCollectFrom({ site: c.source_site, url: c.source_url });
      setName(c.name.slice(0, 120)); setDesc(c.description || c.name); setPrice(c.price); setCostPrice(c.cost_price); setStock(c.stock); setWeight(c.weight || 0); setSku(c.sku ?? "");
      const m = c.meta;
      // Sudah pernah diedit di form ini: pulihkan semua isian persis (foto & video sudah di Shopee, tidak diunggah ulang).
      const f = m?.form;
      if (f) {
        // Foto form kosong (mis. disimpan sebelum foto selesai dimuat) → pakai foto koleksi.
        setImages(f.images?.length ? f.images : (c.images ?? []).slice(0, 9).map(pendingImg));
        // video_upload_id lama hanya berlaku di satu toko (dan bisa kedaluwarsa) → pakai lagi link sumbernya kalau ada.
        const fv = f.video && !isPending(f.video.video_upload_id) && m?.video ? null : f.video;
        if (!fv && m?.video) { setVideo({ video_upload_id: PENDING + m.video, name: "video-sumber.mp4", size: 0 }); setVideoPreview(m.video); }
        setGtin(f.gtin ?? ""); setNoGtin(f.noGtin ?? true);
        setDims(f.dims ?? { length: "", width: "", height: "" }); setDangerous(!!f.dangerous); setOffChannels(f.offChannels ?? []);
        setPreOrder(!!f.preOrder); setCondition(f.condition ?? "NEW"); setWholesale(f.wholesale ?? []); setMaxPurchase(f.maxPurchase ?? 0); setMinPurchase(f.minPurchase ?? 1);
        if (fv) { setVideo(fv); if (f.videoPreview) setVideoPreview(f.videoPreview); }
        const srcOpt = (m?.tiers?.[0]?.images ?? []) as (string | null)[];
        setTiers((f.tiers ?? []).map((t, j) => (j === 0 && !t.option_images?.some(Boolean) && srcOpt.some(Boolean) ? { ...t, option_images: t.options.map((_, k) => (srcOpt[k] ? pendingImg(srcOpt[k]!) : null)) } : t)));
        setModels(f.tiers?.length ? f.models ?? [] : []);
        pendingCopy.current = { brand_id: f.brandId ?? 0, dts: f.dts ?? 7, answers: f.answers ?? {} };
        if (f.cat) setCat(f.cat);
        return;
      }
      if (m?.video) { setVideo({ video_upload_id: PENDING + m.video, name: "video-sumber.mp4", size: 0 }); setVideoPreview(m.video); }
      if (m) {
        if (m.condition) setCondition(m.condition);
        if (m.pre_order) setPreOrder(true);
        // Merek, spesifikasi & masa pre-order menunggu daftar atribut kategori (sama seperti alur "Salin ke toko lain").
        pendingCopy.current = {
          brand_id: m.brand_id ?? 0, dts: m.days_to_ship ?? 7,
          answers: Object.fromEntries((m.attributes ?? []).map((a) => [a.id, { value_ids: a.value_ids ?? [], text: a.text ?? "", unit: "", custom: !(a.value_ids ?? []).length && !!a.text }])),
        };
        if (m.category_id) { const parts = (m.category_path ?? "").split(" > "); setCat({ id: m.category_id, name: parts[parts.length - 1] || `Kategori ${m.category_id}`, path: m.category_path ?? "" }); }
        // Varian: harga jual per varian mengikuti rasio harga jual/HPP produk (markup sama untuk tiap varian).
        // Data sumber bisa tidak lengkap (nama variasi/opsi kosong): rapikan dulu.
        const src = (m.tiers ?? []).slice(0, 2)
          .map((t, k) => ({ ...t, name: String(t?.name ?? "").trim() || `Variasi ${k + 1}`, options: (t?.options ?? []).map((o, j) => String(o ?? "").trim() || `Opsi ${j + 1}`) }))
          .filter((t) => t.options.length);
        if (src.length) {
          const t: Tier[] = src.map((x) => ({ name: x.name.slice(0, 14), options: x.options.map((o) => o.slice(0, 20)) }));
          const ratio = c.cost_price > 0 && c.price > 0 ? c.price / c.cost_price : 1;
          setTiers(t);
          setModels(combos(t).map((index) => {
            const sm = (m.models ?? []).find((x) => (x?.index ?? []).join(",") === index.join(","));
            const p = sm?.price ? Math.ceil((sm.price * ratio) / 100) * 100 : c.price;
            return { index, price: p, stock: sm?.stock ?? 0, cost_price: sm?.price ?? c.cost_price, sku: "" };
          }));
          // Foto per opsi (tingkat pertama): ditampilkan dari link sumber, diunggah ke Shopee saat diterbitkan.
          const optUrls = (src[0].images ?? []).slice(0, t[0].options.length);
          if (optUrls.some(Boolean)) setTiers((cur) => cur.map((x, j) => (j === 0 ? { ...x, option_images: optUrls.map((u) => (u ? pendingImg(u) : null)) } : x)));
        }
      }
      setImages((c.images ?? []).slice(0, 9).map(pendingImg));
    }).catch((e) => setErr(e instanceof ApiError ? e.message : `Data produk koleksi tidak bisa dibaca: ${e instanceof Error ? e.message : String(e)}`));
  }, [collectId]);

  nextUrlRef.current = nextUrl;
  // "Salin ke toko lain": ?copy_shop=<shop>&copy_item=<item> prefills the form from an existing Shopee product.
  const copyShop = Number(sp.get("copy_shop") || 0);
  const copyItem = Number(sp.get("copy_item") || 0);
  // "Ubah produk": ?edit_shop=<shop>&edit_item=<item> loads the product the same way, then saves onto that item.
  const editShop = Number(sp.get("edit_shop") || 0);
  const editItem = Number(sp.get("edit_item") || 0);
  const isEdit = !!(editShop && editItem);
  const srcShop = isEdit ? editShop : copyShop;
  const srcItem = isEdit ? editItem : copyItem;
  const [copying, setCopying] = useState(!!(srcShop && srcItem));
  const [copyFrom, setCopyFrom] = useState<{ shop_name: string; item_id: number } | null>(null);
  // Brand/attributes/pre-order days wait for the category's attribute list, which resets them when it loads.
  const pendingCopy = useRef<{ brand_id: number; answers: Record<number, Answer>; dts: number } | null>(null);

  useEffect(() => {
    api("/products?per_page=100&type=physical").then((r) => setProducts(r.products.data)).catch(() => { });
    api<Cat[]>("/marketplace/publish/categories").then(setCats).catch((e) => { const m = e instanceof ApiError ? e.message : "Gagal memuat kategori Shopee"; setShopeeOff(m); if (!collectId) setErr(m); });
    // When copying, every shop except the source one is picked.
    api<ShopOpt[]>("/marketplace/publish/shops").then((s) => { setShops(s); setPicked(isEdit ? [editShop] : s.filter((x) => !x.error && x.id !== copyShop).map((x) => x.id)); }).catch(() => setShops([]));
  }, [copyShop, isEdit, editShop]);

  useEffect(() => {
    if (!srcShop || !srcItem) return;
    api<CopySource>(`/marketplace/publish/${srcShop}/items/${srcItem}/source`).then((c) => {
      setCopyFrom({ shop_name: c.source.shop_name, item_id: c.source.item_id });
      setName(c.name); setDesc(c.description); setPrice(c.price); setStock(c.stock); setSku(c.sku ?? ""); setCostPrice(c.cost_price ?? 0);
      setWeight(c.weight); setDims(c.dims); setCondition(c.condition); setDangerous(c.dangerous); setPreOrder(c.pre_order);
      setWholesale(c.wholesale);
      if (c.gtin) { setGtin(c.gtin); setNoGtin(false); }
      if (isEdit) {
        // Same shop: Shopee's image ids stay valid, keep them (and the option photos) as they are.
        setTiers(c.tiers.map(({ option_image_urls, ...t }, j) => (j === 0 && option_image_urls?.some(Boolean) ? { ...t, option_images: option_image_urls.map((u) => (u ? shopeeImg(u) : null)) } : t)));
        setModels(c.tiers.length ? [...c.models].sort(sortByOption) : []);
        if (c.item_status === "UNLIST") setArchived(true);
        if (c.video?.url) { setVideo({ video_upload_id: EXISTING + c.video.url, name: "Video di Shopee", size: 0 }); setVideoPreview(c.video.url); setHadVideo(true); }
      } else {
        setTiers(c.tiers.map(({ option_image_urls: _u, ...t }) => t));
        // Shopee video ids belong to one shop: the copy uploads the same video again to each target shop.
        if (c.video?.url) { setVideo({ video_upload_id: PENDING + c.video.url, name: "Video produk", size: 0 }); setVideoPreview(c.video.url); }
        setModels(c.tiers.length ? c.models.map(({ model_id: _m, ...m }) => m).sort(sortByOption) : []);
      }
      pendingCopy.current = {
        brand_id: c.brand_id, dts: c.days_to_ship,
        answers: Object.fromEntries(c.attributes.map((a) => [a.id, { value_ids: a.value_ids, text: a.text ?? "", unit: a.unit ?? "", custom: !a.value_ids.length && !!a.text }])),
      };
      if (c.category) setCat(c.category);
      if (isEdit && c.images.length) setImages(c.images.slice(0, 9).map((u, i) => shopeeImg(u, c.image_ids?.[i])));
      else if (c.images.length) {
        setUploading(true);
        runJob<Img[]>("images", { urls: c.images.slice(0, 9) }).then(setImages)
          .catch((e) => setErr(e instanceof ApiError ? e.message : "Foto produk gagal disalin, tambahkan ulang.")).finally(() => setUploading(false));
      }
    }).catch((e) => setErr(e instanceof ApiError ? e.message : "Gagal mengambil produk sumber dari Shopee")).finally(() => setCopying(false));
  }, [srcShop, srcItem, isEdit]);
  const [archived, setArchived] = useState(false); // "Ubah produk" of an archived item: the main button keeps it archived
  const [hadVideo, setHadVideo] = useState(false); // the Shopee item had a video when the form opened

  // Prefill from a Pesanin product.
  useEffect(() => {
    const p = products.find((x) => String(x.id) === productId);
    if (!p) return;
    setName(p.name); setDesc(p.description ?? p.name); setPrice(p.price); setStock(p.stock ?? 0); setSku(p.sku ?? ""); setWeight(p.weight || 0);
    const opts = (p.variant_options ?? []).slice(0, 2).filter((o) => o.values?.length);
    if (p.variants?.length && opts.length) {
      const t = opts.map((o) => ({ name: o.type.slice(0, 14), options: o.values.map((v) => v.slice(0, 20)) }));
      setTiers(t);
      setModels(combos(t).map((index) => {
        const label = index.map((ti, k) => t[k].options[ti]);
        const v = p.variants!.find((x) => { const parts = opts.length > 1 ? x.name.split(/\s*[/,]\s*/) : [x.name]; return parts.every((part, k) => part.slice(0, 20) === label[k]); });
        return { index, price: v?.price ?? p.price, stock: v?.stock ?? 0, sku: v?.sku ?? "" };
      }));
    } else { setTiers([]); setModels([]); }
    if (p.images?.length) {
      setUploading(true);
      runJob<Img[]>("images", { urls: p.images.slice(0, 9) }).then(setImages).catch(() => setImages([])).finally(() => setUploading(false));
    }
  }, [productId, products]);

  useEffect(() => {
    if (!cat) return setInfo(null);
    setInfo(null); setInfoErr(""); setAnswers({}); setBrandId(0); setMoreAttrs(false);
    api<CatInfo>(`/marketplace/publish/categories/${cat.id}`).then((i) => {
      setInfo(i);
      const pc = pendingCopy.current;
      pendingCopy.current = null;
      // Keep only the copied answers this category still knows; a brand outside its list falls back to "Tidak Ada Merek".
      if (pc) {
        const known = new Set(i.attributes.map((a) => a.id));
        setAnswers(Object.fromEntries(Object.entries(pc.answers).filter(([id]) => known.has(+id))));
        setBrandId(i.brands.list.some((b) => b.id === pc.brand_id) ? pc.brand_id : 0);
      }
      const want = pc?.dts || 7;
      setDts(Math.max(i.limits.dts_min, Math.min(want, i.limits.dts_max)));
    })
      .catch((e) => setInfoErr(e instanceof ApiError ? e.message : "Gagal memuat atribut"));
  }, [cat]);

  // Rekomendasi Kategori from the name (+ cover photo), like Seller Centre.
  const coverId = isPending(images[0]?.id) ? undefined : images[0]?.id;
  useEffect(() => {
    const n = name.trim();
    if (n.length < 5) return setRecs([]);
    const t = setTimeout(() => {
      api<Cat[]>(`/marketplace/publish/recommend?name=${encodeURIComponent(n)}${coverId ? `&image_id=${coverId}` : ""}`).then(setRecs).catch(() => setRecs([]));
    }, 700);
    return () => clearTimeout(t);
  }, [name, coverId]);

  // Di alur Kotak Koleksi foto baru disimpan di Pesanin dulu (tidak butuh toko Shopee terhubung).
  const postImages = async (fd: FormData): Promise<Img[]> => collectId
    ? (await api<{ urls: string[] }>("/uploads", { method: "POST", body: fd })).urls.map(pendingImg)
    : api<Img[]>("/marketplace/publish/images", { method: "POST", body: fd });

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    const fd = new FormData();
    [...files].slice(0, 9 - images.length).forEach((f) => fd.append("files[]", f));
    setUploading(true); setErr("");
    try { const added = await postImages(fd); setImages((i) => [...i, ...added].slice(0, 9)); }
    catch (e) { setErr(e instanceof ApiError ? e.message : "Upload foto gagal"); } finally { setUploading(false); }
  };

  const uploadVideo = async (file: File | null) => {
    if (!file) return;
    if (file.size > 30 * 1024 * 1024) { setVideoError("Ukuran video maksimal 30 MB."); return; }
    const fd = new FormData(); fd.append("file", file);
    setUploadingVideo(true); setVideoError(""); setErr("");
    try {
      const result = await api<{ stored: string; name: string; size: number }>("/marketplace/publish/video", { method: "POST", body: fd });
      if (videoPreview) URL.revokeObjectURL(videoPreview);
      setVideoPreview(URL.createObjectURL(file)); setVideo({ video_upload_id: PENDING + STORED + result.stored, name: result.name, size: result.size });
    } catch (e) { setVideoError(e instanceof ApiError ? e.message : "Upload video gagal"); }
    finally { setUploadingVideo(false); }
  };

  useEffect(() => () => { if (videoPreview) URL.revokeObjectURL(videoPreview); }, [videoPreview]);

  const uploadOptionImage = async (ti: number, oi: number, file: File | null) => {
    if (!file) return;
    const key = `${ti}-${oi}`;
    const fd = new FormData();
    fd.append("files[]", file);
    setUploadingOpt(key); setErr("");
    try {
      const [added] = await postImages(fd);
      if (added) {
        setTiers((cur) => cur.map((t, j) => {
          if (j !== ti) return t;
          const imgs = [...(t.option_images ?? [])];
          imgs[oi] = added;
          return { ...t, option_images: imgs };
        }));
      }
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : "Upload foto variasi gagal");
    } finally {
      setUploadingOpt(null);
    }
  };

  /* ---------- Variasi ---------- */
  const keyOf = (t: Tier[], index: number[]) => index.map((ti, k) => t[k]?.options[ti]).join("\u0001");
  /** Change the tiers and rebuild the combination table, keeping what was typed for combinations that still exist. */
  const editTiers = (next: Tier[]) => {
    const old = new Map(models.map((m) => [keyOf(tiers, m.index), m]));
    const usable = next.filter((t) => t.options.some((o) => o.trim()));
    const shaped = usable.map((t) => ({ ...t, options: t.options.filter((o) => o.trim()) }));
    // An option renamed in place (same tier, same position, old name gone) is still the same option: its rows keep
    // their price / stock / SKU and, when editing a Shopee product, the variation they belong to.
    const oldShaped = tiers.map((t) => ({ ...t, options: t.options.filter((o) => o.trim()) }));
    const renamed = (k: number, i: number) => {
      const was = oldShaped[k]?.options[i];
      const now = shaped[k]?.options[i];
      return was !== undefined && now !== undefined && was !== now && !shaped[k].options.includes(was) && !oldShaped[k].options.includes(now) ? i : -1;
    };
    const byIndex = new Map(models.map((m) => [m.index.join(","), m]));
    setModels(combos(shaped).map((index) => {
      const prev = old.get(keyOf(shaped, index)) ?? (shaped.length === oldShaped.length && index.every((i, k) => oldShaped[k].options[i] === shaped[k].options[i] || renamed(k, i) === i) ? byIndex.get(index.join(",")) : undefined);
      return prev ? { ...prev, index } : { index, price: price || 0, stock: 0, cost_price: costPrice || undefined, sku: "" };
    }));
    setTiers(next);
  };
  const toLive = (ts: Tier[]) => ts.map((t, ti) => {
    const kept = t.options.map((o, oi) => ({ o: o.trim(), img: t.option_images?.[oi] ?? null })).filter((x) => x.o);
    return {
      name: t.name,
      options: kept.map((x) => x.o),
      ...(ti === 0 && kept.some((x) => x.img) ? { option_images: kept.map((x) => x.img?.id ?? null) } : {}),
    };
  }).filter((t) => t.options.length);
  const liveTiers = toLive(tiers);
  const hasVariants = models.length > 0 && liveTiers.length > 0;
  const samePrice = !hasVariants || new Set(models.map((m) => m.price)).size === 1;
  const basePrice = hasVariants ? Math.min(...models.map((m) => m.price)) : price;

  /* ---------- Atribut ---------- */
  const setAns = (id: number, patch: Partial<Answer>) => setAnswers((a) => ({ ...a, [id]: { ...(a[id] ?? { value_ids: [], text: "", unit: "" }), ...patch } }));
  const filled = (a: Attr) => { const x = answers[a.id]; return !!x && (x.value_ids.length > 0 || x.text.trim() !== ""); };
  const mainAttrs = info?.attributes.filter((a) => a.mandatory) ?? [];
  const otherAttrs = info?.attributes.filter((a) => !a.mandatory) ?? [];

  /* ---------- Jasa kirim: every courier of the selected shops, toggled by name ---------- */
  const pickedShops = (shops ?? []).filter((s) => picked.includes(s.id));
  const channelNames = [...new Set(pickedShops.flatMap((s) => s.channels.map((c) => c.name)))];
  const onChannels = channelNames.filter((n) => !offChannels.includes(n));
  const shopsWithoutCourier = pickedShops.filter((s) => !s.channels.some((c) => onChannels.includes(c.name)));

  const lim = info?.limits;
  const gtinRule = lim?.gtin_rule ?? "Optional";
  const gtinValue = noGtin && gtinRule !== "Mandatory" ? "00" : gtin.trim();

  const wholesaleProblem = (() => {
    for (let i = 0; i < wholesale.length; i++) {
      const w = wholesale[i];
      if (w.min < 2) return "Grosir: jumlah minimum mulai dari 2";
      if (w.max < w.min) return "Grosir: jumlah maksimum harus ≥ minimum";
      if (i > 0 && w.min <= wholesale[i - 1].max) return "Grosir: rentang jumlah tidak boleh tumpang tindih";
      if (!w.price || w.price >= basePrice) return "Grosir: harga harus lebih murah dari harga satuan";
      if (i > 0 && w.price >= wholesale[i - 1].price) return "Grosir: harga tingkat berikutnya harus lebih murah";
    }
    return null;
  })();

  // [section, message] — the first one is shown on the save bar, each section shows its own.
  const problems = ([
    ["info", images.length < (lim?.images_min ?? 1) && `Tambahkan minimal ${lim?.images_min ?? 1} foto produk`],
    ["info", !name.trim() && "Nama produk wajib diisi"],
    ["info", lim && name.trim() && (name.length < lim.name_min || name.length > lim.name_max) && `Nama produk ${lim.name_min}–${lim.name_max} karakter`],
    ["info", !cat && "Pilih kategori"],
    ["info", gtinRule === "Mandatory" && !/^\d{8,14}$/.test(gtin.trim()) && "GTIN wajib diisi (8–14 digit)"],
    ["info", !(noGtin && gtinRule !== "Mandatory") && gtin.trim() && !/^\d{8,14}$/.test(gtin.trim()) && "GTIN harus 8–14 digit angka"],
    ["spec", info?.brands.mandatory && brandId === 0 && !info.brands.list.some((b) => b.id === 0) && "Pilih merek"],
    ["spec", mainAttrs.filter((a) => !filled(a)).map((a) => `Isi atribut "${a.name}"`)[0]],
    ["info", !desc.trim() && "Deskripsi wajib diisi"],
    ["ship", (dimsNeeded || lim?.dimension_mandatory) && !(+dims.length > 0 && +dims.width > 0 && +dims.height > 0) && "Isi ukuran paket (panjang × lebar × tinggi)"],
    ["sales", maxPurchase > 0 && minPurchase > maxPurchase && "Min. jumlah pembelian melebihi maks. jumlah pembelian"],
    ["info", desc.trim().length > 0 && desc.trim().length < 20 && "Deskripsi minimal 20 karakter"],
    ["info", lim && desc.length > lim.description_max && `Deskripsi maks ${lim.description_max} karakter`],
    ["sales", tiers.some((t) => !t.name.trim()) && "Isi nama variasi"],
    ["sales", hasVariants && models.some((m) => m.price < (lim?.price_min ?? 100)) && "Isi harga semua variasi"],
    ["sales", !hasVariants && price < (lim?.price_min ?? 100) && "Isi harga"],
    ["sales", wholesale.length > 0 && !samePrice && "Harga grosir hanya bisa jika harga semua variasi sama"],
    ["sales", wholesale.some((w) => !w.min || !w.max || !w.price || w.max < w.min || (basePrice > 0 && w.price >= basePrice)) && "Lengkapi harga grosir (jumlah min/maks & harga lebih murah dari harga normal)"],
    ["sales", wholesaleProblem],
    ["ship", (lim?.weight_mandatory ?? true) && !(weight > 0) && "Isi berat produk"],
    ["ship", pickedShops.length > 0 && shopsWithoutCourier.length > 0 && "Produk tidak dapat disimpan jika tidak ada jasa kirim yang aktif"],
    ["ship", preOrder && lim && (dts < lim.dts_min || dts > lim.dts_max) && `Pre-order ${lim.dts_min}–${lim.dts_max} hari`],
    ["other", schedule && !publishAt && "Pilih jadwal ditampilkan"],
    ["other", !picked.length && "Pilih minimal 1 toko tujuan"],
  ] as [string, string | false | null | undefined][]).filter((p): p is [string, string] => !!p[1]);
  const sectionProblems = (s: string) => problems.filter((p) => p[0] === s).map((p) => p[1]);

  // "Misi" checklist (left column), like Seller Centre's listing-quality tips.
  const mission = [
    ["Tambahkan minimal 3 foto", images.length >= 3],
    ["Nama produk minimal 25 karakter", name.trim().length >= 25],
    ["Deskripsi minimal 100 karakter", desc.trim().length >= 100],
    ["Pilih kategori", !!cat],
    ["Lengkapi atribut utama", !!info && mainAttrs.every(filled)],
    ["Isi berat & ukuran paket", weight > 0 && !!(dims.length && dims.width && dims.height)],
  ] as const;

  const aiDescribe = async () => {
    setAiBusy(true); setAiErr("");
    try {
      const specs = (info?.attributes ?? []).map((a) => { const v = answers[a.id]; if (!v) return ""; const names = a.values.filter((x) => v.value_ids?.includes(x.id)).map((x) => x.name); const val = [...names, v.text].filter(Boolean).join(", "); return val ? `${a.name}: ${val}${v.unit ? " " + v.unit : ""}` : ""; }).filter(Boolean).join("; ");
      const r = await runJob<{ description: string }>("ai", { name, description: desc, category: cat?.path ?? "", specs, variants: liveTiers.map((t) => `${t.name}: ${t.options.join(", ")}`).join("; ") });
      if (!desc.trim()) setDesc(r.description); else setAiDraft(r.description);
    } catch (e) { setAiErr(e instanceof ApiError ? e.message : "Deskripsi AI gagal"); } finally { setAiBusy(false); }
  };

  /** Edit Produk Koleksi: simpan semua isian ke Kotak Koleksi tanpa menerbitkan. */
  const saveCollect = async () => {
    setSavingCollect(true); setErr("");
    const form: CollectForm = {
      images, cat, brandId, answers, gtin, noGtin, tiers, models, wholesale, dims, dangerous, offChannels, preOrder, dts, condition,
      video, videoPreview: videoPreview && !videoPreview.startsWith("blob:") ? videoPreview : null, maxPurchase, minPurchase,
    };
    try {
      const cur = await api<{ meta: Record<string, unknown> | null }>(`/collect-box/${collectId}`);
      await api(`/collect-box/${collectId}`, {
        method: "PUT", json: {
          name: name.trim(), description: desc, cost_price: Math.round(costPrice || 0), price: Math.round(hasVariants ? basePrice : price || 0),
          stock: Math.round(hasVariants ? totalStock : stock || 0), weight: Math.max(1, Math.round(weight || 1)), sku: sku || null,
          images: images.map((i) => i.url),
          meta: {
            ...(cur.meta ?? {}), form,
            category_id: cat?.id ?? null, category_path: cat?.path || cat?.name || null,
            brand_id: brandId, brand_name: (brandId && info?.brands.list.find((b) => b.id === brandId)?.name) || "",
            tiers: tiers.map((t) => ({ name: t.name, options: t.options })), models: models.map((m) => ({ index: m.index, price: m.cost_price ?? null, stock: m.stock })),
          },
        },
      });
      window.location.assign("/marketplace/collect");
    } catch (e) { setErr(e instanceof ApiError ? e.message : "Gagal menyimpan ke Kotak Koleksi"); setSavingCollect(false); }
  };

  const publish = async (status: "NORMAL" | "UNLIST", only?: number[]) => {
    setTried(true);
    if (problems.length) { go(problems[0][0]); return; }
    // Shops that already got this product are skipped, so a second click can't create duplicates.
    const targets = (only ?? picked).filter((id) => results[id]?.state !== "ok");
    if (!targets.length) return;
    setRunning(true); setErr("");
    // Foto/video dari Kotak Koleksi → unggah ke Shopee sekarang (sekali; hasilnya disimpan di form).
    let imgs = images, tierList = tiers;
    // Video Shopee terikat ke toko: setiap toko mengunggah videonya sendiri (di bawah, per toko), jangan pakai ID toko lain.
    const vidSrc = video && isPending(video.video_upload_id) ? video.video_upload_id.slice(PENDING.length) : null;
    const keepVideo = !!video && video.video_upload_id.startsWith(EXISTING);
    if (video && !vidSrc && !keepVideo) { setErr("Video ini dari unggahan lama dan sudah tidak berlaku di Shopee. Hapus lalu tambahkan ulang videonya."); go("info"); return; }
    try {
      const up = async (urls: string[]) => {
        const out: Img[] = [];
        out.push(...await runJob<Img[]>("images", { urls }, (j) => setMediaStep(j.progress ? `Mengunggah foto ke Shopee (${j.progress[0]}/${j.progress[1]})…` : "Menyiapkan unggah foto…")));
        return out;
      };
      const pend = imgs.filter((i) => isPending(i.id));
      if (pend.length) { const got = await up(pend.map((i) => i.url)); let k = 0; imgs = imgs.map((i) => (isPending(i.id) ? got[k++] : i)); setImages(imgs); }
      const optPend = tierList.flatMap((t) => (t.option_images ?? []).filter((o): o is Img => !!o && isPending(o.id)));
      if (optPend.length) {
        const got = await up(optPend.map((o) => o.url)); let k = 0;
        tierList = tierList.map((t) => ({ ...t, option_images: t.option_images?.map((o) => (o && isPending(o.id) ? got[k++] : o)) })); setTiers(tierList);
      }
    } catch (e) {
      setErr(e instanceof ApiError ? `Upload media ke Shopee gagal: ${e.message}` : "Upload media ke Shopee gagal"); setRunning(false); setMediaStep(""); return;
    }
    setMediaStep("");
    setResults((r) => ({ ...r, ...Object.fromEntries(targets.map((id) => [id, { state: "wait" }])) }));
    const body = {
      product_id: productId ? Number(productId) : null, name: name.trim(), description: desc.trim(), category_id: cat!.id,
      brand_id: brandId, brand_name: (brandId && info?.brands.list.find((b) => b.id === brandId)?.name) || "NoBrand",
      price: hasVariants ? basePrice : price, stock: hasVariants ? totalStock : stock, cost_price: !hasVariants && costPrice > 0 ? costPrice : null, sku: sku || null, weight, image_ids: imgs.map((i) => i.id),
      ...(dims.length && dims.width && dims.height ? { length: +dims.length, width: +dims.width, height: +dims.height } : {}),
      attributes: Object.entries(answers).map(([id, a]) => ({ id: +id, value_ids: a.value_ids, text: a.text, unit: a.unit || null })),
      ...(hasVariants ? { tiers: toLive(tierList), models: models.map((m) => ({ index: m.index, price: m.price, stock: m.stock, cost_price: m.cost_price && m.cost_price > 0 ? m.cost_price : null, sku: m.sku || null, ...(isEdit && m.model_id ? { model_id: m.model_id } : {}) })) } : {}),
      ...(gtinValue ? { gtin: gtinValue } : {}),
      condition, dangerous, pre_order: preOrder, ...(preOrder ? { days_to_ship: dts } : {}),
      wholesale: samePrice ? wholesale : [], channels: onChannels, status, min_purchase: Math.max(1, minPurchase || 1), ...(maxPurchase > 0 ? { max_purchase: maxPurchase } : {}),
      ...(isEdit && hadVideo && !video ? { remove_video: true } : {}),
      ...(schedule && publishAt ? { publish_at: publishAt } : {}),
    };
    const outcome: Record<number, Result> = { ...results };
    // 3 toko sekaligus. publish-v2 dilayani service Go (menunggu Shopee di luar PHP); tanpa rute Go, Laravel yang melayani.
    const one = async (id: number) => {
      setResults((r) => ({ ...r, [id]: { state: "run" } }));
      try {
        let video_upload_id: string | null = null;
        if (vidSrc) {
          try {
            video_upload_id = (vidSrc.startsWith(STORED)
              ? await api<VideoUpload>("/marketplace/publish/video", { method: "POST", json: { stored: vidSrc.slice(STORED.length), shop_id: id } })
              : await runJob<VideoUpload>("video", { url: vidSrc, shop_id: id })).video_upload_id;
          } catch (e) { throw new ApiError(422, `Upload video ke Shopee gagal: ${e instanceof ApiError ? e.message : "coba lagi"}`); }
        }
        const r = isEdit
          ? await api<Live>(`/marketplace/publish/${id}/items/${editItem}`, { method: "PUT", json: { ...body, ...(video_upload_id ? { video_upload_id } : {}) } })
          : await api<Live>(`/marketplace/publish-v2/${id}`, { method: "POST", json: { ...body, video_upload_id } });
        outcome[id] = { state: "ok", ...r };
      } catch (e) {
        outcome[id] = { state: "fail", message: e instanceof ApiError ? e.message : "Gagal" };
        if (/ukuran paket|parcel size|package size/i.test(outcome[id].message ?? "")) setDimsNeeded(true);
      }
      setResults((x) => ({ ...x, [id]: outcome[id] }));
    };
    const queue = [...targets];
    await Promise.all(Array.from({ length: Math.min(3, queue.length) }, async () => { while (queue.length) await one(queue.shift()!); }));
    setRunning(false);
    // All selected shops done → success modal (failures stay on the page so they can be retried).
    if (picked.every((id) => outcome[id]?.state === "ok")) {
      setSuccess(picked.map((id) => ({ shop: shops?.find((x) => x.id === id)?.name ?? "Toko", r: outcome[id] })));
      if (collectId) {
        api(`/collect-box/${collectId}/published`, { method: "POST", json: { shops: picked.map((id) => { const s = shops?.find((x) => x.id === id); return { shop_id: id, shop_name: s?.name ?? null, item_id: outcome[id]?.item_id ?? null }; }) } }).catch(() => { });
      }
      setCountdown(5);
    }
  };

  const check = async (shopId: number) => {
    const cur = results[shopId];
    if (!cur?.item_id) return;
    setResults((x) => ({ ...x, [shopId]: { ...cur, checking: true } }));
    try {
      const r = await api<Live>(`/marketplace/publish/${shopId}/items/${cur.item_id}`);
      setResults((x) => ({ ...x, [shopId]: { ...x[shopId], ...r, checking: false } }));
    } catch { setResults((x) => ({ ...x, [shopId]: { ...x[shopId], checking: false } })); }
  };

  const refs = useRef<Record<string, HTMLElement | null>>({});
  const go = (id: string) => { setSection(id); refs.current[id]?.scrollIntoView({ behavior: "smooth", block: "start" }); };
  useEffect(() => {
    // The active tab is the last section whose top has passed under the sticky tab bar.
    const onScroll = () => {
      let cur: string = SECTIONS[0][0];
      for (const [id] of SECTIONS) if ((refs.current[id]?.getBoundingClientRect().top ?? Infinity) < 180) cur = id;
      setSection(cur);
    };
    addEventListener("scroll", onScroll, { passive: true });
    return () => removeEventListener("scroll", onScroll);
  }, []);

  const done = Object.values(results).filter((r) => r.state === "ok").length;
  const failed = Object.entries(results).filter(([, r]) => r.state === "fail").map(([id]) => +id);
  const allDone = picked.length > 0 && picked.every((id) => results[id]?.state === "ok");
  const priceLabel = hasVariants ? (samePrice ? rupiah(basePrice) : `${rupiah(basePrice)} - ${rupiah(Math.max(...models.map((m) => m.price)))}`) : rupiah(price);
  const totalStock = hasVariants ? models.reduce((s, m) => s + (m.stock || 0), 0) : stock;

  const attrField = (a: Attr) => {
    const v: Answer = answers[a.id] ?? { value_ids: [], text: "", unit: "" };
    const label = <span className="mb-1 block text-xs font-medium text-slate-600">{a.mandatory && <span className="text-rose-500">* </span>}{a.name}</span>;
    if (MULTI(a)) return (
      <div key={a.id} className="text-sm">{label}
        <MultiSelect options={a.values} value={v.value_ids} onChange={(ids) => setAns(a.id, { value_ids: ids })}
          custom={CUSTOM_OK(a) ? v.text : undefined} onCustom={(t) => setAns(a.id, { text: t })} />
      </div>
    );
    if (a.values.length) return (
      <div key={a.id} className="text-sm">{label}
        <Select className="input h-10" searchable={a.values.length > 8} placeholder="Mohon pilih" value={v.custom ? "custom" : v.value_ids[0] ?? ""} onChange={(e) => e.target.value === "custom" ? setAns(a.id, { value_ids: [], custom: true }) : setAns(a.id, { value_ids: e.target.value ? [+e.target.value] : [], text: "", custom: false })}>
          <option value="">Mohon pilih</option>
          {a.values.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
          {CUSTOM_OK(a) && <option value="custom">Lainnya (isi sendiri)…</option>}
        </Select>
        {v.custom && (
          <div className="mt-1.5 flex gap-2"><input className="input h-9" placeholder="Isi nilai" value={v.text} onChange={(e) => setAns(a.id, { text: e.target.value })} />
            {a.units.length > 0 && <Select className="input h-9 w-24" value={v.unit} onChange={(e) => setAns(a.id, { unit: e.target.value })}><option value="">Unit</option>{a.units.map((u) => <option key={u}>{u}</option>)}</Select>}</div>
        )}
      </div>
    );
    return (
      <div key={a.id} className="text-sm">{label}
        {a.validation === 4
          ? <input type="date" className="input h-10" value={v.text ? localDay(+v.text) : ""} onChange={(e) => setAns(a.id, { text: e.target.value ? String(Math.floor(new Date(e.target.value + "T12:00:00").getTime() / 1000)) : "" })} />
          : <div className="flex gap-2"><input type={a.validation === 1 || a.validation === 3 ? "number" : "text"} className="input h-10" placeholder="Masukkan" value={v.text} onChange={(e) => setAns(a.id, { text: e.target.value })} />
            {a.units.length > 0 && <Select className="input h-10 w-24" value={v.unit} onChange={(e) => setAns(a.id, { unit: e.target.value })}><option value="">Unit</option>{a.units.map((u) => <option key={u}>{u}</option>)}</Select>}</div>}
      </div>
    );
  };

  return (
    <div className="space-y-5">
      {editMode
        ? <PageHead title="Edit Produk Koleksi" tutorial={false} crumbs={[["Marketplace"], ["Kotak Koleksi", "/marketplace/collect"], ["Edit"]]} />
        : <PageHead title={isEdit ? "Ubah Produk" : copyShop ? "Salin Produk ke Toko Lain" : "Tambah Produk Baru"} tutorial={false} crumbs={[["Marketplace"], ["Produk Shopee", "/marketplace/products"], [isEdit ? "Ubah Produk" : copyShop ? "Salin Produk" : "Tambah Produk"]]} />}
      {copying && <p className="flex items-center gap-2 rounded-xl bg-orange-50 p-3 text-sm text-orange-800"><Loader2 size={15} className="animate-spin" />Mengambil data produk dari Shopee…</p>}
      {collectFrom && editMode && (
        <p className="-mt-2 text-sm text-slate-500">Sumber: <a href={collectFrom.url} target="_blank" rel="noreferrer" className="font-semibold text-[#ee4d2d]">{collectFrom.site ?? "link produk"}</a></p>
      )}
      {collectFrom && !editMode && (
        <p className="rounded-xl bg-orange-50 p-3 text-sm text-orange-800">
          Dari Kotak Koleksi (<a href={collectFrom.url} target="_blank" rel="noreferrer" className="font-semibold underline">{collectFrom.site ?? "sumber"}</a>). {editMode ? "Lengkapi semua kolom wajib (*), lalu Simpan ke Koleksi untuk diterbitkan nanti, atau langsung terbitkan." : "Pilih kategori, lengkapi spesifikasi, lalu simpan."}{queue.length > 0 && <> Setelah ini lanjut otomatis ke <b>{queue.length} produk</b> berikutnya.</>}
        </p>
      )}
      {copyFrom && isEdit && (
        <p className="rounded-xl bg-orange-50 p-3 text-sm text-orange-800">
          Mengubah produk di <b>{copyFrom.shop_name}</b> (item {copyFrom.item_id}). Perubahan langsung dikirim ke Shopee saat disimpan — tidak perlu buka Seller Centre.
        </p>
      )}
      {copyFrom && !isEdit && (
        <p className="rounded-xl bg-orange-50 p-3 text-sm text-orange-800">
          Disalin dari <b>{copyFrom.shop_name}</b> (item {copyFrom.item_id}). Periksa lagi isinya, pilih toko tujuan di kanan, lalu simpan. Toko asal tidak dicentang agar tidak dobel.
        </p>
      )}
      {err && <p className="flex items-start justify-between gap-3 rounded-xl bg-rose-50 p-3 text-sm text-rose-700">{err}<button onClick={() => setErr("")} aria-label="Tutup"><X size={15} /></button></p>}

      {collectId > 0 && shopeeOff && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800">
          <span>Toko Shopee belum terhubung. Anda tetap bisa mengedit dan <b>Simpan ke Koleksi</b>. Kategori, spesifikasi, dan jasa kirim dimuat setelah toko terhubung.</span>
          <Link href="/marketplace/shops" className="shrink-0 font-semibold text-[#ee4d2d]">Hubungkan toko</Link>
        </div>
      )}
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_320px]">
        {/* Misi */}
        <aside className="hidden">
          <div className="sticky top-24 space-y-4">
            <Panel className="p-4">
              <p className="mb-1 flex items-center gap-1.5 text-sm font-bold text-navy"><Target size={15} className="text-[#ee4d2d]" />Misi</p>
              <p className="mb-3 text-xs text-slate-500">Lengkapi agar produk mudah ditemukan pembeli.</p>
              <ul className="space-y-2 text-xs">
                {mission.map(([t, ok]) => <li key={t} className={`flex items-start gap-2 ${ok ? "text-slate-400 line-through" : "text-slate-700"}`}>{ok ? <CheckCircle2 size={14} className="mt-px shrink-0 text-emerald-500" /> : <Circle size={14} className="mt-px shrink-0 text-slate-300" />}{t}</li>)}
              </ul>
            </Panel>
            <Panel className="p-2">
              {SECTIONS.map(([id, t]) => {
                const bad = tried && sectionProblems(id).length > 0;
                return <button key={id} onClick={() => go(id)} className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm ${section === id ? "bg-orange-50 font-semibold text-[#ee4d2d]" : "text-slate-600 hover:bg-slate-50"}`}>{t}{bad && <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />}</button>;
              })}
            </Panel>
          </div>
        </aside>

        <div className="min-w-0 space-y-5">
          {/* Tabs */}
          <div className="sticky top-16 z-20 -mx-1 overflow-x-auto rounded-xl border border-slate-100 bg-white/95 px-1 shadow-sm backdrop-blur">
            <div className="flex min-w-max">
              {SECTIONS.map(([id, t]) => <button key={id} onClick={() => go(id)} className={`border-b-2 px-4 py-3 text-sm font-medium transition ${section === id ? "border-[#ee4d2d] text-[#ee4d2d]" : "border-transparent text-slate-600 hover:text-navy"}`}>{t}</button>)}
            </div>
          </div>

          <Section id="info" sref={(el) => { refs.current["info"] = el; }} issues={tried ? sectionProblems("info") : []} title="Informasi Produk">
            {!collectId && (
              <Row label="Ambil dari produk" hint="Opsional: isi otomatis dari produk Pesanin.">
                <Select className="input h-10" searchable value={productId} onChange={(e) => setProductId(e.target.value)}>
                  <option value="">— Isi manual —</option>
                  {products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </Select>
              </Row>
            )}
            <Row label="Media Produk" req hint="Foto wajib. Video opsional dan akan diproses (transcoding) oleh Shopee sebelum produk tayang.">
              <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_220px]">
                <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3">
                  <div className="mb-3 flex items-center justify-between gap-3"><div><p className="text-sm font-semibold text-slate-700">Foto Produk</p><p className="text-xs text-slate-400">Rasio 1:1 · foto pertama menjadi sampul</p></div><span className="rounded-full bg-white px-2 py-1 text-xs font-semibold text-slate-500 shadow-sm">{images.length}/{lim?.images_max ?? 9}</span></div>
                  <div className="flex flex-wrap gap-2">
                    {images.map((im, i) => (
                      <div key={im.id} className="group relative h-24 w-24 overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                        <button type="button" onClick={() => setEditing(i)} className="block h-full w-full" title="Klik untuk edit foto"><img referrerPolicy="no-referrer" src={im.url} alt="" className="h-full w-full object-cover" /></button>
                        {i === 0 && <span className="absolute inset-x-0 bottom-0 bg-black/55 py-0.5 text-center text-[10px] font-semibold text-white">Foto Sampul</span>}
                        <div className="absolute right-1 top-1 hidden gap-1 group-hover:flex">
                          {i > 0 && <button onClick={() => setImages([im, ...images.filter((x) => x.id !== im.id)])} className="rounded-md bg-white/90 px-1 text-[10px] font-semibold text-navy" title="Jadikan sampul">Sampul</button>}
                          <button onClick={() => setEditing(i)} className="rounded-md bg-white/90 px-1 text-[10px] font-semibold text-[#ee4d2d]" title="Edit foto">Edit</button>
                          <button onClick={() => setImages(images.filter((x) => x.id !== im.id))} className="rounded-md bg-white/90 p-1 text-rose-600" aria-label="Hapus foto"><Trash2 size={12} /></button>
                        </div>
                      </div>
                    ))}
                    {images.length < (lim?.images_max ?? 9) && (
                      <label className="flex h-24 w-24 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-[#ee4d2d]/60 bg-white text-center text-xs text-[#ee4d2d] hover:bg-orange-50">
                        {uploading ? <Loader2 size={20} className="animate-spin" /> : <ImagePlus size={20} />}{uploading ? "Mengunggah…" : `Tambah Foto (${images.length}/${lim?.images_max ?? 9})`}
                        <input type="file" accept="image/jpeg,image/png" multiple className="hidden" onChange={(e) => { upload(e.target.files); e.target.value = ""; }} />
                      </label>
                    )}
                  </div>
                  <p className="mt-2 text-[11px] text-slate-400">JPG/PNG, maksimal 10 MB per foto. Klik foto untuk menambah bingkai, label promo, atau harga.</p>
                  {editing !== null && images[editing] && (
                    <PhotoDesigner
                      src={images[editing].url}
                      name={name}
                      price={price}
                      onClose={() => setEditing(null)}
                      onSave={async (file) => {
                        const fd = new FormData();
                        fd.append("files[]", file);
                        const [added] = await postImages(fd);
                        if (!added) throw new Error("Upload foto gagal");
                        const at = editing;
                        setImages((list) => list.map((x, k) => (k === at ? added : x)));
                        setEditing(null);
                      }}
                    />
                  )}
                </div>
                <div className="rounded-xl border border-slate-200 bg-slate-50/50 p-3">
                  <div className="mb-3"><p className="text-sm font-semibold text-slate-700">Video Produk <span className="font-normal text-slate-400">(opsional)</span></p><p className="text-xs text-slate-400">MP4/MOV · maksimal 30 MB</p></div>
                  {video ? (
                    <div className="group relative overflow-hidden rounded-lg border border-slate-200 bg-slate-950">
                      {videoPreview ? <video src={videoPreview} className="aspect-video w-full object-cover" controls preload="metadata" /> : <div className="grid aspect-video place-items-center text-white"><Film size={28} /></div>}
                      <button type="button" onClick={() => { if (videoPreview) URL.revokeObjectURL(videoPreview); setVideoPreview(""); setVideo(null); }} className="absolute right-2 top-2 rounded-md bg-white/90 p-1.5 text-rose-600 shadow" aria-label="Hapus video"><Trash2 size={14} /></button>
                      <div className="bg-white px-2.5 py-2"><p className="truncate text-xs font-medium text-slate-700">{video.name}</p>{isPending(video.video_upload_id) ? <p className="mt-0.5 flex items-center gap-1 text-[11px] text-emerald-600"><CheckCircle2 size={12} />Siap · diunggah ke Shopee tiap toko saat diterbitkan</p> : <p className="mt-0.5 text-[11px] text-rose-600">Video lama · hapus lalu tambahkan ulang</p>}</div>
                    </div>
                  ) : (
                    <label className={`flex min-h-32 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-white px-4 text-center transition hover:border-[#ee4d2d] hover:bg-orange-50 ${uploadingVideo ? "pointer-events-none opacity-70" : ""}`}>
                      {uploadingVideo ? <Loader2 size={25} className="animate-spin text-[#ee4d2d]" /> : <span className="grid h-10 w-10 place-items-center rounded-full bg-orange-50 text-[#ee4d2d]"><Film size={20} /></span>}
                      <span className="text-xs font-semibold text-slate-700">{uploadingVideo ? "Mengunggah dan menyelesaikan video…" : "Tambah Video"}</span>
                      <span className="text-[11px] text-slate-400">Video diunggah per bagian lalu ditranscoding</span>
                      <input type="file" accept="video/mp4,video/quicktime" className="hidden" disabled={uploadingVideo} onChange={(e) => { uploadVideo(e.target.files?.[0] ?? null); e.target.value = ""; }} />
                    </label>
                  )}
                  {videoError && <div className="mt-2 rounded-lg border border-rose-100 bg-rose-50 px-2.5 py-2 text-xs leading-relaxed text-rose-700">{videoError}</div>}
                </div>
              </div>
            </Row>
            <Row label="Nama Produk" req>
              <div className="relative"><input className="input h-10 pr-20" placeholder="Nama Merek + Tipe Produk + Fitur Produk (Bahan, Warna, Ukuran, Variasi)" value={name} onChange={(e) => setName(e.target.value)} />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">{name.length}/{lim?.name_max ?? 255}</span></div>
            </Row>
            <Row label="Kategori" req>
              {cat ? (
                <div className="flex items-center justify-between gap-3 rounded-xl border border-orange-200 bg-orange-50/60 px-4 py-3 text-sm">
                  <span className="flex min-w-0 items-start gap-2 text-slate-700"><FolderTree size={17} className="mt-0.5 shrink-0 text-[#ee4d2d]" /><span className="font-medium">{cat.path}</span></span>
                  <button type="button" onClick={() => setCatOpen(true)} className="shrink-0 rounded-lg px-2.5 py-1.5 font-semibold text-[#ee4d2d] hover:bg-white">Ubah</button>
                </div>
              ) : (
                <button type="button" disabled={!cats} onClick={() => setCatOpen(true)} className="flex min-h-12 w-full items-center justify-between gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/60 px-4 py-3 text-left transition hover:border-[#ee4d2d] hover:bg-orange-50 disabled:cursor-wait disabled:opacity-60">
                  <span className="flex items-center gap-2.5"><span className="grid h-8 w-8 place-items-center rounded-lg bg-white text-[#ee4d2d] shadow-sm"><FolderTree size={17} /></span><span><b className="block text-sm text-slate-700">{cats ? "Pilih kategori produk" : shopeeOff ? "Kategori Shopee belum bisa dimuat" : "Memuat kategori…"}</b><span className="text-xs text-slate-400">Telusuri kategori bertingkat atau cari berdasarkan nama</span></span></span>
                  <ChevronRight size={18} className="shrink-0 text-slate-400" />
                </button>
              )}
              {!cat && recs.length > 0 && (
                <div className="mt-3 rounded-lg bg-slate-50 p-3">
                  <p className="mb-2 text-xs font-semibold text-slate-600">Rekomendasi Kategori</p>
                  <div className="space-y-1.5">{recs.map((c) => <Radio key={c.id} on={false} onClick={() => setCat(c)}><span className="text-left">{c.path}</span></Radio>)}</div>
                </div>
              )}
            </Row>
            <Row label="GTIN" req={gtinRule !== "Optional"} hint="Kode barcode 8–14 digit (UPC, EAN, JAN, ISBN). Membantu produk muncul di pencarian.">
              <input className="input h-10" inputMode="numeric" placeholder="Masukkan GTIN" disabled={noGtin && gtinRule !== "Mandatory"} value={noGtin && gtinRule !== "Mandatory" ? "" : gtin} onChange={(e) => setGtin(e.target.value.replace(/\D/g, "").slice(0, 14))} />
              {gtinRule !== "Mandatory" && <label className="mt-2 flex items-center gap-2 text-sm text-slate-600"><input type="checkbox" checked={noGtin} onChange={(e) => setNoGtin(e.target.checked)} />Produk tanpa GTIN</label>}
            </Row>
            <Row label="Deskripsi Produk" req>
              {(() => {
                const max = lim?.description_max ?? 3000;
                const short = desc.trim().length > 0 && desc.trim().length < 20;
                const bad = short || (tried && !desc.trim());
                return (
                  <div>
                    <textarea className={`input min-h-56 w-full py-3 leading-relaxed ${bad ? "border-rose-500 focus:border-rose-500" : ""}`} maxLength={max} value={desc} onChange={(e) => setDesc(e.target.value)} placeholder="Jelaskan bahan, ukuran, cara pakai, isi paket, dan garansi produk." />
                    <div className="mt-1 flex items-start justify-between gap-3 text-xs">
                      <span className="text-rose-600">{short ? "Deskripsi produk terlalu singkat. Mohon masukkan min. 20 karakter." : bad ? "Deskripsi produk wajib diisi." : ""}</span>
                      <span className="shrink-0 text-slate-400">{desc.length}/{max}</span>
                    </div>
                    <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-orange-50/70 px-4 py-3">
                      <span className="flex items-center gap-2 text-sm font-semibold text-[#ee4d2d]"><span className="text-lg">✦</span>Membantu untuk mendapatkan deskripsi yang lebih baik</span>
                      <button type="button" onClick={aiDescribe} disabled={aiBusy || name.trim().length < 3} className="flex h-9 items-center gap-2 rounded-lg border border-[#ee4d2d] bg-white px-4 text-sm font-semibold text-[#ee4d2d] disabled:opacity-50">{aiBusy && <Loader2 size={14} className="animate-spin" />}{aiBusy ? "Sedang menulis…" : "Deskripsi AI"}</button>
                    </div>
                    {aiErr && <p className="mt-2 text-xs text-rose-600">{aiErr}</p>}
                    {aiDraft && (
                      <div className="fixed inset-0 z-[60] grid place-items-center bg-slate-900/40 p-4" onClick={() => setAiDraft("")}>
                        <div className="w-full max-w-2xl rounded-xl bg-white p-5 shadow-xl" onClick={(e) => e.stopPropagation()}>
                          <p className="text-base font-bold text-navy">Ganti deskripsi dengan hasil Deskripsi AI?</p>
                          <p className="mt-1 text-xs text-slate-500">Deskripsi sekarang akan diganti. Periksa dulu hasilnya.</p>
                          <div className="mt-3 max-h-80 overflow-y-auto whitespace-pre-line rounded-lg bg-slate-50 p-3 text-sm text-slate-700">{aiDraft}</div>
                          <div className="mt-4 flex justify-end gap-2">
                            <button type="button" onClick={() => setAiDraft("")} className="h-10 rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-600">Batal</button>
                            <button type="button" onClick={() => { setDesc(aiDraft); setAiDraft(""); }} className="h-10 rounded-lg bg-[#ee4d2d] px-4 text-sm font-semibold text-white">Ganti Deskripsi</button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })()}
            </Row>
          </Section>

          <Section id="spec" sref={(el) => { refs.current["spec"] = el; }} issues={tried ? sectionProblems("spec") : []} title="Spesifikasi" sub={collectId ? undefined : "Lengkapi spesifikasi produk agar mudah ditemukan pembeli."}>
            {!cat ? <p className="rounded-lg bg-slate-50 p-4 text-sm text-slate-500">Pilih kategori dulu untuk mengisi spesifikasi.</p>
              : !info && (infoErr || shopeeOff) ? <p className="rounded-lg bg-amber-50 p-4 text-sm text-amber-800">Spesifikasi untuk kategori ini diambil dari Shopee dan belum bisa dimuat ({(infoErr || shopeeOff).replace(/\.+$/, "")}). Spesifikasi hasil koleksi tetap tersimpan dan terisi otomatis begitu toko Shopee terhubung.</p>
              : !info ? <p className="flex items-center gap-2 text-sm text-slate-400"><Loader2 size={15} className="animate-spin" />Memuat atribut…</p>
                : <>
                  <div>
                    <p className="mb-4 text-sm text-slate-500">Lengkapi <b className="text-navy">{[...mainAttrs, ...otherAttrs].filter(filled).length + (brandId ? 1 : 0)}/{mainAttrs.length + otherAttrs.length + 1}</b> atribut agar produk mudah dicari pembeli.</p>
                    <p className="mb-3 flex items-center gap-3 text-sm font-semibold text-navy">Atribut Utama
                      <span className="h-1.5 w-24 overflow-hidden rounded-full bg-slate-100"><span className="block h-full rounded-full bg-emerald-500" style={{ width: `${((mainAttrs.filter(filled).length + (brandId ? 1 : 0)) / (mainAttrs.length + 1)) * 100}%` }} /></span>
                      <span className="text-xs font-normal text-slate-400">{mainAttrs.filter(filled).length + (brandId ? 1 : 0)}/{mainAttrs.length + 1}</span></p>
                    <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">
                      <div className="text-sm">
                        <span className="mb-1 block text-xs font-medium text-slate-600">{info.brands.mandatory && <span className="text-rose-500">* </span>}Merek</span>
                        <Select className="input h-10" searchable value={brandId} onChange={(e) => setBrandId(+e.target.value)}>
                          {!info.brands.list.some((b) => b.id === 0) && <option value={0}>{info.brands.mandatory ? "Mohon pilih" : "Tidak Ada Merek"}</option>}
                          {info.brands.list.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                        </Select>
                      </div>
                      {mainAttrs.map(attrField)}
                    </div>
                  </div>
                  {otherAttrs.length > 0 && (
                    <div className="border-t border-slate-100 pt-4">
                      <p className="mb-3 text-sm font-semibold text-navy">Atribut Lainnya <span className="font-normal text-slate-400">({otherAttrs.filter(filled).length}/{otherAttrs.length})</span></p>
                      <div className="grid gap-x-4 gap-y-5 sm:grid-cols-2 lg:grid-cols-3">{(moreAttrs ? otherAttrs : otherAttrs.slice(0, 6)).map(attrField)}</div>
                      {otherAttrs.length > 6 && <button onClick={() => setMoreAttrs(!moreAttrs)} className="mt-3 text-sm font-semibold text-[#ee4d2d]">{moreAttrs ? "Tampilkan lebih sedikit ▴" : `Tampilkan ${otherAttrs.length - 6} atribut lainnya ▾`}</button>}
                    </div>
                  )}
                </>}
          </Section>

          <Section id="sales" sref={(el) => { refs.current["sales"] = el; }} issues={tried ? sectionProblems("sales") : []} title="Informasi Penjualan">
            <Row label="Variasi">
              {!tiers.length ? (
                <button onClick={() => editTiers([{ name: "", options: [""] }])} className="flex h-10 items-center gap-1.5 rounded-lg border border-dashed border-[#ee4d2d]/60 px-4 text-sm font-medium text-[#ee4d2d] hover:bg-orange-50"><Plus size={15} />Aktifkan Variasi</button>
              ) : (
                <div className="space-y-3">
                  {tiers.map((t, ti) => (
                    <div key={ti} className="rounded-lg bg-slate-50 p-3">
                      <div className="mb-2 flex items-center gap-2">
                        <span className="w-20 shrink-0 text-xs font-medium text-slate-600">Variasi {ti + 1}</span>
                        <input className="input h-9" maxLength={14} placeholder="mis. Warna" value={t.name} onChange={(e) => editTiers(tiers.map((x, j) => j === ti ? { ...x, name: e.target.value } : x))} />
                        <button onClick={() => editTiers(tiers.filter((_, j) => j !== ti))} className="p-1.5 text-slate-400 hover:text-rose-600" aria-label="Hapus variasi"><X size={16} /></button>
                      </div>
                      <div className="flex items-start gap-2">
                        <span className="w-20 shrink-0 pt-2 text-xs font-medium text-slate-600">Opsi</span>
                        <div className="grid flex-1 gap-2 sm:grid-cols-2">
                          {[...t.options, ""].slice(0, 50).map((o, oi) => {
                            const optImg = ti === 0 ? t.option_images?.[oi] ?? null : null;
                            const isUp = uploadingOpt === `${ti}-${oi}`;
                            return (
                              <div key={oi} className="flex items-center gap-1.5">
                                {ti === 0 && oi < t.options.length && (
                                  optImg ? (
                                    <div className="relative h-9 w-9 shrink-0 overflow-hidden rounded-lg border border-slate-200 bg-white">
                                      <img referrerPolicy="no-referrer" src={optImg.url} alt="" className="h-full w-full object-cover" />
                                      <button
                                        type="button"
                                        onClick={() => setTiers((cur) => cur.map((x, j) => {
                                          if (j !== ti) return x;
                                          const imgs = [...(x.option_images ?? [])];
                                          imgs[oi] = null;
                                          return { ...x, option_images: imgs };
                                        }))}
                                        className="absolute right-0 top-0 rounded-bl bg-black/60 p-0.5 text-white hover:bg-rose-600"
                                        aria-label="Hapus foto variasi"
                                      ><X size={10} /></button>
                                    </div>
                                  ) : (
                                    <label className="flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-lg border border-dashed border-slate-300 bg-white text-slate-400 hover:border-[#ee4d2d] hover:text-[#ee4d2d]" title="Foto opsi variasi">
                                      {isUp ? <Loader2 size={14} className="animate-spin" /> : <ImagePlus size={14} />}
                                      <input type="file" accept="image/*" className="hidden" onChange={(e) => { void uploadOptionImage(ti, oi, e.target.files?.[0] ?? null); e.target.value = ""; }} />
                                    </label>
                                  )
                                )}
                                <input className="input h-9" maxLength={20} placeholder={oi === t.options.length ? "Tambah opsi" : "mis. Merah"} value={o}
                                  onChange={(e) => { const opts = [...t.options]; opts[oi] = e.target.value; editTiers(tiers.map((x, j) => j === ti ? { ...x, options: opts } : x)); }} />
                                {oi < t.options.length && t.options.length > 1 && <button onClick={() => editTiers(tiers.map((x, j) => j === ti ? { ...x, options: x.options.filter((_, k) => k !== oi), option_images: x.option_images?.filter((_, k) => k !== oi) } : x))} className="p-1 text-slate-400 hover:text-rose-600" aria-label="Hapus opsi"><Trash2 size={14} /></button>}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    </div>
                  ))}
                  {tiers.length < 2 && <button onClick={() => editTiers([...tiers, { name: "", options: [""] }])} className="flex h-9 items-center gap-1.5 rounded-lg border border-dashed border-slate-300 px-3 text-sm text-slate-600 hover:border-[#ee4d2d] hover:text-[#ee4d2d]"><Plus size={14} />Tambah Variasi 2</button>}
                </div>
              )}
            </Row>

            {hasVariants ? (
              <div>
                <p className="mb-2 text-sm font-medium text-slate-700"><span className="text-rose-500">* </span>Daftar Variasi <span className="font-normal text-slate-400">· HPP hanya disimpan di Pesanin, tidak dikirim ke Shopee</span></p>
                <VariantTable tiers={liveTiers} optionImages={tiers[0]?.option_images} models={models} setModels={setModels} bulk={bulk} setBulk={setBulk} />
              </div>
            ) : (
              <>
                <Row label="Harga" req><div className="relative max-w-xs"><span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">Rp</span><input type="number" className="input h-10 pl-9" placeholder="Masukkan" value={price || ""} onChange={(e) => setPrice(+e.target.value)} /></div></Row>
                <Row label="Stok" req><input type="number" className="input h-10 max-w-xs" value={stock} onChange={(e) => setStock(+e.target.value)} /></Row>
                <Row label="HPP (Modal)" hint="Khusus catatan internal Pesanin, tidak dikirim ke Shopee."><div className="relative max-w-xs"><span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">Rp</span><input type="number" className="input h-10 pl-9" placeholder="Opsional" value={costPrice || ""} onChange={(e) => setCostPrice(+e.target.value)} /></div></Row>
              </>
            )}

            <div className="space-y-6">
              <div className="max-w-3xl">
                <p className="mb-2 text-sm font-semibold text-slate-800"><span className="text-rose-500">* </span>Min. Jumlah Pembelian</p>
                <input type="number" min={1} className="input h-11 w-full" value={minPurchase || ""} onChange={(e) => setMinPurchase(Math.max(0, +e.target.value))} onBlur={() => setMinPurchase((v) => Math.max(1, v || 1))} />
                <p className="mt-1.5 text-xs leading-relaxed text-slate-400">Ini adalah jumlah minimum produk yang dapat dibeli dalam satu pesanan. Jika stok produkmu lebih sedikit dari jumlah di atas, maka Pembeli tidak bisa membuat pesanan.</p>
                {maxPurchase > 0 && minPurchase > maxPurchase && <p className="mt-1 text-xs text-rose-600">Min. jumlah pembelian tidak boleh lebih dari maks. jumlah pembelian.</p>}
              </div>
              <div className="max-w-3xl">
                <p className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-slate-800">Maks. Jumlah Pembelian <span title="Batas jumlah barang yang bisa dibeli satu pembeli dalam satu pesanan." className="grid h-4 w-4 cursor-help place-items-center rounded-full border border-slate-400 text-[10px] font-normal text-slate-500">?</span></p>
                <Select className="input h-11 w-full" value={maxPurchase ? "limit" : "none"} onChange={(e) => setMaxPurchase(e.target.value === "limit" ? maxPurchase || Math.max(10, minPurchase) : 0)}>
                  <option value="none">Tanpa Batas</option>
                  <option value="limit">Per Pesanan</option>
                </Select>
                {maxPurchase > 0 && (
                  <div className="relative mt-2"><input type="number" min={1} className="input h-11 w-full pr-16" value={maxPurchase} onChange={(e) => setMaxPurchase(Math.max(1, +e.target.value))} /><span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">produk</span></div>
                )}
              </div>
              <div>
                <p className="mb-2 text-sm font-semibold text-slate-800">Grosir</p>
                {wholesale.length === 0 ? (
                  <button type="button" disabled={!samePrice} onClick={() => setWholesale([{ min: Math.max(2, minPurchase + 1), max: Math.max(2, minPurchase + 1) + 9, price: 0 }])}
                    className="flex h-12 items-center gap-2 rounded-md border border-dashed border-slate-300 px-7 text-[15px] font-medium text-[#ee4d2d] hover:border-[#ee4d2d] disabled:cursor-not-allowed disabled:opacity-50"><Plus size={18} />Tambah Harga Grosir</button>
                ) : (
                  <div className="overflow-x-auto rounded-md border border-slate-200">
                    <table className="w-full min-w-[620px] text-sm">
                      <thead className="bg-slate-50 text-center text-sm font-medium text-slate-700">
                        <tr className="divide-x divide-slate-200"><th className="w-36 px-3 py-3">No.</th><th className="px-3 py-3">Jumlah Min.</th><th className="px-3 py-3">Jumlah Maks.</th><th className="px-3 py-3">Harga Satuan</th><th className="w-24 px-3 py-3">Aksi</th></tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {wholesale.map((w, i) => (
                          <tr key={i} className="divide-x divide-slate-200">
                            <td className="px-3 py-5 text-center text-slate-700">Harga Grosir<br />{i + 1}</td>
                            <td className="px-4 py-5 align-top"><input type="number" min={2} className="input h-10 w-full" placeholder="Min." value={w.min || ""} onChange={(e) => setWholesale(wholesale.map((x, j) => (j === i ? { ...x, min: +e.target.value } : x)))} /></td>
                            <td className="px-4 py-5 align-top"><input type="number" min={2} className="input h-10 w-full" placeholder="Maks." value={w.max || ""} onChange={(e) => setWholesale(wholesale.map((x, j) => (j === i ? { ...x, max: +e.target.value } : x)))} /></td>
                            <td className="px-4 py-5 align-top"><div className="flex h-10 items-center overflow-hidden rounded-lg border border-slate-200 bg-white focus-within:border-[#ee4d2d]"><span className="border-r border-slate-200 px-3 text-slate-400">Rp</span><input type="number" min={100} className="h-full w-full min-w-0 px-3 outline-none" placeholder="Harga Satuan" value={w.price || ""} onChange={(e) => setWholesale(wholesale.map((x, j) => (j === i ? { ...x, price: +e.target.value } : x)))} /></div>
                              {w.price > 0 && basePrice > 0 && w.price >= basePrice && <p className="mt-1 text-[11px] text-rose-600">Harus lebih murah dari harga normal.</p>}</td>
                            <td className="px-3 py-5 text-center"><button type="button" onClick={() => setWholesale(wholesale.filter((_, j) => j !== i))} className="p-1 text-slate-600 hover:text-rose-600" aria-label="Hapus harga grosir"><Trash2 size={18} /></button></td>
                          </tr>
                        ))}
                        {wholesale.length < 5 && (
                          <tr className="divide-x divide-slate-200">
                            <td className="px-3 py-5 text-center text-slate-700">Harga Grosir<br />{wholesale.length + 1}</td>
                            <td colSpan={3} className="px-4 py-5">
                              <button type="button" disabled={!samePrice} onClick={() => { const last = wholesale[wholesale.length - 1]; setWholesale([...wholesale, { min: last ? last.max + 1 : 2, max: last ? last.max + 10 : 10, price: 0 }]); }}
                                className="flex h-10 items-center gap-2 rounded-md border border-dashed border-slate-300 px-6 text-sm font-medium text-[#ee4d2d] hover:border-[#ee4d2d] disabled:cursor-not-allowed"><Plus size={16} />Tambah Harga Grosir</button>
                            </td>
                            <td />
                          </tr>
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
                <p className="mt-1.5 text-xs text-slate-400">{!samePrice ? "Harga grosir hanya bisa dipakai jika harga semua variasi sama." : "Harga grosir akan disembunyikan ketika produk dalam promosi Kombo Hemat & Paket Diskon."}</p>
              </div>
            </div>
          </Section>

          <Section id="ship" sref={(el) => { refs.current["ship"] = el; }} issues={tried ? sectionProblems("ship") : []} title="Pengiriman">
            <Row label="Berat" req><div className="relative max-w-xs"><input type="number" className="input h-10 pr-10" placeholder="Masukkan berat" value={weight || ""} onChange={(e) => setWeight(+e.target.value)} /><span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-slate-400">gr</span></div></Row>
            <Row label="Ukuran Paket" req={lim?.dimension_mandatory || dimsNeeded} hint="Ukuran setelah dikemas, untuk menghitung ongkir volumetrik.">
              <div className="grid max-w-md grid-cols-3 gap-2">
                {([["width", "L (Lebar)"], ["length", "P (Panjang)"], ["height", "T (Tinggi)"]] as const).map(([k, l]) => (
                  <div key={k} className="relative"><input type="number" className="input h-10 pr-9" placeholder={l} value={dims[k]} onChange={(e) => setDims({ ...dims, [k]: e.target.value })} /><span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-slate-400">cm</span></div>
                ))}
              </div>
            </Row>
            <Row label="Produk Berbahaya" req>
              <div className="flex flex-wrap gap-x-6 gap-y-2 pt-2">
                <Radio on={!dangerous} onClick={() => setDangerous(false)}>Tidak</Radio>
                <Radio on={dangerous} onClick={() => setDangerous(true)}>Mengandung baterai/magnet/cairan/bahan mudah terbakar</Radio>
              </div>
            </Row>
            <Row label="Ongkos Kirim" req>
              {!pickedShops.length ? <p className="pt-2 text-sm text-slate-400">Pilih toko tujuan untuk melihat jasa kirim.</p>
                : !channelNames.length ? <p className="pt-2 text-sm text-rose-600">Belum ada jasa kirim aktif di toko terpilih. Aktifkan di Seller Centre → Pengaturan Pengiriman.</p>
                  : (
                    <div className="divide-y divide-slate-100 rounded-lg border border-slate-200">
                      {channelNames.map((n) => {
                        const on = !offChannels.includes(n);
                        const owners = pickedShops.filter((s) => s.channels.some((c) => c.name === n));
                        return (
                          <div key={n} className="flex items-center justify-between gap-3 px-4 py-3">
                            <div className="min-w-0"><p className="text-sm font-medium text-slate-700">{clean(n)}</p>
                              {pickedShops.length > 1 && <p className="truncate text-xs text-slate-400">{owners.length === pickedShops.length ? "Semua toko terpilih" : owners.map((s) => s.name).join(", ")}</p>}</div>
                            <Toggle checked={on} onChange={(v) => setOffChannels(v ? offChannels.filter((x) => x !== n) : [...offChannels, n])} />
                          </div>
                        );
                      })}
                    </div>
                  )}
              <p className="mt-1.5 text-xs text-slate-400">Produk tidak dapat disimpan jika tidak ada jasa kirim yang aktif.{shopsWithoutCourier.length > 0 && pickedShops.length > 1 && <span className="text-rose-600"> Tanpa jasa kirim: {shopsWithoutCourier.map((s) => s.name).join(", ")}.</span>}</p>
            </Row>
            <Row label="Pre-Order">
              <div className="flex gap-6 pt-2">
                <Radio on={!preOrder} onClick={() => setPreOrder(false)}>Tidak</Radio>
                <Radio on={preOrder} onClick={() => setPreOrder(true)}>Ya</Radio>
              </div>
              <p className="mt-1 text-xs text-slate-400">{preOrder ? "" : `Kirimkan produk dalam ${lim?.dts_normal ?? 2} hari (tidak termasuk hari Sabtu, Minggu, libur nasional dan non-operasional jasa kirim).`}</p>
              {preOrder && (
                <div className="mt-2 flex items-center gap-2 text-sm text-slate-600">Saya butuh waktu
                  <input type="number" className="input h-9 w-20" min={lim?.dts_min} max={lim?.dts_max} value={dts} onChange={(e) => setDts(+e.target.value)} />
                  hari untuk mengirim <span className="text-xs text-slate-400">({lim?.dts_min ?? 5}–{lim?.dts_max ?? 15} hari)</span></div>
              )}
            </Row>
          </Section>

          <Section id="other" sref={(el) => { refs.current["other"] = el; }} issues={tried ? sectionProblems("other") : []} title="Lainnya">
            <Row label="Kondisi">
              <Select className="input h-10 max-w-xs" value={condition} onChange={(e) => setCondition(e.target.value as "NEW" | "USED")}>
                <option value="NEW">Baru</option><option value="USED">Bekas</option>
              </Select>
            </Row>
            <Row label="Jadwal Ditampilkan" hint="Produk disimpan dulu (diarsipkan) lalu tampil otomatis pada waktu ini. Minimal 1 jam, maksimal 90 hari dari sekarang.">
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Toggle checked={schedule} onChange={setSchedule} />
                {schedule && <DateTimePicker className="w-full max-w-md" value={publishAt} onChange={setPublishAt} />}
              </div>
            </Row>
            <Row label="SKU Induk"><input className="input h-10 max-w-md" placeholder="Masukkan SKU induk" value={sku} onChange={(e) => setSku(e.target.value)} /></Row>
            <Row label="Promosi">
              <div className="flex items-start gap-3 rounded-lg bg-slate-50 p-3 text-sm text-slate-600">
                <Megaphone size={18} className="mt-0.5 shrink-0 text-[#ee4d2d]" />
                <p>Iklankan produk setelah tayang supaya cepat laku. Atur di <Link href="/marketplace/ads" className="font-semibold text-[#ee4d2d]">Marketplace → Iklan</Link>.</p>
              </div>
            </Row>
          </Section>
        </div>

        {/* Preview + Toko tujuan */}
        <aside className="space-y-5">
          <div className="space-y-5 xl:sticky xl:top-20 xl:max-h-[calc(100vh-10rem)] xl:overflow-y-auto xl:pb-2 [scrollbar-width:thin]">
            {(
              <Panel className="p-4">
                <p className="mb-1 flex items-center gap-1.5 text-sm font-bold text-navy"><Target size={15} className="text-[#ee4d2d]" />Kelengkapan</p>
                <p className="mb-3 text-xs text-slate-500">{mission.filter(([, ok]) => ok).length} dari {mission.length} selesai</p>
                <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-slate-100"><div className="h-full rounded-full bg-emerald-500 transition-all" style={{ width: `${(mission.filter(([, ok]) => ok).length / Math.max(1, mission.length)) * 100}%` }} /></div>
                <ul className="space-y-2 text-xs">
                  {mission.map(([t, ok]) => <li key={t} className={`flex items-start gap-2 ${ok ? "text-slate-400" : "text-slate-700"}`}>{ok ? <CheckCircle2 size={14} className="mt-px shrink-0 text-emerald-500" /> : <Circle size={14} className="mt-px shrink-0 text-slate-300" />}{t}</li>)}
                </ul>
              </Panel>
            )}
            <Panel className="p-4">
              <p className="text-sm font-bold text-navy">Preview</p>
              <p className="mb-3 text-xs text-slate-500">Rincian Produk</p>
              <PhonePreview images={images} name={name} desc={desc} priceLabel={basePrice ? priceLabel : ""} tiers={liveTiers} optionImages={tiers[0]?.option_images}
                shopName={shops?.find((x) => picked.includes(x.id))?.name ?? shops?.[0]?.name ?? "Nama Toko"}
                specs={[info?.brands.list.find((b) => b.id === brandId)?.name ? "Merek" : "", ...(info?.attributes ?? []).filter((x) => answers[x.id]?.value_ids?.length || answers[x.id]?.text).map((x) => x.name)].filter(Boolean)}
                wholesaleFrom={wholesale.length > 0 && samePrice ? Math.min(...wholesale.map((w) => w.price || basePrice)) : 0} />
            </Panel>

            <Panel className="p-4">
              <div className="flex items-center justify-between"><p className="text-sm font-bold text-navy">{isEdit ? "Toko" : "Toko tujuan"}</p>
                {!isEdit && shops && shops.filter((s) => !s.error).length > 1 && <button onClick={() => setPicked(picked.length === shops.filter((s) => !s.error).length ? [] : shops.filter((s) => !s.error).map((s) => s.id))} className="text-xs font-semibold text-[#ee4d2d]">{picked.length === shops.filter((s) => !s.error).length ? "Batal semua" : "Pilih semua"}</button>}
              </div>
              <div className="mt-2 max-h-72 space-y-1 overflow-y-auto">
                {!shops ? <p className="flex items-center gap-2 py-4 text-sm text-slate-400"><Loader2 size={14} className="animate-spin" />Memuat toko…</p>
                  : !shops.length ? <p className="py-4 text-sm text-slate-500">Belum ada toko. <Link href="/marketplace/shops" className="font-semibold text-[#ee4d2d]">Hubungkan toko</Link></p>
                    : shops.filter((s) => !isEdit || s.id === editShop).map((s) => {
                      const r = results[s.id];
                      return (
                        <label key={s.id} className={`flex items-start gap-2.5 rounded-lg px-2 py-2 text-sm ${s.error ? "opacity-60" : "cursor-pointer hover:bg-slate-50"}`}>
                          <input type="checkbox" className="mt-1" disabled={!!s.error || running || isEdit} checked={picked.includes(s.id)} onChange={(e) => setPicked(e.target.checked ? [...picked, s.id] : picked.filter((x) => x !== s.id))} />
                          <ShopeeMark size={18} />
                          <span className="min-w-0 flex-1">
                            <b className="block truncate text-navy">{s.name}</b>
                            {s.error && <span className="block truncate text-xs text-slate-400">{s.error}</span>}
                            {r?.state === "fail" && <span className="block text-xs text-rose-600">{r.message}</span>}
                            {r?.state === "ok" && (() => {
                              const [label, tone] = r.shopee_status ? SHOPEE_STATUS[r.shopee_status] ?? [r.shopee_status, "text-slate-600"] : [r.status === "UNLIST" ? (schedule ? "Dijadwalkan" : "Diarsipkan") : "Terkirim ke Shopee", "text-emerald-600"];
                              return (
                                <span className="block text-xs">
                                  <span className={`block ${tone}`}>{label} · item {r.item_id}</span>
                                  <span className="mt-0.5 flex gap-3">
                                    {r.seller_centre_url && <a href={r.seller_centre_url} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()} className="font-semibold text-[#ee4d2d]">Buka di Seller Centre</a>}
                                    <button type="button" onClick={(e) => { e.preventDefault(); check(s.id); }} className="font-semibold text-slate-500 hover:text-navy">{r.checking ? "Mengecek…" : "Cek status"}</button>
                                  </span>
                                </span>
                              );
                            })()}
                          </span>
                          {r?.state === "run" && <Loader2 size={16} className="mt-0.5 shrink-0 animate-spin text-[#ee4d2d]" />}
                          {r?.state === "ok" && <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-emerald-500" />}
                          {r?.state === "fail" && <XCircle size={16} className="mt-0.5 shrink-0 text-rose-500" />}
                        </label>
                      );
                    })}
              </div>
              {Object.keys(results).length > 0 && !running && (
                <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3 text-sm text-slate-600">
                  <span><b className="text-emerald-600">{done} berhasil</b>{failed.length > 0 && <>, <b className="text-rose-600">{failed.length} gagal</b></>}</span>
                  {done > 0 && <Link href="/marketplace/products" className="font-semibold text-[#ee4d2d]">Lihat produk</Link>}
                </div>
              )}
            </Panel>
          </div>
        </aside>
      </div>

      {catOpen && cats && (
        <CategoryPicker categories={cats} current={cat} recommendations={recs} onClose={() => setCatOpen(false)} onConfirm={(next) => { setCat(next); setCatOpen(false); }} />
      )}

      {success && (
        <Dialog title={isEdit ? "Perubahan tersimpan di Shopee" : "Produk berhasil disimpan"} icon={CheckCircle2} onClose={() => { setSuccess(null); setCountdown(null); }}>
          <div className="space-y-4">
            <div className="flex items-center gap-3 rounded-xl bg-emerald-50 p-3">
              <CheckCircle2 size={28} className="shrink-0 text-emerald-500" />
              <p className="text-sm text-emerald-800"><b>{name.trim()}</b> sudah dikirim ke {success.length} toko Shopee.</p>
            </div>
            <ul className="divide-y divide-slate-100 rounded-xl border border-slate-100 text-sm">
              {success.map(({ shop, r }) => {
                const [label, tone] = r.shopee_status ? SHOPEE_STATUS[r.shopee_status] ?? [r.shopee_status, "text-slate-600"] : [r.status === "UNLIST" ? (schedule ? "Dijadwalkan" : "Diarsipkan") : "Terkirim ke Shopee", "text-emerald-600"];
                return (
                  <li key={shop} className="flex items-center justify-between gap-3 px-3 py-2.5">
                    <span className="min-w-0"><b className="block truncate text-navy">{shop}</b><span className={`text-xs ${tone}`}>{label} · item {r.item_id}</span></span>
                    {r.seller_centre_url && <a href={r.seller_centre_url} target="_blank" rel="noreferrer" onClick={() => setCountdown(null)} className="shrink-0 text-xs font-semibold text-[#ee4d2d]">Buka di Seller Centre</a>}
                  </li>
                );
              })}
            </ul>
            {success.some(({ r }) => r.shopee_status && r.shopee_status !== "NORMAL") && <p className="text-xs text-slate-500">Produk yang belum &quot;Tayang&quot; ada di Seller Centre → Produk Saya, tab Sedang Diperiksa / Diarsipkan / Pelanggaran.</p>}
            {countdown !== null && <p className="text-xs text-slate-400">{queue.length ? `Lanjut ke produk koleksi berikutnya (${queue.length} tersisa)` : collectId ? "Kembali ke Kotak Koleksi" : "Kembali ke daftar produk"} dalam {countdown} detik…</p>}
            <div className="flex flex-wrap justify-end gap-2">
              <button onClick={() => window.location.assign("/marketplace/publish")} className="h-10 rounded-lg border border-slate-200 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50">Tambah Produk Lain</button>
              <button onClick={() => window.location.assign(nextUrl)} className="h-10 rounded-lg bg-[#ee4d2d] px-5 text-sm font-semibold text-white hover:bg-[#d73f22]">{queue.length ? `Produk Berikutnya (${queue.length})` : collectId ? "Kembali ke Kotak Koleksi" : "Kembali ke Daftar Produk"}</button>
            </div>
          </div>
        </Dialog>
      )}

      {/* Action bar */}
      <div className="sticky bottom-0 z-30 rounded-t-xl border border-slate-200 bg-white/95 shadow-[0_-8px_24px_-16px_rgba(15,23,42,0.3)] backdrop-blur">
        <div className="flex flex-wrap items-center justify-end gap-2 px-4 py-3">
          {mediaStep && <span className="mr-auto flex items-center gap-2 text-xs text-slate-600"><Loader2 size={13} className="animate-spin text-[#ee4d2d]" />{mediaStep}</span>}
          {tried && problems.length > 0 && <button onClick={() => go(problems[0][0])} className="mr-auto truncate text-left text-xs text-rose-600">{problems[0][1]}{problems.length > 1 && ` (+${problems.length - 1} lagi)`}</button>}
          {failed.length > 0 && !running && <button onClick={() => publish(schedule ? "UNLIST" : "NORMAL", failed)} className="flex h-10 items-center gap-1.5 rounded-lg border border-slate-200 px-3 text-sm font-semibold text-navy"><RotateCcw size={15} />Ulangi yang gagal</button>}
          <Link href={collectId ? "/marketplace/collect" : "/marketplace/products"} className="hidden h-10 items-center rounded-lg border border-slate-200 px-4 sm:flex text-sm font-medium text-slate-700 hover:bg-slate-50">Kembali</Link>
          {collectId > 0 && <button onClick={saveCollect} disabled={savingCollect || running || uploading || uploadingVideo} className="flex h-10 items-center gap-2 rounded-lg border border-[#ee4d2d] px-4 text-sm font-semibold text-[#ee4d2d] disabled:opacity-50">{savingCollect && <Loader2 size={15} className="animate-spin" />}Simpan ke Koleksi</button>}
          <button onClick={() => publish(isEdit && archived ? "NORMAL" : "UNLIST")} disabled={running || uploading || uploadingVideo || allDone} className="h-10 rounded-lg border border-slate-200 px-4 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-50">{isEdit && archived ? "Simpan & Tampilkan" : "Simpan & Arsipkan"}</button>
          <button onClick={() => publish(isEdit && archived ? "UNLIST" : "NORMAL")} disabled={running || uploading || uploadingVideo || allDone} className="flex h-10 items-center gap-2 rounded-lg bg-[#ee4d2d] px-5 text-sm font-semibold text-white hover:bg-[#d73f22] disabled:opacity-50">
            {running && <Loader2 size={15} className="animate-spin" />}{running ? "Menyimpan…" : allDone ? "Tersimpan" : isEdit ? "Simpan Perubahan" : schedule ? "Simpan & Jadwalkan" : "Simpan & Tampilkan"}{picked.length > 1 && !running && !allDone ? ` (${picked.filter((id) => results[id]?.state !== "ok").length} toko)` : ""}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Pilihan banyak seperti Seller Centre: kotak berisi chip pilihan, klik → dropdown dengan pencarian & centang. */
function MultiSelect({ options, value, onChange, custom, onCustom }: {
  options: { id: number; name: string }[]; value: number[]; onChange: (ids: number[]) => void; custom?: string; onCustom?: (t: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const off = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", off);
    return () => document.removeEventListener("mousedown", off);
  }, [open]);
  const picked = options.filter((o) => value.includes(o.id));
  const shown = options.filter((o) => o.name.toLowerCase().includes(q.trim().toLowerCase())).slice(0, 200);
  const toggle = (id: number) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  const extra = custom ? custom.split(",").map((x) => x.trim()).filter(Boolean) : [];
  return (
    <div ref={box} className="relative">
      <button type="button" onClick={() => setOpen(!open)} className={`flex min-h-10 w-full items-center gap-2 rounded-lg border bg-white px-2.5 py-1.5 text-left ${open ? "border-[#ee4d2d]" : "border-slate-200"}`}>
        <span className="flex min-w-0 flex-1 flex-wrap gap-1">
          {!picked.length && !extra.length && <span className="px-0.5 text-sm text-slate-400">Silakan pilih</span>}
          {picked.map((o) => (
            <span key={o.id} className="inline-flex max-w-full items-center gap-1 rounded border border-slate-200 bg-slate-50 px-1.5 py-0.5 text-xs text-slate-700">
              <span className="truncate">{o.name}</span>
              <span role="button" tabIndex={-1} onClick={(e) => { e.stopPropagation(); toggle(o.id); }} className="text-slate-400 hover:text-rose-600"><X size={12} /></span>
            </span>
          ))}
          {extra.map((t) => <span key={t} className="rounded border border-dashed border-slate-300 px-1.5 py-0.5 text-xs text-slate-600">{t}</span>)}
        </span>
        <ChevronRight size={16} className={`shrink-0 text-slate-400 transition ${open ? "-rotate-90" : "rotate-90"}`} />
      </button>
      {open && (
        <div className="absolute left-0 right-0 z-40 mt-1 overflow-hidden rounded-lg border border-slate-200 bg-white shadow-lg">
          <div className="border-b border-slate-100 p-2">
            <div className="relative"><Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
              <input autoFocus className="input h-9 w-full pl-8" placeholder="Cari" value={q} onChange={(e) => setQ(e.target.value)} /></div>
          </div>
          <div className="max-h-64 overflow-y-auto py-1">
            {shown.map((o) => (
              <label key={o.id} className="flex cursor-pointer items-center gap-2 px-3 py-1.5 text-sm text-slate-700 hover:bg-slate-50">
                <input type="checkbox" checked={value.includes(o.id)} onChange={() => toggle(o.id)} className="accent-[#ee4d2d]" />{o.name}
              </label>
            ))}
            {!shown.length && <p className="px-3 py-3 text-xs text-slate-400">Tidak ada pilihan “{q}”.</p>}
          </div>
          {onCustom && q.trim() && !options.some((o) => o.name.toLowerCase() === q.trim().toLowerCase()) && (
            <button type="button" onClick={() => { onCustom([...extra, q.trim()].join(", ")); setQ(""); }} className="flex w-full items-center gap-1.5 border-t border-slate-100 px-3 py-2 text-left text-sm font-semibold text-[#ee4d2d] hover:bg-orange-50"><Plus size={14} />Tambah “{q.trim()}”</button>
          )}
          <div className="flex items-center justify-between border-t border-slate-100 px-3 py-2 text-xs text-slate-500">
            <span>{value.length + extra.length} dipilih</span>
            <span className="flex gap-3">{(value.length > 0 || extra.length > 0) && <button type="button" onClick={() => { onChange([]); onCustom?.(""); }} className="hover:text-rose-600">Hapus semua</button>}<button type="button" onClick={() => setOpen(false)} className="font-semibold text-[#ee4d2d]">Selesai</button></span>
          </div>
        </div>
      )}
    </div>
  );
}

/** Preview "Rincian Produk" seperti di Seller Centre: tampilan halaman produk di aplikasi. */
function PhonePreview({ images, name, desc, priceLabel, tiers, optionImages, shopName, specs, wholesaleFrom }: {
  images: Img[]; name: string; desc: string; priceLabel: string; tiers: { name: string; options: string[] }[]; optionImages?: (Img | null)[];
  shopName: string; specs: string[]; wholesaleFrom: number;
}) {
  const [at, setAt] = useState(0);
  const cur = images[Math.min(at, Math.max(0, images.length - 1))];
  const variants = tiers.length ? tiers.reduce((n, t) => n * t.options.length, 1) : 0;
  const thumbs = (tiers[0]?.options ?? []).map((_, i) => optionImages?.[i]?.url).filter(Boolean).slice(0, 5) as string[];
  return (
    <div>
      <div className="mx-auto max-w-[280px] overflow-hidden rounded-lg border border-slate-200 bg-white shadow-sm">
        <div className="max-h-[440px] overflow-y-auto">
          <div className="relative aspect-square bg-slate-100">
            {cur ? <img referrerPolicy="no-referrer" src={cur.url} alt="" className="h-full w-full object-cover" /> : <div className="grid h-full place-items-center text-slate-300"><ImagePlus size={36} /></div>}
            {images.length > 1 && <>
              <button type="button" onClick={() => setAt((a) => (a - 1 + images.length) % images.length)} className="absolute inset-y-0 left-0 w-1/3" aria-label="Foto sebelumnya" />
              <button type="button" onClick={() => setAt((a) => (a + 1) % images.length)} className="absolute inset-y-0 right-0 w-1/3" aria-label="Foto berikutnya" />
            </>}
            <span className="absolute bottom-2 right-2 rounded-full bg-black/40 px-2 text-[11px] text-white">{images.length ? Math.min(at, images.length - 1) + 1 : 0}/{images.length}</span>
          </div>
          <div className="space-y-2 p-3">
            <p className="text-xs text-slate-500">{variants} Variasi Tersedia</p>
            {variants > 0 && <div className="flex gap-1">{thumbs.length ? thumbs.map((u) => <img referrerPolicy="no-referrer" key={u} src={u} alt="" className="h-8 w-8 rounded border border-slate-200 object-cover" />) : tiers[0].options.slice(0, 4).map((o) => <span key={o} className="rounded border border-slate-200 px-1.5 py-0.5 text-[10px] text-slate-600">{o}</span>)}</div>}
            <p className="text-lg font-semibold text-[#ee4d2d]">{priceLabel || "--.---"}</p>
            {wholesaleFrom > 0 && <p className="text-[11px] text-[#ee4d2d]">Grosir mulai {rupiah(wholesaleFrom)}</p>}
            <p className="line-clamp-2 text-sm text-slate-800">{name || "Nama produk"}</p>
          </div>
          <div className="h-2 bg-slate-100" />
          <div className="flex items-center justify-between gap-2 px-3 py-3">
            <span className="flex min-w-0 items-center gap-2"><span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-orange-100 text-xs font-bold text-[#ee4d2d]">{shopName.slice(0, 1).toUpperCase()}</span><b className="truncate text-sm text-slate-800">{shopName}</b></span>
            <span className="shrink-0 rounded border border-[#ee4d2d]/50 px-2 py-0.5 text-xs text-[#ee4d2d]">Kunjungi</span>
          </div>
          <div className="h-2 bg-slate-100" />
          <div className="flex items-center justify-between gap-2 border-b border-slate-100 px-3 py-3 text-sm">
            <b className="text-slate-800">Spesifikasi</b><span className="flex min-w-0 items-center gap-1 text-xs text-slate-500"><span className="truncate">{specs.length ? specs.join(", ") : "Merek, …"}</span><ChevronRight size={14} className="shrink-0" /></span>
          </div>
          <div className="space-y-2 px-3 py-3">
            <b className="text-sm text-slate-800">Deskripsi</b>
            {desc.trim() ? <p className="line-clamp-6 whitespace-pre-line text-xs text-slate-600">{desc}</p> : <><div className="h-3 rounded bg-slate-100" /><div className="h-3 rounded bg-slate-100" /></>}
          </div>
        </div>
        <div className="grid grid-cols-[1fr_1fr_2fr] text-white">
          <span className="grid h-11 place-items-center bg-[#26aa99]"><MessageCircle size={18} /></span>
          <span className="grid h-11 place-items-center border-l border-white/30 bg-[#26aa99]"><ShoppingCart size={18} /></span>
          <span className="grid h-11 place-items-center bg-[#ee4d2d] text-sm">Beli Sekarang</span>
        </div>
      </div>
      <p className="mt-2 text-center text-[11px] text-slate-400">Hanya untuk referensi saja, tampilan di aplikasi mungkin akan sedikit berbeda.</p>
    </div>
  );
}

/** Daftar Variasi seperti Seller Centre: atur sekaligus, baris dikelompokkan per opsi variasi pertama (dengan fotonya). */
function VariantTable({ tiers, optionImages, models, setModels, bulk, setBulk }: {
  tiers: { name: string; options: string[] }[]; optionImages?: (Img | null)[]; models: Model[]; setModels: (m: Model[]) => void;
  bulk: { price: string; stock: string; cost_price: string; sku: string }; setBulk: (b: { price: string; stock: string; cost_price: string; sku: string }) => void;
}) {
  const set = (i: number, patch: Partial<Model>) => setModels(models.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const apply = () => {
    setModels(models.map((m) => ({ ...m, ...(bulk.price ? { price: +bulk.price } : {}), ...(bulk.stock ? { stock: +bulk.stock } : {}), ...(bulk.cost_price ? { cost_price: +bulk.cost_price } : {}), ...(bulk.sku ? { sku: bulk.sku } : {}) })));
    setBulk({ price: "", stock: "", cost_price: "", sku: "" });
  };
  const optLabel = (m: Model) => m.index.map((oi, k) => tiers[k]?.options[oi]).filter(Boolean);
  const span = (i: number) => { if (tiers.length < 2) return 1; if (i > 0 && models[i - 1].index[0] === models[i].index[0]) return 0; let n = 1; while (models[i + n] && models[i + n].index[0] === models[i].index[0]) n++; return n; };
  const prices = models.map((m) => m.price).filter((p) => p > 0);
  const total = models.reduce((t, m) => t + (m.stock || 0), 0);
  const money = (v: number | undefined, on: (n: number) => void, ph = "0") => (
    <div className="relative"><span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400">Rp</span>
      <input type="number" min={0} className="input h-9 w-full pl-8 text-right tabular-nums" placeholder={ph} value={v || ""} onChange={(e) => on(+e.target.value)} /></div>
  );
  const margin = (m: Model) => (m.price > 0 && m.cost_price ? Math.round(((m.price - m.cost_price) / m.price) * 100) : null);
  const thumb = (oi: number) => optionImages?.[oi]?.url;

  return (
    <div className="overflow-hidden rounded-xl border border-slate-200">
      {/* Atur sekaligus */}
      <div className="grid gap-2 border-b border-slate-200 bg-slate-50 p-3 sm:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)_minmax(0,1.2fr)_minmax(0,1fr)_auto]">
        <p className="text-xs font-semibold text-slate-600 sm:col-span-5">Atur sekaligus untuk {models.length} variasi</p>
        {money(+bulk.price || undefined, (n) => setBulk({ ...bulk, price: n ? String(n) : "" }), "Harga")}
        <input type="number" min={0} className="input h-9 text-right tabular-nums" placeholder="Stok" value={bulk.stock} onChange={(e) => setBulk({ ...bulk, stock: e.target.value })} />
        {money(+bulk.cost_price || undefined, (n) => setBulk({ ...bulk, cost_price: n ? String(n) : "" }), "HPP")}
        <input className="input h-9" placeholder="SKU" value={bulk.sku} onChange={(e) => setBulk({ ...bulk, sku: e.target.value })} />
        <button type="button" onClick={apply} disabled={!bulk.price && !bulk.stock && !bulk.cost_price && !bulk.sku} className="h-9 rounded-lg bg-[#ee4d2d] px-4 text-sm font-semibold text-white disabled:opacity-40">Terapkan</button>
      </div>

      {/* Desktop */}
      <div className="hidden max-h-[560px] overflow-auto sm:block">
        <table className="w-full min-w-[780px] table-fixed text-sm">
          <thead className="sticky top-0 z-10 bg-white text-left text-xs font-semibold text-slate-500 shadow-[0_1px_0_#e2e8f0]">
            <tr>
              {tiers.map((t, k) => <th key={k} className={`px-3 py-2.5 ${k === 0 ? "w-[170px]" : ""}`}>{t.name || `Variasi ${k + 1}`}</th>)}
              <th className="w-[150px] whitespace-nowrap px-2 py-2.5"><span className="text-rose-500">*</span> Harga</th>
              <th className="w-[96px] whitespace-nowrap px-2 py-2.5"><span className="text-rose-500">*</span> Stok</th>
              <th className="w-[150px] px-2 py-2.5">HPP</th>
              <th className="w-[130px] px-2 py-2.5">SKU</th>
            </tr>
          </thead>
          <tbody>
            {models.map((m, i) => {
              const rs = span(i);
              const first = tiers.length < 2 || rs > 0;
              return (
                <tr key={m.index.join("-")} className={`${first ? "border-t border-slate-200" : "border-t border-slate-100"} hover:bg-orange-50/30`}>
                  {tiers.length > 1 && rs > 0 && (
                    <td rowSpan={rs} className="border-r border-slate-100 bg-slate-50/60 px-3 py-2 align-top">
                      <div className="flex items-center gap-2">
                        {thumb(m.index[0]) && <img referrerPolicy="no-referrer" src={thumb(m.index[0])} alt="" className="h-9 w-9 shrink-0 rounded-md object-cover" />}
                        <span className="line-clamp-2 font-medium text-navy">{tiers[0].options[m.index[0]]}</span>
                      </div>
                    </td>
                  )}
                  {(tiers.length > 1 ? m.index.slice(1) : m.index).map((oi, k) => (
                    <td key={k} className="px-3 py-2 text-slate-700">
                      <div className="flex items-center gap-2">
                        {tiers.length < 2 && thumb(oi) && <img referrerPolicy="no-referrer" src={thumb(oi)} alt="" className="h-9 w-9 shrink-0 rounded-md object-cover" />}
                        <span className="line-clamp-2">{tiers[tiers.length > 1 ? k + 1 : k]?.options[oi]}</span>
                      </div>
                    </td>
                  ))}
                  <td className="px-2 py-1.5">{money(m.price, (n) => set(i, { price: n }))}</td>
                  <td className="px-2 py-1.5"><input type="number" min={0} className="input h-9 w-full text-right tabular-nums" value={m.stock} onChange={(e) => set(i, { stock: +e.target.value })} /></td>
                  <td className="px-2 py-1.5">
                    {money(m.cost_price, (n) => set(i, { cost_price: n || undefined }), "Opsional")}
                    {margin(m) !== null && <p className={`mt-0.5 text-right text-[10px] ${margin(m)! < 10 ? "text-rose-600" : "text-emerald-600"}`}>Margin {margin(m)}%</p>}
                  </td>
                  <td className="px-2 py-1.5"><input className="input h-9 w-full" placeholder="SKU" value={m.sku} onChange={(e) => set(i, { sku: e.target.value })} /></td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* HP */}
      <div className="divide-y divide-slate-100 sm:hidden">
        {models.map((m, i) => (
          <div key={m.index.join("-")} className="space-y-2 p-3">
            <div className="flex items-center gap-2">
              {thumb(m.index[0]) && <img referrerPolicy="no-referrer" src={thumb(m.index[0])} alt="" className="h-8 w-8 rounded object-cover" />}
              <b className="text-sm text-navy">{optLabel(m).join(" · ")}</b>
            </div>
            <div className="grid grid-cols-2 gap-2 [&>*]:min-w-0">
              <label className="text-[11px] text-slate-500">Harga{money(m.price, (n) => set(i, { price: n }))}</label>
              <label className="text-[11px] text-slate-500">Stok<input type="number" min={0} className="input h-9 w-full text-right" value={m.stock} onChange={(e) => set(i, { stock: +e.target.value })} /></label>
              <label className="text-[11px] text-slate-500">HPP{money(m.cost_price, (n) => set(i, { cost_price: n || undefined }), "Opsional")}</label>
              <label className="text-[11px] text-slate-500">SKU<input className="input h-9 w-full" value={m.sku} onChange={(e) => set(i, { sku: e.target.value })} /></label>
            </div>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap justify-between gap-2 border-t border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500">
        <span>{models.length} variasi · total stok <b className="text-navy">{total.toLocaleString("id-ID")}</b></span>
        {prices.length > 0 && <span>Harga {rupiah(Math.min(...prices))}{Math.max(...prices) !== Math.min(...prices) ? ` – ${rupiah(Math.max(...prices))}` : ""}</span>}
      </div>
    </div>
  );
}

function Section({ id, title, sub, issues, sref, children }: { id: string; title: string; sub?: string; issues: string[]; sref: (el: HTMLElement | null) => void; children: React.ReactNode }) {
  return (
    <section id={id} ref={sref} className="scroll-mt-36">
      <Panel className="p-0">
        <div className="rounded-t-[inherit] border-b border-slate-100 bg-slate-50/70 px-5 py-4 sm:px-6"><h2 className="text-lg font-bold text-navy">{title}</h2>{sub && <p className="mt-0.5 text-sm text-slate-500">{sub}</p>}</div>
        <div className="space-y-5 p-5 sm:p-6">
          {issues.length > 0 && <ul className="space-y-0.5 rounded-xl border border-rose-100 bg-rose-50 px-3 py-2 text-xs text-rose-700">{issues.map((p) => <li key={p}>• {p}</li>)}</ul>}
          {children}
        </div>
      </Panel>
    </section>
  );
}

function Row({ label, req, hint, children }: { label: string; req?: boolean; hint?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="grid gap-1.5 lg:grid-cols-[150px_1fr] lg:gap-4">
      <div className="text-sm font-medium text-slate-700 lg:pt-2 lg:text-right">{req && <span className="text-rose-500">* </span>}{label}</div>
      <div className="min-w-0">{children}{hint && <p className="mt-1 text-xs text-slate-400">{hint}</p>}</div>
    </div>
  );
}

function Radio({ on, onClick, children }: { on: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button type="button" onClick={onClick} className="flex items-center gap-2 text-left text-sm text-slate-700">
      <span className={`grid h-4 w-4 shrink-0 place-items-center rounded-full border ${on ? "border-[#ee4d2d]" : "border-slate-300"}`}>{on && <span className="h-2 w-2 rounded-full bg-[#ee4d2d]" />}</span>{children}
    </button>
  );
}

const categoryParts = (path: string) => path.split(/\s*(?:›|>)\s*/).map((x) => x.trim()).filter(Boolean);

function CategoryPicker({ categories, current, recommendations, onClose, onConfirm }: { categories: Cat[]; current: Cat | null; recommendations: Cat[]; onClose: () => void; onConfirm: (cat: Cat) => void }) {
  const [query, setQuery] = useState("");
  const [trail, setTrail] = useState<string[]>(() => current ? categoryParts(current.path).slice(0, -1) : []);
  const [selected, setSelected] = useState<Cat | null>(current);
  const search = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? categories.filter((c) => `${c.name} ${c.path}`.toLowerCase().includes(q)).slice(0, 80) : [];
  }, [categories, query]);
  const maxDepth = Math.max(1, ...categories.map((c) => categoryParts(c.path).length));
  const visibleDepth = Math.min(maxDepth, Math.max(3, trail.length + 1));
  const optionsAt = (depth: number) => {
    const names = new Map<string, { name: string; leaf: Cat | null }>();
    for (const c of categories) {
      const parts = categoryParts(c.path);
      if (trail.slice(0, depth).some((p, i) => parts[i] !== p) || !parts[depth]) continue;
      const name = parts[depth];
      const existing = names.get(name);
      names.set(name, { name, leaf: parts.length === depth + 1 ? c : existing?.leaf ?? null });
    }
    return [...names.values()].sort((a, b) => a.name.localeCompare(b.name, "id"));
  };
  const choose = (depth: number, option: { name: string; leaf: Cat | null }) => {
    const next = [...trail.slice(0, depth), option.name];
    setTrail(option.leaf ? next.slice(0, -1) : next);
    setSelected(option.leaf);
  };
  const chooseSearch = (c: Cat) => { setSelected(c); setTrail(categoryParts(c.path).slice(0, -1)); };

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-950/45 p-0 backdrop-blur-[2px] sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label="Pilih kategori produk">
      <div className="flex max-h-[94vh] w-full max-w-5xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:max-h-[86vh] sm:rounded-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6">
          <div><h2 className="text-lg font-bold text-navy">Pilih Kategori</h2><p className="mt-0.5 text-sm text-slate-500">Pilih sampai kategori paling spesifik agar atribut produk sesuai.</p></div>
          <button type="button" onClick={onClose} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Tutup"><X size={20} /></button>
        </div>
        <div className="space-y-4 overflow-hidden bg-slate-50/70 p-4 sm:p-5">
          <div className="relative"><Search size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" /><input autoFocus className="input h-11 bg-white pl-10" placeholder="Cari kategori, mis. helm, serum, atau buku…" value={query} onChange={(e) => setQuery(e.target.value)} /></div>
          {!query && recommendations.length > 0 && <div className="flex items-center gap-2 overflow-x-auto pb-0.5"><span className="shrink-0 text-xs font-semibold text-slate-500">Rekomendasi:</span>{recommendations.slice(0, 5).map((c) => <button type="button" key={c.id} onClick={() => chooseSearch(c)} className="shrink-0 rounded-full border border-orange-200 bg-white px-3 py-1.5 text-xs font-medium text-[#d94727] hover:bg-orange-50">{c.name}</button>)}</div>}
          <div className="overflow-hidden rounded-xl border border-slate-200 bg-white">
            {query ? (
              <div className="max-h-[48vh] overflow-y-auto p-2">
                {search.length ? search.map((c) => <button type="button" key={c.id} onClick={() => chooseSearch(c)} className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left hover:bg-slate-50 ${selected?.id === c.id ? "bg-orange-50 text-[#ee4d2d]" : "text-slate-700"}`}><span><b className="block text-sm">{c.name}</b><span className="block text-xs text-slate-400">{c.path}</span></span>{selected?.id === c.id && <CheckCircle2 size={17} className="shrink-0" />}</button>) : <p className="p-8 text-center text-sm text-slate-400">Kategori tidak ditemukan. Coba kata yang lebih umum.</p>}
              </div>
            ) : (
              <div className="flex min-h-[330px] max-h-[48vh] overflow-x-auto">
                {Array.from({ length: visibleDepth }, (_, depth) => {
                  const opts = optionsAt(depth);
                  if (!opts.length && depth > trail.length) return null;
                  return <div key={depth} className="w-[245px] shrink-0 overflow-y-auto border-r border-slate-100 p-2 last:border-r-0 sm:w-auto sm:min-w-[220px] sm:flex-1">{opts.map((o) => {
                    const active = trail[depth] === o.name || (selected && categoryParts(selected.path)[depth] === o.name);
                    return <button type="button" key={o.name} onClick={() => choose(depth, o)} className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left text-sm transition ${active ? "bg-orange-50 font-semibold text-[#ee4d2d]" : "text-slate-700 hover:bg-slate-50"}`}><span className="truncate">{o.name}</span>{o.leaf ? active && <CheckCircle2 size={15} className="shrink-0" /> : <ChevronRight size={15} className="shrink-0 text-slate-400" />}</button>;
                  })}</div>;
                })}
              </div>
            )}
          </div>
        </div>
        <div className="flex flex-col gap-3 border-t border-slate-100 bg-white px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="min-w-0 text-sm"><span className="text-slate-400">Dipilih: </span>{selected ? <b className="text-slate-700">{selected.path}</b> : <span className="text-amber-600">Pilih sampai kategori terakhir</span>}</div>
          <div className="flex shrink-0 justify-end gap-2"><button type="button" onClick={onClose} className="h-10 rounded-lg border border-slate-200 px-4 text-sm font-semibold text-slate-600 hover:bg-slate-50">Batal</button><button type="button" disabled={!selected} onClick={() => selected && onConfirm(selected)} className="h-10 rounded-lg bg-[#ee4d2d] px-5 text-sm font-semibold text-white hover:bg-[#d94325] disabled:cursor-not-allowed disabled:opacity-40">Pilih Kategori</button></div>
        </div>
      </div>
    </div>
  );
}
