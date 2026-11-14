"""Progmatik: web tabanlı ders programı planlayıcı (aSc Timetables yerine). Tek yönetici."""
import asyncio
import re
from pathlib import Path
from urllib.parse import quote

from fastapi import FastAPI, Form, HTTPException, Request
from fastapi.responses import FileResponse, HTMLResponse, JSONResponse, RedirectResponse
from fastapi.staticfiles import StaticFiles
from fastapi.templating import Jinja2Templates

import auth
import cikti
import db
import duzenle
from dogrula import dogrula
from kontrol import kontrol
from model import AGIRLIK_KACIN, AGIRLIK_SINIR
from uretim import Uretim

KOK = Path(__file__).resolve().parent
app = FastAPI(title="Progmatik", docs_url=None, redoc_url=None, openapi_url=None)
app.state.uretim = Uretim()
app.mount("/static", StaticFiles(directory=KOK / "static"), name="static")
# React arayüzü (frontend/, `npm run build` -> frontend/dist); geçiş sürecinde diğer sayfalar Jinja
ARAYUZ = KOK / "frontend" / "dist"
app.mount("/app", StaticFiles(directory=ARAYUZ, check_dir=False), name="app")
sablon = Jinja2Templates(directory=KOK / "templates")
sablon.env.globals.update(GUN_ANAHTAR=db.GUN_ANAHTAR, GUN_ADI=db.GUN_ADI)

# URL adı -> (tablo, sayfa başlığı)
KAYITLAR = {"dersler": ("ders", "Dersler"), "siniflar": ("sinif", "Sınıflar"), "ogretmenler": ("ogretmen", "Öğretmenler")}


def goster(request, ad, kod=200, **ctx):
    ctx.setdefault("mesaj", request.query_params.get("m"))
    ctx.setdefault("hata", request.query_params.get("h"))
    return sablon.TemplateResponse(request, ad, ctx, status_code=kod)


def git(adres: str, m: str | None = None, h: str | None = None) -> RedirectResponse:
    if m or h:
        adres += ("&" if "?" in adres else "?") + ("m=" + quote(m) if m else "h=" + quote(h))
    return RedirectResponse(adres, status_code=303)


def geri_adres(form, varsayilan: str) -> str:
    g = str(form.get("geri") or "")
    return g if g.startswith("/") and not g.startswith("//") else varsayilan


@app.middleware("http")
async def giris_kapisi(request: Request, call_next):
    yol = request.url.path
    if yol in ("/giris", "/saglik") or yol.startswith("/static/") or auth.token_gecerli(request.cookies.get(auth.COOKIE)):
        return await call_next(request)
    if yol.startswith("/api/"):
        return JSONResponse({"hata": "oturum gerekli"}, status_code=401)
    return git("/giris")


@app.get("/saglik")
def saglik():
    return {"durum": "ok"}


@app.get("/giris", response_class=HTMLResponse)
def giris_sayfasi(request: Request):
    return goster(request, "giris.html", hata=None)


@app.post("/giris")
async def giris(request: Request, sifre: str = Form("")):
    if auth.sifre_dogru(sifre):
        r = git("/")
        r.set_cookie(auth.COOKIE, auth.token_uret(), max_age=auth.OTURUM_SN, httponly=True, samesite="lax")
        return r
    await asyncio.sleep(1)
    return goster(request, "giris.html", 401, hata="Şifre hatalı.")


@app.get("/cikis")
def cikis():
    r = git("/giris")
    r.delete_cookie(auth.COOKIE)
    return r


def _toplamlar(veri):
    """Sınıf ve öğretmen haftalık saat toplamları (aSc'deki gibi)."""
    sinif, ogretmen = {}, {}
    for a in veri["atamalar"]:
        try:
            t = sum(db.dagilim_coz(a["dagilim"]))
        except db.VeriHatasi:
            continue
        sinif[a["sinif_id"]] = sinif.get(a["sinif_id"], 0) + t
        ogretmen[a["ogretmen_id"]] = ogretmen.get(a["ogretmen_id"], 0) + t
    return sinif, ogretmen


@app.get("/")
@app.get("/duzenle")
@app.get("/duzenle/{cozum_id}")
def react_sayfasi():
    """React arayüzünün sayfaları; hangi ekranın çizileceğine tarayıcıdaki yol karar verir."""
    sayfa = ARAYUZ / "index.html"
    if not sayfa.exists():
        return HTMLResponse("Arayüz derlenmemiş: cd frontend && npm ci && npm run build", status_code=503)
    return FileResponse(sayfa)


