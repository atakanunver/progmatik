// Adım 3: öğretmen tanımı ve zaman tablosu. Kapalı = asla ders konmaz, Kaçın = mümkünse konmaz.
import { useEffect, useRef, useState } from "react";
import { GUN_ADLARI, GUN_KISA, kayitEkle, kayitGuncelle, kayitSil, zamanYaz, type Ayar, type Ogretmen } from "../api";
import { Alan, Bildirim, BosDurum, Buton, Girdi, Panel, PanelBaslik, Rozet, SayfaBaslik, useIslem } from "../ui";
import { toplamlar, useVeri } from "../veri";

type Durum = "hayir" | "kacin";
type Firca = "acik" | Durum;
type Hucreler = Record<string, Durum>; // anahtar: "gun-saat" (1'den)
type BilgiTaslak = { ad: string; kisa_ad: string; gunluk: string; haftalik: string };

const FIRCALAR: { id: Firca; etiket: string; aktif: string }[] = [
  { id: "acik", etiket: "✓ Açık", aktif: "bg-slate-700 text-white border-slate-500" },
  { id: "kacin", etiket: "? Kaçın", aktif: "bg-amber-500/20 text-amber-200 border-amber-500/50" },
  { id: "hayir", etiket: "✕ Kapalı", aktif: "bg-rose-500/20 text-rose-200 border-rose-500/50" },
];

const DURUM_ADI = { acik: "Açık", kacin: "Kaçın", hayir: "Kapalı" };

const HUCRE = {
  acik: "border-slate-700 bg-slate-800/60 text-transparent hover:border-slate-500",
  kacin: "border-amber-500/40 bg-amber-500/15 text-amber-300",
  hayir: "border-rose-500/40 bg-rose-500/15 text-rose-300",
};

const SIMGE = { acik: "", kacin: "?", hayir: "✕" };

/** veri.kapali içinden yalnız bu öğretmenin hücreleri: "ogretmen-gun-saat" -> "gun-saat". */
function ogretmenHucreleri(kapali: Record<string, Durum>, id: number): Hucreler {
  const sonuc: Hucreler = {};
  for (const [anahtar, durum] of Object.entries(kapali)) {
    const [o, ...kalan] = anahtar.split("-");
    if (Number(o) === id) sonuc[kalan.join("-")] = durum;
  }
  return sonuc;
}

const esit = (a: Hucreler, b: Hucreler) => {
  const anahtarlar = Object.keys(a);
  return anahtarlar.length === Object.keys(b).length && anahtarlar.every((k) => a[k] === b[k]);
};

const sinirGecerli = (s: string) => s.trim() === "" || /^\d+$/.test(s.trim());
const sinirDegeri = (s: string) => (s.trim() === "" ? null : Number(s.trim()));
const bilgiBaslangic = (o: Ogretmen): BilgiTaslak => ({
  ad: o.ad,
  kisa_ad: o.kisa_ad,
  gunluk: o.max_gunluk_bos === null ? "" : String(o.max_gunluk_bos),
  haftalik: o.max_haftalik_bos === null ? "" : String(o.max_haftalik_bos),
});

