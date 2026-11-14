import json

import pytest

import cikti
import db
from ice_aktar import donustur, kisalt, yaz

# 2 sınıf, 2 gün, 4 saat. A'da "edb" iki öğretmene bölünmüş.
PROGRAM = {
    "A": {1: ["mat", "mat", "edb", "edb"], 2: ["edb", "fiz", "mat", "mat"]},
    "B": {1: ["fiz", "fiz", "mat", "mat"], 2: ["mat", "mat", "fiz", "edb"]},
}
OGRETMEN = {
    "A": {1: ["Ali", "Ali", "Can", "Can"], 2: ["Ece", "Can", "Ali", "Ali"]},
    "B": {1: ["Can", "Can", "Ali", "Ali"], 2: ["Ali", "Ali", "Can", "Ece"]},
}


def okul():
    return {
        "siniflar": [{"ad": "A", "seviye": 9}, {"ad": "B", "seviye": 10}],
        "program": [{"sinif": s, "gun": g, "ders_no": i + 1, "ders": d}
                    for s, gunler in PROGRAM.items() for g, l in gunler.items() for i, d in enumerate(l)],
        "zil": [["08:10", "08:50"]] * 4,
    }


def ogretmen_json():
    return {"program": {s: {db.GUN_ANAHTAR[g - 1]: {str(i + 1): [o] for i, o in enumerate(l)}
                            for g, l in gunler.items()} for s, gunler in OGRETMEN.items()},
            "kisa_ad": {"Ali": "AL", "Can": "CA", "Ece": "EC"}}


def test_kisalt():
    assert kisalt("türk dili ve edebiyatı") == "TDE"
    assert kisalt("din kültürü ve ahlak bilgisi") == "DKAB"
    assert kisalt("kimya") == "KİM"


def test_donustur_bloklari_kartlara_cevirir():
    d = donustur(okul(), ogretmen_json())
    assert (d["gun"], d["saat"]) == (2, 4)
    assert d["atamalar"][("A", "mat", "Ali")] == "2+2"
    assert d["atamalar"][("A", "edb", "Can")] == "2"
    assert d["atamalar"][("A", "edb", "Ece")] == "1"
    assert d["atamalar"][("B", "mat", "Ali")] == "2+2"
    assert len(d["yerlesim"]) == 16


def test_eksik_ogretmen_reddedilir():
    oj = ogretmen_json()
    del oj["program"]["A"]["pazartesi"]["1"]
    with pytest.raises(db.VeriHatasi, match="Öğretmeni bulunamayan 1 saat"):
        donustur(okul(), oj)


@pytest.fixture
def ice_aktarilmis(tmp_path):
    conn = db.baglan(tmp_path / "t.db")
    cid = yaz(conn, donustur(okul(), ogretmen_json()))
    return conn, db.cozum(conn, cid)


def test_asc_cozumu_ihlalsiz(ice_aktarilmis):
    _, c = ice_aktarilmis
    assert c["ozet"]["ihlal"] == 0
    # Ece: g2 saat 1 (A) + 4 (B) -> 2 boş; diğerleri 0
    assert c["ozet"]["bos_toplam"] == 2


def test_ders_programi_json_kaynakla_birebir(ice_aktarilmis):
    _, c = ice_aktarilmis
    beklenen = {s: {db.GUN_ANAHTAR[g - 1]: {str(i + 1): d for i, d in enumerate(l)} for g, l in gunler.items()}
                for s, gunler in PROGRAM.items()}
    assert cikti.ders_programi_json(c)["siniflar"] == beklenen


def test_ogretmenler_json_bicimi(ice_aktarilmis):
    _, c = ice_aktarilmis
    oj = cikti.ogretmenler_json(c)
    assert oj["program"] == ogretmen_json()["program"]
    assert oj["kisa_ad"] == {"Ali": "AL", "Can": "CA", "Ece": "EC"}
    ali = next(o for o in oj["ogretmenler"] if o["ad_soyad"] == "Ali")
    assert ali == {"ad_soyad": "Ali", "dersler": ["mat"], "siniflar": ["A", "B"]}


def test_dosyalari_atomik_yazar(ice_aktarilmis, tmp_path):
    _, c = ice_aktarilmis
    yollar = cikti.dosyalari_yaz(c, tmp_path / "cikti")
    assert sorted(p.name for p in yollar) == ["ders_programi.json", "ogretmenler.json"]
    assert json.loads(yollar[0].read_text())["_kaynak"] == "progmatik"
    assert not list((tmp_path / "cikti").glob("*.tmp"))


def test_ogretmen_izgarasi(ice_aktarilmis):
    _, c = ice_aktarilmis
    iz = cikti.ogretmen_izgarasi(c["sonuc"])
    assert iz["Ece"] == {"sali": {"1": {"sinif": "A", "ders": "edb"}, "4": {"sinif": "B", "ders": "edb"}}}
