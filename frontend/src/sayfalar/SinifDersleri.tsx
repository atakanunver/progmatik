// Adım 5: sınıf tanımı ve sınıfta okutulan dersler (ders + haftalık dağılım + derslik). Öğretmen adım 6'da atanır.
import { useState } from "react";
import { dagilimToplam, kayitEkle, kayitGuncelle, kayitSil, type Atama } from "../api";
import { Alan, Bildirim, BosDurum, Buton, Girdi, Panel, PanelBaslik, Rozet, SayfaBaslik, Secim, useIslem, YukCubugu } from "../ui";
import { toplamlar, useVeri } from "../veri";
import { baglantiTikla } from "../yonlendir";

const HIZLI_DAGILIMLAR = ["1", "2", "2+1", "2+2", "2+2+1", "2+2+2", "2+2+2+2"];

type SinifTaslak = { ad: string; seviye: string };
type DuzenTaslak = { dagilim: string; derslik_id: string };
type AtamaTaslak = DuzenTaslak & { ders_id: string };

const sinifAlanlari = (t: SinifTaslak) => ({ ad: t.ad.trim(), seviye: t.seviye ? Number(t.seviye) : null });
const bosluksuz = (dagilim: string) => dagilim.replace(/\s/g, "");

/** "2+2+1" -> genişliği saatle orantılı bloklar ve yanında metin */
function DagilimBloklari({ dagilim }: { dagilim: string }) {
  return (
    <div className="flex items-center gap-2">
      <div className="flex items-center gap-0.5" aria-hidden="true">
        {dagilim.split("+").map((parca, i) => (
          <span key={i} className="h-4 rounded-sm bg-indigo-400/70" style={{ width: `${Number(parca) * 12}px` }} />
        ))}
      </div>
      <span className="font-mono text-xs tabular-nums text-slate-300">{dagilim}</span>
    </div>
  );
}

