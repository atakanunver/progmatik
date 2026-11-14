from conftest import kucuk_veri

from dogrula import bos_saat, dogrula

# Elle kurulmuş geçerli bir program (gun, saat 1'den):
#   A: g1 = a1 a1 a2 a2 | g2 = a2 a2 a1 a3
#   B: g1 = a5 a5 a4 a4 | g2 = a5 a5 a6 a4
GECERLI = [
    (1, 1, 1), (1, 1, 2), (2, 1, 3), (2, 1, 4), (2, 2, 1), (2, 2, 2), (1, 2, 3), (3, 2, 4),
    (5, 1, 1), (5, 1, 2), (4, 1, 3), (4, 1, 4), (5, 2, 1), (5, 2, 2), (6, 2, 3), (4, 2, 4),
]


def test_bos_saat():
    assert bos_saat([]) == 0
    assert bos_saat([3]) == 0
    assert bos_saat([1, 2, 3]) == 0
    assert bos_saat([1, 4]) == 2
    assert bos_saat([2, 3, 6]) == 2


def test_gecerli_program_ihlalsiz(veri):
    r = dogrula(veri, GECERLI)
    assert r["ihlaller"] == []
    # o3: g1 saat 1,2 -> 0; g2 saat 1,2,4 -> 1
    assert r["bos"][3] == [0, 1]
    assert r["bos_toplam"] == sum(sum(v) for v in r["bos"].values())


def test_ogretmen_cakismasi(veri):
    # B g1 saat 1-2'yi o1'in dersi (a4) yap: o1 g1 saat 1'de hem A hem B
    y = [t for t in GECERLI if not (t[0] in (4, 5) and t[1] == 1)]
    y += [(4, 1, 1), (4, 1, 2), (5, 1, 3), (5, 1, 4)]
    r = dogrula(veri, y)
    assert any("birden çok sınıfta" in i for i in r["ihlaller"])


def test_sinif_boslugu_ve_eksik_saat(veri):
    y = [t for t in GECERLI if t != (2, 1, 3)]
    r = dogrula(veri, y)
    assert any("boşluklu" in i for i in r["ihlaller"])
    assert any("3/4 saat" in i for i in r["ihlaller"])


def test_kapali_saat_ve_kacin():
    v = kucuk_veri(zaman=[(1, 1, 1, "hayir"), (2, 1, 3, "kacin")])
    r = dogrula(v, GECERLI)
    assert any("kapalı" in i for i in r["ihlaller"])
    assert r["kacin"] == 1


def test_sinir_asimi():
    v = kucuk_veri(sinir=(0, None))
    r = dogrula(v, GECERLI)
    assert r["sinir_asimi"] == sum(max(0, b) for g in r["bos"].values() for b in g)
