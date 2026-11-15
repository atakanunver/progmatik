"""Çözücüden bağımsız denetçi: bir yerleşimin kesin kısıt ihlallerini ve öğretmen boş saatlerini hesaplar.

yerlesim: [(atama_id, gun, saat), ...]; gun ve saat 1'den başlar.
"""
from collections import defaultdict

from db import dagilim_coz


def bos_saat(saatler: list[int]) -> int:
    """Bir gündeki ders saatleri arasında kalan boş saat sayısı (pencere)."""
    return max(saatler) - min(saatler) + 1 - len(saatler) if saatler else 0


def dogrula(veri: dict, yerlesim: list) -> dict:
    G, S = veri["gun"], veri["saat"]
    gunluk = veri.get("gunluk") or [S] * G
    atama = {a["id"]: a for a in veri["atamalar"]}
    sinif_ad = {s["id"]: s["ad"] for s in veri["siniflar"]}
    ogretmen = {o["id"]: o for o in veri["ogretmenler"]}
    derslik = {d["id"]: d for d in veri.get("derslikler", [])}
    zaman = {(z["ogretmen_id"], z["gun"], z["saat"]): z["durum"] for z in veri["zaman"]}
    ihlaller = []

    sinif_hucre = defaultdict(list)
    ogretmen_hucre = defaultdict(list)
    derslik_hucre = defaultdict(list)
    yerlesen_saat = defaultdict(int)
    for aid, g, s in yerlesim:
        a = atama.get(aid)
        if a is None:
            ihlaller.append(f"Bilinmeyen atama #{aid}")
            continue
        if not (1 <= g <= G and 1 <= s <= gunluk[g - 1]):
            ihlaller.append(f"Izgara dışı yerleşim: atama #{aid}, gün {g}, saat {s}")
            continue
        sinif_hucre[(a["sinif_id"], g, s)].append(aid)
        if a["ogretmen_id"] is not None:
            ogretmen_hucre[(a["ogretmen_id"], g, s)].append(aid)
        if a.get("derslik_id") is not None:
            derslik_hucre[(a["derslik_id"], g, s)].append(aid)
        yerlesen_saat[aid] += 1

    for (sid, g, s), l in sinif_hucre.items():
        if len(l) > 1:
            ihlaller.append(f"{sinif_ad[sid]}: gün {g} saat {s} birden çok ders")
    for (did, g, s), l in derslik_hucre.items():
        if len(l) > derslik[did]["kapasite"]:
            ihlaller.append(f"{derslik[did]['ad']}: gün {g} saat {s} {len(l)} ders, kapasite {derslik[did]['kapasite']}")
    for (oid, g, s), l in ogretmen_hucre.items():
        if len(l) > 1:
            ihlaller.append(f"{ogretmen[oid]['ad']}: gün {g} saat {s} birden çok sınıfta")
        if zaman.get((oid, g, s)) == "hayir":
            ihlaller.append(f"{ogretmen[oid]['ad']}: gün {g} saat {s} kapalı (✗) saatte ders")

    for aid, a in atama.items():
        if a["ogretmen_id"] is None:
            ihlaller.append(f"{sinif_ad[a['sinif_id']]} atama #{aid}: öğretmen atanmamış")
        gereken = sum(dagilim_coz(a["dagilim"]))
        if yerlesen_saat[aid] != gereken:
            ihlaller.append(f"{sinif_ad[a['sinif_id']]} atama #{aid}: {yerlesen_saat[aid]}/{gereken} saat yerleşti")

    for sid, ad in sinif_ad.items():
        for g in range(1, G + 1):
            dolu = [s for s in range(1, S + 1) if sinif_hucre.get((sid, g, s))]
            if dolu and dolu != list(range(1, len(dolu) + 1)):
                ihlaller.append(f"{ad}: gün {g} boşluklu ya da 1. saatten başlamıyor")

    bos = {}
    kacin = 0
    asim = 0
    for oid, o in ogretmen.items():
        gunluk_bos = []
        for g in range(1, G + 1):
            saatler = [s for s in range(1, S + 1) if ogretmen_hucre.get((oid, g, s))]
            gunluk_bos.append(bos_saat(saatler))
            kacin += sum(1 for s in saatler if zaman.get((oid, g, s)) == "kacin")
            if o["max_gunluk_bos"] is not None:
                asim += max(0, gunluk_bos[-1] - o["max_gunluk_bos"])
        if o["max_haftalik_bos"] is not None:
            asim += max(0, sum(gunluk_bos) - o["max_haftalik_bos"])
        bos[oid] = gunluk_bos

    return {
        "ihlaller": ihlaller,
        "bos": bos,
        "bos_toplam": sum(sum(v) for v in bos.values()),
        "kacin": kacin,
        "sinir_asimi": asim,
    }
