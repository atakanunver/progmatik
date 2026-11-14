// Adım 4: gün sayısı, her günün ders sayısı ve (isteğe bağlı) ders saatleri.
import { useState } from "react";
import { ayarYaz, GUN_ADLARI, GUN_KISA } from "../api";
import { Alan, Bildirim, Buton, Girdi, Panel, PanelBaslik, Rozet, SayfaBaslik, useIslem } from "../ui";
import { toplamlar, useVeri } from "../veri";

type Zil = [string, string][];
type Taslak = { gunluk: number[]; zil: Zil };

const EN_AZ = 1;
const EN_COK_SAAT = 14;
const EN_COK_GUN = 7;
const sinirla = (n: number) => Math.min(EN_COK_SAAT, Math.max(EN_AZ, n));

/** Zil listesini n saate tamamlar/keser; eksikler boş çift olur. */
const zilNormal = (zil: Zil, n: number): Zil => Array.from({ length: n }, (_, i) => [zil[i]?.[0] ?? "", zil[i]?.[1] ?? ""]);

function AdimDugmesi({ etiket, onClick, disabled, children }: { etiket: string; onClick: () => void; disabled: boolean; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-label={etiket}
      onClick={onClick}
      disabled={disabled}
      className="flex h-11 w-11 items-center justify-center rounded-md border border-slate-700 bg-slate-900 text-lg text-slate-200 transition-colors hover:border-slate-500 focus-visible:outline-2 focus-visible:outline-indigo-400 disabled:cursor-not-allowed disabled:opacity-40"
    >
      {children}
    </button>
  );
}

