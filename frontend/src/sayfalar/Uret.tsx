// Adım 7: program üretimi. Planlama öncesi kontrol, çözücü çalıştırma ve kayıtlı çözümlerin listesi.
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import { istek, postJson } from "../api";
import { Alan, Bildirim, BosDurum, Buton, Panel, PanelBaslik, Rozet, SayfaBaslik, Secim, useIslem } from "../ui";
import { useVeri } from "../veri";
import { baglantiTikla } from "../yonlendir";

type UretDurum = {
  calisiyor: boolean;
  gecen_sn?: number;
  sure_sn?: number;
  asama?: string;
  en_iyi?: number | null;
  cozum_sayisi?: number;
  cozum_id?: number;
  durum?: string;
  hata?: string;
  hatalar?: string[];
};
type CozumOzeti = { bos_toplam: number; kacin: number; sinir_asimi: number; ihlal: number; ihlaller?: string[] };
type Cozum = {
  id: number;
  ad: string;
  zaman: string;
  durum: string;
  sure_sn: number | null;
  ceza: number | null;
  ozet: CozumOzeti;
  yayinda: boolean;
};

const SURELER = [
  { sn: "60", ad: "1 dakika" },
  { sn: "120", ad: "2 dakika" },
  { sn: "300", ad: "5 dakika" },
  { sn: "600", ad: "10 dakika" },
];
const DURUM_ADLARI: Record<string, string> = { OPTIMAL: "Optimal", FEASIBLE: "Uygun", ELLE: "Elle" };
const BAGLANTI =
  "inline-flex h-9 shrink-0 items-center justify-center rounded-md px-3 text-sm font-medium text-slate-400 transition-colors " +
  "hover:bg-slate-800 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400";

/** "2026-11-14T13:48:07" -> "14.11.2026 13:48" */
function tarihBicim(zaman: string) {
  const m = zaman.match(/^(\d{4})-(\d\d)-(\d\d)[T ](\d\d):(\d\d)/);
  return m ? `${m[3]}.${m[2]}.${m[1]} ${m[4]}:${m[5]}` : zaman;
}

const sureBicim = (sn: number | null) => (sn === null ? "—" : `${Math.round(sn)} sn`);
const cezaBicim = (ceza: number | null | undefined) => (ceza === null || ceza === undefined ? "—" : ceza.toLocaleString("tr-TR"));

