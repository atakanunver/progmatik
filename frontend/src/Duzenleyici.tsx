import { useEffect, useMemo, useRef, useState } from "react";
import { birakmaSonucu, hucreAyarla, kapsar, ks, ogretmenKapalilari, tepsiyeAl, uygula } from "./duzenleyici/mantik";
import type { Fırca, Kapali, Kart } from "./duzenleyici/mantik";
import "./duzenleyici/duzenleyici.css";

type Kisi = { id: number; ad: string; kisa_ad: string };
type Veri = { cozum: { id: number; ad: string; durum: string; yayinda: boolean }; gun: number; saat: number; zil: string[]; siniflar: { id: number; ad: string }[]; ogretmenler: Kisi[]; dersler: (Kisi & { grup: string })[]; kartlar: Kart[]; kapali: Kapali };
type An = { kartlar: Kart[]; kapali: Kapali };
type Gorunum = "sinif" | "okul" | "ogretmen";
const gunAdlari = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"];
const dizi = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
const ayni = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

async function istek<T>(url: string, init?: RequestInit): Promise<T> {
  const r = await fetch(url, { credentials: "same-origin", ...init });
  if (r.status === 401 || (r.redirected && (r.url.includes("/giris") || r.headers.get("content-type")?.includes("text/html")))) {
    window.location.href = "/giris";
    throw new Error("Oturum açmanız gerekiyor.");
  }
  const tur = r.headers.get("content-type") || "";
  if (!tur.includes("application/json")) throw new Error(`Sunucudan beklenmeyen yanıt (${r.status}).`);
  const body = await r.json();
  if (!r.ok) throw new Error(typeof body.detail === "string" ? body.detail : typeof body.hata === "string" ? body.hata : `Sunucu hatası (${r.status})`);
  return body as T;
}

