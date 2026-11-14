// Sunucu ile konuşma ve ortak veri tipleri. Tüm sayfalar istek()'i kullanır.

export type Ders = { id: number; ad: string; kisa_ad: string; derslik_id: number | null };
export type Derslik = { id: number; ad: string; kisa_ad: string; kapasite: number };
export type Sinif = { id: number; ad: string; seviye: number | null };
export type Ogretmen = {
  id: number;
  ad: string;
  kisa_ad: string;
  max_gunluk_bos: number | null;
  max_haftalik_bos: number | null;
};
export type Atama = {
  id: number;
  sinif_id: number;
  ders_id: number;
  ogretmen_id: number | null;
  dagilim: string;
  derslik_id: number | null;
};
export type Ayar = { gun_sayisi: number; saat_sayisi: number; gunluk_saat: number[]; zil: [string, string][] };
export type Kapali = Record<string, "hayir" | "kacin">; // anahtar: "ogretmen-gun-saat"
export type Veri = {
  ayar: Ayar;
  dersler: Ders[];
  derslikler: Derslik[];
  siniflar: Sinif[];
  ogretmenler: Ogretmen[];
  atamalar: Atama[];
  kapali: Kapali;
  kontrol: { hatalar: string[]; uyarilar: string[] };
};
export type Tablo = "ders" | "derslik" | "sinif" | "ogretmen" | "atama";

export const GUN_ADLARI = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];
export const GUN_KISA = ["Pzt", "Sal", "Çar", "Per", "Cum", "Cmt", "Paz"];

export async function istek<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, { credentials: "same-origin", ...init });
  // Oturum düşünce API 401 döner; sayfa isteği girişe yönlendirilir (HTML gelir).
  if (r.status === 401 || (r.redirected && r.url.includes("/giris"))) {
    window.location.href = "/giris";
    throw new Error("Oturum açmanız gerekiyor.");
  }
  const tur = r.headers.get("content-type") || "";
  if (!tur.includes("application/json")) throw new Error(`Sunucudan beklenmeyen yanıt (${r.status}).`);
  const govde = await r.json();
  if (!r.ok) {
    const detay = typeof govde.detail === "string" ? govde.detail : typeof govde.hata === "string" ? govde.hata : null;
    throw new Error(detay || `Sunucu hatası (${r.status})`);
  }
  return govde as T;
}

const json = (metot: string, govde: unknown): RequestInit => ({
  method: metot,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(govde),
});

export const kayitEkle = (tablo: Tablo, alan: Record<string, unknown>) =>
  istek<{ id: number }>(`/api/kayit/${tablo}`, json("POST", alan));
export const kayitGuncelle = (tablo: Tablo, id: number, alan: Record<string, unknown>) =>
  istek<{ ok: true }>(`/api/kayit/${tablo}/${id}`, json("PUT", alan));
export const kayitSil = (tablo: Tablo, id: number) => istek<{ ok: true }>(`/api/kayit/${tablo}/${id}`, { method: "DELETE" });
export const ayarYaz = (gunluk_saat: number[], zil: [string, string][]) =>
  istek<{ ok: true }>("/api/ayar", json("PUT", { gunluk_saat, zil }));
export const zamanYaz = (ogretmen: number, hucreler: Record<string, "hayir" | "kacin">) =>
  istek<{ kaydedildi: number }>(`/api/ogretmen/${ogretmen}/zaman`, json("PUT", { hucreler }));
export const postJson = <T,>(url: string, govde: unknown = {}) => istek<T>(url, json("POST", govde));

/** "2+2+1" -> 5; geçersizse null */
export function dagilimToplam(dagilim: string): number | null {
  const parca = dagilim.replace(/\s/g, "").split("+").map(Number);
  return parca.length && parca.every((p) => Number.isInteger(p) && p >= 1 && p <= 3) ? parca.reduce((a, b) => a + b, 0) : null;
}
