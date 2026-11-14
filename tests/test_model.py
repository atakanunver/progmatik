from collections import defaultdict

from conftest import kucuk_veri

from dogrula import dogrula
from model import AGIRLIK_KACIN, AGIRLIK_SINIR, Cozucu


def coz(v):
    return Cozucu(v).coz(sure_sn=20, is_parcacigi=4)


def ceza_hesapla(r):
    return AGIRLIK_KACIN * r["kacin"] + AGIRLIK_SINIR * r["sinir_asimi"] + r["bos_toplam"]


def test_cozulebilir_ve_ihlalsiz(veri):
    s = coz(veri)
    assert s["durum"] == "OPTIMAL"
    r = dogrula(veri, s["yerlesim"])
    assert r["ihlaller"] == []
    assert len(s["yerlesim"]) == 16
    # Model cezası denetçinin bağımsız hesabıyla aynı (boş saat sayımı doğru)
    assert s["ceza"] == ceza_hesapla(r)


def test_kartlar_bitisik_yerlesir(veri):
    s = coz(veri)
    hucre = {(aid, g, h) for aid, g, h in s["yerlesim"]}
    # a2 = 2+2: her gün tam iki bitişik saat
    for g in (1, 2):
        saatler = sorted(h for aid, gg, h in hucre if aid == 2 and gg == g)
        assert len(saatler) == 2 and saatler[1] == saatler[0] + 1


def test_ideal_dagilim_kartlari_gunlere_yayar():
    v = kucuk_veri(atamalar=[
        (1, 1, 1, 1, "1+1"), (2, 1, 2, 2, "2+2"), (3, 1, 3, 3, "1+1"),
        (4, 2, 1, 3, "2+2"), (5, 2, 2, 1, "1+1"), (6, 2, 3, 2, "1+1"),
    ])
    s = coz(v)
    assert s["durum"] == "OPTIMAL"
    gunler = defaultdict(set)
    for aid, g, _ in s["yerlesim"]:
        gunler[aid].add(g)
    for aid in (1, 3, 5, 6):
        assert gunler[aid] == {1, 2}


def test_kapali_saatlerle_cozumsuz():
    # o1'in 6 saati var; 3 saati kapatılınca 5 hücre kalır
    v = kucuk_veri(zaman=[(1, 1, 1, "hayir"), (1, 1, 2, "hayir"), (1, 2, 4, "hayir")])
    assert coz(v)["durum"] == "INFEASIBLE"


def test_kismi_cozum_kapali_saate_yerlestirmeden_eksigi_bildirir():
    v = kucuk_veri(zaman=[(1, 1, 1, "hayir"), (1, 1, 2, "hayir"), (1, 2, 4, "hayir")])
    sonuc = Cozucu(v, kismi=True).coz(sure_sn=20, is_parcacigi=4)
    assert sonuc["durum"] == "OPTIMAL"
    assert sonuc["yerlesmeyen"]
    assert len(sonuc["yerlesim"]) + sum(k["saat"] for k in sonuc["yerlesmeyen"]) == 16
    assert not {(1, 1, 1), (1, 1, 2), (1, 2, 4)} & {
        (a["ogretmen_id"], g, s)
        for aid, g, s in sonuc["yerlesim"]
        for a in v["atamalar"] if a["id"] == aid
    }


def test_kapali_saate_ders_konmaz():
    v = kucuk_veri(zaman=[(2, 1, 1, "hayir"), (2, 1, 2, "hayir")])
    s = coz(v)
    assert s["durum"] == "OPTIMAL"
    assert dogrula(v, s["yerlesim"])["ihlaller"] == []


def test_kacin_saatinden_kacinir():
    v = kucuk_veri(zaman=[(3, 1, 1, "kacin"), (3, 2, 1, "kacin")])
    s = coz(v)
    r = dogrula(v, s["yerlesim"])
    assert r["kacin"] == 0
    assert s["ceza"] == ceza_hesapla(r)


def test_bos_saat_siniri_cezasi_tutarli():
    v = kucuk_veri(sinir=(0, 0))
    s = coz(v)
    r = dogrula(v, s["yerlesim"])
    assert r["ihlaller"] == []
    assert s["ceza"] == ceza_hesapla(r)


def test_durdur_cozumden_once():
    c = Cozucu(kucuk_veri())
    c.durdur()
    assert c.coz()["durum"] == "DURDURULDU"
