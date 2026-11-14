// Çalıştır: npm test (mantik.ts önce .test-out/ altına derlenir; bu sürümde Node TypeScript çalıştırmıyor)
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  birakmaSonucu, bosSaatler, hucreAyarla, ks, ogretmenKapalilari, ozet, tepsiyeAl, uygula,
} from "../../.test-out/mantik.js";

// Sınıf 1 ve 2, 4 saatlik tek gün. Öğretmen 10: s1'de 1-2, s2'de 3-4; öğretmen 20: s1'de 3-4; 30: s2'de 1-2.
const kart = (id, sinif, ogr, gun, bas, uz = 2, derslik = null) =>
  ({ id, atama: id, sinif_id: sinif, ders_id: id, ogretmen_id: ogr, derslik_id: derslik, gun, bas, uz });
const temel = () => [kart(1, 1, 10, 1, 1), kart(2, 1, 20, 1, 3), kart(3, 2, 30, 1, 1), kart(4, 2, 10, 1, 3)];
const ortam = (alan = {}) => ({
  kapali: {}, gunluk: [4], kapasite: {}, ogretmenAd: (id) => `o${id}`, sinifAd: (id) => `S${id}`,
  derslikAd: (id) => `lab${id}`, ...alan,
});

test("boş hücreye taşınabilir, öğretmen çakışması reddedilir", () => {
  const k = temel();
  const bos = tepsiyeAl(k, k[1]);                     // s1'in 3-4'ü boşaldı
  assert.deepEqual(birakmaSonucu(bos, bos[1], 1, 3, ortam()), { durum: "tamam" });
  const o10 = { ...bos[1], ogretmen_id: 10 };         // 10 numaralı öğretmen 3-4'te s2'de
  const liste = bos.map((x) => (x === bos[1] ? o10 : x));
  assert.deepEqual(birakmaSonucu(liste, o10, 1, 3, ortam()), { durum: "red", neden: "o10 S2'da" });
});

test("aynı uzunluktaki dersle takas, öğretmenler müsaitse", () => {
  const k = temel();
  assert.equal(birakmaSonucu(k, k[0], 1, 3, ortam()).durum, "red"); // 10 numaralı öğretmen 3-4'te s2'de
  const k2 = [kart(1, 1, 10, 1, 1), kart(2, 1, 20, 1, 3)];
  const r2 = birakmaSonucu(k2, k2[0], 1, 3, ortam());
  assert.equal(r2.durum, "takas");
  assert.deepEqual(uygula(k2, k2[0], 1, 3, r2).map((x) => [x.id, x.bas]), [[1, 3], [2, 1]]);
});

test("kapalı saat reddedilir, kaçın uyarı verir", () => {
  const k = tepsiyeAl(temel(), temel()[1]);
  assert.deepEqual(birakmaSonucu(k, k[1], 1, 3, ortam({ kapali: { [ks(20, 1, 4)]: "hayir" } })),
    { durum: "red", neden: "o20 bu saatte kapalı" });
  assert.deepEqual(birakmaSonucu(k, k[1], 1, 3, ortam({ kapali: { [ks(20, 1, 3)]: "kacin" } })), { durum: "kacin" });
});

test("gün dışına ve günün ders sayısının ötesine taşma reddedilir", () => {
  const k = temel();
  assert.equal(birakmaSonucu(k, k[0], 1, 4, ortam()).durum, "red");
  const bos = tepsiyeAl(k, k[1]);
  assert.deepEqual(birakmaSonucu(bos, bos[1], 2, 3, ortam({ gunluk: [4, 3] })), { durum: "red", neden: "Günün ders sayısını aşıyor" });
  assert.deepEqual(birakmaSonucu(bos, bos[1], 2, 2, ortam({ gunluk: [4, 3] })), { durum: "tamam" });
});

test("derslik kapasitesi dolu saate taşınmaz, kapasite 2 ise taşınır", () => {
  // s1'in lab dersi 1. saatte, s2'nin lab dersi tepsiden 1. saate bırakılmak isteniyor (s2'nin 1-2'si boş)
  const k = [kart(1, 1, 10, 1, 1, 1, 7), kart(2, 2, 20, null, null, 1, 7)];
  assert.deepEqual(birakmaSonucu(k, k[1], 1, 1, ortam({ kapasite: { 7: 1 } })), { durum: "red", neden: "lab7 dolu: S1" });
  assert.deepEqual(birakmaSonucu(k, k[1], 1, 1, ortam({ kapasite: { 7: 2 } })), { durum: "tamam" });
  assert.deepEqual(birakmaSonucu(k, k[1], 1, 2, ortam({ kapasite: { 7: 1 } })), { durum: "tamam" });
});

test("öğretmeni olmayan kart öğretmen çakışmasına girmez", () => {
  const k = [kart(1, 1, null, 1, 1, 1), kart(2, 2, null, null, null, 1)];
  assert.deepEqual(birakmaSonucu(k, k[1], 1, 1, ortam()), { durum: "tamam" });
});

test("boş saat, özet ve hücre boyama", () => {
  const k = [kart(1, 1, 10, 1, 1, 1), kart(2, 2, 10, 1, 4, 1)];
  assert.deepEqual(bosSaatler(k, 10, 1, 4), [[1, 2], [1, 3]]);
  const ilk = new Map(k.map((x) => [x.id, `${x.gun}-${x.bas}`]));
  assert.deepEqual(ozet(tepsiyeAl(k, k[1]), ilk, {}, [10], 1, 4), { bos: 0, yerlesmemis: 1, fark: 1, kacinan: 0 });
  assert.equal(hucreAyarla({}, k, 10, 1, 1, "hayir"), null);          // dersi var
  const kp = hucreAyarla({}, k, 10, 1, 2, "hayir");
  assert.deepEqual(ogretmenKapalilari(kp, 10), { "1-2": "hayir" });
  assert.deepEqual(hucreAyarla(kp, k, 10, 1, 2, "evet"), {});
});