@app.get("/api/ozet")
def api_ozet():
    conn = db.baglan()
    veri = db.veri(conn)
    k = kontrol(veri)
    y = db.yayindaki(conn)
    return {
        "gun": veri["gun"], "saat": veri["saat"],
        "ders_sayisi": len(veri["dersler"]), "sinif_sayisi": len(veri["siniflar"]),
        "ogretmen_sayisi": len(veri["ogretmenler"]), "atama_sayisi": len(veri["atamalar"]),
        "hata_sayisi": len(k["hatalar"]), "uyari_sayisi": len(k["uyarilar"]),
        "cozum_sayisi": len(db.cozumler(conn)),
        "yayinda": {"id": y["id"], "ad": y["ad"], "zaman": y["zaman"]} if y else None,
    }


@app.get("/api/duzenleyici/{cozum_id}")
def api_duzenleyici(cozum_id: int):
    """cozum_id=0: yayındaki çözüm, yoksa en son çözüm."""
    conn = db.baglan()
    c = db.cozum(conn, cozum_id) if cozum_id else (db.yayindaki(conn) or next(iter(db.cozumler(conn)), None))
    if c is None:
        raise HTTPException(404, "Çözüm yok; önce Üret sayfasından bir program üretin")
    veri = db.veri(conn)
    return {
        "cozum": {"id": c["id"], "ad": c["ad"], "durum": c["durum"], "yayinda": bool(c["yayinda"])},
        "gun": veri["gun"], "saat": veri["saat"], "zil": db.ayarlar(conn)["zil"],
        "siniflar": [{"id": s["id"], "ad": s["ad"]} for s in veri["siniflar"]],
        "dersler": [{"id": d["id"], "ad": d["ad"], "kisa_ad": d["kisa_ad"], "grup": duzenle.ders_grubu(d["ad"])}
                    for d in veri["dersler"]],
        "ogretmenler": [{"id": o["id"], "ad": o["ad"], "kisa_ad": o["kisa_ad"]} for o in veri["ogretmenler"]],
        "kartlar": duzenle.kartlar(veri, c["yerlesim"]),
        "kapali": {f"{z['ogretmen_id']}-{z['gun']}-{z['saat']}": z["durum"] for z in veri["zaman"]},
    }


@app.put("/api/ogretmen/{id_}/zaman")
async def api_ogretmen_zaman(request: Request, id_: int):
    """Gövde: {"hucreler": {"gun-saat": "hayir"|"kacin"}}; listede olmayan hücreler açık sayılır."""
    hucreler = {}
    for anahtar, durum in (await request.json()).get("hucreler", {}).items():
        g, s = (int(p) for p in anahtar.split("-"))
        if durum not in ("hayir", "kacin"):
            raise HTTPException(422, f"Geçersiz durum: {durum}")
        hucreler[g, s] = durum
    db.zaman_tablosu_yaz(db.baglan(), id_, hucreler)
    return {"kaydedildi": len(hucreler)}


@app.post("/api/cozum")
async def api_cozum_kaydet(request: Request):
    """Elle düzenlenmiş programı yeni çözüm olarak kaydeder: {"kaynak": id, "kartlar": [{atama, gun, bas, uz}]}."""
    govde = await request.json()
    conn = db.baglan()
    veri = db.veri(conn)
    try:
        yerlesim = duzenle.yerlesime(govde["kartlar"])
    except (KeyError, TypeError) as e:
        raise HTTPException(422, "Kart listesi okunamadı") from e
    r = dogrula(veri, yerlesim)
    ozet = {"bos_toplam": r["bos_toplam"], "kacin": r["kacin"], "sinir_asimi": r["sinir_asimi"],
            "ihlal": len(r["ihlaller"]), "ihlaller": r["ihlaller"][:50]}
    ceza = AGIRLIK_KACIN * r["kacin"] + AGIRLIK_SINIR * r["sinir_asimi"] + r["bos_toplam"]
    cid = db.cozum_kaydet(conn, f"Elle düzenleme (#{govde.get('kaynak')}'den)", "ELLE", None, ceza, ozet,
                          cikti.sonuc_uret(veri, yerlesim), yerlesim)
    return {"id": cid, "ozet": ozet}


