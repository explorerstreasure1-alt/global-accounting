import { NextResponse } from "next/server";
import { sifirlaTumu } from "@/lib/data";
import { korumalıOturum } from "@/lib/auth";

export const dynamic = "force-dynamic";

// POST: TÜM veriyi sıfırla (kayıtlar + açılış bakiyesi + kira + sohbet)
export async function POST(request: Request) {
  const kullanici = await korumalıOturum(request);
  if (!kullanici) return NextResponse.json({ error: "giris-gerekli" }, { status: 401 });
  try {
    const data = await sifirlaTumu(kullanici.id);
    return NextResponse.json(data);
  } catch (e) {
    return NextResponse.json({ error: (e as Error).message }, { status: 500 });
  }
}
