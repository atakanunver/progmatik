import json
import time

import pytest
from fastapi.testclient import TestClient
from test_ice_aktar_cikti import ogretmen_json, okul

import app as uygulama
import auth
import cikti
import db
from ice_aktar import donustur, yaz


@pytest.fixture
def ortam(tmp_path, monkeypatch):
    monkeypatch.setattr(db, "DB_YOLU", tmp_path / "p.db")
    monkeypatch.setattr(cikti, "CIKTI_DIZINI", tmp_path / "cikti")
    gizli = tmp_path / "gizli.json"
    gizli.write_text(json.dumps({"sifre_hash": auth.sifre_hash("dogru-sifre"), "imza_anahtari": "ab" * 32}))
    monkeypatch.setattr(auth, "GIZLI", gizli)
    return tmp_path


@pytest.fixture
def istemci(ortam):
    c = TestClient(uygulama.app)
    assert c.post("/giris", data={"sifre": "dogru-sifre"}, follow_redirects=False).status_code == 303
    return c


def test_girissiz_yonlendirilir(ortam):
    c = TestClient(uygulama.app)
    assert c.get("/saglik").json() == {"durum": "ok"}
    r = c.get("/atamalar", follow_redirects=False)
    assert r.status_code == 303 and r.headers["location"] == "/giris"
    assert c.get("/api/uret/durum").status_code == 401
    assert c.post("/giris", data={"sifre": "yanlis"}).status_code == 401


def test_react_yollari_ve_eski_adresler(istemci, tmp_path, monkeypatch):
    (tmp_path / "dist").mkdir()
    (tmp_path / "dist" / "index.html").write_text("<div id=kok></div>")
    monkeypatch.setattr(uygulama, "ARAYUZ", tmp_path / "dist")
    for yol in ("/dersler", "/derslikler", "/ogretmenler", "/gunluk", "/sinif-dersleri", "/dagitim", "/uret",
                "/duzenle/3", "/raporlar"):
        r = istemci.get(yol)
        assert r.text == "<div id=kok></div>" and r.headers["cache-control"] == "no-cache", yol
    for eski, yeni in (("/genel", "/gunluk"), ("/atamalar", "/sinif-dersleri"), ("/cikti", "/raporlar"),
                       ("/cozum/4", "/raporlar?cozum=4")):
        r = istemci.get(eski, follow_redirects=False)
        assert r.status_code == 303 and r.headers["location"] == yeni, eski


def test_ozet_arayuzu_ve_api(istemci, tmp_path, monkeypatch):
    monkeypatch.setattr(uygulama, "ARAYUZ", tmp_path / "yok")
    assert "npm run build" in istemci.get("/").text
    (tmp_path / "dist").mkdir()
    (tmp_path / "dist" / "index.html").write_text("<div id=kok></div>")
    monkeypatch.setattr(uygulama, "ARAYUZ", tmp_path / "dist")
    assert istemci.get("/").text == "<div id=kok></div>"
    assert istemci.get("/duzenle").text == "<div id=kok></div>"
    assert istemci.get("/duzenle/1").text == "<div id=kok></div>"

    yaz(db.baglan(), donustur(okul(), ogretmen_json()))
    o = istemci.get("/api/ozet").json()
    assert (o["sinif_sayisi"], o["ogretmen_sayisi"], o["hata_sayisi"]) == (2, 3, 0)
    assert o["cozum_sayisi"] == 1 and o["yayinda"] is None


def test_uretim_yayin_ve_cikti(istemci):
    yaz(db.baglan(), donustur(okul(), ogretmen_json()))
    assert istemci.get("/cikti/ders_programi.json").status_code == 404
    assert istemci.post("/api/uret/baslat", json={"sure_sn": 10}).json() == {"ok": True}
    for _ in range(100):
        d = istemci.get("/api/uret/durum").json()
        if not d["calisiyor"]:
            break
        time.sleep(0.1)
    assert d.get("cozum_id"), d
    cid = d["cozum_id"]
    assert istemci.post(f"/api/cozum/{cid}/yayinla").json() == {"ok": True}
    dp = istemci.get("/cikti/ders_programi.json").json()
    assert dp["_kaynak"] == "progmatik" and set(dp["siniflar"]) == {"A", "B"}
    assert (cikti.CIKTI_DIZINI / "ders_programi.json").exists()
    assert istemci.get("/cikti/ogretmenler.json").json()["kisa_ad"]["Ali"] == "AL"
    assert istemci.get("/api/rapor/0").json()["cozum"]["id"] == cid
