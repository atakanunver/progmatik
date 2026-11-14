"""React adım ekranlarının JSON API'si."""
from test_app import istemci, ortam  # noqa: F401 (fikstürler)
from test_ice_aktar_cikti import ogretmen_json, okul

import db
from ice_aktar import donustur, yaz


def test_girissiz_api_401(ortam):  # noqa: F811
    from fastapi.testclient import TestClient

    import app as uygulama
    c = TestClient(uygulama.app)
    assert c.get("/api/veri").status_code == 401
    assert c.post("/api/kayit/ders", json={"ad": "x"}).status_code == 401


def test_kayit_crud_ve_hata(istemci):  # noqa: F811
    lab = istemci.post("/api/kayit/derslik", json={"ad": "Fizik lab", "kisa_ad": "FL", "kapasite": 1}).json()["id"]
    d = istemci.post("/api/kayit/ders", json={"ad": "fizik", "kisa_ad": "FİZ", "derslik_id": lab}).json()["id"]
    s = istemci.post("/api/kayit/sinif", json={"ad": "9-A", "seviye": 9}).json()["id"]
    a = istemci.post("/api/kayit/atama", json={"sinif_id": s, "ders_id": d, "dagilim": "2+1",
                                               "derslik_id": lab, "ogretmen_id": None}).json()["id"]
    r = istemci.post("/api/kayit/ders", json={"ad": "fizik"})
    assert r.status_code == 422 and r.json()["detail"] == "Bu ad zaten kayıtlı"
    assert istemci.post("/api/kayit/cozum", json={}).status_code == 422

    o = istemci.post("/api/kayit/ogretmen", json={"ad": "Ayşe", "kisa_ad": "AY"}).json()["id"]
    assert istemci.put(f"/api/kayit/atama/{a}", json={"ogretmen_id": o}).json() == {"ok": True}
    v = istemci.get("/api/veri").json()
    assert v["atamalar"] == [{"id": a, "sinif_id": s, "ders_id": d, "ogretmen_id": o, "dagilim": "2+1",
                              "derslik_id": lab}]
    assert v["ayar"]["gunluk_saat"] == [8] * 5 and v["kontrol"]["hatalar"] == []

    assert istemci.delete(f"/api/kayit/derslik/{lab}").status_code == 422  # bağlı kayıt var
    assert istemci.delete(f"/api/kayit/atama/{a}").json() == {"ok": True}
    assert istemci.get("/api/veri").json()["atamalar"] == []


def test_ayar(istemci):  # noqa: F811
    r = istemci.put("/api/ayar", json={"gunluk_saat": [8, 8, 8, 8, 7], "zil": [["08:30", "09:10"]]})
    assert r.json() == {"ok": True}
    assert istemci.get("/api/veri").json()["ayar"] == {
        "gun_sayisi": 5, "saat_sayisi": 8, "gunluk_saat": [8, 8, 8, 8, 7], "zil": [["08:30", "09:10"]]}
    assert istemci.put("/api/ayar", json={"gunluk_saat": [0]}).status_code == 422
    assert istemci.put("/api/ayar", json={"gunluk_saat": [8], "zil": [["8:30"]]}).status_code == 422


def test_cozum_listesi_yayin_ve_rapor(istemci):  # noqa: F811
    assert istemci.get("/api/rapor/0").status_code == 404
    cid = yaz(db.baglan(), donustur(okul(), ogretmen_json()))
    cozumler = istemci.get("/api/cozumler").json()
    assert [c["id"] for c in cozumler] == [cid] and "sonuc" not in cozumler[0]
    assert istemci.post(f"/api/cozum/{cid}/yayinla").json() == {"ok": True}
    r = istemci.get("/api/rapor/0").json()
    assert r["cozum"]["id"] == cid and r["cozum"]["yayinda"] and r["sonuc"]["siniflar"]
    assert istemci.delete(f"/api/cozum/{cid}").status_code == 422  # yayındaki silinmez
    assert istemci.get("/api/uret/durum").json()["calisiyor"] is False