export default function Gunluk() {
  const { veri, yenile } = useVeri();
  const islem = useIslem();
  const [taslak, setTaslak] = useState<Taslak | null>(null); // null = kaydedilmiş hâl, düzenleme yok
  const [toplu, setToplu] = useState("8");

  if (!veri) return <p className="text-sm text-slate-400">Yükleniyor…</p>;

  const kayitliGunluk = veri.ayar.gunluk_saat;
  const gunluk = taslak?.gunluk ?? kayitliGunluk;
  const zil = taslak?.zil ?? veri.ayar.zil;
  const enUzun = Math.max(EN_AZ, ...gunluk);
  const toplam = gunluk.reduce((a, b) => a + b, 0);
  const sonSatir = zilNormal(zil, enUzun);

  const karsilastirmaN = Math.max(enUzun, ...kayitliGunluk);
  const degisti =
    taslak !== null &&
    JSON.stringify([gunluk, zilNormal(zil, karsilastirmaN)]) !== JSON.stringify([kayitliGunluk, zilNormal(veri.ayar.zil, karsilastirmaN)]);

  const duzenle = (gunlukYeni: number[]) => setTaslak({ gunluk: gunlukYeni, zil });
  const gunDegistir = (i: number, n: number) => duzenle(gunluk.map((g, j) => (j === i ? sinirla(n) : g)));
  const zilDegistir = (i: number, yon: 0 | 1, deger: string) =>
    setTaslak({ gunluk, zil: sonSatir.map((c, j) => (j === i ? (yon === 0 ? [deger, c[1]] : [c[0], deger]) : c)) });

  const topluSayi = Number(toplu);
  const topluGecerli = Number.isInteger(topluSayi) && topluSayi >= EN_AZ && topluSayi <= EN_COK_SAAT;

  // Yeni toplamı aşan sınıflar: kaydı engellemez, yalnız uyarır.
  const sinifSaat = toplamlar(veri).sinif;
  const asanlar = degisti ? veri.siniflar.filter((s) => (sinifSaat[s.id] || 0) > toplam).map((s) => ({ ad: s.ad, saat: sinifSaat[s.id] })) : [];

  // Ders saatleri ya tamamen boş ya tamamen dolu olmalı; bitiş başlangıçtan sonra olmalı.
  function zilHatasi(): string | null {
    const dolu = sonSatir.filter((c) => c[0] || c[1]).length;
    if (dolu === 0) return null;
    if (sonSatir.some((c) => !c[0] || !c[1])) return "Ders saatlerini ya hepsini doldurun ya da boş bırakın.";
    const kotu = sonSatir.findIndex((c) => c[1] <= c[0]);
    return kotu >= 0 ? `${kotu + 1}. dersin bitişi başlangıcından sonra olmalı.` : null;
  }
  const bitisKotu = (c: [string, string]) => !!c[0] && !!c[1] && c[1] <= c[0];

  async function kaydet() {
    const ok = await islem.calistir(async () => {
      const hata = zilHatasi();
      if (hata) throw new Error(hata);
      const zilSon = sonSatir.every((c) => !c[0] && !c[1]) ? [] : sonSatir;
      await ayarYaz(gunluk, zilSon);
    }, "Günlük ders sayıları kaydedildi.");
    if (ok) {
      await yenile();
      setTaslak(null);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <SayfaBaslik
        no={4}
        baslik="Günlük ders sayısı"
        aciklama="Haftanın kaç gün olduğunu ve her gün kaç ders saati bulunduğunu belirleyin. İsterseniz ders saatlerinin başlangıç ve bitiş zamanlarını da girin; çizelgelerde görünür."
        sag={degisti ? <Rozet tur="uyari">Kaydedilmemiş değişiklik</Rozet> : undefined}
      />

      <Panel>
        <div className="flex flex-wrap items-end justify-between gap-4 p-5">
          <div>
            <p className="text-xs font-medium text-slate-400">Haftalık toplam</p>
            <p className="mt-1 text-4xl font-semibold tabular-nums tracking-tight text-white">
              Haftalık {toplam} <span className="text-2xl font-medium text-slate-400">ders saati</span>
            </p>
          </div>
          <p className="text-sm tabular-nums text-slate-400">
            {gunluk.length} gün · en uzun gün {enUzun} saat
          </p>
        </div>
      </Panel>

      <div className="grid items-start gap-6 lg:grid-cols-2">
        <Panel>
          <PanelBaslik
            baslik="Gün sayısı ve ders sayıları"
            sag={
              <div className="flex gap-2">
                <Buton onClick={() => duzenle([...gunluk, gunluk[gunluk.length - 1] ?? 8])} disabled={gunluk.length >= EN_COK_GUN}>
                  Gün ekle
                </Buton>
                <Buton onClick={() => duzenle(gunluk.slice(0, -1))} disabled={gunluk.length <= 1}>
                  Son günü çıkar
                </Buton>
              </div>
            }
          />
          <ul className="flex flex-col divide-y divide-slate-800/80">
            {gunluk.map((n, i) => (
              <li key={i} className="flex items-center justify-between gap-3 px-5 py-2">
                <span className="text-sm text-slate-200">{GUN_ADLARI[i]}</span>
                <div className="flex items-center gap-1">
                  <AdimDugmesi etiket={`${GUN_ADLARI[i]} ders sayısını azalt`} onClick={() => gunDegistir(i, n - 1)} disabled={n <= EN_AZ}>
                    −
                  </AdimDugmesi>
                  <span className="w-10 text-center text-base font-semibold tabular-nums text-white" aria-live="polite">
                    {n}
                  </span>
                  <AdimDugmesi etiket={`${GUN_ADLARI[i]} ders sayısını artır`} onClick={() => gunDegistir(i, n + 1)} disabled={n >= EN_COK_SAAT}>
                    +
                  </AdimDugmesi>
                </div>
              </li>
            ))}
          </ul>
          <div className="flex flex-wrap items-end gap-3 border-t border-slate-800 p-5">
            <Alan etiket="Tüm günlerde ders sayısı">
              <Girdi
                type="number"
                inputMode="numeric"
                min={EN_AZ}
                max={EN_COK_SAAT}
                step={1}
                value={toplu}
                onChange={(e) => setToplu(e.target.value)}
                className="w-24 tabular-nums"
              />
            </Alan>
            <Buton onClick={() => duzenle(gunluk.map(() => topluSayi))} disabled={!topluGecerli}>
              Tüm günlere uygula
            </Buton>
          </div>
        </Panel>

        <Panel>
          <PanelBaslik baslik="Haftanın şekli" aciklama="Dolu kutu ders saati, boş çerçeve o günde ders olmayan saat." />
          <div className="overflow-x-auto p-5">
            <div
              className="grid min-w-[280px] max-w-lg gap-1.5"
              style={{ gridTemplateColumns: `1.5rem repeat(${gunluk.length}, minmax(0, 1fr))` }}
            >
              <div />
              {gunluk.map((_, i) => (
                <div key={i} className="text-center text-xs font-medium text-slate-300">
                  {GUN_KISA[i]}
                </div>
              ))}
              {Array.from({ length: enUzun }, (_, s) => (
                <div key={s} className="contents">
                  <div className="flex h-6 items-center justify-end pr-1 text-[11px] tabular-nums text-slate-500">{s + 1}</div>
                  {gunluk.map((n, i) => (
                    <div
                      key={i}
                      className={`h-6 rounded-sm border ${s < n ? "border-indigo-400/60 bg-indigo-500/60" : "border-dashed border-slate-700 bg-transparent"}`}
                    />
                  ))}
                </div>
              ))}
              <div />
              {gunluk.map((n, i) => (
                <div key={i} className="pt-1 text-center text-xs font-semibold tabular-nums text-slate-200">
                  {n}
                </div>
              ))}
            </div>
          </div>
        </Panel>
      </div>

      <Panel>
        <PanelBaslik
          baslik="Ders saatleri"
          aciklama="İsteğe bağlı. Ya hepsini doldurun ya da boş bırakın."
          sag={
            <Buton tur="hayalet" onClick={() => setTaslak({ gunluk, zil: [] })} disabled={sonSatir.every((c) => !c[0] && !c[1])}>
              Hepsini boş bırak
            </Buton>
          }
        />
        <div className="grid grid-cols-[3.5rem_minmax(0,1fr)_minmax(0,1fr)] items-center gap-x-3 gap-y-2 p-5 sm:max-w-xl">
          <span />
          <span className="text-xs text-slate-500">Başlangıç</span>
          <span className="text-xs text-slate-500">Bitiş</span>
          {sonSatir.map((c, i) => (
            <div key={i} className="contents">
              <span className="text-sm tabular-nums text-slate-300">{i + 1}. ders</span>
              <Girdi type="time" value={c[0]} onChange={(e) => zilDegistir(i, 0, e.target.value)} className="tabular-nums" aria-label={`${i + 1}. ders başlangıç`} />
              <Girdi
                type="time"
                value={c[1]}
                onChange={(e) => zilDegistir(i, 1, e.target.value)}
                className={`tabular-nums ${bitisKotu(c) ? "border-rose-500/60" : ""}`}
                aria-label={`${i + 1}. ders bitiş`}
                aria-invalid={bitisKotu(c) || undefined}
              />
            </div>
          ))}
        </div>
      </Panel>

      {asanlar.length > 0 && (
        <Bildirim tur="uyari">
          <p className="font-medium">Yeni düzende haftalık {toplam} saat var; şu sınıfların dersi buna sığmıyor</p>
          <ul className="mt-1.5 list-disc pl-5 tabular-nums">
            {asanlar.map((s) => (
              <li key={s.ad}>
                {s.ad}: {s.saat} saat dersi var, yeni düzende {toplam} saat
              </li>
            ))}
          </ul>
          <p className="mt-1.5 text-xs text-amber-300/80">Kaydedebilirsiniz; ancak bu sınıflar için program üretilemez, dersleri azaltmanız gerekir.</p>
        </Bildirim>
      )}

      {islem.mesaj && <Bildirim tur={islem.mesaj.tur}>{islem.mesaj.metin}</Bildirim>}

      <div className="flex flex-wrap gap-2">
        <Buton tur="birincil" onClick={kaydet} disabled={!degisti || islem.mesgul}>
          Kaydet
        </Buton>
        <Buton tur="hayalet" onClick={() => setTaslak(null)} disabled={!degisti || islem.mesgul}>
          Vazgeç
        </Buton>
      </div>
    </div>
  );
}
