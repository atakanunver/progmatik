"""Planlama öncesi kontrol: çözücüyü çalıştırmadan görülebilen imkânsızlıkları açıklar."""
from collections import defaultdict

from db import VeriHatasi, dagilim_coz


def kontrol(veri: dict) -> dict:
    G, S = veri["gun"], veri["saat"]
    sinif = {s["id"]: s["ad"] for s in veri["siniflar"]}
    ogretmen = {o["id"]: o["ad"] for o in veri["ogretmenler"]}
    hayir = defaultdict(set)
    for z in veri["zaman"]:
        if z["durum"] == "hayir":
            hayir[z["ogretmen_id"]].add((z["gun"], z["saat"]))
    hatalar, uyarilar = [], []

    sinif_saat = defaultdict(int)
    ogretmen_saat = defaultdict(int)
    ogretmen_parca = defaultdict(set)
    for a in veri["atamalar"]:
        try:
            parcalar = dagilim_coz(a["dagilim"])
        except VeriHatasi as e:
            hatalar.append(f"{sinif[a['sinif_id']]}: {e}")
            continue
        if max(parcalar) > S:
            hatalar.append(f"{sinif[a['sinif_id']]}: {a['dagilim']} kartı günün saat sayısını ({S}) aşıyor")
        sinif_saat[a["sinif_id"]] += sum(parcalar)
        ogretmen_saat[a["ogretmen_id"]] += sum(parcalar)
        ogretmen_parca[a["ogretmen_id"]].update(parcalar)

    for sid, ad in sinif.items():
        t = sinif_saat[sid]
        if t > G * S:
            hatalar.append(f"{ad}: haftalık {t} saat, ızgarada {G * S} saat var")
        elif 0 < t < G * S:
            uyarilar.append(f"{ad}: haftalık {t}/{G * S} saat; bazı günler erken biter")
        elif t == 0:
            uyarilar.append(f"{ad}: hiç ders ataması yok")

    for oid, ad in ogretmen.items():
        acik = G * S - len(hayir[oid])
        if ogretmen_saat[oid] > acik:
            hatalar.append(f"{ad}: {ogretmen_saat[oid]} saat dersi var, açık (✗ olmayan) saati {acik}")
        for L in ogretmen_parca[oid]:
            if not any(all((g, b + i) not in hayir[oid] for i in range(L))
                       for g in range(1, G + 1) for b in range(1, S - L + 2)):
                hatalar.append(f"{ad}: {L} saatlik kart için art arda {L} açık saat yok")

    return {"hatalar": hatalar, "uyarilar": uyarilar}