# ---- adım ekranlarının JSON API'si ----
@app.exception_handler(db.VeriHatasi)
def veri_hatasi(request: Request, e: db.VeriHatasi):
    return JSONResponse({"detail": str(e)}, status_code=422)


@app.get("/api/veri")
def api_veri():
    """Adım 1-6 ekranlarının tüm girdisi; veri küçük olduğu için tek istekte."""
    conn = db.baglan()
    v = db.veri(conn)
    return {
        "ayar": db.ayarlar(conn),
        "dersler": v["dersler"], "derslikler": v["derslikler"], "siniflar": v["siniflar"],
        "ogretmenler": v["ogretmenler"], "atamalar": v["atamalar"],
        "kapali": {f"{z['ogretmen_id']}-{z['gun']}-{z['saat']}": z["durum"] for z in v["zaman"]},
        "kontrol": kontrol(v),
    }


@app.post("/api/kayit/{tablo}")
async def api_kayit_ekle(request: Request, tablo: str):
    return {"id": db.ekle(db.baglan(), tablo, **(await request.json()))}


@app.put("/api/kayit/{tablo}/{id_}")
async def api_kayit_guncelle(request: Request, tablo: str, id_: int):
    db.guncelle(db.baglan(), tablo, id_, **(await request.json()))
    return {"ok": True}


@app.delete("/api/kayit/{tablo}/{id_}")
def api_kayit_sil(tablo: str, id_: int):
    db.sil(db.baglan(), tablo, id_)
    return {"ok": True}


@app.put("/api/ayar")
async def api_ayar(request: Request):
    """Gövde: {"gunluk_saat": [8, 8, 8, 8, 7], "zil": [["08:30", "09:10"], ...]}"""
    govde = await request.json()
    zil = govde.get("zil", [])
    if not all(isinstance(z, list) and len(z) == 2 and all(re.fullmatch(r"\d{2}:\d{2}", str(t)) for t in z)
               for z in zil):
        raise db.VeriHatasi("Ders saatleri 08:30 biçiminde başlangıç ve bitiş olmalı")
    try:
        db.ayar_yaz(db.baglan(), [int(s) for s in govde.get("gunluk_saat", [])], zil)
    except (TypeError, ValueError) as e:
        raise db.VeriHatasi(str(e) if isinstance(e, db.VeriHatasi) else "Günlük ders sayıları sayı olmalı") from None
    return {"ok": True}


@app.get("/api/cozumler")
def api_cozumler():
    return [{k: c[k] for k in ("id", "ad", "zaman", "durum", "sure_sn", "ceza", "ozet")} | {"yayinda": bool(c["yayinda"])}
            for c in db.cozumler(db.baglan())]


@app.post("/api/cozum/{id_}/yayinla")
def api_cozum_yayinla(id_: int):
    conn = db.baglan()
    c = _cozum_al(conn, id_)
    if c["ozet"].get("ihlal"):
        raise db.VeriHatasi("Kesin kısıt ihlali olan çözüm yayınlanamaz")
    db.yayinla(conn, id_)
    cikti.dosyalari_yaz(db.cozum(conn, id_))
    return {"ok": True}


@app.delete("/api/cozum/{id_}")
def api_cozum_sil(id_: int):
    conn = db.baglan()
    if _cozum_al(conn, id_)["yayinda"]:
        raise db.VeriHatasi("Yayındaki çözüm silinemez")
    db.cozum_sil(conn, id_)
    return {"ok": True}


@app.post("/api/uret/baslat")
async def api_uret_baslat(request: Request):
    sure = max(10, min(1800, int((await request.json()).get("sure_sn", 120))))
    request.app.state.uretim.baslat(sure)
    return {"ok": True}


@app.post("/api/uret/durdur")
def api_uret_durdur(request: Request):
    request.app.state.uretim.durdur()
    return {"ok": True}


@app.get("/api/rapor/{cozum_id}")
def api_rapor(cozum_id: int):
    """Raporların girdisi: çözümün adlarla yazılmış anlık görüntüsü. cozum_id=0: yayındaki."""
    conn = db.baglan()
    c = _cozum_al(conn, cozum_id) if cozum_id else db.yayindaki(conn)
    if c is None:
        raise HTTPException(404, "Yayında çözüm yok; Üret sayfasından bir çözümü yayınlayın")
    return {"cozum": {k: c[k] for k in ("id", "ad", "zaman", "durum")} | {"yayinda": bool(c["yayinda"])},
            "sonuc": c["sonuc"], "zil": db.ayarlar(conn)["zil"]}


