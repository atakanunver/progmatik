from conftest import kucuk_veri

from kontrol import kontrol


def test_temiz_veri(veri):
    assert kontrol(veri) == {"hatalar": [], "uyarilar": []}


def test_sinif_saat_asimi_ve_eksigi():
    v = kucuk_veri(atamalar=[(1, 1, 1, 1, "3+3+3"), (2, 2, 1, 2, "2")])
    r = kontrol(v)
    assert any("A: haftalık 9 saat" in h for h in r["hatalar"])
    assert any("B: haftalık 2/8" in u for u in r["uyarilar"])


def test_ogretmen_acik_saat_yetmez():
    v = kucuk_veri(zaman=[(1, 1, 1, "hayir"), (1, 1, 2, "hayir"), (1, 2, 4, "hayir")])
    assert any("o1: 6 saat dersi var, açık (✗ olmayan) saati 5" in h for h in kontrol(v)["hatalar"])


def test_ardisik_acik_saat_yok():
    # o2'nin her günü tek saat aralıklı kapalı: 2 saatlik kart sığmaz
    z = [(2, g, s, "hayir") for g in (1, 2) for s in (2, 4)]
    assert any("o2: 2 saatlik kart" in h for h in kontrol(kucuk_veri(zaman=z))["hatalar"])


def test_gecersiz_dagilim():
    v = kucuk_veri(atamalar=[(1, 1, 1, 1, "2+x")])
    assert any("Dağılım anlaşılamadı" in h for h in kontrol(v)["hatalar"])
