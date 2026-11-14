"""v3 adımları: derslik kısıtı, gün başına ders sayısı, öğretmensiz sınıf dersi ve eski DB göçü."""
import sqlite3
import threading

import pytest
from conftest import kucuk_veri

import db
from cikti import sonuc_uret
from dogrula import dogrula
from kontrol import kontrol
from model import Cozucu


def coz(v):
    return Cozucu(v).coz(sure_sn=20, is_parcacigi=4)


# ---- veritabanı ----
@pytest.fixture
def conn(tmp_path):
    return db.baglan(tmp_path / "t.db")


def test_gunluk_saat_ayari(conn):
    assert db.ayarlar(conn)["gunluk_saat"] == [8] * 5
    db.ayar_yaz(conn, [8, 8, 8, 8, 7], [])
    a = db.ayarlar(conn)
    assert (a["gun_sayisi"], a["saat_sayisi"], a["gunluk_saat"]) == (5, 8, [8, 8, 8, 8, 7])
    v = db.veri(conn)
    assert (v["gun"], v["saat"], v["gunluk"]) == (5, 8, [8, 8, 8, 8, 7])
    for kotu in ([], [8] * 8, [8, 0], [8, 15]):
        with pytest.raises(db.VeriHatasi):
            db.ayar_yaz(conn, kotu, [])


def test_derslik_ve_ogretmensiz_sinif_dersi(conn):
    lab = db.ekle(conn, "derslik", ad="Fizik lab", kisa_ad="FL", kapasite="1")
    with pytest.raises(db.VeriHatasi):
        db.ekle(conn, "derslik", ad="Salon", kapasite="0")
    s = db.ekle(conn, "sinif", ad="9-A")
    d = db.ekle(conn, "ders", ad="fizik", derslik_id=lab)
    a = db.ekle(conn, "atama", sinif_id=s, ders_id=d, dagilim="2", derslik_id=lab)
    b = db.ekle(conn, "atama", sinif_id=s, ders_id=d, dagilim="1")  # bölünmüş ders, ikinci öğretmen sonra
    v = db.veri(conn)
    assert v["derslikler"][0]["kapasite"] == 1 and v["dersler"][0]["derslik_id"] == lab
    assert [(x["id"], x["ogretmen_id"], x["derslik_id"]) for x in v["atamalar"]] == [(a, None, lab), (b, None, None)]
    o = db.ekle(conn, "ogretmen", ad="Ayşe")
    db.guncelle(conn, "atama", a, ogretmen_id=o)
    assert db.liste(conn, "atama")[0]["ogretmen_id"] == o
    with pytest.raises(db.VeriHatasi, match="bağlı"):
        db.sil(conn, "derslik", lab)


def _eski_db(tmp_path):
    yol = tmp_path / "veri" / "progmatik.db"
    yol.parent.mkdir()
    eski = sqlite3.connect(yol)
    eski.executescript("""
        CREATE TABLE ayar (anahtar TEXT PRIMARY KEY, deger TEXT NOT NULL);
        INSERT INTO ayar VALUES ('gun_sayisi', '5'), ('saat_sayisi', '7'), ('zil', '[]');
        CREATE TABLE ders (id INTEGER PRIMARY KEY, ad TEXT NOT NULL UNIQUE, kisa_ad TEXT NOT NULL DEFAULT '');
        CREATE TABLE sinif (id INTEGER PRIMARY KEY, ad TEXT NOT NULL UNIQUE, seviye INTEGER);
        CREATE TABLE ogretmen (id INTEGER PRIMARY KEY, ad TEXT NOT NULL UNIQUE, kisa_ad TEXT NOT NULL DEFAULT '',
                               max_gunluk_bos INTEGER, max_haftalik_bos INTEGER);
        CREATE TABLE atama (id INTEGER PRIMARY KEY, sinif_id INTEGER NOT NULL REFERENCES sinif(id),
                            ders_id INTEGER NOT NULL REFERENCES ders(id),
                            ogretmen_id INTEGER NOT NULL REFERENCES ogretmen(id), dagilim TEXT NOT NULL,
                            UNIQUE (sinif_id, ders_id, ogretmen_id));
        INSERT INTO ders VALUES (1, 'matematik', 'MAT');
        INSERT INTO sinif VALUES (1, '9-A', 9);
        INSERT INTO ogretmen VALUES (1, 'Ayşe', 'AY', NULL, NULL);
        INSERT INTO atama VALUES (7, 1, 1, 1, '2+2');
    """)
    eski.commit()
    eski.close()
    return yol