function ZamanTablosu({
  ayar,
  hucreler,
  onUygula,
}: {
  ayar: Ayar;
  hucreler: Hucreler;
  onUygula: (liste: [number, number][]) => void;
}) {
  // Basılı tutup sürükleme: durum ref'te, çünkü pointerup pencerede biter.
  const surukte = useRef(false);
  const son = useRef<string | null>(null);

  useEffect(() => {
    const bitir = () => {
      surukte.current = false;
      son.current = null;
    };
    window.addEventListener("pointerup", bitir);
    window.addEventListener("pointercancel", bitir);
    return () => {
      window.removeEventListener("pointerup", bitir);
      window.removeEventListener("pointercancel", bitir);
    };
  }, []);

  const gunler = Array.from({ length: ayar.gun_sayisi }, (_, i) => i + 1);
  const saatler = Array.from({ length: ayar.saat_sayisi }, (_, i) => i + 1);
  const dersVar = (g: number, s: number) => s <= (ayar.gunluk_saat[g - 1] ?? 0);
  const zilMetni = (s: number) => {
    const z = ayar.zil[s - 1];
    return z && z[0] && z[1] ? `${z[0]}–${z[1]}` : null;
  };

  function basla(e: React.PointerEvent<HTMLButtonElement>, g: number, s: number) {
    if (e.button !== 0) return;
    // Dokunmatikte örtük yakalamayı bırak ki hareket diğer hücrelere ulaşsın.
    if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    surukte.current = true;
    son.current = `${g}-${s}`;
    onUygula([[g, s]]);
  }

  function tasi(e: React.PointerEvent<HTMLDivElement>) {
    if (!surukte.current) return;
    const anahtar = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>("[data-hucre]")?.dataset.hucre;
    if (!anahtar || anahtar === son.current) return;
    son.current = anahtar;
    const [g, s] = anahtar.split("-").map(Number);
    onUygula([[g, s]]);
  }

  return (
    <div className="overflow-x-auto">
      <div
        className="grid min-w-[300px] touch-none select-none gap-1"
        style={{ gridTemplateColumns: `minmax(56px, auto) repeat(${gunler.length}, minmax(40px, 1fr))` }}
        onPointerMove={tasi}
      >
        <div />
        {gunler.map((g) => (
          <button
            key={g}
            type="button"
            title={`${GUN_ADLARI[g - 1]} gününün tamamına uygula`}
            onClick={() => onUygula(saatler.filter((s) => dersVar(g, s)).map((s) => [g, s]))}
            className="h-10 rounded-md border border-transparent text-xs font-medium text-slate-300 hover:border-slate-600 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-indigo-400"
          >
            <span className="sm:hidden">{GUN_KISA[g - 1]}</span>
            <span className="hidden sm:inline">{GUN_ADLARI[g - 1]}</span>
          </button>
        ))}

        {saatler.map((s) => (
          <div key={s} className="contents">
            <button
              type="button"
              title={`${s}. saati tüm günlere uygula`}
              onClick={() => onUygula(gunler.filter((g) => dersVar(g, s)).map((g) => [g, s]))}
              className="flex min-h-11 flex-col items-start justify-center rounded-md border border-transparent px-2 text-left hover:border-slate-600 hover:bg-slate-800 focus-visible:outline-2 focus-visible:outline-indigo-400"
            >
              <span className="text-sm font-medium tabular-nums text-slate-200">{s}. saat</span>
              {zilMetni(s) && <span className="text-[11px] tabular-nums text-slate-500">{zilMetni(s)}</span>}
            </button>
            {gunler.map((g) => {
              if (!dersVar(g, s)) {
                return (
                  <div
                    key={g}
                    aria-hidden="true"
                    className="flex min-h-11 items-center justify-center rounded-md border border-slate-800/60 text-xs text-slate-700"
                  >
                    —
                  </div>
                );
              }
              const durum: Firca = hucreler[`${g}-${s}`] ?? "acik";
              return (
                <button
                  key={g}
                  type="button"
                  data-hucre={`${g}-${s}`}
                  aria-label={`${GUN_ADLARI[g - 1]} ${s}. saat: ${DURUM_ADI[durum]}`}
                  onPointerDown={(e) => basla(e, g, s)}
                  onClick={(e) => e.detail === 0 && onUygula([[g, s]])}
                  className={`flex min-h-11 items-center justify-center rounded-md border text-base font-medium focus-visible:outline-2 focus-visible:outline-indigo-400 ${HUCRE[durum]}`}
                >
                  {SIMGE[durum]}
                </button>
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

export default function Ogretmenler() {
  const { veri, yenile } = useVeri();
  const islem = useIslem();
  const [secili, setSecili] = useState<number | null>(() => {
    const id = Number(new URLSearchParams(window.location.search).get("ogretmen"));
    return Number.isInteger(id) && id > 0 ? id : null;
  });
  const [ara, setAra] = useState("");
  const [yeni, setYeni] = useState({ ad: "", kisa_ad: "" });
  const [bilgi, setBilgi] = useState<BilgiTaslak | null>(null);
  const [taslak, setTaslak] = useState<Hucreler | null>(null); // null = kaydedilmiş hâl, düzenleme yok
  const [firca, setFirca] = useState<Firca>("hayir");
  const ayrintiRef = useRef<HTMLDivElement>(null);

  // Seçim yoksa ilk öğretmen açılır; zaman tablosu ilk bakışta görünsün
  const ogretmen = veri?.ogretmenler.find((o) => o.id === secili) ?? veri?.ogretmenler[0] ?? null;
  const kayitli = veri && ogretmen ? ogretmenHucreleri(veri.kapali, ogretmen.id) : {};
  const hucreler = taslak ?? kayitli;
  const degisti = taslak !== null && !esit(taslak, kayitli);

  useEffect(() => {
    if (!degisti) return;
    const uyar = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", uyar);
    return () => window.removeEventListener("beforeunload", uyar);
  }, [degisti]);

  if (!veri) return <p className="text-sm text-slate-400">Yükleniyor…</p>;
  const { ayar } = veri;
  const yukler = toplamlar(veri).ogretmen;
  const kapaliSayisi: Record<number, number> = {};
  for (const [anahtar, durum] of Object.entries(veri.kapali)) {
    if (durum !== "hayir") continue;
    const id = Number(anahtar.split("-")[0]);
    kapaliSayisi[id] = (kapaliSayisi[id] || 0) + 1;
  }
  const liste = veri.ogretmenler.filter((o) => `${o.ad} ${o.kisa_ad}`.toLocaleLowerCase("tr").includes(ara.toLocaleLowerCase("tr")));

  function sec(id: number) {
    if (id === ogretmen?.id) return;
    if (degisti && !window.confirm("Bu öğretmenin kaydedilmemiş zaman tablosu değişiklikleri atılsın mı?")) return;
    setSecili(id);
    setTaslak(null);
    setBilgi(null);
    islem.setMesaj(null);
    window.history.replaceState(null, "", `${window.location.pathname}?ogretmen=${id}`);
    // Telefonda ayrıntı listenin altında kalır; seçince oraya in.
    if (window.innerWidth < 1024) requestAnimationFrame(() => ayrintiRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }));
  }

  async function ekle(e: React.FormEvent) {
    e.preventDefault();
    const sonuc: { id?: number } = {};
    const ok = await islem.calistir(async () => {
      sonuc.id = (await kayitEkle("ogretmen", { ad: yeni.ad, kisa_ad: yeni.kisa_ad.trim() })).id;
    }, `“${yeni.ad.trim()}” eklendi.`);
    if (ok) {
      setYeni({ ad: "", kisa_ad: "" });
      await yenile();
      if (sonuc.id !== undefined) {
        sec(sonuc.id);
        islem.setMesaj({ tur: "tamam", metin: `“${yeni.ad.trim()}” eklendi.` });
      }
    }
  }

  async function bilgiKaydet() {
    if (!ogretmen || !bilgi) return;
    const alanlar = {
      ad: bilgi.ad,
      kisa_ad: bilgi.kisa_ad.trim(),
      max_gunluk_bos: sinirDegeri(bilgi.gunluk),
      max_haftalik_bos: sinirDegeri(bilgi.haftalik),
    };
    if (await islem.calistir(() => kayitGuncelle("ogretmen", ogretmen.id, alanlar), "Öğretmen bilgileri güncellendi.")) {
      await yenile();
      setBilgi(null);
    }
  }

  async function sil() {
    if (!ogretmen || !window.confirm(`“${ogretmen.ad}” silinsin mi?`)) return;
    if (await islem.calistir(() => kayitSil("ogretmen", ogretmen.id), `“${ogretmen.ad}” silindi.`)) {
      setSecili(null);
      setTaslak(null);
      setBilgi(null);
      window.history.replaceState(null, "", window.location.pathname);
      await yenile();
    }
  }

  async function zamanKaydet() {
    if (!ogretmen || !taslak) return;
    if (await islem.calistir(() => zamanYaz(ogretmen.id, taslak), "Zaman tablosu kaydedildi.")) {
      await yenile();
      setTaslak(null);
    }
  }

  function uygula(liste: [number, number][]) {
    setTaslak((onceki) => {
      const sonraki = { ...(onceki ?? kayitli) };
      for (const [g, s] of liste) {
        if (firca === "acik") delete sonraki[`${g}-${s}`];
        else sonraki[`${g}-${s}`] = firca;
      }
      return sonraki;
    });
  }

  const bilgiT = ogretmen ? (bilgi ?? bilgiBaslangic(ogretmen)) : null;
  const bilgiDegis = (alan: Partial<BilgiTaslak>) => bilgiT && setBilgi({ ...bilgiT, ...alan });
  const bilgiGecerli = !!bilgiT && !!bilgiT.ad.trim() && sinirGecerli(bilgiT.gunluk) && sinirGecerli(bilgiT.haftalik);
  const atamaVar = ogretmen ? veri.atamalar.some((a) => a.ogretmen_id === ogretmen.id) : false;

  // Özet: gün sınırları içindeki, Kapalı olmayan saatler ile haftalık ders yükü.
  let acikSaat = 0;
  let kapaliSaat = 0;
  for (let g = 1; g <= ayar.gun_sayisi; g++) {
    for (let s = 1; s <= (ayar.gunluk_saat[g - 1] ?? 0); s++) {
      if (hucreler[`${g}-${s}`] === "hayir") kapaliSaat++;
      else acikSaat++;
    }
  }
  const yuk = ogretmen ? yukler[ogretmen.id] || 0 : 0;
  const yetersiz = yuk > acikSaat;
  const ogretmenHatalari = ogretmen ? veri.kontrol.hatalar.filter((h) => h.includes(ogretmen.ad)) : [];

  return (
    <div className="flex flex-col gap-6">
      <SayfaBaslik
        no={3}
        baslik="Öğretmen tanımı ve gün kapatma"
        aciklama="Öğretmenleri ekleyin; sonra her öğretmenin çalışamayacağı gün ve saatleri zaman tablosunda kapatın. Çözücü Kapalı saate asla, Kaçın saate ancak başka yol kalmazsa ders koyar."
      />

      <div className="grid items-start gap-6 lg:grid-cols-[320px_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          <Panel>
            <PanelBaslik baslik={`Öğretmenler · ${veri.ogretmenler.length}`} />
            <div className="flex flex-col gap-2 p-3">
              <Girdi value={ara} onChange={(e) => setAra(e.target.value)} placeholder="Ara" aria-label="Öğretmenlerde ara" />
              {liste.length === 0 ? (
                <BosDurum>{veri.ogretmenler.length ? "Aramaya uyan öğretmen yok." : "Henüz öğretmen yok."}</BosDurum>
              ) : (
                <ul className="flex max-h-80 flex-col gap-0.5 overflow-y-auto lg:max-h-[32rem]">
                  {liste.map((o) => (
                    <li key={o.id}>
                      <button
                        type="button"
                        onClick={() => sec(o.id)}
                        aria-current={o.id === ogretmen?.id ? "true" : undefined}
                        className={`flex min-h-12 w-full items-center justify-between gap-3 rounded-lg px-3 py-2 text-left transition-colors focus-visible:outline-2 focus-visible:outline-indigo-400 ${
                          o.id === ogretmen?.id ? "bg-slate-700/70" : "hover:bg-slate-800/60"
                        }`}
                      >
                        <span className="min-w-0">
                          <span className="block truncate text-sm text-slate-100">{o.ad}</span>
                          <span className="block font-mono text-xs text-slate-500">{o.kisa_ad || "—"}</span>
                        </span>
                        <span className="flex shrink-0 flex-col items-end text-xs tabular-nums">
                          <span className="text-slate-300">{yukler[o.id] || 0} saat</span>
                          <span className={kapaliSayisi[o.id] ? "text-rose-300" : "text-slate-500"}>{kapaliSayisi[o.id] || 0} kapalı</span>
                        </span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </Panel>

          <Panel>
            <PanelBaslik baslik="Yeni öğretmen" />
            <form onSubmit={ekle} className="flex flex-col gap-4 p-5">
              <Alan etiket="Ad soyad">
                <Girdi value={yeni.ad} onChange={(e) => setYeni({ ...yeni, ad: e.target.value })} required />
              </Alan>
              <Alan etiket="Kısa ad" ipucu="Çizelgelerde görünür">
                <Girdi value={yeni.kisa_ad} onChange={(e) => setYeni({ ...yeni, kisa_ad: e.target.value })} maxLength={8} />
              </Alan>
              <Buton tur="birincil" type="submit" disabled={islem.mesgul || !yeni.ad.trim()}>
                Ekle
              </Buton>
            </form>
          </Panel>
        </div>

        <div ref={ayrintiRef} className="flex min-w-0 scroll-mt-4 flex-col gap-6">
          {islem.mesaj && <Bildirim tur={islem.mesaj.tur}>{islem.mesaj.metin}</Bildirim>}

          {!ogretmen || !bilgiT ? (
            <BosDurum>Soldan bir öğretmen seçin; bilgilerini ve zaman tablosunu burada düzenlersiniz.</BosDurum>
          ) : (
            <>
              <Panel>
                <PanelBaslik
                  baslik={ogretmen.ad}
                  sag={
                    <Buton
                      tur="tehlike"
                      onClick={sil}
                      disabled={islem.mesgul || atamaVar}
                      title={atamaVar ? "Bu öğretmenin ataması var; önce sınıf derslerinden çıkarın" : undefined}
                    >
                      Sil
                    </Buton>
                  }
                />
                <div className="grid gap-4 p-5 sm:grid-cols-2">
                  <Alan etiket="Ad soyad">
                    <Girdi value={bilgiT.ad} onChange={(e) => bilgiDegis({ ad: e.target.value })} />
                  </Alan>
                  <Alan etiket="Kısa ad">
                    <Girdi value={bilgiT.kisa_ad} onChange={(e) => bilgiDegis({ kisa_ad: e.target.value })} maxLength={8} />
                  </Alan>
                  <Alan etiket="Günlük en çok boş saat" ipucu="Boş bırakırsanız sınır yok">
                    <Girdi
                      type="number"
                      inputMode="numeric"
                      min={0}
                      step={1}
                      value={bilgiT.gunluk}
                      onChange={(e) => bilgiDegis({ gunluk: e.target.value })}
                      className="tabular-nums"
                    />
                  </Alan>
                  <Alan etiket="Haftalık en çok boş saat" ipucu="Boş bırakırsanız sınır yok">
                    <Girdi
                      type="number"
                      inputMode="numeric"
                      min={0}
                      step={1}
                      value={bilgiT.haftalik}
                      onChange={(e) => bilgiDegis({ haftalik: e.target.value })}
                      className="tabular-nums"
                    />
                  </Alan>
                  <div className="sm:col-span-2">
                    <Buton tur="birincil" onClick={bilgiKaydet} disabled={islem.mesgul || !bilgi || !bilgiGecerli}>
                      Kaydet
                    </Buton>
                  </div>
                </div>
              </Panel>

              <Panel>
                <PanelBaslik
                  baslik="Zaman tablosu"
                  aciklama="Fırçayı seçin, hücrelere tıklayın ya da basılı tutup sürükleyin. Gün veya saat başlığı tüm satırı/sütunu boyar."
                  sag={degisti ? <Rozet tur="uyari">Kaydedilmemiş değişiklik</Rozet> : undefined}
                />
                <div className="flex flex-col gap-4 p-5">
                  <div className="flex flex-wrap items-center gap-3">
                    <div role="group" aria-label="Fırça" className="inline-flex overflow-hidden rounded-md border border-slate-700">
                      {FIRCALAR.map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          aria-pressed={firca === f.id}
                          onClick={() => setFirca(f.id)}
                          className={`h-10 border-r border-slate-700 px-4 text-sm font-medium transition-colors last:border-r-0 focus-visible:outline-2 focus-visible:outline-indigo-400 ${
                            firca === f.id ? f.aktif : "bg-slate-900 text-slate-400 hover:text-slate-200"
                          }`}
                        >
                          {f.etiket}
                        </button>
                      ))}
                    </div>
                    <Buton tur="hayalet" onClick={() => setTaslak({})} disabled={Object.keys(hucreler).length === 0}>
                      Hepsini aç
                    </Buton>
                  </div>

                  <ZamanTablosu ayar={ayar} hucreler={hucreler} onUygula={uygula} />

                  <p className="text-xs text-slate-500">
                    Kapalı: o saate asla ders konmaz. Kaçın: mümkünse konmaz, başka yol yoksa konabilir. “—” işaretli saatlerde o gün ders yoktur.
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-800 pt-4">
                    <p className="text-sm tabular-nums text-slate-300">
                      Açık saat <span className="font-semibold text-white">{acikSaat}</span>
                      <span className="text-slate-500"> / {acikSaat + kapaliSaat}</span>
                      <span className="mx-2 text-slate-600">·</span>
                      Haftalık ders yükü <span className={`font-semibold ${yetersiz ? "text-rose-300" : "text-white"}`}>{yuk}</span>
                    </p>
                    <div className="flex gap-2">
                      <Buton tur="hayalet" onClick={() => setTaslak(null)} disabled={!degisti || islem.mesgul}>
                        Vazgeç
                      </Buton>
                      <Buton tur="birincil" onClick={zamanKaydet} disabled={!degisti || islem.mesgul}>
                        Zaman tablosunu kaydet
                      </Buton>
                    </div>
                  </div>

                  {yetersiz && (
                    <div className="rounded-lg border border-rose-500/30 bg-rose-950/40 px-4 py-3 text-sm text-rose-200">
                      Ders yükü ({yuk} saat) açık saatten ({acikSaat}) fazla; bu öğretmen için program çıkmaz.
                    </div>
                  )}
                </div>
              </Panel>

              {ogretmenHatalari.length > 0 && (
                <Bildirim tur="uyari">
                  <p className="font-medium">Bu öğretmenle ilgili uyarılar</p>
                  <ul className="mt-1.5 list-disc pl-5">
                    {ogretmenHatalari.map((h) => (
                      <li key={h}>{h}</li>
                    ))}
                  </ul>
                </Bildirim>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
