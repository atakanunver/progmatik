// Adım ekranlarının ortak verisi: /api/veri bir kez yüklenir, her kayıttan sonra yenile() çağrılır.
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { istek, type Veri } from "./api";

type Baglam = { veri: Veri | null; hata: string | null; yenile: () => Promise<void> };
const VeriBaglami = createContext<Baglam>({ veri: null, hata: null, yenile: async () => {} });

export function VeriSaglayici({ children }: { children: React.ReactNode }) {
  const [veri, setVeri] = useState<Veri | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const yenile = useCallback(async () => {
    try {
      setVeri(await istek<Veri>("/api/veri"));
      setHata(null);
    } catch (e) {
      setHata((e as Error).message);
    }
  }, []);
  useEffect(() => {
    void yenile();
  }, [yenile]);
  return <VeriBaglami.Provider value={{ veri, hata, yenile }}>{children}</VeriBaglami.Provider>;
}

export const useVeri = () => useContext(VeriBaglami);

/** Atamaların toplam saatleri: sınıf ve öğretmen başına. */
export function toplamlar(v: Veri) {
  const sinif: Record<number, number> = {};
  const ogretmen: Record<number, number> = {};
  for (const a of v.atamalar) {
    const t = a.dagilim.split("+").reduce((s, p) => s + Number(p), 0);
    sinif[a.sinif_id] = (sinif[a.sinif_id] || 0) + t;
    if (a.ogretmen_id !== null) ogretmen[a.ogretmen_id] = (ogretmen[a.ogretmen_id] || 0) + t;
  }
  return { sinif, ogretmen, izgara: v.ayar.gunluk_saat.reduce((a, b) => a + b, 0) };
}
