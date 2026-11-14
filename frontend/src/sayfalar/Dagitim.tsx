// Adım 6: sınıf derslerini öğretmenlere dağıtma. Ders kartı sürüklenip öğretmen kartına bırakılır;
// dokunmatik ve klavye için kart seçilip öğretmen kartındaki "Buraya ata" düğmesine basılır.
import { useEffect, useState } from "react";
import { dagilimToplam, kayitGuncelle, type Atama, type Ogretmen } from "../api";
import { Bildirim, BosDurum, Buton, Girdi, Panel, PanelBaslik, Rozet, SayfaBaslik, Secim, useIslem, YukCubugu } from "../ui";
import { toplamlar, useVeri } from "../veri";
import { baglantiTikla } from "../yonlendir";

const SOL = "sol"; // sürükleme hedefi: atanmamış dersler paneli

export default function Dagitim() {
  const { veri, yenile } = useVeri();
  const islem = useIslem();
  const [secili, setSecili] = useState<number | null>(null); // seçili atama id
  const [surukle, setSurukle] = useState<number | null>(null); // sürüklenen atama id
  const [ustunde, setUstunde] = useState<number | typeof SOL | null>(null);
  const [mesgulId, setMesgulId] = useState<number | null>(null);
  const [ara, setAra] = useState("");
  const [dersFiltre, setDersFiltre] = useState("");
  const [sinifFiltre, setSinifFiltre] = useState("");

  useEffect(() => {
    const kapat = (e: KeyboardEvent) => e.key === "Escape" && setSecili(null);
    window.addEventListener("keydown", kapat);
    return () => window.removeEventListener("keydown", kapat);
  }, []);

  if (!veri) return <p className="text-sm text-slate-400">Yükleniyor…</p>;

  const { ogretmen: ogretmenSaat } = toplamlar(veri);
  const sinifAdi = (id: number) => veri.siniflar.find((s) => s.id === id)?.ad ?? "?";
  const ders = (id: number) => veri.dersler.find((d) => d.id === id);
  const saat = (a: Atama) => dagilimToplam(a.dagilim) ?? 0;
  const atamaBul = (id: number | null) => (id === null ? undefined : veri.atamalar.find((a) => a.id === id));

  // Açık saat: günlük ızgara içinde ✗ (hayir) olmayan hücreler. Gün ve saat 1'den başlar.
  const acikSaat = (o: Ogretmen) => {
    let acik = 0;
    for (let g = 1; g <= veri.ayar.gun_sayisi; g++) {
      for (let s = 1; s <= (veri.ayar.gunluk_saat[g - 1] ?? 0); s++) {
        if (veri.kapali[`${o.id}-${g}-${s}`] !== "hayir") acik++;
      }
    }
    return acik;
  };

  const atanmamis = veri.atamalar.filter((a) => a.ogretmen_id === null);
  const dagitilan = veri.atamalar.length - atanmamis.length;
  const liste = atanmamis.filter(
    (a) => (!dersFiltre || a.ders_id === Number(dersFiltre)) && (!sinifFiltre || a.sinif_id === Number(sinifFiltre)),
  );
  const gruplar = new Map<number, Atama[]>();
  for (const a of liste) gruplar.set(a.ders_id, [...(gruplar.get(a.ders_id) ?? []), a]);
  const gruplarSirali = [...gruplar.entries()].sort((x, y) => (ders(x[0])?.ad ?? "").localeCompare(ders(y[0])?.ad ?? "", "tr"));
  const filtreDersleri = veri.dersler.filter((d) => atanmamis.some((a) => a.ders_id === d.id));
  const filtreSiniflari = veri.siniflar.filter((s) => atanmamis.some((a) => a.sinif_id === s.id));

  // Odak: sürüklenen ya da seçili ders. Bu dersi zaten veren öğretmenler rozetlenir ve (sürüklenen
  // çip değilse) öne alınır; sürüklenen çipin kartı yer değiştirirse tarayıcı sürüklemeyi iptal eder.
  const odak = atamaBul(surukle) ?? atamaBul(secili);
  const dersVerenler = new Set(
    odak ? veri.atamalar.filter((a) => a.ders_id === odak.ders_id && a.ogretmen_id !== null).map((a) => a.ogretmen_id) : [],
  );
  const oneAl = odak !== undefined && !(surukle !== null && odak.ogretmen_id !== null);
  const aranan = ara.toLocaleLowerCase("tr");
  const ogretmenler = veri.ogretmenler
    .filter((o) => `${o.ad} ${o.kisa_ad}`.toLocaleLowerCase("tr").includes(aranan))
    .sort((x, y) => (oneAl ? Number(dersVerenler.has(y.id)) - Number(dersVerenler.has(x.id)) : 0));

  const aciklamaHatalari = veri.kontrol.hatalar.filter((h) => h.includes("açık (✗ olmayan) saati"));
  const seciliAtama = atamaBul(secili);

  async function ata(atamaId: number, ogretmenId: number | null) {
    const a = atamaBul(atamaId);
    setSurukle(null);
    setUstunde(null);
    if (!a || a.ogretmen_id === ogretmenId) return;
    const o = veri!.ogretmenler.find((x) => x.id === ogretmenId);
    const ozet = `${sinifAdi(a.sinif_id)} ${ders(a.ders_id)?.ad ?? ""}`;
    setMesgulId(atamaId);
    const ok = await islem.calistir(
      () => kayitGuncelle("atama", atamaId, { ogretmen_id: ogretmenId }),
      o ? `${ozet} dersi ${o.ad} öğretmene atandı.` : `${ozet} dersi boşa alındı.`,
    );
    if (ok) {
      setSecili(null);
      await yenile();
    }
    setMesgulId(null);
  }

  function surukleBasla(e: React.DragEvent, id: number) {
    e.dataTransfer.setData("text/plain", String(id));
    e.dataTransfer.effectAllowed = "move";
    setSurukle(id);
  }
  function hedef(kimlik: number | typeof SOL, kabul: boolean) {
    return {
      onDragOver: (e: React.DragEvent) => {
        if (surukle === null || !kabul) return;
        e.preventDefault();
        setUstunde(kimlik);
      },
      onDragLeave: (e: React.DragEvent) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setUstunde((u) => (u === kimlik ? null : u));
      },
      onDrop: (e: React.DragEvent) => {
        if (surukle === null || !kabul) return;
        e.preventDefault();
        void ata(surukle, kimlik === SOL ? null : kimlik);
      },
    };
  }
  const klavye = (id: number) => (e: React.KeyboardEvent) => {
    if (e.key !== "Enter" && e.key !== " ") return;
    e.preventDefault();
    setSecili((s) => (s === id ? null : id));
  };

  const surukleniyorAtanmis = atamaBul(surukle)?.ogretmen_id != null;

  return (
    <div className="flex flex-col gap-6">
      <SayfaBaslik
        no={6}
        baslik="Öğretmenlere ders dağıtımı"
        aciklama="Soldaki ders kartını sağdaki öğretmen kartına sürükleyin. Dokunmatik ekranda kartı seçip öğretmenin “Buraya ata” düğmesine basın. Atanmış dersi başka öğretmene sürükleyerek ya da × ile geri alarak değiştirebilirsiniz."
      />

      <div className="flex flex-col gap-2">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-sm text-slate-200">
            <span className="tabular-nums">
              {dagitilan} / {veri.atamalar.length}
            </span>{" "}
            sınıf dersi dağıtıldı
          </p>
          {atanmamis.length > 0 && <span className="text-xs tabular-nums text-amber-300">{atanmamis.length} ders bekliyor</span>}
        </div>
        <YukCubugu dolu={dagitilan} toplam={veri.atamalar.length} />
      </div>

      {islem.mesaj && <Bildirim tur={islem.mesaj.tur}>{islem.mesaj.metin}</Bildirim>}

      {aciklamaHatalari.length > 0 && (
        <Bildirim tur="uyari">
          <p className="font-medium">Açık saati yetmeyen öğretmenler var</p>
          <ul className="mt-1.5 list-disc pl-5">
            {aciklamaHatalari.map((h) => (
              <li key={h}>{h}</li>
            ))}
          </ul>
        </Bildirim>
      )}

      {seciliAtama && (
        <div className="sticky top-2 z-10 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-indigo-400/40 bg-slate-900 px-4 py-2.5 text-sm text-indigo-100">
          <span>
            Seçili: <strong>{sinifAdi(seciliAtama.sinif_id)}</strong> {ders(seciliAtama.ders_id)?.ad} ({seciliAtama.dagilim}). Öğretmen kartındaki
            “Buraya ata” düğmesine basın.
          </span>
          <Buton tur="hayalet" onClick={() => setSecili(null)}>
            Vazgeç (Esc)
          </Buton>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)] lg:items-start">
        <Panel className={ustunde === SOL ? "ring-2 ring-indigo-400" : ""}>
          <div {...hedef(SOL, surukleniyorAtanmis)}>
            <PanelBaslik baslik={`Öğretmeni atanmamış dersler · ${atanmamis.length}`} aciklama={surukleniyorAtanmis ? "Buraya bırakınca ders boşa alınır" : undefined} />
            {atanmamis.length === 0 ? (
              <div className="flex flex-col items-center gap-3 p-5">
                <BosDurum>{veri.atamalar.length ? "Tüm dersler dağıtıldı." : "Henüz sınıf dersi yok. Önce 5. adımda sınıflara ders ekleyin."}</BosDurum>
                {veri.atamalar.length > 0 && (
                  <a href="/uret" onClick={baglantiTikla} className="text-sm font-medium text-indigo-300 hover:text-indigo-200">
                    Adım 7: Programı üret →
                  </a>
                )}
              </div>
            ) : (
              <>
                <div className="grid grid-cols-2 gap-3 border-b border-slate-800 p-4">
                  <Secim value={dersFiltre} onChange={(e) => setDersFiltre(e.target.value)} aria-label="Derse göre süz">
                    <option value="">Tüm dersler</option>
                    {filtreDersleri.map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.ad}
                      </option>
                    ))}
                  </Secim>
                  <Secim value={sinifFiltre} onChange={(e) => setSinifFiltre(e.target.value)} aria-label="Sınıfa göre süz">
                    <option value="">Tüm sınıflar</option>
                    {filtreSiniflari.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.ad}
                      </option>
                    ))}
                  </Secim>
                </div>
                <div className="flex max-h-[70vh] flex-col gap-5 overflow-y-auto p-4">
                  {gruplarSirali.length === 0 && <BosDurum>Süzgece uyan ders yok.</BosDurum>}
                  {gruplarSirali.map(([dersId, kartlar]) => (
                    <section key={dersId} className="flex flex-col gap-2">
                      <h3 className="flex items-baseline justify-between gap-2 text-xs font-medium text-slate-400">
                        <span>{ders(dersId)?.ad ?? "?"}</span>
                        <span className="tabular-nums">{kartlar.length}</span>
                      </h3>
                      <div className="grid grid-cols-2 gap-2">
                        {kartlar.map((a) => {
                          const secildi = secili === a.id;
                          return (
                            <div
                              key={a.id}
                              role="button"
                              tabIndex={0}
                              aria-pressed={secildi}
                              draggable={mesgulId !== a.id}
                              onDragStart={(e) => surukleBasla(e, a.id)}
                              onDragEnd={() => {
                                setSurukle(null);
                                setUstunde(null);
                              }}
                              onClick={() => setSecili(secildi ? null : a.id)}
                              onKeyDown={klavye(a.id)}
                              className={[
                                "flex min-h-16 cursor-grab flex-col justify-between gap-1 rounded-lg border px-3 py-2 text-left transition-colors",
                                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-400",
                                secildi ? "border-indigo-400 bg-indigo-500/15" : "border-slate-700 bg-slate-900 hover:border-slate-500",
                                surukle === a.id || mesgulId === a.id ? "opacity-50" : "",
                              ].join(" ")}
                            >
                              <span className="text-lg font-semibold leading-none text-white">{sinifAdi(a.sinif_id)}</span>
                              <span className="flex items-center justify-between gap-2 text-xs text-slate-400">
                                <span className="truncate font-mono tabular-nums">{a.dagilim}</span>
                                <span className="shrink-0 tabular-nums">{saat(a)} saat</span>
                              </span>
                            </div>
                          );
                        })}
                      </div>
                    </section>
                  ))}
                </div>
              </>
            )}
          </div>
        </Panel>

        <div className="flex min-w-0 flex-col gap-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-white">Öğretmenler · {veri.ogretmenler.length}</h2>
            <Girdi value={ara} onChange={(e) => setAra(e.target.value)} placeholder="Öğretmen ara" className="w-full sm:w-56" aria-label="Öğretmen ara" />
          </div>
          {ogretmenler.length === 0 ? (
            <BosDurum>{veri.ogretmenler.length ? "Aramaya uyan öğretmen yok." : "Henüz öğretmen yok. Önce 3. adımda öğretmen ekleyin."}</BosDurum>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 2xl:grid-cols-3">
              {ogretmenler.map((o) => {
                const yuk = ogretmenSaat[o.id] || 0;
                const acik = acikSaat(o);
                const atanmislar = veri.atamalar.filter((a) => a.ogretmen_id === o.id);
                const hedefMi = ustunde === o.id;
                const veriyor = dersVerenler.has(o.id);
                return (
                  <div
                    key={o.id}
                    {...hedef(o.id, true)}
                    className={[
                      "flex min-w-0 flex-col gap-3 rounded-xl border bg-slate-900/70 p-4 transition-colors",
                      hedefMi ? "border-indigo-400 bg-indigo-500/10 ring-2 ring-indigo-400" : surukle !== null ? "border-dashed border-slate-600" : "border-slate-800",
                    ].join(" ")}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="truncate font-medium text-slate-100">{o.ad}</p>
                        <p className="font-mono text-xs text-slate-500">{o.kisa_ad}</p>
                      </div>
                      {veriyor && <Rozet tur="tamam">Bu dersi veriyor</Rozet>}
                    </div>
                    <div className="flex flex-col gap-1.5">
                      <p className={`text-right text-xs tabular-nums ${yuk > acik ? "text-rose-300" : "text-slate-400"}`}>
                        {yuk} / {acik} saat
                      </p>
                      <YukCubugu dolu={yuk} toplam={acik} />
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {atanmislar.length === 0 && <span className="text-xs text-slate-500">Ders atanmadı</span>}
                      {atanmislar.map((a) => (
                        <span
                          key={a.id}
                          draggable={mesgulId !== a.id}
                          onDragStart={(e) => surukleBasla(e, a.id)}
                          onDragEnd={() => {
                            setSurukle(null);
                            setUstunde(null);
                          }}
                          className={[
                            "inline-flex max-w-full cursor-grab items-center rounded-md border text-xs",
                            secili === a.id ? "border-indigo-400 bg-indigo-500/15" : "border-slate-700 bg-slate-800/60",
                            surukle === a.id || mesgulId === a.id ? "opacity-50" : "",
                          ].join(" ")}
                        >
                          <button
                            type="button"
                            onClick={() => setSecili(secili === a.id ? null : a.id)}
                            aria-pressed={secili === a.id}
                            title="Seç ve başka öğretmene ata"
                            className="min-h-8 truncate rounded-l-md px-2 text-slate-200 focus-visible:outline-2 focus-visible:outline-indigo-400"
                          >
                            {sinifAdi(a.sinif_id)} · {ders(a.ders_id)?.kisa_ad || ders(a.ders_id)?.ad} ·{" "}
                            <span className="tabular-nums">{saat(a)}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => void ata(a.id, null)}
                            disabled={mesgulId === a.id}
                            aria-label={`${sinifAdi(a.sinif_id)} ${ders(a.ders_id)?.ad} atamasını geri al`}
                            title="Geri al"
                            className="min-h-8 min-w-8 rounded-r-md text-slate-400 hover:bg-rose-500/10 hover:text-rose-300 focus-visible:outline-2 focus-visible:outline-indigo-400 disabled:opacity-40"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                    {seciliAtama && seciliAtama.ogretmen_id !== o.id && (
                      <Buton tur="birincil" onClick={() => void ata(seciliAtama.id, o.id)} disabled={mesgulId === seciliAtama.id}>
                        Buraya ata
                      </Buton>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
