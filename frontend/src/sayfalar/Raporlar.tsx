// Adım 9: raporlar ve çıktı. Seçili çözümden sınıf/öğretmen/derslik programları, çarşaf ve ders yükü; yazdırma ve Farabi dosyaları.
import { useEffect, useMemo, useState } from "react";
import { GUN_ADLARI, istek } from "../api";
import { Alan, Bildirim, BosDurum, Buton, Panel, PanelBaslik, SayfaBaslik, Secim } from "../ui";
import { baglantiTikla } from "../yonlendir";
import "./rapor.css";

type CozumKaydi = { id: number; ad: string; zaman: string; durum: string; yayinda: boolean };
type Hucre = { ders: string; ogretmen?: string | null; derslik?: string | null };
type Sonuc = {
  gun: number;
  saat: number;
  gunluk?: number[];
  siniflar: Record<string, Record<string, Record<string, Hucre>>>;
  ders_kisa: Record<string, string>;
  ogretmen_kisa: Record<string, string>;
};
type Rapor = { cozum: CozumKaydi; sonuc: Sonuc; zil: [string, string][] };

/** Tek ders saati: hangi sınıf, hangi gün (0 tabanlı), hangi saat (1 tabanlı). */
type Kayit = { sinif: string; gun: number; saat: number; ders: string; ogretmen: string; derslik: string };
type Icerik = { ust: string; orta: string; alt: string };
/** Çizelgede bir hücre bloğu; satır birleştirmesi (rowSpan) hazırdır. */
type Parca = { span: number; tur: "ders" | "bos" | "kapali"; icerik: Icerik[] };

type Sekme = "sinif" | "ogretmen" | "derslik" | "carsaf" | "yuk";
type Bireysel = "sinif" | "ogretmen" | "derslik";

const SEKMELER: { kod: Sekme; ad: string }[] = [
  { kod: "sinif", ad: "Sınıf programları" },
  { kod: "ogretmen", ad: "Öğretmen programları" },
  { kod: "derslik", ad: "Derslik programları" },
  { kod: "carsaf", ad: "Çarşaf program" },
  { kod: "yuk", ad: "Öğretmen ders yükü" },
];
const GUN_ANAHTARLARI = ["pazartesi", "sali", "carsamba", "persembe", "cuma", "cumartesi", "pazar"];

const BIREYSEL: Record<Bireysel, { suzgec: string; baslik: (ad: string) => string; icerik: (k: Kayit) => Icerik }> = {
  sinif: {
    suzgec: "Sınıf",
    baslik: (ad) => `${ad} Sınıfı Haftalık Ders Programı`,
    icerik: (k) => ({ ust: k.ders, orta: k.ogretmen, alt: k.derslik }),
  },
  ogretmen: {
    suzgec: "Öğretmen",
    baslik: (ad) => `${ad} · Haftalık Ders Programı`,
    icerik: (k) => ({ ust: k.sinif, orta: k.ders, alt: k.derslik }),
  },
  derslik: {
    suzgec: "Derslik",
    baslik: (ad) => `${ad} · Derslik Programı`,
    icerik: (k) => ({ ust: k.sinif, orta: k.ders, alt: k.ogretmen }),
  },
};

const BAGLANTI =
  "inline-flex h-9 shrink-0 items-center justify-center rounded-md border border-slate-700 bg-slate-900 px-3 text-sm font-medium text-slate-200 " +
  "transition-colors hover:border-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400";

const sirala = (a: string, b: string) => a.localeCompare(b, "tr", { numeric: true });

/** "2026-11-14T13:48:07" -> "14.11.2026 13:48" */
function tarihBicim(zaman: string) {
  const m = zaman.match(/^(\d{4})-(\d\d)-(\d\d)[T ](\d\d):(\d\d)/);
  return m ? `${m[3]}.${m[2]}.${m[1]} ${m[4]}:${m[5]}` : zaman;
}

function kayitlar(sonuc: Sonuc): Kayit[] {
  const liste: Kayit[] = [];
  for (const [sinif, gunler] of Object.entries(sonuc.siniflar)) {
    GUN_ANAHTARLARI.slice(0, sonuc.gun).forEach((anahtar, gun) => {
      for (const [saat, h] of Object.entries(gunler[anahtar] ?? {})) {
        liste.push({ sinif, gun, saat: Number(saat), ders: h.ders, ogretmen: h.ogretmen ?? "", derslik: h.derslik ?? "" });
      }
    });
  }
  return liste;
}