export default function Duzenleyici() {
  const [veri, setVeri] = useState<Veri | null>(null);
  const [an, setAn] = useState<An>({ kartlar: [], kapali: {} });
  const [temel, setTemel] = useState<An>({ kartlar: [], kapali: {} });
  const [gecmis, setGecmis] = useState<An[]>([]);
  const [hata, setHata] = useState("");
  const [mesaj, setMesaj] = useState("");
  const [yukleSayisi, setYukleSayisi] = useState(0);
  const [sinif, setSinif] = useState(0);
  const [ogretmen, setOgretmen] = useState(0);
  const [sekme, setSekme] = useState<Gorunum>("sinif");
  const [secili, setSecili] = useState<number | null>(null);
  const [firca, setFirca] = useState<Fırca>("evet");
  const [boya, setBoya] = useState(false);
  const [mesgul, setMesgul] = useState(false);
  const boyuyor = useRef(false);
  const boyaKaydi = useRef(false);
  const guncel = useRef(an);
  guncel.current = an;
  const degisikKart = !ayni(an.kartlar, temel.kartlar);
  const degisikKisit = !ayni(an.kapali, temel.kapali);
  const degisik = degisikKart || degisikKisit;
  useEffect(() => {
    let aktif = true;
    setHata(""); setVeri(null);
    const id = window.location.pathname.match(/^\/duzenle\/(\d+)/)?.[1] || "0";
    istek<Veri>(`/api/duzenleyici/${id}`).then(v => {
      if (!aktif) return;
      setVeri(v); const ilk = { kartlar: v.kartlar, kapali: v.kapali }; setAn(ilk); setTemel(ilk);
      setSinif(v.siniflar[0]?.id || 0); setOgretmen(v.ogretmenler[0]?.id || 0); setGecmis([]);
    }).catch((e: Error) => aktif && setHata(e.message));
    return () => { aktif = false; };
  }, [yukleSayisi]);
  useEffect(() => {
    const uyar = (e: BeforeUnloadEvent) => { if (degisik) { e.preventDefault(); e.returnValue = ""; } };
    const bitir = () => { boyuyor.current = false; boyaKaydi.current = false; };
    window.addEventListener("beforeunload", uyar); window.addEventListener("pointerup", bitir);
    return () => { window.removeEventListener("beforeunload", uyar); window.removeEventListener("pointerup", bitir); };
  }, [degisik]);
  const kart = an.kartlar.find(k => k.id === secili);
  const yerlesmemis = an.kartlar.filter(k => k.gun === null || k.bas === null);
  const ders = (id: number) => veri?.dersler.find(d => d.id === id);
  const sinifAdi = (id: number) => veri?.siniflar.find(s => s.id === id)?.ad || `Sınıf ${id}`;
  const ogretmenAdi = (id: number) => veri?.ogretmenler.find(o => o.id === id)?.ad || `Öğretmen ${id}`;
  const gunler = useMemo(() => dizi(veri?.gun || 0), [veri?.gun]);
  const saatler = useMemo(() => dizi(veri?.saat || 0), [veri?.saat]);
  function kaydetAn(yeni: An) { if (!ayni(guncel.current, yeni)) { setGecmis(g => [...g, guncel.current]); guncel.current = yeni; setAn(yeni); } }
  function sonuc(k: Kart, g: number, s: number) { return birakmaSonucu(an.kartlar, k, g, s, an.kapali, veri!.saat, ogretmenAdi, sinifAdi); }
  function tasi(g: number, s: number, satir: number, tur: Gorunum) {
    if (!kart) return;
    if ((tur === "ogretmen" && kart.ogretmen_id !== satir) || (tur !== "ogretmen" && kart.sinif_id !== satir)) { setMesaj("Kart yalnız kendi sınıfında veya öğretmeninde taşınabilir."); return; }
    const r = sonuc(kart, g, s);
    if (r.durum === "red") { setMesaj(r.neden); return; }
    kaydetAn({ ...an, kartlar: uygula(an.kartlar, kart, g, s, r) });
    setMesaj(r.durum === "takas" ? "Kartlar takas edildi." : r.durum === "kacin" ? "Taşındı; öğretmen bu saatten kaçınıyor." : "Kart taşındı."); setSecili(null);
  }
  function boyaHucreler(o: number, hucreler: [number, number][], tekHareket = false) {
    let yeni = guncel.current.kapali; let engel = false;
    for (const [g, s] of hucreler) { const sonuc = hucreAyarla(yeni, guncel.current.kartlar, o, g, s, firca); if (sonuc === null) engel = true; else yeni = sonuc; }
    if (!ayni(yeni, guncel.current.kapali)) {
      if (!tekHareket || !boyaKaydi.current) { setGecmis(g => [...g, guncel.current]); boyaKaydi.current = true; }
      const sonraki = { ...guncel.current, kapali: yeni }; guncel.current = sonraki; setAn(sonraki);
    }
    if (engel) setMesaj("Dersi olan hücreye Kaçın veya Kapalı uygulanamaz.");
  }
  async function kisitKaydet() {
    if (!ogretmen) return;
    setMesgul(true); setMesaj(""); const gonderilen = ogretmenKapalilari(an.kapali, ogretmen);
    try {
      await istek(`/api/ogretmen/${ogretmen}/zaman`, { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ hucreler: gonderilen }) });
      setTemel(t => { const k = { ...t.kapali }; Object.keys(k).filter(key => key.startsWith(`${ogretmen}-`)).forEach(key => delete k[key]); Object.entries(gonderilen).forEach(([key, value]) => { k[`${ogretmen}-${key}`] = value; }); return { ...t, kapali: k }; });
      setGecmis([]); setMesaj("Öğretmen kısıtları kaydedildi.");
    } catch (e) { setMesaj(`Kısıtlar kaydedilemedi: ${(e as Error).message}`); } finally { setMesgul(false); }
  }
  async function cozumKaydet() {
    if (!veri) return;
    setMesgul(true); setMesaj("");
    try {
      const r = await istek<{ id: number }>("/api/cozum", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ kaynak: veri.cozum.id, kartlar: an.kartlar }) });
      window.history.pushState(null, "", `/duzenle/${r.id}`);
      setVeri(v => v && ({ ...v, cozum: { ...v.cozum, id: r.id, yayinda: false, durum: "taslak" } }));
      setTemel(t => ({ ...t, kartlar: an.kartlar })); setGecmis([]);
      setMesaj(`Yeni taslak çözüm #${r.id} kaydedildi.${degisikKisit ? " Kaydedilmemiş kısıtlar korunuyor." : ""}`);
    } catch (e) { setMesaj(`Çözüm kaydedilemedi: ${(e as Error).message}`); } finally { setMesgul(false); }
  }
  function hucre(g: number, s: number, satir: number, tur: Gorunum, hafta = false) {
    const bulunan = an.kartlar.find(k => (tur === "ogretmen" ? k.ogretmen_id === satir : k.sinif_id === satir) && kapsar(k, g, s));
    if (hafta && bulunan && bulunan.bas !== s) return null;
    const uygunSatir = kart && (tur === "ogretmen" ? kart.ogretmen_id === satir : kart.sinif_id === satir);
    const uygun = kart && uygunSatir ? sonuc(kart, g, s) : null;
    const kisit = tur === "ogretmen" ? an.kapali[ks(satir, g, s)] : undefined;
    return <td key={`${g}-${s}`} rowSpan={hafta && bulunan ? bulunan.uz : undefined} className={`dz-cell ${kisit || ""} ${kart ? uygun?.durum === "red" || !uygunSatir ? "hedef-red" : "hedef-ok" : ""}`}
      onDragOver={e => { if (kart) e.preventDefault(); }} onDrop={e => { e.preventDefault(); tasi(g, s, satir, tur); }}
      onPointerDown={e => { if (boya && tur === "ogretmen" && satir === ogretmen) { e.preventDefault(); boyuyor.current = true; boyaKaydi.current = false; boyaHucreler(satir, [[g, s]], true); } }}
      onPointerEnter={() => { if (boyuyor.current && boya && tur === "ogretmen" && satir === ogretmen) boyaHucreler(satir, [[g, s]], true); }}>
      {bulunan ? <button type="button" draggable={!boya} className={`dz-card renk-${Math.abs(bulunan.ders_id) % 5} ${secili === bulunan.id ? "secili" : ""}`} onDragStart={e => { setSecili(bulunan.id); e.dataTransfer.effectAllowed = "move"; e.dataTransfer.setData("text/plain", String(bulunan.id)); }} onClick={() => { if (!boya) { if (kart && kart.id !== bulunan.id) tasi(g, s, satir, tur); else setSecili(bulunan.id); } }} title={`${ders(bulunan.ders_id)?.ad || "Ders"} · ${ogretmenAdi(bulunan.ogretmen_id)}`}>
        <strong>{ders(bulunan.ders_id)?.kisa_ad || ders(bulunan.ders_id)?.ad || "Ders"}</strong><span>{tur === "ogretmen" ? sinifAdi(bulunan.sinif_id) : ogretmenAdi(bulunan.ogretmen_id)}</span></button> : <button type="button" className="dz-empty" aria-label={`${gunAdlari[g - 1] || `${g}. gün`} ${s}. saat${kisit ? ` ${kisit}` : ""}`} onClick={() => { if (boya && tur === "ogretmen" && satir === ogretmen) boyaHucreler(satir, [[g, s]]); else tasi(g, s, satir, tur); }}>{kisit === "hayir" ? "✕" : kisit === "kacin" ? "?" : ""}</button>}
    </td>;
  }
  if (!veri) return <div className="dz-shell"><header className="dz-header"><a href="/">Progmatik</a></header><main className="dz-state">{hata ? <><h1>Düzenleyici yüklenemedi</h1><p role="alert">{hata}</p><button onClick={() => setYukleSayisi(n => n + 1)}>Tekrar dene</button></> : <p>Program yükleniyor…</p>}</main></div>;
  return <div className="dz-shell">
    <header className="dz-header"><a href="/" className="dz-brand">Progmatik</a><span className="dz-header-sub">Ders programı planlayıcı</span><a className="dz-back" href="/">← Özete dön</a></header>
    <main className="dz-main">
      <div className="dz-titlebar"><div><div className="dz-eyebrow">PROGRAM YÖNETİMİ / DÜZENLEYİCİ</div><h1>Ders programı düzenleyici</h1><p>{veri.cozum.ad} <span className="dz-tag">#{veri.cozum.id}</span> <span className="dz-tag">{veri.cozum.yayinda ? "Yayında" : "Taslak"}</span></p></div><div className="dz-actions"><span className={degisik ? "dz-dirty" : "dz-muted"}>{degisik ? "● Kaydedilmemiş değişiklikler" : "Değişiklik yok"}</span><button disabled={!gecmis.length || mesgul} onClick={() => { const onceki = gecmis[gecmis.length - 1]; guncel.current = onceki; setAn(onceki); setGecmis(g => g.slice(0, -1)); setMesaj("Son değişiklik geri alındı."); }}>↶ Geri al</button><button className="primary" disabled={mesgul} onClick={cozumKaydet}>Yeni çözüm kaydet</button></div></div>
      <div className="dz-notice">Yeni çözüm taslak olarak kaydedilir, yayınlanmaz.{yerlesmemis.length > 0 && ` ${yerlesmemis.length} kart henüz yerleşmedi; eksik program da kaydedilebilir.`}</div>
      {mesaj && <div role="status" className="dz-message">{mesaj}</div>}
      <div className="dz-tabs" role="tablist" aria-label="Program görünümü">{([['sinif', 'Sınıf haftası'], ['okul', 'Tüm okul'], ['ogretmen', 'Öğretmenler']] as const).map(([key, label]) => <button role="tab" aria-selected={sekme === key} key={key} onClick={() => { setSekme(key); setBoya(false); }}>{label}</button>)}</div>
      <div className="dz-layout"><aside className="dz-sidebar"><div className="dz-side-title">SINIFLAR <span>{veri.siniflar.length}</span></div><div className="dz-class-list">{veri.siniflar.map(s => <button className={sinif === s.id ? "active" : ""} key={s.id} onClick={() => { setSinif(s.id); setSekme("sinif"); }}>{s.ad}<span>›</span></button>)}</div>{!veri.siniflar.length && <p className="dz-muted">Sınıf bulunmuyor.</p>}
        <div className="dz-side-title dz-side-gap">ÖĞRETMEN</div><select value={ogretmen} onChange={e => setOgretmen(Number(e.target.value))} aria-label="Öğretmen seç">{veri.ogretmenler.map(o => <option key={o.id} value={o.id}>{o.ad}</option>)}</select><button className="dz-side-button" onClick={() => setSekme("ogretmen")}>Öğretmen programları →</button>
        <div className="dz-side-title dz-side-gap">SEÇİLİ KART</div>{kart ? <div className="dz-detail"><strong>{ders(kart.ders_id)?.ad || "Ders"}</strong><p>{sinifAdi(kart.sinif_id)} · {ogretmenAdi(kart.ogretmen_id)}</p><p>{kart.uz} saat · {kart.gun ? `${gunAdlari[kart.gun - 1] || kart.gun}, ${kart.bas}. saat` : "Yerleşmemiş"}</p><button onClick={() => { kaydetAn({ ...an, kartlar: tepsiyeAl(an.kartlar, kart) }); setSecili(null); }}>Tepsiye al</button><button onClick={() => setSecili(null)}>Seçimi kaldır</button></div> : <p className="dz-muted">Taşımak veya ayrıntı görmek için bir kart seçin.</p>}
      </aside><section className="dz-work"><div className="dz-work-heading"><div><h2>{sekme === "sinif" ? `${sinifAdi(sinif)} · Haftalık program` : sekme === "okul" ? "Tüm okul programı" : "Öğretmen programları"}</h2><p>Kartı sürükleyin veya seçip hedef saate tıklayın.</p></div><span className="dz-tag">{veri.gun} gün · {veri.saat} saat</span></div>
      {sekme === "ogretmen" && <div className="dz-paint"><button className={boya ? "active" : ""} onClick={() => { setBoya(!boya); setSecili(null); }}>Kısıt fırçası {boya ? "açık" : "kapalı"}</button>{boya && <><span>{ogretmenAdi(ogretmen)} için</span>{([['evet', '✓ Açık'], ['kacin', '? Kaçın'], ['hayir', '✕ Kapalı']] as const).map(([v, ad]) => <button className={firca === v ? "active" : ""} key={v} onClick={() => setFirca(v)}>{ad}</button>)}<span>Hücreleri boyayın; gün ve saat başlıkları toplu uygular.</span></>}<button disabled={mesgul || !ogretmen || ayni(ogretmenKapalilari(an.kapali, ogretmen), ogretmenKapalilari(temel.kapali, ogretmen))} onClick={kisitKaydet}>Kısıtları kaydet</button></div>}
      {(!veri.siniflar.length || !veri.gun || !veri.saat) ? <div className="dz-empty-state">Gösterilecek program yok. Önce sınıf ve program ayarlarını oluşturun.</div> : <div className="dz-grid-scroll"><table className={`dz-grid ${sekme === "sinif" ? "week" : "overview"}`}><thead>{sekme === "sinif" ? <tr><th>Saat</th>{gunler.map(g => <th key={g}>{gunAdlari[g - 1] || `${g}. gün`}</th>)}</tr> : <><tr><th rowSpan={2}>{sekme === "okul" ? "Sınıf" : "Öğretmen"}</th>{gunler.map(g => <th colSpan={veri.saat} key={g}>{boya && sekme === "ogretmen" ? <button onClick={() => boyaHucreler(ogretmen, saatler.map(s => [g, s]))}>{gunAdlari[g - 1] || `${g}. gün`}</button> : gunAdlari[g - 1] || `${g}. gün`}</th>)}</tr><tr>{gunler.flatMap(g => saatler.map(s => <th key={`${g}-${s}`}>{boya && sekme === "ogretmen" ? <button title="Bu saati tüm günlere uygula" onClick={() => boyaHucreler(ogretmen, gunler.map(gun => [gun, s]))}>{s}</button> : s}</th>))}</tr></>}</thead><tbody>{sekme === "sinif" ? saatler.map(s => <tr key={s}><th><strong>{s}</strong><small>{Array.isArray(veri.zil) && typeof veri.zil[s - 1] === "string" ? veri.zil[s - 1] : ""}</small></th>{gunler.map(g => hucre(g, s, sinif, "sinif", true))}</tr>) : (sekme === "okul" ? veri.siniflar : veri.ogretmenler).map(k => <tr key={k.id} className={sekme === "ogretmen" && k.id === ogretmen ? "selected-row" : ""}><th><button onClick={() => sekme === "ogretmen" ? setOgretmen(k.id) : (setSinif(k.id), setSekme("sinif"))}>{k.ad}</button></th>{gunler.flatMap(g => saatler.map(s => hucre(g, s, k.id, sekme)))}</tr>)}</tbody></table></div>}
      <div className="dz-tray"><div><h3>Yerleşmemiş kartlar <span>{yerlesmemis.length}</span></h3><p>Bir kart seçin ve programda bir saate bırakın.</p></div><div className="dz-tray-cards">{yerlesmemis.length ? yerlesmemis.map(k => <button key={k.id} draggable className={`dz-card renk-${Math.abs(k.ders_id) % 5} ${secili === k.id ? "secili" : ""}`} onClick={() => setSecili(k.id)} onDragStart={e => { setSecili(k.id); e.dataTransfer.setData("text/plain", String(k.id)); }}><strong>{ders(k.ders_id)?.kisa_ad || ders(k.ders_id)?.ad}</strong><span>{sinifAdi(k.sinif_id)} · {k.uz} saat</span></button>) : <span className="dz-muted">Tüm kartlar yerleşmiş.</span>}</div></div>
      </section></div>
    </main></div>;
}
