// Adım 1: ders tanımı. Ad, kısa ad (çizelgede görünen) ve isteğe bağlı varsayılan ortak derslik.
import { useState } from "react";
import { kayitEkle, kayitGuncelle, kayitSil, type Ders } from "../api";
import { Alan, Bildirim, BosDurum, Buton, Girdi, Panel, PanelBaslik, SayfaBaslik, Secim, useIslem } from "../ui";
import { useVeri } from "../veri";

type Taslak = { ad: string; kisa_ad: string; derslik_id: string };
const bosTaslak: Taslak = { ad: "", kisa_ad: "", derslik_id: "" };
const alanlar = (t: Taslak) => ({ ad: t.ad, kisa_ad: t.kisa_ad.trim(), derslik_id: t.derslik_id ? Number(t.derslik_id) : null });

export default function Dersler() {
  const { veri, yenile } = useVeri();
  const islem = useIslem();
  const [yeni, setYeni] = useState<Taslak>(bosTaslak);
  const [duzenlenen, setDuzenlenen] = useState<{ id: number; t: Taslak } | null>(null);
  const [ara, setAra] = useState("");

  if (!veri) return <p className="text-sm text-slate-400">Yükleniyor…</p>;
  const derslikAdi = (id: number | null) => veri.derslikler.find((d) => d.id === id)?.ad;
  const kullanim = (d: Ders) => {
    const l = veri.atamalar.filter((a) => a.ders_id === d.id);
    return { sinif: new Set(l.map((a) => a.sinif_id)).size, saat: l.reduce((t, a) => t + a.dagilim.split("+").reduce((s, p) => s + Number(p), 0), 0) };
  };
  const liste = veri.dersler.filter((d) => `${d.ad} ${d.kisa_ad}`.toLocaleLowerCase("tr").includes(ara.toLocaleLowerCase("tr")));

  async function ekle(e: React.FormEvent) {
    e.preventDefault();
    if (await islem.calistir(() => kayitEkle("ders", alanlar(yeni)), `“${yeni.ad.trim()}” eklendi.`)) {
      setYeni(bosTaslak);
      await yenile();
    }
  }
  async function kaydet() {
    if (!duzenlenen) return;
    if (await islem.calistir(() => kayitGuncelle("ders", duzenlenen.id, alanlar(duzenlenen.t)), "Ders güncellendi.")) {
      setDuzenlenen(null);
      await yenile();
    }
  }
  async function sil(d: Ders) {
    if (!window.confirm(`“${d.ad}” dersi silinsin mi?`)) return;
    if (await islem.calistir(() => kayitSil("ders", d.id), `“${d.ad}” silindi.`)) await yenile();
  }

  const derslikSecimi = (deger: string, degis: (v: string) => void) => (
    <Secim value={deger} onChange={(e) => degis(e.target.value)} aria-label="Varsayılan derslik">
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
        no={1}
        baslik="Ders tanımı"
        aciklama="Okulda okutulan dersler. Kısa ad çizelgelerde ve raporlarda görünür. Lab veya spor salonu gibi ortak bir derslikte işlenen derse varsayılan derslik seçin; sınıfa ders eklerken bu derslik önerilir."
      />

      <Panel>
        <PanelBaslik baslik="Yeni ders" />
        <form onSubmit={ekle} className="grid gap-4 p-5 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.5fr)_auto] sm:items-end">
          <Alan etiket="Ders adı">
            <Girdi value={yeni.ad} onChange={(e) => setYeni({ ...yeni, ad: e.target.value })} placeholder="ör. Fizik" required />
          </Alan>
          <Alan etiket="Kısa ad">
            <Girdi value={yeni.kisa_ad} onChange={(e) => setYeni({ ...yeni, kisa_ad: e.target.value })} placeholder="FİZ" maxLength={8} />
          </Alan>
          <Alan etiket="Varsayılan derslik">{derslikSecimi(yeni.derslik_id, (v) => setYeni({ ...yeni, derslik_id: v }))}</Alan>
          <Buton tur="birincil" type="submit" disabled={islem.mesgul || !yeni.ad.trim()}>
            Ekle
          </Buton>
        </form>
      </Panel>

      {islem.mesaj && <Bildirim tur={islem.mesaj.tur}>{islem.mesaj.metin}</Bildirim>}

      <Panel>
        <PanelBaslik
          baslik={`Dersler · ${veri.dersler.length}`}
          sag={<Girdi value={ara} onChange={(e) => setAra(e.target.value)} placeholder="Ara" className="w-48" aria-label="Derslerde ara" />}
        />
        {liste.length === 0 ? (
          <div className="p-5">
            <BosDurum>{veri.dersler.length ? "Aramaya uyan ders yok." : "Henüz ders yok. Yukarıdan ilk dersi ekleyin."}</BosDurum>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500">
                  <th className="px-5 py-2.5 font-normal">Ders</th>
                  <th className="px-3 py-2.5 font-normal">Kısa ad</th>
                  <th className="px-3 py-2.5 font-normal">Varsayılan derslik</th>
                  <th className="px-3 py-2.5 text-right font-normal">Sınıf</th>
                  <th className="px-3 py-2.5 text-right font-normal">Haftalık saat</th>
                  <th className="w-40 px-5 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {liste.map((d) => {
                  const k = kullanim(d);
                  const t = duzenlenen?.id === d.id ? duzenlenen.t : null;
                  const degis = (alan: Partial<Taslak>) => t && setDuzenlenen({ id: d.id, t: { ...t, ...alan } });
                  return (
                    <tr key={d.id} className="border-t border-slate-800/80 align-middle hover:bg-slate-800/20">
                      <td className="px-5 py-2.5">
                        {t ? <Girdi value={t.ad} onChange={(e) => degis({ ad: e.target.value })} aria-label="Ders adı" /> : <span className="text-slate-100">{d.ad}</span>}
                      </td>
                      <td className="px-3 py-2.5">
                        {t ? <Girdi value={t.kisa_ad} onChange={(e) => degis({ kisa_ad: e.target.value })} maxLength={8} aria-label="Kısa ad" /> : <span className="font-mono text-xs text-slate-300">{d.kisa_ad || "—"}</span>}
                      </td>
                      <td className="px-3 py-2.5 text-slate-400">
                        {t ? derslikSecimi(t.derslik_id, (v) => degis({ derslik_id: v })) : derslikAdi(d.derslik_id) || "—"}
                      </td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-slate-300">{k.sinif || "—"}</td>
                      <td className="px-3 py-2.5 text-right tabular-nums text-slate-300">{k.saat || "—"}</td>
                      <td className="px-5 py-2.5">
                        <div className="flex justify-end gap-1">
                          {t ? (
                            <>
                              <Buton tur="birincil" onClick={kaydet} disabled={islem.mesgul || !t.ad.trim()}>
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
                                onClick={() => setDuzenlenen({ id: d.id, t: { ad: d.ad, kisa_ad: d.kisa_ad, derslik_id: d.derslik_id ? String(d.derslik_id) : "" } })}
                              >
                                Düzenle
                              </Buton>
                              <Buton tur="hayalet" className="hover:text-rose-300" onClick={() => sil(d)} disabled={k.sinif > 0} title={k.sinif ? "Bu ders sınıflarda okutuluyor; önce sınıflardan çıkarın" : undefined}>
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