def test_eski_db_gocu_veriyi_korur_ve_yedek_alir(tmp_path):
    yol = _eski_db(tmp_path)
    conn = db.baglan(yol)
    v = db.veri(conn)
    assert v["atamalar"] == [{"id": 7, "sinif_id": 1, "ders_id": 1, "ogretmen_id": 1, "dagilim": "2+2",
                              "derslik_id": None}]
    assert v["gunluk"] == [7] * 5 and v["dersler"][0]["derslik_id"] is None
    db.ekle(conn, "atama", sinif_id=1, ders_id=1, dagilim="1")  # öğretmensiz satır artık kabul edilir
    yedekler = list((yol.parent / "yedek").glob("progmatik-*.db"))
    assert len(yedekler) == 1
    assert sqlite3.connect(yedekler[0]).execute("SELECT COUNT(*) FROM atama").fetchone() == (1,)
    db.baglan(yol)  # ikinci açılışta göç ve yedek tekrarlanmaz
    assert len(list((yol.parent / "yedek").glob("*.db"))) == 1


def test_eszamanli_ilk_acilista_goc_bir_kez_ve_kilitsiz(tmp_path):
    # Tarayıcı ilk açılışta /api/ozet ve /api/veri'yi aynı anda ister: iki iş parçacığı birden baglan() çağırır.
    yol = _eski_db(tmp_path)
    hatalar = []

    def ac():
        try:
            db.veri(db.baglan(yol))
        except Exception as e:  # noqa: BLE001
            hatalar.append(e)

    isler = [threading.Thread(target=ac) for _ in range(6)]
    for t in isler:
        t.start()
    for t in isler:
        t.join()
    assert hatalar == []
    assert len(list((yol.parent / "yedek").glob("*.db"))) == 1
    db.ekle(db.baglan(yol), "derslik", ad="Lab")  # yazma kilidi açık kalmamış


# ---- çözücü ve denetçi ----
def test_gun_basina_ders_sayisi():
    # Her sınıf 7 saat: 1. gün 4, 2. gün 3 saat
    v = kucuk_veri(gunluk=[4, 3], atamalar=[(1, 1, 1, 1, "2+1"), (2, 1, 2, 2, "2+2"),
                                           (3, 2, 1, 1, "2+1"), (4, 2, 2, 3, "2+2")])
    s = coz(v)
    assert s["durum"] == "OPTIMAL"
    assert not [t for t in s["yerlesim"] if t[1] == 2 and t[2] == 4]
    assert dogrula(v, s["yerlesim"])["ihlaller"] == []
    assert any("Izgara dışı" in i for i in dogrula(v, [*s["yerlesim"], (1, 2, 4)])["ihlaller"])


def _lab_verisi(kapasite):
    # 1 gün 2 saat. İki sınıfın da lab dersi 1. saate zorunlu (öğretmenleri 2. saatte kapalı).
    return kucuk_veri(gun=1, saat=2, ogretmen_sayisi=4, derslikler=[(1, kapasite)],
                      atamalar=[(1, 1, 1, 1, "1", 1), (2, 1, 2, 2, "1"), (3, 2, 1, 3, "1", 1), (4, 2, 2, 4, "1")],
                      zaman=[(1, 1, 2, "hayir"), (3, 1, 2, "hayir")])


def test_derslik_kapasitesi_asilmaz():
    assert coz(_lab_verisi(1))["durum"] == "INFEASIBLE"
    v = _lab_verisi(2)
    s = coz(v)
    assert s["durum"] == "OPTIMAL" and dogrula(v, s["yerlesim"])["ihlaller"] == []
    ihlal = dogrula(_lab_verisi(1), s["yerlesim"])["ihlaller"]
    assert any("lab1" in i for i in ihlal)


def test_kontrol_ogretmensiz_ders_ve_derslik_yuku():
    v = kucuk_veri(atamalar=[(1, 1, 1, None, "2+2+2+2")])
    assert any("öğretmen" in h.lower() for h in kontrol(v)["hatalar"])
    # 2 gün x 4 saat = 8 saatlik derslik, kapasite 1; 9 saat lab dersi sığmaz
    v = kucuk_veri(derslikler=[(1, 1)], atamalar=[(1, 1, 1, 1, "2+2+1", 1), (2, 2, 1, 2, "2+2", 1)])
    assert any("lab1" in h for h in kontrol(v)["hatalar"])


def test_kontrol_kisa_gunu_sayar():
    v = kucuk_veri(gunluk=[4, 3])  # sınıflar 8 saat istiyor, ızgara 7
    assert any("7 saat" in h for h in kontrol(v)["hatalar"])


def test_sonuc_derslik_adini_tasir():
    v = kucuk_veri(derslikler=[(1, 1)], atamalar=[(1, 1, 1, 1, "1", 1)])
    s = sonuc_uret(v, [(1, 1, 1)])
    assert s["siniflar"]["A"]["pazartesi"]["1"] == {"ders": "d1", "ogretmen": "o1", "derslik": "lab1"}
    assert s["gunluk"] == [4, 4]