/** Satır (saat) x sütun (gün) blokları; bitişik aynı içerik tek bloğa birleşir, null = üstteki bloğun parçası. */
function cizelge(liste: Kayit[], icerikOf: (k: Kayit) => Icerik, gunluk: number[], saat: number): (Parca | null)[][] {
  const hucre: Icerik[][][] = gunluk.map(() => Array.from({ length: saat }, () => []));
  for (const k of liste) hucre[k.gun]?.[k.saat - 1]?.push(icerikOf(k));
  const satirlar: (Parca | null)[][] = Array.from({ length: saat }, () => gunluk.map(() => null));
  gunluk.forEach((limit, gun) => {
    let h = 0;
    while (h < saat) {
      if (h >= limit) {
        satirlar[h][gun] = { span: saat - h, tur: "kapali", icerik: [] };
        break;
      }
      const icerik = hucre[gun][h];
      const anahtar = JSON.stringify(icerik);
      let span = 1;
      if (icerik.length) while (h + span < limit && JSON.stringify(hucre[gun][h + span]) === anahtar) span++;
      satirlar[h][gun] = { span, tur: icerik.length ? "ders" : "bos", icerik };
      h += span;
    }
  });
  return satirlar;
}

type YukSatiri = { ad: string; saat: number; gun: number; bos: number; siniflar: string[]; dersler: string[] };

function yukHesapla(liste: Kayit[]): YukSatiri[] {
  const harita = new Map<string, { saat: number; gunler: Map<number, Set<number>>; siniflar: Set<string>; dersler: Set<string> }>();
  for (const k of liste) {
    if (!k.ogretmen) continue;
    let o = harita.get(k.ogretmen);
    if (!o) {
      o = { saat: 0, gunler: new Map(), siniflar: new Set(), dersler: new Set() };
      harita.set(k.ogretmen, o);
    }
    o.saat++;
    o.siniflar.add(k.sinif);
    o.dersler.add(k.ders);
    if (!o.gunler.has(k.gun)) o.gunler.set(k.gun, new Set());
    o.gunler.get(k.gun)?.add(k.saat);
  }
  return [...harita.entries()]
    .map(([ad, o]) => {
      let bos = 0;
      for (const saatler of o.gunler.values()) bos += Math.max(...saatler) - Math.min(...saatler) + 1 - saatler.size;
      return { ad, saat: o.saat, gun: o.gunler.size, bos, siniflar: [...o.siniflar].sort(sirala), dersler: [...o.dersler].sort(sirala) };
    })
    .sort((a, b) => sirala(a.ad, b.ad));
}

function Kagit({
  baslik,
  altBilgi,
  yatay = false,
  uzun = false,
  toplam,
  children,
}: {
  baslik: string;
  altBilgi: string;
  yatay?: boolean;
  uzun?: boolean;
  toplam?: number;
  children: React.ReactNode;
}) {
  return (
    <article className={`rapor-kagit${yatay ? " rapor-kagit-yatay" : ""}${uzun ? " rapor-kagit-uzun" : ""}`}>
      <h2 className="rapor-baslik">{baslik}</h2>
      <p className="rapor-altbilgi">{altBilgi}</p>
      {children}
      {toplam !== undefined && <p className="rapor-toplam">Haftalık toplam: {toplam} saat</p>}
    </article>
  );
}

