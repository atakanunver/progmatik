// Adım 2: ortak derslik tanımı. Sınıfın kendi dersliği tanımlanmaz; yalnız lab, spor salonu gibi paylaşılan yerler.
import { useState } from "react";
import { dagilimToplam, kayitEkle, kayitGuncelle, kayitSil, type Derslik } from "../api";
import { Alan, Bildirim, BosDurum, Buton, Girdi, Panel, PanelBaslik, SayfaBaslik, useIslem, YukCubugu } from "../ui";
import { toplamlar, useVeri } from "../veri";

type Taslak = { ad: string; kisa_ad: string; kapasite: string };
const bosTaslak: Taslak = { ad: "", kisa_ad: "", kapasite: "1" };
const kapasiteGecerli = (t: Taslak) => /^\d+$/.test(t.kapasite) && Number(t.kapasite) >= 1 && Number(t.kapasite) <= 10;
const alanlar = (t: Taslak) => ({ ad: t.ad, kisa_ad: t.kisa_ad.trim(), kapasite: Number(t.kapasite) });

export default function Derslikler() {
  const { veri, yenile } = useVeri();
  const islem = useIslem();
  const [yeni, setYeni] = useState<Taslak>(bosTaslak);
  const [duzenlenen, setDuzenlenen] = useState<{ id: number; t: Taslak } | null>(null);

  if (!veri) return <p className="text-sm text-slate-400">Yükleniyor…</p>;
  const izgara = toplamlar(veri).izgara;
  const kullanim = (d: Derslik) => {
    const atamalar = veri.atamalar.filter((a) => a.derslik_id === d.id);
    return {
      ders: veri.dersler.filter((x) => x.derslik_id === d.id).length,
      atama: atamalar.length,
      saat: atamalar.reduce((t, a) => t + (dagilimToplam(a.dagilim) ?? 0), 0),
    };
  };

  async function ekle(e: React.FormEvent) {
    e.preventDefault();
    if (await islem.calistir(() => kayitEkle("derslik", alanlar(yeni)), `“${yeni.ad.trim()}” eklendi.`)) {
      setYeni(bosTaslak);
      await yenile();
    }
  }
  async function kaydet() {
    if (!duzenlenen) return;
    if (await islem.calistir(() => kayitGuncelle("derslik", duzenlenen.id, alanlar(duzenlenen.t)), "Derslik güncellendi.")) {
      setDuzenlenen(null);
      await yenile();
    }
  }
  async function sil(d: Derslik) {
    if (!window.confirm(`“${d.ad}” dersliği silinsin mi?`)) return;
    if (await islem.calistir(() => kayitSil("derslik", d.id), `“${d.ad}” silindi.`)) await yenile();
  }

  return (
    <div className="flex flex-col gap-6">
      <SayfaBaslik
        no={2}
        baslik="Derslik tanımı"
        aciklama="Burada yalnız ORTAK derslikler tanımlanır: laboratuvar, spor salonu, bilgisayar sınıfı gibi. Sınıfın kendi dersliği tanımlanmaz. Çözücü bir derslikte aynı saatte kapasiteden fazla ders koymaz."
      />

      <Panel>
        <PanelBaslik baslik="Yeni derslik" />
        <form onSubmit={ekle} className="grid gap-4 p-5 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.2fr)_auto] sm:items-end">
          <Alan etiket="Derslik adı">
            <Girdi value={yeni.ad} onChange={(e) => setYeni({ ...yeni, ad: e.target.value })} placeholder="ör. Fizik laboratuvarı" required />
          </Alan>
          <Alan etiket="Kısa ad">
            <Girdi value={yeni.kisa_ad} onChange={(e) => setYeni({ ...yeni, kisa_ad: e.target.value })} placeholder="FİZ-LAB" maxLength={8} />
          </Alan>
          <Alan etiket="Aynı saatte kaç sınıf" ipucu="1 ile 10 arası">
            <Girdi
              type="number"
              inputMode="numeric"
              min={1}
              max={10}
              step={1}
              value={yeni.kapasite}
              onChange={(e) => setYeni({ ...yeni, kapasite: e.target.value })}
              className="tabular-nums"
              required
            />
          </Alan>
          <Buton tur="birincil" type="submit" disabled={islem.mesgul || !yeni.ad.trim() || !kapasiteGecerli(yeni)}>
            Ekle
          </Buton>
        </form>
      </Panel>

      {islem.mesaj && <Bildirim tur={islem.mesaj.tur}>{islem.mesaj.metin}</Bildirim>}

      <Panel>
        <PanelBaslik
          baslik={`Derslikler · ${veri.derslikler.length}`}
          aciklama={izgara ? `Doluluk: haftalık saat / (kapasite × ${izgara} ızgara saati)` : "Doluluk için önce günlük ders sayılarını girin."}
        />
        {veri.derslikler.length === 0 ? (
          <div className="p-5">
            <BosDurum>Henüz ortak derslik yok. Sınıflar yalnız kendi dersliğinde ders görecekse hiç eklemeyebilirsiniz.</BosDurum>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500">
                  <th className="px-5 py-2.5 font-normal">Derslik</th>
                  <th className="px-3 py-2.5 font-normal">Kısa ad</th>
                  <th className="px-3 py-2.5 text-right font-normal">Kapasite</th>
                  <th className="px-3 py-2.5 text-right font-normal">Varsayılan ders</th>
                  <th className="px-3 py-2.5 text-right font-normal">Sınıf dersi</th>
                  <th className="px-3 py-2.5 text-right font-normal">Haftalık saat</th>
                  <th className="w-40 px-3 py-2.5 font-normal">Doluluk</th>
                  <th className="w-40 px-5 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {veri.derslikler.map((d) => {
                  const k = kullanim(d);
                  const t = duzenlenen?.id === d.id ? duzenlenen.t : null;
                  const degis = (alan: Partial<Taslak>) => t && setDuzenlenen({ id: d.id, t: { ...t, ...alan } });
                  const bagli = k.ders + k.atama > 0;
                  const sigan = d.kapasite * izgara;
                  const asim = k.saat > sigan;
                  return (
                    <tr key={d.id} className="border-t border-slate-800/80 align-middle hover:bg-slate-800/20">
                      <td className="px-5 py-2.5">
                        {t ? <Girdi value={t.ad} onChange={(e) => degis({ ad: e.target.value })} aria-label="Derslik adı" /> : <span className="text-slate-100">{d.ad}</span>}
                      </td>
                      <td className="px-3 py-2.5">
                        {t ? (
                          <Girdi value={t.kisa_ad} onChange={(e) => degis({ kisa_ad: e.target.value })} maxLength={8} aria-label="Kısa ad" />
                        ) : (
                          <span className="font-mono text-xs text-slate-300">{d.kisa_ad || "—"}</span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-slate-300">
                        {t ? (
                          <Girdi
                            type="number"
                            inputMode="numeric"
                            min={1}
                            max={10}
                            step={1}
                            value={t.kapasite}
                            onChange={(e) => degis({ kapasite: e.target.value })}
                            className="w-20 text-right tabular-nums"
                            aria-label="Aynı saatte kaç sınıf"
                          />
                        ) : (
                          d.kapasite
                        )}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-slate-300">{k.ders || "—"}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-slate-300">{k.atama || "—"}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-slate-300">{k.saat || "—"}</td>
                      <td className="px-3 py-2.5">
                        {sigan ? (
                          <div className="flex flex-col gap-1">
                            <YukCubugu dolu={k.saat} toplam={sigan} />
                            <span className={`text-right text-xs tabular-nums ${asim ? "text-rose-300" : "text-slate-400"}`}>
                              {k.saat}/{sigan}
                            </span>
                          </div>
                        ) : (
                          <span className="text-slate-500">—</span>
                        )}
                      </td>
                      <td className="px-5 py-2.5">
                        <div className="flex justify-end gap-1">
                          {t ? (
                            <>
                              <Buton tur="birincil" onClick={kaydet} disabled={islem.mesgul || !t.ad.trim() || !kapasiteGecerli(t)}>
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
                                onClick={() => setDuzenlenen({ id: d.id, t: { ad: d.ad, kisa_ad: d.kisa_ad, kapasite: String(d.kapasite) } })}
                              >
                                Düzenle
                              </Buton>
                              <Buton
                                tur="hayalet"
                                className="hover:text-rose-300"
                                onClick={() => sil(d)}
                                disabled={bagli}
                                title={bagli ? "Bu derslik derslere veya sınıf derslerine bağlı; önce bağlantıları kaldırın" : undefined}
                              >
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
      </Panel>
    </div>
  );
}