# ---- genel ayarlar ----
@app.get("/genel", response_class=HTMLResponse)
def genel(request: Request):
    return goster(request, "genel.html", sayfa="genel", ayar=db.ayarlar(db.baglan()))


@app.post("/genel")
async def genel_kaydet(request: Request):
    f = await request.form()
    try:
        zil = []
        for satir in str(f.get("zil", "")).splitlines():
            if satir.strip():
                bas, bit = [p.strip() for p in satir.split("-")]
                zil.append([bas, bit])
        db.ayar_yaz(db.baglan(), [int(f.get("saat_sayisi", 0))] * int(f.get("gun_sayisi", 0)), zil)
    except ValueError as e:
        return git("/genel", h=str(e) if isinstance(e, db.VeriHatasi) else "Ders saatleri 08:10-08:50 biçiminde olmalı")
    return git("/genel", m="Kaydedildi")


# ---- dersler / sınıflar / öğretmenler ----
def kayitlar(request: Request):
    ad = request.url.path.strip("/")
    tablo, baslik = KAYITLAR[ad]
    conn = db.baglan()
    veri = db.veri(conn)
    sinif_t, ogretmen_t = _toplamlar(veri)
    toplam = {"sinif": sinif_t, "ogretmen": ogretmen_t}.get(tablo, {})
    return goster(request, "kayitlar.html", sayfa=ad, tablo=tablo, baslik=baslik,
                  satirlar=db.liste(conn, tablo), toplam=toplam, izgara=veri["gun"] * veri["saat"])


for _ad in KAYITLAR:
    app.add_api_route(f"/{_ad}", kayitlar, methods=["GET"], response_class=HTMLResponse)


@app.post("/kayit/{tablo}/ekle")
async def kayit_ekle(request: Request, tablo: str):
    f = dict(await request.form())
    geri = geri_adres(f, "/")
    try:
        db.ekle(db.baglan(), tablo, **f)
    except db.VeriHatasi as e:
        return git(geri, h=str(e))
    return git(geri, m="Eklendi")


@app.post("/kayit/{tablo}/{id_}/guncelle")
async def kayit_guncelle(request: Request, tablo: str, id_: int):
    f = dict(await request.form())
    geri = geri_adres(f, "/")
    try:
        db.guncelle(db.baglan(), tablo, id_, **f)
    except db.VeriHatasi as e:
        return git(geri, h=str(e))
    return git(geri, m="Güncellendi")


@app.post("/kayit/{tablo}/{id_}/sil")
async def kayit_sil(request: Request, tablo: str, id_: int):
    geri = geri_adres(dict(await request.form()), "/")
    try:
        db.sil(db.baglan(), tablo, id_)
    except db.VeriHatasi as e:
        return git(geri, h=str(e))
    return git(geri, m="Silindi")


# ---- öğretmen zaman tablosu ----
@app.get("/ogretmen/{id_}", response_class=HTMLResponse)
def ogretmen(request: Request, id_: int):
    conn = db.baglan()
    o = next((o for o in db.liste(conn, "ogretmen") if o["id"] == id_), None)
    if o is None:
        raise HTTPException(404)
    veri = db.veri(conn)
    _, ogretmen_t = _toplamlar(veri)
    return goster(request, "ogretmen.html", sayfa="ogretmenler", o=o, zaman=db.zaman_tablosu(conn, id_),
                  ayar=db.ayarlar(conn), toplam=ogretmen_t.get(id_, 0))


@app.post("/ogretmen/{id_}/zaman")
async def ogretmen_zaman(request: Request, id_: int):
    f = await request.form()
    hucreler = {}
    for k, v in f.items():
        if k.startswith("h_"):
            _, g, s = k.split("_")
            hucreler[int(g), int(s)] = str(v)
    db.zaman_tablosu_yaz(db.baglan(), id_, hucreler)
    return git(f"/ogretmen/{id_}", m="Zaman tablosu kaydedildi")