export default function Uret() {
  const { veri, yenile } = useVeri();
  const islem = useIslem();
  const [sure, setSure] = useState("120");
  const [durum, setDurum] = useState<UretDurum | null>(null);
  const [cozumler, setCozumler] = useState<Cozum[] | null>(null);
  const [hata, setHata] = useState<string | null>(null);
  const [kontrolde, setKontrolde] = useState(false);
  const [acikIhlal, setAcikIhlal] = useState<number | null>(null);
  const sayfaAcik = useRef(true);
  const calisiyordu = useRef(false);

  const cozumleriYukle = useCallback(async () => {
    try {
      const liste = await istek<Cozum[]>("/api/cozumler");
      if (sayfaAcik.current) setCozumler(liste);
    } catch (e) {
      if (sayfaAcik.current) setHata((e as Error).message);
    }
  }, []);

  const sorgula = useCallback(async () => {
    try {
      const d = await istek<UretDurum>("/api/uret/durum");
      if (!sayfaAcik.current) return;
      setDurum(d);
      setHata(null);
      // Çalışırken bitti: yeni çözüm listeye düşmüş olabilir.
      if (calisiyordu.current && !d.calisiyor) void cozumleriYukle();
      calisiyordu.current = d.calisiyor;
    } catch (e) {
      if (sayfaAcik.current) setHata((e as Error).message);
    }
  }, [cozumleriYukle]);

  // Sayfa açılınca bir kez sorgula; üretim sürüyorsa aşağıdaki aralık izlemeyi sürdürür.
  useEffect(() => {
    sayfaAcik.current = true;
    void sorgula();
    void cozumleriYukle();
    return () => {
      sayfaAcik.current = false;
    };
  }, [sorgula, cozumleriYukle]);

  const calisiyor = durum?.calisiyor === true;
  useEffect(() => {
    if (!calisiyor) return;
    const sayac = window.setInterval(() => void sorgula(), 1000);
    return () => window.clearInterval(sayac);
  }, [calisiyor, sorgula]);

  async function baslat() {
    const basladi = await islem.calistir(() => postJson("/api/uret/baslat", { sure_sn: Number(sure) }));
    if (!basladi) return;
    calisiyordu.current = true;
    setDurum({ calisiyor: true, gecen_sn: 0, sure_sn: Number(sure), asama: "hazırlanıyor", en_iyi: null, cozum_sayisi: 0 });
  }
  async function durdur() {
    if (await islem.calistir(() => postJson("/api/uret/durdur"))) await sorgula();
  }
  async function yenidenKontrol() {
    setKontrolde(true);
    await yenile();
    setKontrolde(false);
  }
  async function yayinla(c: Cozum) {
    if (!window.confirm(`Bu çözüm yayınlanacak ve Farabi çıktı dosyaları yazılacak.\n\nÇözüm #${c.id}: ${c.ad}`)) return;
    if (await islem.calistir(() => postJson(`/api/cozum/${c.id}/yayinla`), `Çözüm #${c.id} yayınlandı.`)) await cozumleriYukle();
  }
  async function sil(c: Cozum) {
    if (!window.confirm(`Çözüm #${c.id} (${c.ad}) silinsin mi?`)) return;
    if (await islem.calistir(() => istek(`/api/cozum/${c.id}`, { method: "DELETE" }), `Çözüm #${c.id} silindi.`)) await cozumleriYukle();
  }

  if (!veri) return <p className="text-sm text-slate-400">Yükleniyor…</p>;
  const { hatalar, uyarilar } = veri.kontrol;
  const gecen = durum?.gecen_sn ?? 0;
  const toplamSure = durum?.sure_sn ?? 0;
  const yuzde = toplamSure ? Math.min(100, (gecen / toplamSure) * 100) : 0;

  return (
    <div className="flex flex-col gap-6">
      <SayfaBaslik
        no={7}
        baslik="Program üret"
        aciklama="Önce planlama öncesi kontrol temiz olmalı. Çözücü verilen süre boyunca daha iyi programlar arar; en iyi bulunan çözüm kaydedilir. Beğendiğiniz çözümü yayınlayarak Farabi çıktısı yapın."
      />

      <Panel>
        <PanelBaslik
          baslik="Planlama öncesi kontrol"
          sag={
            <Buton onClick={yenidenKontrol} disabled={kontrolde}>
              Yeniden kontrol et
            </Buton>
          }
        />
        <div className="flex flex-col gap-3 p-5">
          {hatalar.length > 0 && (
            <Bildirim tur="hata">
              <p className="font-medium">Hatalar giderilmeden üretim başlamaz.</p>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {hatalar.map((h) => (
                  <li key={h}>{h}</li>
                ))}
              </ul>
            </Bildirim>
          )}
          {uyarilar.length > 0 && (
            <details className="rounded-lg border border-amber-500/30 bg-amber-950/30 px-4 py-3 text-sm text-amber-200">
              <summary className="cursor-pointer font-medium">Uyarılar · {uyarilar.length}</summary>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {uyarilar.map((u) => (
                  <li key={u}>{u}</li>
                ))}
              </ul>
            </details>
          )}
          {hatalar.length === 0 && uyarilar.length === 0 && <Bildirim tur="tamam">Kontrol temiz: hata ya da uyarı yok.</Bildirim>}
          {hatalar.length === 0 && uyarilar.length > 0 && <p className="text-xs text-slate-400">Uyarılar üretimi engellemez.</p>}
        </div>
      </Panel>

      <Panel>
        <PanelBaslik baslik="Üretim" aciklama="Süre dolunca ya da Durdur'a basınca bulunan en iyi çözüm kaydedilir." />
        <div className="flex flex-col gap-5 p-5">
          <div className="flex flex-wrap items-end gap-3">
            <div className="w-44">
              <Alan etiket="Çözücü süresi">
                <Secim value={sure} onChange={(e) => setSure(e.target.value)} disabled={calisiyor}>
                  {SURELER.map((s) => (
                    <option key={s.sn} value={s.sn}>
                      {s.ad}
                    </option>
                  ))}
                </Secim>
              </Alan>
            </div>
            <Buton
              tur="birincil"
              onClick={baslat}
              disabled={hatalar.length > 0 || calisiyor || islem.mesgul}
              title={hatalar.length ? "Önce kontrol hatalarını giderin" : undefined}
            >
              Başlat
            </Buton>
            {calisiyor && (
              <Buton tur="tehlike" onClick={durdur} disabled={islem.mesgul}>
                Durdur
              </Buton>
            )}
          </div>

          {calisiyor && (
            <div className="flex flex-col gap-4">
              <div>
                <div className="mb-1.5 flex items-baseline justify-between text-xs text-slate-400">
                  <span>İlerleme</span>
                  <span className="tabular-nums">
                    {gecen} / {toplamSure} sn
                  </span>
                </div>
                <div
                  className="h-2 w-full overflow-hidden rounded-full bg-slate-800"
                  role="progressbar"
                  aria-valuemin={0}
                  aria-valuemax={toplamSure}
                  aria-valuenow={gecen}
                >
                  <div className="h-full rounded-full bg-indigo-400 transition-[width] duration-700" style={{ width: `${yuzde}%` }} />
                </div>
              </div>
              <dl className="grid grid-cols-3 gap-3 text-sm">
                <div className="min-w-0">
                  <dt className="text-xs text-slate-500">Aşama</dt>
                  <dd className="mt-0.5 truncate text-slate-100">{durum?.asama ?? "—"}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-xs text-slate-500">Bulunan çözüm</dt>
                  <dd className="mt-0.5 tabular-nums text-slate-100">{durum?.cozum_sayisi ?? 0}</dd>
                </div>
                <div className="min-w-0">
                  <dt className="text-xs text-slate-500">En iyi ceza</dt>
                  <dd className="mt-0.5 tabular-nums text-slate-100">{cezaBicim(durum?.en_iyi)}</dd>
                </div>
              </dl>
            </div>
          )}

          {!calisiyor && durum?.cozum_id !== undefined && (
            <Bildirim tur="tamam">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <span>
                  Çözüm #{durum.cozum_id} kaydedildi{durum.durum ? ` (${DURUM_ADLARI[durum.durum] ?? durum.durum})` : ""}.
                </span>
                <span className="flex gap-1">
                  <a href={`/duzenle/${durum.cozum_id}`} onClick={baglantiTikla} className={BAGLANTI}>
                    Düzenle
                  </a>
                  <a href={`/raporlar?cozum=${durum.cozum_id}`} onClick={baglantiTikla} className={BAGLANTI}>
                    Rapor
                  </a>
                </span>
              </div>
            </Bildirim>
          )}
          {!calisiyor && durum?.hata && (
            <Bildirim tur="hata">
              <p className="font-medium">{durum.hata}</p>
              {durum.hatalar && durum.hatalar.length > 0 && (
                <ul className="mt-2 list-disc space-y-1 pl-5">
                  {durum.hatalar.map((h) => (
                    <li key={h}>{h}</li>
                  ))}
                </ul>
              )}
            </Bildirim>
          )}
          {hata && <Bildirim tur="hata">{hata}</Bildirim>}
          {islem.mesaj && <Bildirim tur={islem.mesaj.tur}>{islem.mesaj.metin}</Bildirim>}
        </div>
      </Panel>

      <Panel>
        <PanelBaslik baslik={`Çözümler${cozumler ? ` · ${cozumler.length}` : ""}`} aciklama="Yeniden eskiye. İhlalli çözüm yayınlanamaz." />
        {!cozumler ? (
          <p className="p-5 text-sm text-slate-400">Yükleniyor…</p>
        ) : cozumler.length === 0 ? (
          <div className="p-5">
            <BosDurum>Henüz çözüm yok. Yukarıdan üretimi başlatın.</BosDurum>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-sm">
              <thead>
                <tr className="text-left text-xs text-slate-500">
                  <th className="px-5 py-2.5 text-right font-normal">#</th>
                  <th className="px-3 py-2.5 font-normal">Ad</th>
                  <th className="px-3 py-2.5 font-normal">Tarih</th>
                  <th className="px-3 py-2.5 font-normal">Durum</th>
                  <th className="px-3 py-2.5 text-right font-normal">Süre</th>
                  <th className="px-3 py-2.5 text-right font-normal">Ceza</th>
                  <th className="px-3 py-2.5 text-right font-normal">Boş saat</th>
                  <th className="px-3 py-2.5 text-right font-normal">Kaçın</th>
                  <th className="px-3 py-2.5 text-right font-normal">İhlal</th>
                  <th className="px-3 py-2.5 font-normal">Yayın</th>
                  <th className="px-5 py-2.5" />
                </tr>
              </thead>
              <tbody>
                {cozumler.map((c) => {
                  const ihlaller = c.ozet.ihlaller ?? [];
                  const ihlalAcik = acikIhlal === c.id && ihlaller.length > 0;
                  return (
                    <Fragment key={c.id}>
                      <tr className="border-t border-slate-800/80 align-middle hover:bg-slate-800/20">
                        <td className="px-5 py-2.5 text-right tabular-nums text-slate-400">{c.id}</td>
                        <td className="px-3 py-2.5 text-slate-100">{c.ad}</td>
                        <td className="whitespace-nowrap px-3 py-2.5 tabular-nums text-slate-400">{tarihBicim(c.zaman)}</td>
                        <td className="px-3 py-2.5 text-slate-300">{DURUM_ADLARI[c.durum] ?? c.durum}</td>
                        <td className="whitespace-nowrap px-3 py-2.5 text-right tabular-nums text-slate-300">{sureBicim(c.sure_sn)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-slate-300">{cezaBicim(c.ceza)}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-slate-300">{c.ozet.bos_toplam}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums text-slate-300">{c.ozet.kacin}</td>
                        <td className="px-3 py-2.5 text-right tabular-nums">
                          {c.ozet.ihlal === 0 ? (
                            <span className="text-slate-300">0</span>
                          ) : ihlaller.length > 0 ? (
                            <button
                              type="button"
                              onClick={() => setAcikIhlal(ihlalAcik ? null : c.id)}
                              aria-expanded={ihlalAcik}
                              className="font-medium text-rose-300 underline decoration-dotted underline-offset-4 hover:text-rose-200"
                            >
                              {c.ozet.ihlal}
                            </button>
                          ) : (
                            <span className="font-medium text-rose-300">{c.ozet.ihlal}</span>
                          )}
                        </td>
                        <td className="px-3 py-2.5">{c.yayinda && <Rozet tur="tamam">Yayında</Rozet>}</td>
                        <td className="px-5 py-2.5">
                          <div className="flex justify-end gap-1">
                            <a href={`/duzenle/${c.id}`} onClick={baglantiTikla} className={BAGLANTI}>
                              Düzenle
                            </a>
                            <a href={`/raporlar?cozum=${c.id}`} onClick={baglantiTikla} className={BAGLANTI}>
                              Rapor
                            </a>
                            <Buton
                              tur="hayalet"
                              onClick={() => yayinla(c)}
                              disabled={islem.mesgul || c.yayinda || c.ozet.ihlal > 0}
                              title={c.yayinda ? "Zaten yayında" : c.ozet.ihlal > 0 ? "İhlalli çözüm yayınlanamaz" : undefined}
                            >
                              Yayınla
                            </Buton>
                            <Buton
                              tur="hayalet"
                              className="hover:text-rose-300"
                              onClick={() => sil(c)}
                              disabled={islem.mesgul || c.yayinda}
                              title={c.yayinda ? "Yayındaki çözüm silinemez" : undefined}
                            >
                              Sil
                            </Buton>
                          </div>
                        </td>
                      </tr>
                      {ihlalAcik && (
                        <tr className="bg-rose-950/20">
                          <td colSpan={11} className="px-5 py-3">
                            <ul className="list-disc space-y-1 pl-5 text-xs text-rose-200">
                              {ihlaller.map((i) => (
                                <li key={i}>{i}</li>
                              ))}
                            </ul>
                          </td>
                        </tr>
                      )}
                    </Fragment>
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
