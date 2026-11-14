"""Elle düzenleyici: çözüm yerleşimi <-> ders kartları (sürükle-bırakın birimi)."""
from collections import Counter, defaultdict

from db import dagilim_coz

# Kart rengi için ders grubu (arayüzde soluk zemin + kenar rengi)
GRUPLAR = [
    ("türk dili", "tde"), ("matematik", "say"), ("fizik", "say"), ("kimya", "say"), ("biyoloji", "say"),
    ("bilişim", "say"), ("ingilizce", "dil"), ("almanca", "dil"), ("beden", "spor"), ("spor", "spor"),
    ("görsel", "sanat"), ("müzik", "sanat"), ("rehberlik", "reh"), ("sağlık", "reh"),
]


def ders_grubu(ad: str) -> str:
    return next((g for k, g in GRUPLAR if k in ad), "soz")


def kartlar(veri: dict, yerlesim: list) -> list[dict]:
    """Yerleşimi atamanın dağılımına göre kartlara böler; yerleşmemiş parçalar gun=None kart olur."""
    atama = {a["id"]: a for a in veri["atamalar"]}
    hucre = defaultdict(set)
    for aid, g, s in yerlesim:
        if aid in atama:
            hucre[aid, g].add(s)
    kalan = {aid: Counter(dagilim_coz(a["dagilim"])) for aid, a in atama.items()}
    sonuc = []

    def ekle(aid, gun, bas, uz):
        a = atama[aid]
        sonuc.append({"id": len(sonuc) + 1, "atama": aid, "sinif_id": a["sinif_id"], "ders_id": a["ders_id"],
                      "ogretmen_id": a["ogretmen_id"], "derslik_id": a.get("derslik_id"),
                      "gun": gun, "bas": bas, "uz": uz})

    for (aid, g), saatler in sorted(hucre.items()):
        saatler = sorted(saatler)
        i = 0
        while i < len(saatler):
            j = i
            while j + 1 < len(saatler) and saatler[j + 1] == saatler[j] + 1:
                j += 1
            bas, uzunluk = saatler[i], j - i + 1
            while uzunluk:
                # Bu bloğa sığan en büyük dağılım parçası; parça kalmadıysa tek saatlik kart
                uz = max((p for p, n in kalan[aid].items() if n and p <= uzunluk), default=1)
                if kalan[aid][uz]:
                    kalan[aid][uz] -= 1
                ekle(aid, g, bas, uz)
                bas += uz
                uzunluk -= uz
            i = j + 1
    for aid, sayac in kalan.items():
        for uz, n in sayac.items():
            for _ in range(n):
                ekle(aid, None, None, uz)
    return sonuc


def yerlesime(kart_listesi: list[dict]) -> list[tuple[int, int, int]]:
    return [(k["atama"], k["gun"], k["bas"] + i) for k in kart_listesi if k.get("gun") for i in range(k["uz"])]