# ---- ders atamaları ----
@app.get("/atamalar", response_class=HTMLResponse)
def atamalar(request: Request, sinif: int = 0, ogretmen: int = 0):
    conn = db.baglan()
    veri = db.veri(conn)
    sinif_t, ogretmen_t = _toplamlar(veri)
    satirlar = [a for a in veri["atamalar"]
                if (not sinif or a["sinif_id"] == sinif) and (not ogretmen or a["ogretmen_id"] == ogretmen)]
    return goster(request, "atamalar.html", sayfa="atamalar", veri=veri, satirlar=satirlar,
                  sinif_sec=sinif, ogretmen_sec=ogretmen, sinif_t=sinif_t, ogretmen_t=ogretmen_t)


# ---- üretim ----
@app.get("/uret", response_class=HTMLResponse)
def uret(request: Request):
    conn = db.baglan()
    return goster(request, "uret.html", sayfa="uret", kontrol=kontrol(db.veri(conn)),
                  cozumler=db.cozumler(conn), durum=request.app.state.uretim.durum())


@app.post("/uret/baslat")
async def uret_baslat(request: Request):
    f = await request.form()
    try:
        sure = max(10, min(1800, int(f.get("sure_sn", 120))))
        request.app.state.uretim.baslat(sure)
    except (ValueError, db.VeriHatasi) as e:
        return git("/uret", h=str(e))
    return git("/uret")


@app.post("/uret/durdur")
def uret_durdur(request: Request):
    request.app.state.uretim.durdur()
    return git("/uret")


@app.get("/api/uret/durum")
def uret_durum(request: Request):
    return request.app.state.uretim.durum()


# ---- çözümler ----
def _cozum_al(conn, id_):
    c = db.cozum(conn, id_)
    if c is None:
        raise HTTPException(404)
    return c


@app.get("/cozum/{id_}", response_class=HTMLResponse)
def cozum(request: Request, id_: int, gorunum: str = "sinif"):
    c = _cozum_al(db.baglan(), id_)
    tablolar = c["sonuc"]["siniflar"] if gorunum == "sinif" else cikti.ogretmen_izgarasi(c["sonuc"])
    return goster(request, "cozum.html", sayfa="uret", c=c, gorunum=gorunum, tablolar=tablolar)


@app.post("/cozum/{id_}/yayinla")
def cozum_yayinla(id_: int):
    conn = db.baglan()
    c = _cozum_al(conn, id_)
    if c["ozet"].get("ihlal"):
        return git(f"/cozum/{id_}", h="Kesin kısıt ihlali olan çözüm yayınlanamaz")
    db.yayinla(conn, id_)
    cikti.dosyalari_yaz(db.cozum(conn, id_))
    return git(f"/cozum/{id_}", m="Yayınlandı; cikti/ dosyaları yazıldı")


@app.post("/cozum/{id_}/sil")
def cozum_sil(id_: int):
    db.cozum_sil(db.baglan(), id_)
    return git("/uret", m="Silindi (yayındaki çözüm silinmez)")


# ---- çıktı ----
def _yayindaki(conn):
    c = db.yayindaki(conn)
    if c is None:
        raise HTTPException(404, "Yayında çözüm yok")
    return c


@app.get("/cikti", response_class=HTMLResponse)
def cikti_sayfasi(request: Request):
    return goster(request, "cikti.html", sayfa="cikti", c=db.yayindaki(db.baglan()), dizin=cikti.CIKTI_DIZINI)


@app.get("/cikti/ders_programi.json")
def cikti_ders_programi():
    return JSONResponse(cikti.ders_programi_json(_yayindaki(db.baglan())))


@app.get("/cikti/ogretmenler.json")
def cikti_ogretmenler():
    return JSONResponse(cikti.ogretmenler_json(_yayindaki(db.baglan())))


@app.get("/yazdir/{gorunum}", response_class=HTMLResponse)
def yazdir(request: Request, gorunum: str, cozum: int = 0):
    if gorunum not in ("sinif", "ogretmen"):
        raise HTTPException(404)
    conn = db.baglan()
    c = _cozum_al(conn, cozum) if cozum else _yayindaki(conn)
    tablolar = c["sonuc"]["siniflar"] if gorunum == "sinif" else cikti.ogretmen_izgarasi(c["sonuc"])
    return goster(request, "yazdir.html", c=c, gorunum=gorunum, tablolar=tablolar, ayar=db.ayarlar(conn))
