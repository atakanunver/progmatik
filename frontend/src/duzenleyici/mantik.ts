// Düzenleyicinin saf kuralları: React'ten bağımsız, `node --test` ile sınanır.

export type Kart = {
  id: number;
  atama: number;
  sinif_id: number;
  ders_id: number;
  ogretmen_id: number;
  gun: number | null;
  bas: number | null;
  uz: number;
};
export type Durum = "hayir" | "kacin";
export type Kapali = Record<string, Durum>;
export type Fırca = Durum | "evet";
export type Sonuc =
  | { durum: "tamam" | "kacin" }
  | { durum: "takas"; hedef: Kart }
  | { durum: "red"; neden: string };

export const ks = (o: number, g: number, s: number) => `${o}-${g}-${s}`;

export function kapsar(k: Kart, g: number, s: number): boolean {
  return k.gun === g && k.bas !== null && s >= k.bas && s < k.bas + k.uz;
}

export function sinifHucre(kartlar: Kart[], sinif: number, g: number, s: number, haric?: Kart): Kart | undefined {
  return kartlar.find((k) => k !== haric && k.sinif_id === sinif && kapsar(k, g, s));
}

export function ogretmenHucre(kartlar: Kart[], oid: number, g: number, s: number, haric: Kart[] = []): Kart[] {
  return kartlar.filter((k) => !haric.includes(k) && k.ogretmen_id === oid && kapsar(k, g, s));
}

/** Öğretmenin iki dersi arasında kalan boş saatler: [gun, saat][] */
export function bosSaatler(kartlar: Kart[], oid: number, G: number, S: number): [number, number][] {
  const sonuc: [number, number][] = [];
  for (let g = 1; g <= G; g++) {
    const dolu: number[] = [];
    for (let s = 1; s <= S; s++) if (ogretmenHucre(kartlar, oid, g, s).length) dolu.push(s);
    if (dolu.length) for (let s = dolu[0]; s <= dolu[dolu.length - 1]; s++) if (!dolu.includes(s)) sonuc.push([g, s]);
  }
  return sonuc;
}

export type Ozet = { bos: number; yerlesmemis: number; fark: number; kacinan: number };

export function ozet(kartlar: Kart[], ilk: Map<number, string>, kapali: Kapali, ogretmenler: number[], G: number, S: number): Ozet {
  let fark = 0;
  let kacinan = 0;
  for (const k of kartlar) {
    if (ilk.get(k.id) !== `${k.gun}-${k.bas}`) fark += k.uz;
    if (k.gun !== null && k.bas !== null)
      for (let s = k.bas; s < k.bas + k.uz; s++) if (kapali[ks(k.ogretmen_id, k.gun, s)] === "kacin") kacinan++;
  }
  return {
    bos: ogretmenler.reduce((t, o) => t + bosSaatler(kartlar, o, G, S).length, 0),
    yerlesmemis: kartlar.filter((k) => k.gun === null).reduce((t, k) => t + k.uz, 0),
    fark,
    kacinan,
  };
}

/** Kart k, (g, b)'den başlayacak biçimde bırakılırsa ne olur? */
export function birakmaSonucu(
  kartlar: Kart[], k: Kart, g: number, b: number, kapali: Kapali, S: number,
  ogretmenAd: (id: number) => string, sinifAd: (id: number) => string,
): Sonuc {
  if (b < 1 || b + k.uz - 1 > S) return { durum: "red", neden: "Gün dışına taşıyor" };
  for (let s = b; s < b + k.uz; s++)
    if (kapali[ks(k.ogretmen_id, g, s)] === "hayir") return { durum: "red", neden: `${ogretmenAd(k.ogretmen_id)} bu saatte kapalı` };

  const dolu: Kart[] = [];
  for (let s = b; s < b + k.uz; s++) {
    const x = sinifHucre(kartlar, k.sinif_id, g, s, k);
    if (x && !dolu.includes(x)) dolu.push(x);
  }
  const ogretmenCakisma = (haric: Kart[]) => {
    for (let s = b; s < b + k.uz; s++) {
      const c = ogretmenHucre(kartlar, k.ogretmen_id, g, s, [k, ...haric]);
      if (c.length) return c[0];
    }
    return null;
  };
  let kacin = false;
  for (let s = b; s < b + k.uz; s++) if (kapali[ks(k.ogretmen_id, g, s)] === "kacin") kacin = true;

  if (!dolu.length) {
    const c = ogretmenCakisma([]);
    if (c) return { durum: "red", neden: `${ogretmenAd(k.ogretmen_id)} ${sinifAd(c.sinif_id)}'da` };
    return { durum: kacin ? "kacin" : "tamam" };
  }
  const x = dolu[0];
  if (dolu.length === 1 && x.uz === k.uz && x.bas === b && k.gun !== null && k.bas !== null) {
    const c = ogretmenCakisma([x]);
    if (c) return { durum: "red", neden: `${ogretmenAd(k.ogretmen_id)} ${sinifAd(c.sinif_id)}'da` };
    for (let s = k.bas; s < k.bas + k.uz; s++) {
      const c2 = ogretmenHucre(kartlar, x.ogretmen_id, k.gun, s, [k, x]);
      if (c2.length) return { durum: "red", neden: `Takas olmaz: ${ogretmenAd(x.ogretmen_id)} ${sinifAd(c2[0].sinif_id)}'da` };
      if (kapali[ks(x.ogretmen_id, k.gun, s)] === "hayir")
        return { durum: "red", neden: `Takas olmaz: ${ogretmenAd(x.ogretmen_id)} o saatte kapalı` };
    }
    return { durum: "takas", hedef: x };
  }
  return { durum: "red", neden: "Hücre dolu" };
}

/** Bırakmayı uygular; yeni kart listesi döner (eski liste değişmez). */
export function uygula(kartlar: Kart[], k: Kart, g: number, b: number, sonuc: Sonuc): Kart[] {
  if (sonuc.durum === "red") return kartlar;
  return kartlar.map((x) => {
    if (x === k) return { ...x, gun: g, bas: b };
    if (sonuc.durum === "takas" && x === sonuc.hedef) return { ...x, gun: k.gun, bas: k.bas };
    return x;
  });
}

export function tepsiyeAl(kartlar: Kart[], k: Kart): Kart[] {
  return kartlar.map((x) => (x === k ? { ...x, gun: null, bas: null } : x));
}

/** Öğretmenin bir saatini boyar. Dersi olan saat kapatılamaz: null döner. */
export function hucreAyarla(kapali: Kapali, kartlar: Kart[], o: number, g: number, s: number, d: Fırca): Kapali | null {
  if (d !== "evet" && ogretmenHucre(kartlar, o, g, s).length) return null;
  const yeni = { ...kapali };
  if (d === "evet") delete yeni[ks(o, g, s)];
  else yeni[ks(o, g, s)] = d;
  return yeni;
}

/** Bir öğretmenin kapalı hücreleri, sunucuya gönderilecek biçimde: {"gun-saat": durum} */
export function ogretmenKapalilari(kapali: Kapali, o: number): Record<string, Durum> {
  const sonuc: Record<string, Durum> = {};
  for (const [anahtar, d] of Object.entries(kapali)) {
    const [oid, g, s] = anahtar.split("-");
    if (+oid === o) sonuc[`${g}-${s}`] = d;
  }
  return sonuc;
}
