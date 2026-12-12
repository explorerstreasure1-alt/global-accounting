import { NextResponse } from "next/server";

type Hizmet = {
  id: string;
  ad: string;
  fiyat: number;
  olusturmaZamani: string;
};

const getDataDir = (): string => {
  const appDir = process.env.APPDATA || process.env.VERILER_DIZIN;
  if (appDir) return appDir;
  return process.cwd();
};

const dataFile = () => `${getDataDir()}/hizmetler.json`;

const readHizmetler = async (): Promise<Hizmet[]> => {
  try {
    const { promises: fs } = await import("node:fs");
    const raw = await fs.readFile(dataFile(), "utf-8");
    return JSON.parse(raw) as Hizmet[];
  } catch {
    return [];
  }
};

const writeHizmetler = async (list: Hizmet[]): Promise<void> => {
  const { promises: fs } = await import("node:fs");
  const dir = getDataDir();
  await fs.mkdir(dir, { recursive: true });
  await fs.writeFile(dataFile(), JSON.stringify(list, null, 2), "utf-8");
};

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!id) return NextResponse.json({ error: "ID eksik" }, { status: 400 });
  const list = await readHizmetler();
  const yeni = list.filter((h) => h.id !== id);
  await writeHizmetler(yeni);
  return NextResponse.json({ ok: true });
}