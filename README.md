# Defterdar — Global Accounting Ledger

Türkçe arayüzlü, yapay zekâ destekli muhasebe defteri. Next.js 16 + React 19 + TypeScript,
veriler varsayılan olarak kendi diskinde (`%APPDATA%\Defterdar\data`) tutulur.

## Özellikler

- **Gelir / gider defteri** — kategori, ödeme tipi, kasa etkisi
- **Yapay zekâ anlatımı** — Groq API veya yerel Ollama (`gemma3:4b`, key harcamaz)
- **Doğal dilden kayıt** — "1.200 lira kira ödedim" yazınca kayıt oluşturur
- **Z raporu** — PDF ve görsel olarak dışa aktarma
- **Excel / PDF dışa aktarma**
- **Çok dilli arayüz** — TR / EN
- **Veri modu** — dosya tabanlı (varsayılan) veya Postgres

## Kurulum

```bash
npm install
cp .env.example .env.local     # GROQ_API_KEY'i doldurun (isteğe bağlı)
npm run dev                    # http://localhost:3001
```

Üretim:

```bash
npm run build
npm run start
```

## Yapılandırma (`.env.local`)

| Değişken | Açıklama |
|---|---|
| `GROQ_API_KEY` | Bulut anlatım için. Boş bırakılırsa Ollama kullanılır. |
| `OLLAMA_URL` / `OLLAMA_MODEL` / `OLLAMA_ANLATIM` | Yerel anlatım ayarları |
| `DATABASE_URL` | Verilirse Postgres, boş bırakılırsa dosya modu |
| `VERILER_DIZIN` | Veri klasörü (boş = `%APPDATA%\Defterdar\data`) |

> `.env.local` ve `data/*.json` `.gitignore`'dadır — anahtarlar ve kayıtlar repoya girmez.

## Windows masaüstü başlatıcı

| Dosya | İşlev |
|---|---|
| `Defterdar.vbs` | Masaüstü kısayolunun hedefi (görünmez başlatıcı) |
| `scripts/defterdar-baslat.cjs` | Hızlı başlatıcı — sunucuyu gizli açar, uygulama penceresini getirir |
| `masaustu-kur.ps1` | Masaüstü kısayolu + ikon kurar |
| `GUNCELLE.bat` | Yedek alır → paket kurar → derler → sunucuyu yeniler |
| `YEDEKLE.bat` | Veri yedeği |
| `Defterdar-Kapat.bat` | Sunucuyu durdurur |
| `Defterdar-Duvar-Temizle.bat` | Firewall kurallarını temizler (yönetici gerekir) |

Masaüstü kısayolu:

```bash
npm run masaustu
```

Başlatıcı, çalışma zamanında `/api/ping` ucunu kullanır — bu uç hiçbir şey okumaz ve
birkaç milisaniyede yanıt verir. (`/api/health` Ollama ve dosya deposunu taradığı için
1–3 saniye sürebilir; arayüzün durum göstergesi için kullanılır.)

## Komutlar

```bash
npm run dev        # geliştirme sunucusu
npm run build      # derleme
npm run typecheck  # tsc --noEmit
npm run lint       # eslint
npm run masaustu   # masaüstü kısayolu kur
npm run icon       # ikon üret
```

## Lisans

Özel kullanım.