function DagilimCipleri({ deger, sec }: { deger: string; sec: (d: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {HIZLI_DAGILIMLAR.map((d) => (
        <button
          key={d}
          type="button"
          onClick={() => sec(d)}
          aria-pressed={bosluksuz(deger) === d}
          className={[
            "h-8 min-w-9 rounded-md border px-2 font-mono text-xs tabular-nums transition-colors",
            "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400",
            bosluksuz(deger) === d
              ? "border-indigo-400/60 bg-indigo-500/15 text-indigo-200"
              : "border-slate-700 bg-slate-900 text-slate-300 hover:border-slate-500",
          ].join(" ")}
        >
          {d}
        </button>
      ))}
    </div>
  );
}

export default function SinifDersleri() {
  const { veri, yenile } = useVeri();
  const islem = useIslem();
  const [seciliId, setSeciliId] = useState<number | null>(null);
  const [yeniSinif, setYeniSinif] = useState<SinifTaslak>({ ad: "", seviye: "" });
  const [sinifDuzenle, setSinifDuzenle] = useState<SinifTaslak | null>(null);
  const [yeni, setYeni] = useState<AtamaTaslak>({ ders_id: "", dagilim: "", derslik_id: "" });
  const [duzenlenen, setDuzenlenen] = useState<{ id: number; t: DuzenTaslak } | null>(null);

  if (!veri) return <p className="text-sm text-slate-400">Yükleniyor…</p>;

  const { sinif: sinifSaat, izgara } = toplamlar(veri);
  const sinif = veri.siniflar.find((s) => s.id === seciliId) ?? veri.siniflar[0];
  const sira = sinif ? veri.siniflar.indexOf(sinif) : -1;
  const dersAdi = (id: number) => veri.dersler.find((d) => d.id === id)?.ad ?? "?";
  const derslikAdi = (id: number | null) => veri.derslikler.find((d) => d.id === id)?.ad;
  const ogretmenAdi = (id: number | null) => veri.ogretmenler.find((o) => o.id === id)?.ad;
  const satirlar: Atama[] = sinif ? veri.atamalar.filter((a) => a.sinif_id === sinif.id) : [];
  const toplam = sinif ? sinifSaat[sinif.id] || 0 : 0;
  const yeniToplam = dagilimToplam(yeni.dagilim);
  const dersSinifta = yeni.ders_id !== "" && satirlar.some((a) => a.ders_id === Number(yeni.ders_id));

  function sec(id: number) {
    setSeciliId(id);
    setSinifDuzenle(null);
    setDuzenlenen(null);
    setYeni({ ders_id: "", dagilim: "", derslik_id: "" });
    islem.setMesaj(null);
  }

  async function sinifEkle(e: React.FormEvent) {
    e.preventDefault();
    let kayit: { id: number } | undefined;
    const ok = await islem.calistir(async () => {
      kayit = await kayitEkle("sinif", sinifAlanlari(yeniSinif));
    }, `“${yeniSinif.ad.trim()}” sınıfı eklendi.`);
    if (!ok) return;
    setYeniSinif({ ad: "", seviye: "" });
    await yenile();
    if (kayit) sec(kayit.id);
  }
  async function sinifKaydet() {
    if (!sinif || !sinifDuzenle) return;
    if (await islem.calistir(() => kayitGuncelle("sinif", sinif.id, sinifAlanlari(sinifDuzenle)), "Sınıf güncellendi.")) {
      setSinifDuzenle(null);
      await yenile();
    }
  }
  async function sinifSil() {
    if (!sinif || !window.confirm(`“${sinif.ad}” sınıfı silinsin mi?`)) return;
    if (await islem.calistir(() => kayitSil("sinif", sinif.id), `“${sinif.ad}” silindi.`)) {
      setSeciliId(null);
      await yenile();
    }
  }

  function dersSec(deger: string) {
    const ders = veri!.dersler.find((d) => d.id === Number(deger));
    setYeni({ ...yeni, ders_id: deger, derslik_id: ders?.derslik_id ? String(ders.derslik_id) : "" });
  }
  async function dersEkle(e: React.FormEvent) {
    e.preventDefault();
    if (!sinif || yeniToplam === null || !yeni.ders_id) return;
    const ad = dersAdi(Number(yeni.ders_id));
    const ok = await islem.calistir(
      () =>
        kayitEkle("atama", {
          sinif_id: sinif.id,
          ders_id: Number(yeni.ders_id),
          dagilim: bosluksuz(yeni.dagilim),
          derslik_id: yeni.derslik_id ? Number(yeni.derslik_id) : null,
          ogretmen_id: null,
        }),
      `${sinif.ad} sınıfına “${ad}” eklendi.`,
    );
    if (ok) {
      setYeni({ ders_id: "", dagilim: "", derslik_id: "" });
      await yenile();
    }
  }
  async function atamaKaydet() {
    if (!duzenlenen) return;
    const ok = await islem.calistir(
      () =>
        kayitGuncelle("atama", duzenlenen.id, {
          dagilim: bosluksuz(duzenlenen.t.dagilim),
          derslik_id: duzenlenen.t.derslik_id ? Number(duzenlenen.t.derslik_id) : null,
        }),
      "Ders güncellendi.",
    );
    if (ok) {
      setDuzenlenen(null);
      await yenile();
    }
  }
  async function atamaSil(a: Atama) {
    if (!window.confirm(`${sinif?.ad} sınıfından “${dersAdi(a.ders_id)}” çıkarılsın mı?`)) return;
    if (await islem.calistir(() => kayitSil("atama", a.id), "Ders sınıftan çıkarıldı.")) await yenile();
  }

  const derslikSecimi = (deger: string, degis: (v: string) => void) => (
    <Secim value={deger} onChange={(e) => degis(e.target.value)} aria-label="Derslik">
      <option value="">Sınıfın kendi dersliği</option>
      {veri.derslikler.map((d) => (
        <option key={d.id} value={d.id}>
          {d.ad}
        </option>
      ))}
    </Secim>
  );

  return (
    <div className="flex flex-col gap-6">
      <SayfaBaslik
        no={5}
        baslik="Sınıfta okutulan dersler"
        aciklama="Sınıfları burada tanımlayın, her sınıfa okutulacak dersleri ve haftalık dağılımını girin. Dağılım “2+2+1” gibi yazılır: her parça tek seferde işlenen 1-3 saatlik bir ders bloğudur. Öğretmenler bir sonraki adımda atanır."
      />

      {islem.mesaj && <Bildirim tur={islem.mesaj.tur}>{islem.mesaj.metin}</Bildirim>}

      <div className="grid gap-6 lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start">
        <Panel>
          <PanelBaslik baslik={`Sınıflar · ${veri.siniflar.length}`} />
          {veri.siniflar.length === 0 ? (
            <div className="p-4">
              <BosDurum>Henüz sınıf yok. Aşağıdan ilk sınıfı ekleyin.</BosDurum>
            </div>
          ) : (
            <ul className="flex max-h-72 flex-col gap-1 overflow-y-auto p-2 lg:max-h-[60vh]">
              {veri.siniflar.map((s) => {
                const t = sinifSaat[s.id] || 0;
                const secili = sinif?.id === s.id;
                return (
                  <li key={s.id}>
                    <button
                      type="button"
                      onClick={() => sec(s.id)}
                      aria-pressed={secili}
                      className={[
                        "flex w-full flex-col gap-1.5 rounded-lg px-3 py-2.5 text-left transition-colors",
                        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400",
                        secili ? "bg-slate-800" : "hover:bg-slate-800/50",
                      ].join(" ")}
                    >
                      <span className="flex items-baseline justify-between gap-2">
                        <span className="font-medium text-slate-100">{s.ad}</span>
                        <span
                          className={`text-xs tabular-nums ${t > izgara ? "text-rose-300" : t === izgara ? "text-emerald-300" : "text-slate-400"}`}
                        >
                          {t} / {izgara}
                        </span>
                      </span>
                      <YukCubugu dolu={t} toplam={izgara} />
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
          <form onSubmit={sinifEkle} className="flex flex-col gap-3 border-t border-slate-800 p-4">
            <p className="text-xs font-medium text-slate-400">Yeni sınıf</p>
            <div className="grid grid-cols-[minmax(0,1fr)_88px] gap-3">
              <Alan etiket="Sınıf adı">
                <Girdi value={yeniSinif.ad} onChange={(e) => setYeniSinif({ ...yeniSinif, ad: e.target.value })} placeholder="ör. 9-A" required />
              </Alan>
              <Alan etiket="Seviye">
                <Girdi
                  type="number"
                  inputMode="numeric"
                  min={9}
                  max={12}
                  value={yeniSinif.seviye}
                  onChange={(e) => setYeniSinif({ ...yeniSinif, seviye: e.target.value })}
                  placeholder="9-12"
                  className="tabular-nums"
                />
              </Alan>
            </div>
            <Buton tur="birincil" type="submit" disabled={islem.mesgul || !yeniSinif.ad.trim()}>
              Sınıf ekle
            </Buton>
          </form>
        </Panel>

        {!sinif ? (
          <Panel>
            <div className="p-5">
              <BosDurum>Ders eklemek için önce bir sınıf tanımlayın.</BosDurum>
            </div>
          </Panel>
        ) : (
          <div className="flex min-w-0 flex-col gap-6">
            <Panel>
              <div className="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                {sinifDuzenle ? (
                  <div className="flex flex-wrap items-end gap-3">
                    <Alan etiket="Sınıf adı">
                      <Girdi value={sinifDuzenle.ad} onChange={(e) => setSinifDuzenle({ ...sinifDuzenle, ad: e.target.value })} className="w-32" />
                    </Alan>
                    <Alan etiket="Seviye">
                      <Girdi
                        type="number"
                        inputMode="numeric"
                        min={9}
                        max={12}
                        value={sinifDuzenle.seviye}
                        onChange={(e) => setSinifDuzenle({ ...sinifDuzenle, seviye: e.target.value })}
                        className="w-20 tabular-nums"
                      />
                    </Alan>
                    <Buton tur="birincil" onClick={sinifKaydet} disabled={islem.mesgul || !sinifDuzenle.ad.trim()}>
                      Kaydet
                    </Buton>
                    <Buton tur="hayalet" onClick={() => setSinifDuzenle(null)}>
                      Vazgeç
                    </Buton>
                  </div>
                ) : (
                  <>
                    <div className="min-w-0">
                      <h2 className="text-lg font-semibold text-white">{sinif.ad}</h2>
                      <p className="text-xs text-slate-400">{sinif.seviye ? `${sinif.seviye}. sınıf seviyesi` : "Seviye girilmemiş"}</p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1">
                      <Buton
                        tur="hayalet"
                        onClick={() => setSinifDuzenle({ ad: sinif.ad, seviye: sinif.seviye ? String(sinif.seviye) : "" })}
                      >
                        Adı / seviyeyi düzenle
                      </Buton>
                      <Buton
                        tur="tehlike"
                        onClick={sinifSil}
                        disabled={islem.mesgul || satirlar.length > 0}
                        title={satirlar.length ? "Sınıfta ders var; önce dersleri çıkarın" : undefined}
                      >
                        Sınıfı sil
                      </Buton>
                    </div>
                  </>
                )}
              </div>
            </Panel>

            <Panel>
              <PanelBaslik baslik={`Dersler · ${satirlar.length}`} />
              {satirlar.length === 0 ? (
                <div className="p-5">
                  <BosDurum>Bu sınıfa henüz ders eklenmedi. Aşağıdan ekleyin.</BosDurum>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[760px] text-sm">
                    <thead>
                      <tr className="text-left text-xs text-slate-500">
                        <th className="px-5 py-2.5 font-normal">Ders</th>
                        <th className="px-3 py-2.5 font-normal">Dağılım</th>
                        <th className="px-3 py-2.5 text-right font-normal">Haftalık saat</th>
                        <th className="px-3 py-2.5 font-normal">Derslik</th>
                        <th className="px-3 py-2.5 font-normal">Öğretmen</th>
                        <th className="w-40 px-5 py-2.5" />
                      </tr>
                    </thead>
                    <tbody>
                      {satirlar.map((a) => {
                        const t = duzenlenen?.id === a.id ? duzenlenen.t : null;
                        const degis = (alan: Partial<DuzenTaslak>) => t && setDuzenlenen({ id: a.id, t: { ...t, ...alan } });
                        const satirToplam = dagilimToplam(a.dagilim) ?? 0;
                        const ogretmen = ogretmenAdi(a.ogretmen_id);
                        return (
                          <tr key={a.id} className="border-t border-slate-800/80 align-middle hover:bg-slate-800/20">
                            <td className="px-5 py-2.5 text-slate-100">{dersAdi(a.ders_id)}</td>
                            <td className="px-3 py-2.5">
                              {t ? (
                                <div className="flex min-w-[220px] flex-col gap-2">
                                  <Girdi
                                    value={t.dagilim}
                                    onChange={(e) => degis({ dagilim: e.target.value })}
                                    placeholder="2+2+1"
                                    className="font-mono"
                                    aria-label="Dağılım"
                                  />
                                  <DagilimCipleri deger={t.dagilim} sec={(d) => degis({ dagilim: d })} />
                                </div>
                              ) : (
                                <DagilimBloklari dagilim={a.dagilim} />
                              )}
                            </td>
                            <td className="px-3 py-2.5 text-right tabular-nums text-slate-300">
                              {t ? (dagilimToplam(t.dagilim) ?? "—") : satirToplam}
                            </td>
                            <td className="px-3 py-2.5 text-slate-300">
                              {t ? (
                                derslikSecimi(t.derslik_id, (v) => degis({ derslik_id: v }))
                              ) : (
                                (derslikAdi(a.derslik_id) ?? <span className="text-slate-500">Sınıfın kendi dersliği</span>)
                              )}
                            </td>
                            <td className="px-3 py-2.5">
                              {ogretmen ? (
                                <span className="text-slate-200">{ogretmen}</span>
                              ) : (
                                <a href="/dagitim" onClick={baglantiTikla} title="Adım 6: öğretmen ata">
                                  <Rozet tur="uyari">Atanmamış</Rozet>
                                </a>
                              )}
                            </td>
                            <td className="px-5 py-2.5">
                              <div className="flex justify-end gap-1">
                                {t ? (
                                  <>
                                    <Buton tur="birincil" onClick={atamaKaydet} disabled={islem.mesgul || dagilimToplam(t.dagilim) === null}>
                                      Kaydet
                                    </Buton>
                                    <Buton tur="hayalet" onClick={() => setDuzenlenen(null)}>
                                      Vazgeç
                                    </Buton>
                                  </>
                                ) : (
                                  <>
                                    <Buton
                                      tur="hayalet"
                                      onClick={() =>
                                        setDuzenlenen({ id: a.id, t: { dagilim: a.dagilim, derslik_id: a.derslik_id ? String(a.derslik_id) : "" } })
                                      }
                                    >
                                      Düzenle
                                    </Buton>
                                    <Buton tur="hayalet" className="hover:text-rose-300" onClick={() => atamaSil(a)} disabled={islem.mesgul}>
                                      Sil
                                    </Buton>
                                  </>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
              <div
                className={[
                  "flex flex-wrap items-center justify-between gap-2 border-t border-slate-800 px-5 py-3 text-sm",
                  toplam > izgara ? "text-rose-300" : toplam < izgara ? "text-amber-300" : "text-emerald-300",
                ].join(" ")}
              >
                <span className="tabular-nums">
                  {toplam} / {izgara} saat
                </span>
                {toplam > izgara && <span>{toplam - izgara} saat fazla; sınıf haftalık ızgaraya sığmaz</span>}
                {toplam < izgara && <span>{izgara - toplam} saat boş kalır, bazı günler erken biter</span>}
                {toplam === izgara && <span>Haftalık ızgara tam dolu</span>}
              </div>
            </Panel>

            <Panel>
              <PanelBaslik baslik={`${sinif.ad} sınıfına ders ekle`} />
              <form onSubmit={dersEkle} className="flex flex-col gap-4 p-5">
                <div className="grid gap-4 sm:grid-cols-2">
                  <Alan etiket="Ders">
                    <Secim value={yeni.ders_id} onChange={(e) => dersSec(e.target.value)} required>
                      <option value="">Ders seçin</option>
                      {veri.dersler.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.ad}
                        </option>
                      ))}
                    </Secim>
                  </Alan>
                  <Alan etiket="Derslik">{derslikSecimi(yeni.derslik_id, (v) => setYeni({ ...yeni, derslik_id: v }))}</Alan>
                </div>
                <Alan
                  etiket="Haftalık dağılım"
                  ipucu={
                    yeni.dagilim && yeniToplam === null
                      ? "Her parça 1-3 saat olmalı, ör. 2+2+1"
                      : yeniToplam !== null
                        ? `Haftada ${yeniToplam} saat`
                        : "Parçaları + ile ayırın, ör. 2+2+1"
                  }
                >
                  <Girdi
                    value={yeni.dagilim}
                    onChange={(e) => setYeni({ ...yeni, dagilim: e.target.value })}
                    placeholder="2+2+1"
                    className="max-w-xs font-mono"
                  />
                </Alan>
                <DagilimCipleri deger={yeni.dagilim} sec={(d) => setYeni({ ...yeni, dagilim: d })} />
                {dersSinifta && (
                  <Bildirim tur="bilgi">
                    Bu ders sınıfta zaten var; ikinci satır bölünmüş ders olur (iki öğretmen, ör. 5+5).
                  </Bildirim>
                )}
                <div>
                  <Buton
                    tur="birincil"
                    type="submit"
                    disabled={islem.mesgul || !yeni.ders_id || yeniToplam === null}
                    title={yeniToplam === null ? "Geçerli bir dağılım girin (ör. 2+2+1)" : undefined}
                  >
                    Ekle
                  </Buton>
                </div>
              </form>
            </Panel>

            <div className="flex items-center justify-between gap-2">
              <Buton tur="ikincil" onClick={() => sec(veri.siniflar[sira - 1].id)} disabled={sira <= 0}>
                ← Önceki sınıf
              </Buton>
              <Buton tur="ikincil" onClick={() => sec(veri.siniflar[sira + 1].id)} disabled={sira >= veri.siniflar.length - 1}>
                Sonraki sınıf →
              </Buton>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