function Cizelge({ satirlar, gunSayisi, zil }: { satirlar: (Parca | null)[][]; gunSayisi: number; zil: [string, string][] }) {
  return (
    <div className="rapor-kaydir">
      <table className="rapor-tablo">
        <thead>
          <tr>
            <th className="rapor-saat">Saat</th>
            {GUN_ADLARI.slice(0, gunSayisi).map((ad) => (
              <th key={ad}>{ad}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {satirlar.map((satir, h) => (
            <tr key={h}>
              <th scope="row" className="rapor-saat">
                {h + 1}
                {zil[h] && (
                  <small>
                    {zil[h][0].slice(0, 5)}–{zil[h][1].slice(0, 5)}
                  </small>
                )}
              </th>
              {satir.map(
                (p, g) =>
                  p && (
                    <td key={g} rowSpan={p.span} className={p.tur === "kapali" ? "rapor-kapali" : undefined}>
                      {p.icerik.map((ic, i) => (
                        <div key={i} className="rapor-icerik">
                          <div className="rapor-ust">{ic.ust}</div>
                          {ic.orta && <div className="rapor-orta">{ic.orta}</div>}
                          {ic.alt && <div className="rapor-alt">{ic.alt}</div>}
                        </div>
                      ))}
                    </td>
                  ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Carsaf({ rapor, liste, sinifAdlari, gunluk }: { rapor: Rapor; liste: Kayit[]; sinifAdlari: string[]; gunluk: number[] }) {
  const harita = useMemo(() => {
    const m = new Map<string, Kayit>();
    for (const k of liste) m.set(`${k.sinif}|${k.gun}|${k.saat}`, k);
    return m;
  }, [liste]);
  const { ders_kisa, ogretmen_kisa } = rapor.sonuc;
  const dersKisa = (ad: string) => ders_kisa[ad] || ad.slice(0, 4).toLocaleUpperCase("tr");
  const ogretmenKisa = (ad: string) =>
    ad ? ogretmen_kisa[ad] || ad.split(/\s+/).map((s) => s[0]).join("").toLocaleUpperCase("tr") : "";

  return (
    <div className="rapor-kaydir">
      <table className="rapor-carsaf">
        <thead>
          <tr>
            <th rowSpan={2} className="rapor-sinif">
              Sınıf
            </th>
            {gunluk.map((saatSayisi, g) => (
              <th key={g} colSpan={saatSayisi} className="rapor-gun-basi">
                {GUN_ADLARI[g]}
              </th>
            ))}
          </tr>
          <tr>
            {gunluk.flatMap((saatSayisi, g) =>
              Array.from({ length: saatSayisi }, (_, i) => (
                <th key={`${g}-${i}`} className={i === 0 ? "rapor-gun-basi" : undefined}>
                  {i + 1}
                </th>
              )),
            )}
          </tr>
        </thead>
        <tbody>
          {sinifAdlari.map((sinif) => (
            <tr key={sinif}>
              <th scope="row" className="rapor-sinif">
                {sinif}
              </th>
              {gunluk.flatMap((saatSayisi, g) =>
                Array.from({ length: saatSayisi }, (_, i) => {
                  const k = harita.get(`${sinif}|${g}|${i + 1}`);
                  return (
                    <td key={`${g}-${i}`} className={i === 0 ? "rapor-gun-basi" : undefined}>
                      {k && (
                        <>
                          <b>{dersKisa(k.ders)}</b>
                          <span>{ogretmenKisa(k.ogretmen)}</span>
                        </>
                      )}
                    </td>
                  );
                }),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function DersYuku({ liste }: { liste: Kayit[] }) {
  const satirlar = useMemo(() => yukHesapla(liste), [liste]);
  const toplamSaat = satirlar.reduce((t, s) => t + s.saat, 0);
  const toplamBos = satirlar.reduce((t, s) => t + s.bos, 0);
  return (
    <div className="rapor-kaydir">
      <table className="rapor-yuk">
        <thead>
          <tr>
            <th>Öğretmen</th>
            <th className="rapor-sayi">Haftalık saat</th>
            <th className="rapor-sayi">Gün</th>
            <th className="rapor-sayi">Boş saat</th>
            <th>Sınıflar</th>
            <th>Dersler</th>
          </tr>
        </thead>
        <tbody>
          {satirlar.map((s) => (
            <tr key={s.ad}>
              <td>{s.ad}</td>
              <td className="rapor-sayi">{s.saat}</td>
              <td className="rapor-sayi">{s.gun}</td>
              <td className="rapor-sayi">{s.bos}</td>
              <td>{s.siniflar.join(", ")}</td>
              <td>{s.dersler.join(", ")}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td>Toplam · {satirlar.length} öğretmen</td>
            <td className="rapor-sayi">{toplamSaat}</td>
            <td />
            <td className="rapor-sayi">{toplamBos}</td>
            <td />
            <td />
          </tr>
        </tfoot>
      </table>
    </div>
  );
}

export default function Raporlar() {
  const [cozumler, setCozumler] = useState<CozumKaydi[] | null>(null);
  const [secili, setSecili] = useState(() => Number(new URLSearchParams(window.location.search).get("cozum")) || 0);
  const [rapor, setRapor] = useState<Rapor | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const [sekme, setSekme] = useState<Sekme>("sinif");
  const [suzgec, setSuzgec] = useState("");

  useEffect(() => {
    let aktif = true;
    istek<CozumKaydi[]>("/api/cozumler")
      .then((l) => aktif && setCozumler(l))
      .catch((e: Error) => aktif && setHata(e.message));
    return () => {
      aktif = false;
    };
  }, []);

  useEffect(() => {
    let aktif = true;
    setRapor(null);
    setHata(null);
    istek<Rapor>(`/api/rapor/${secili}`)
      .then((r) => aktif && setRapor(r))
      .catch((e: Error) => aktif && setHata(e.message));
    return () => {
      aktif = false;
    };
  }, [secili]);

  const liste = useMemo(() => (rapor ? kayitlar(rapor.sonuc) : []), [rapor]);
  const adlar = useMemo(() => {
    const tekil = (alan: "ogretmen" | "derslik") => [...new Set(liste.map((k) => k[alan]).filter(Boolean))].sort(sirala);
    return { sinif: Object.keys(rapor?.sonuc.siniflar ?? {}).sort(sirala), ogretmen: tekil("ogretmen"), derslik: tekil("derslik") };
  }, [liste, rapor]);

  function cozumDegis(deger: string) {
    const id = Number(deger);
    setSecili(id);
    window.history.replaceState(null, "", id ? `/raporlar?cozum=${id}` : "/raporlar");
  }
  function sekmeDegis(yeni: Sekme) {
    setSekme(yeni);
    setSuzgec("");
  }

  const bireysel = sekme === "sinif" || sekme === "ogretmen" || sekme === "derslik" ? sekme : null;
  const yatay = sekme === "carsaf";
  const yayindaYok = secili === 0 && cozumler !== null && !cozumler.some((c) => c.yayinda);

  function kagitlar(r: Rapor) {
    const { gun, saat } = r.sonuc;
    const gunluk = (r.sonuc.gunluk ?? Array.from({ length: gun }, () => saat)).slice(0, gun);
    const c = r.cozum;
    const altBilgi = `Progmatik · Çözüm #${c.id} (${c.ad}) · ${tarihBicim(c.zaman)}`;

    if (sekme === "carsaf") {
      return (
        <Kagit baslik="Çarşaf Program · Tüm Sınıflar" altBilgi={altBilgi} yatay uzun>
          <Carsaf rapor={r} liste={liste} sinifAdlari={adlar.sinif} gunluk={gunluk} />
        </Kagit>
      );
    }
    if (sekme === "yuk") {
      const ogretmensiz = liste.filter((k) => !k.ogretmen).length;
      return (
        <Kagit baslik="Öğretmen Ders Yükü" altBilgi={altBilgi} uzun>
          <DersYuku liste={liste} />
          {ogretmensiz > 0 && <p className="rapor-not">Öğretmensiz sınıf dersi: {ogretmensiz} saat (tabloya dahil değil).</p>}
        </Kagit>
      );
    }
    if (!bireysel) return null;
    const ayar = BIREYSEL[bireysel];
    const secilenler = adlar[bireysel].includes(suzgec) ? [suzgec] : adlar[bireysel];
    if (secilenler.length === 0) {
      return (
        <div className="print:hidden">
          <BosDurum>Bu çözümde {ayar.suzgec.toLocaleLowerCase("tr")} bilgisi yok.</BosDurum>
        </div>
      );
    }
    return (
      <div className="rapor-alan">
        {secilenler.map((ad) => {
          const kendi = liste.filter((k) => k[bireysel] === ad);
          return (
            <Kagit key={ad} baslik={ayar.baslik(ad)} altBilgi={altBilgi} toplam={kendi.length}>
              <Cizelge satirlar={cizelge(kendi, ayar.icerik, gunluk, saat)} gunSayisi={gun} zil={r.zil} />
            </Kagit>
          );
        })}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="print:hidden">
        <SayfaBaslik
          no={9}
          baslik="Raporlar ve çıktı"
          aciklama="Seçtiğiniz çözümün sınıf, öğretmen ve derslik programlarını, çarşaf programı ve öğretmen ders yükünü yazdırın ya da PDF olarak kaydedin."
          sag={
            <Buton tur="birincil" onClick={() => window.print()} disabled={!rapor}>
              Yazdır / PDF
            </Buton>
          }
        />
      </div>

      <style>{`@page { size: A4 ${yatay ? "landscape" : "portrait"}; margin: 10mm; }`}</style>

      <Panel className="print:hidden">
        <div className="flex flex-col gap-4 p-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Alan etiket="Çözüm">
              <Secim value={secili} onChange={(e) => cozumDegis(e.target.value)}>
                <option value={0}>Yayındaki çözüm</option>
                {(cozumler ?? []).map((c) => (
                  <option key={c.id} value={c.id}>
                    {`#${c.id} · ${c.ad} · ${tarihBicim(c.zaman)}${c.yayinda ? " · yayında" : ""}`}
                  </option>
                ))}
              </Secim>
            </Alan>
            {bireysel && (
              <Alan etiket={BIREYSEL[bireysel].suzgec}>
                <Secim value={adlar[bireysel].includes(suzgec) ? suzgec : ""} onChange={(e) => setSuzgec(e.target.value)}>
                  <option value="">Tümü</option>
                  {adlar[bireysel].map((ad) => (
                    <option key={ad} value={ad}>
                      {ad}
                    </option>
                  ))}
                </Secim>
              </Alan>
            )}
          </div>
          <div role="tablist" aria-label="Rapor türü" className="flex gap-1 overflow-x-auto border-b border-slate-800 pb-px">
            {SEKMELER.map((s) => (
              <button
                key={s.kod}
                type="button"
                role="tab"
                aria-selected={sekme === s.kod}
                onClick={() => sekmeDegis(s.kod)}
                className={[
                  "h-10 shrink-0 whitespace-nowrap rounded-t-md border-b-2 px-3 text-sm font-medium transition-colors",
                  "focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-indigo-400",
                  sekme === s.kod ? "border-indigo-400 text-white" : "border-transparent text-slate-400 hover:text-slate-200",
                ].join(" ")}
              >
                {s.ad}
              </button>
            ))}
          </div>
        </div>
      </Panel>

      {hata && !yayindaYok && (
        <div className="print:hidden">
          <Bildirim tur="hata">{hata}</Bildirim>
        </div>
      )}
      {hata && yayindaYok && (
        <div className="print:hidden">
          <BosDurum>
            Yayında çözüm yok. Raporlar için yukarıdan bir çözüm seçin ya da{" "}
            <a href="/uret" onClick={baglantiTikla} className="text-indigo-300 underline underline-offset-4 hover:text-indigo-200">
              Program üret
            </a>{" "}
            sayfasında yayınlayın.
          </BosDurum>
        </div>
      )}
      {!rapor && !hata && <p className="text-sm text-slate-400 print:hidden">Yükleniyor…</p>}

      {rapor && (sekme === "carsaf" || sekme === "yuk" ? <div className="rapor-alan">{kagitlar(rapor)}</div> : kagitlar(rapor))}

      {rapor && (
        <Panel className="print:hidden">
          <PanelBaslik baslik="Farabi çıktısı" />
          <div className="flex flex-col gap-3 p-5">
            {rapor.cozum.yayinda ? (
              <>
                <div className="flex flex-wrap gap-2">
                  <a href="/cikti/ders_programi.json" download className={BAGLANTI}>
                    ders_programi.json
                  </a>
                  <a href="/cikti/ogretmenler.json" download className={BAGLANTI}>
                    ogretmenler.json
                  </a>
                </div>
                <p className="text-xs text-slate-400">Yayınlanınca cikti/ dizinine de yazılır; Farabi'ye kopyalama şimdilik elle.</p>
              </>
            ) : (
              <p className="text-sm text-slate-300">
                Farabi dosyaları yalnız yayındaki çözümden üretilir; Program üret sayfasından yayınlayın.{" "}
                <a href="/uret" onClick={baglantiTikla} className="text-indigo-300 underline underline-offset-4 hover:text-indigo-200">
                  Program üret
                </a>
              </p>
            )}
          </div>
        </Panel>
      )}
    </div>
  );
}
