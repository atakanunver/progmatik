"""Progmatik: web tabanlı ders programı planlayıcı (aSc Timetables yerine). Tek yönetici."""
import asyncio
import re
from pathlib import Path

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
# React arayüzü (frontend/, `npm run build` -> frontend/dist); Jinja yalnız giriş sayfasında
ARAYUZ = KOK / "frontend" / "dist"
app.mount("/app", StaticFiles(directory=ARAYUZ, check_dir=False), name="app")
sablon = Jinja2Templates(directory=KOK / "templates")
# React ekranlarının yolları (frontend/src/App.tsx ile aynı) ve v2'den kalan adreslerin karşılığı
REACT_YOLLARI = ("/", "/dersler", "/derslikler", "/ogretmenler", "/gunluk", "/sinif-dersleri", "/dagitim",
                 "/uret", "/duzenle", "/duzenle/{cozum_id}", "/raporlar")
ESKI_YOLLAR = {"/genel": "/gunluk", "/siniflar": "/sinif-dersleri", "/atamalar": "/sinif-dersleri",
               "/cikti": "/raporlar", "/yazdir/sinif": "/raporlar", "/yazdir/ogretmen": "/raporlar"}


def goster(request, ad, kod=200, **ctx):
    ctx.setdefault("mesaj", request.query_params.get("m"))
    ctx.setdefault("hata", request.query_params.get("h"))
    return sablon.TemplateResponse(request, ad, ctx, status_code=kod)


def git(adres: str) -> RedirectResponse:
    return RedirectResponse(adres, status_code=303)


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


def react_sayfasi():
    """React arayüzünün sayfaları; hangi ekranın çizileceğine tarayıcıdaki yol karar verir."""
    sayfa = ARAYUZ / "index.html"
    if not sayfa.exists():
        return HTMLResponse("Arayüz derlenmemiş: cd frontend && npm ci && npm run build", status_code=503)
    # Derlemeden sonra eski index.html (eski varlık adları) önbellekte kalmasın
    return FileResponse(sayfa, headers={"Cache-Control": "no-cache"})


for _yol in REACT_YOLLARI:
    app.add_api_route(_yol, react_sayfasi, methods=["GET"], include_in_schema=False)
for _eski, _yeni in ESKI_YOLLAR.items():
    app.add_api_route(_eski, lambda _y=_yeni: git(_y), methods=["GET"], include_in_schema=False)


@app.get("/cozum/{id_}")
def eski_cozum_sayfasi(id_: int):
    return git(f"/raporlar?cozum={id_}")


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
        "gun": veri["gun"], "saat": veri["saat"], "gunluk": veri["gunluk"], "zil": db.ayarlar(conn)["zil"],
        "siniflar": [{"id": s["id"], "ad": s["ad"]} for s in veri["siniflar"]],
        "derslikler": [{"id": d["id"], "ad": d["ad"], "kapasite": d["kapasite"]} for d in veri["derslikler"]],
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


@app.get("/api/uret/durum")
def uret_durum(request: Request):
    return request.app.state.uretim.durum()


@app.get("/api/rapor/{cozum_id}")
def api_rapor(cozum_id: int):
    """Raporların girdisi: çözümün adlarla yazılmış anlık görüntüsü. cozum_id=0: yayındaki."""
    conn = db.baglan()
    c = _cozum_al(conn, cozum_id) if cozum_id else db.yayindaki(conn)
    if c is None:
        raise HTTPException(404, "Yayında çözüm yok; Üret sayfasından bir çözümü yayınlayın")
    return {"cozum": {k: c[k] for k in ("id", "ad", "zaman", "durum")} | {"yayinda": bool(c["yayinda"])},
            "sonuc": c["sonuc"], "zil": db.ayarlar(conn)["zil"]}


# ---- çözümler ----
def _cozum_al(conn, id_):
    c = db.cozum(conn, id_)
    if c is None:
        raise HTTPException(404)
    return c


# ---- çıktı ----
def _yayindaki(conn):
    c = db.yayindaki(conn)
    if c is None:
        raise HTTPException(404, "Yayında çözüm yok")
    return c


@app.get("/cikti/ders_programi.json")
def cikti_ders_programi():
    return JSONResponse(cikti.ders_programi_json(_yayindaki(db.baglan())))


@app.get("/cikti/ogretmenler.json")
def cikti_ogretmenler():
    return JSONResponse(cikti.ogretmenler_json(_yayindaki(db.baglan())))
