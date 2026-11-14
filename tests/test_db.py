import pytest

import db


@pytest.fixture
def conn(tmp_path):
    return db.baglan(tmp_path / "t.db")


def test_varsayilan_ayar(conn):
    assert db.ayarlar(conn) == {"gun_sayisi": 5, "saat_sayisi": 8, "gunluk_saat": [8] * 5, "zil": []}
    assert db.bos_mu(conn)


def test_crud_ve_dagilim_normallesir(conn):
    s = db.ekle(conn, "sinif", ad="9-A", seviye=9)
    d = db.ekle(conn, "ders", ad="matematik", kisa_ad="MAT")
    o = db.ekle(conn, "ogretmen", ad="Ayşe", kisa_ad="AY", max_gunluk_bos="")
    a = db.ekle(conn, "atama", sinif_id=s, ders_id=d, ogretmen_id=o, dagilim=" 2 + 2+1")
    assert db.liste(conn, "atama")[0]["dagilim"] == "2+2+1"
    assert db.liste(conn, "ogretmen")[0]["max_gunluk_bos"] is None
    db.guncelle(conn, "atama", a, dagilim="2+2")
    assert db.veri(conn)["atamalar"][0]["dagilim"] == "2+2"


def test_dogrulama_hatalari(conn):
    s = db.ekle(conn, "sinif", ad="9-A")
    d = db.ekle(conn, "ders", ad="matematik")
    o = db.ekle(conn, "ogretmen", ad="Ayşe")
    with pytest.raises(db.VeriHatasi, match="zaten kayıtlı"):
        db.ekle(conn, "sinif", ad="9-A")
    with pytest.raises(db.VeriHatasi, match="boş olamaz"):
        db.ekle(conn, "ders", ad="  ")
    with pytest.raises(db.VeriHatasi, match="1-3 saat"):
        db.ekle(conn, "atama", sinif_id=s, ders_id=d, ogretmen_id=o, dagilim="4+1")
    db.ekle(conn, "atama", sinif_id=s, ders_id=d, ogretmen_id=o, dagilim="2")
    with pytest.raises(db.VeriHatasi, match="zaten atanmış"):
        db.ekle(conn, "atama", sinif_id=s, ders_id=d, ogretmen_id=o, dagilim="1")
    with pytest.raises(db.VeriHatasi, match="bağlı ders ataması"):
        db.sil(conn, "ogretmen", o)
    with pytest.raises(db.VeriHatasi, match="Bilinmeyen tablo"):
        db.liste(conn, "cozum; DROP")


def test_zaman_tablosu(conn):
    o = db.ekle(conn, "ogretmen", ad="Ayşe")
    db.zaman_tablosu_yaz(conn, o, {(1, 1): "hayir", (1, 2): "kacin", (2, 1): "evet"})
    assert db.zaman_tablosu(conn, o) == {(1, 1): "hayir", (1, 2): "kacin"}
    db.sil(conn, "ogretmen", o)  # ataması yok: zaman tablosu da silinir
    assert db.veri(conn)["zaman"] == []


def test_cozum_yayinla(conn):
    c1 = db.cozum_kaydet(conn, "bir", "OPTIMAL", 1.0, 5, {}, {}, [])
    c2 = db.cozum_kaydet(conn, "iki", "FEASIBLE", 2.0, 7, {"bos_toplam": 3}, {"A": {}}, [[1, 1, 1]])
    db.yayinla(conn, c1)
    db.yayinla(conn, c2)
    assert db.yayindaki(conn)["id"] == c2
    assert db.cozum(conn, c2)["yerlesim"] == [[1, 1, 1]]
    db.cozum_sil(conn, c2)  # yayındaki silinmez
    assert db.cozum(conn, c2) is not None
    db.cozum_sil(conn, c1)
    assert [c["id"] for c in db.cozumler(conn)] == [c2]
