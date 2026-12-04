"use client";
import { Loader2 } from "lucide-react";
import { useParams, useRouter } from "next/navigation";
import { useEffect } from "react";

/** Edit Produk Koleksi memakai form Tambah Produk Shopee yang sama (semua kolom wajibnya ikut). */
export default function CollectEditPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  useEffect(() => { router.replace(`/marketplace/publish?collect=${id}&edit=1`); }, [id, router]);
  return <div className="flex justify-center py-20 text-slate-400"><Loader2 className="animate-spin" /></div>;
}
