from conftest import kucuk_veri
from test_app import istemci, ortam  # noqa: F401 (fikstürler)
from test_dogrula import GECERLI
from test_ice_aktar_cikti import ogretmen_json, okul

import db
import duzenle
from ice_aktar import donustur, yaz


def test_ders_grubu():
    assert duzenle.ders_grubu("türk dili ve edebiyatı") == "tde"
    assert duzenle.ders_grubu("matematik uygulamaları") == "say"
    assert duzenle.ders_grubu("felsefe") == "soz"


def test_kartlar_dagilima_gore_bolunur_ve_geri_doner(veri):
    k = duzenle.kartlar(veri, GECERLI)
    # a2 = 2+2: iki ayrı günde 2'şer saatlik kart
    assert sorted((x["gun"], x["bas"], x["uz"]) for x in k if x["atama"] == 2) == [(1, 3, 2), (2, 1, 2)]
    assert sum(x["uz"] for x in k) == 16 and all(x["gun"] for x in k)
    assert sorted(duzenle.yerlesime(k)) == sorted(GECERLI)


def test_eksik_yerlesim_yerlesmemis_kart_olur():
    v = kucuk_veri()
    k = duzenle.kartlar(v, [t for t in GECERLI if t[0] != 1])  # a1 (2+1) hiç yerleşmemiş
    bos = sorted(x["uz"] for x in k if x["atama"] == 1)
    assert bos == [1, 2] and all(x["gun"] is None for x in k if x["atama"] == 1)


def test_bitisik_iki_kart_dagilima_gore_ayrilir():
    v = kucuk_veri(atamalar=[(1, 1, 1, 1, "2+2")])
    k = duzenle.kartlar(v, [(1, 1, s) for s in (1, 2, 3, 4)])
    assert [(x["bas"], x["uz"]) for x in k] == [(1, 2), (3, 2)]


def test_duzenleyici_api_akisi(istemci):  # noqa: F811
    assert istemci.get("/api/duzenleyici/0").status_code == 404
    cid = yaz(db.baglan(), donustur(okul(), ogretmen_json()))
    d = istemci.get("/api/duzenleyici/0").json()
    assert d["cozum"]["id"] == cid and sum(k["uz"] for k in d["kartlar"]) == 16
    assert {x["grup"] for x in d["dersler"]} <= {"say", "dil", "tde", "soz", "spor", "sanat", "reh"}

    oid = d["ogretmenler"][0]["id"]
    assert istemci.put(f"/api/ogretmen/{oid}/zaman", json={"hucreler": {"1-2": "hayir", "1-3": "kacin"}}).json() == {"kaydedildi": 2}
    assert istemci.get("/api/duzenleyici/0").json()["kapali"] == {f"{oid}-1-2": "hayir", f"{oid}-1-3": "kacin"}
    assert istemci.put(f"/api/ogretmen/{oid}/zaman", json={"hucreler": {"1-2": "x"}}).status_code == 422

    # bir kartı programdan çıkarıp kaydet: yeni çözüm eksik saat ihlaliyle kaydedilir
    kartlar = d["kartlar"]
    kartlar[0]["gun"] = None
    r = istemci.post("/api/cozum", json={"kaynak": cid, "kartlar": kartlar}).json()
    c = db.cozum(db.baglan(), r["id"])
    assert c["durum"] == "ELLE" and c["ozet"]["ihlal"] >= 1 and "#1'den" in c["ad"]
    assert istemci.post("/api/cozum", json={"kaynak": cid}).status_code == 422
