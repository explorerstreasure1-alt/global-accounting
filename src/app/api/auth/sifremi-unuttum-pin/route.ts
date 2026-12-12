import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { eposta?: string; pin?: string };
    const { eposta, pin } = body;
    const e = String(eposta || "").trim().toLowerCase();
    const p = String(pin || "").trim();
    if (!e || !p || p.length !== 6 || !/^\d{6}$/.test(p)) {
      return NextResponse.json({ error: "Geçerli 6 haneli PIN gerekli" }, { status: 400 });
    }

    const { promises: fs } = await import("node:fs");
    const { getDataDir } = await import("@/lib/file-store");
    try {
      const raw = await fs.readFile(`${getDataDir()}/kullanicilar.json`, "utf-8");
      const list: any[] = JSON.parse(raw);
      const u = list.find((x) => x.eposta === e);
      if (!u) {
        return NextResponse.json({ error: "Kullanıcı bulunamadı." }, { status: 404 });
      }
      if (String(u.recoveryPin || "") !== p) {
        return NextResponse.json({ error: "PIN hatalı." }, { status: 401 });
      }
    } catch {
      return NextResponse.json({ error: "Kullanıcı verisi okunamadı." }, { status: 500 });
    }

    return NextResponse.json({ ok: true, eposta: e });
  } catch {
    return NextResponse.json({ error: "İşlem başarısız oldu." }, { status: 500 });
  }
}
