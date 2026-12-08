"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";

/**
 * Şifre sıfırlama artık /giris sayfasındaki sıralı doğrulama akışıyla
 * (anne adı 3 harf → nesne → telefon son 4 → 6 haneli PIN) yürütülür.
 * Bu sayfa eski /sifre-yenile erişimlerini /giris'e yönlendirir.
 */
export default function SifreYenilePage() {
  const router = useRouter();
  useEffect(() => {
    router.replace("/giris?mode=forgot");
  }, [router]);
  return null;
}
