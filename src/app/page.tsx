import { redirect } from "next/navigation";
import { LedgerApp } from "@/components/LedgerApp";
import { getInitData } from "@/lib/data";
import { mevcutKullanici } from "@/lib/auth";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const kullanici = await mevcutKullanici();
  if (!kullanici) {
    redirect("/giris");
  }
  const initial = await getInitData(kullanici.id);
  return <LedgerApp initial={initial} kullanici={kullanici} />;
}
