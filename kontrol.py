"""Planlama öncesi kontrol: çözücüyü çalıştırmadan görülebilen imkânsızlıkları açıklar."""
from collections import defaultdict

from db import VeriHatasi, dagilim_coz


def kontrol(veri: dict) -> dict:
    G, S = veri["gun"], veri["saat"]
    gunluk = veri.get("gunluk") or [S] * G
    izgara = sum(gunluk)
    sinif = {s["id"]: s["ad"] for s in veri["siniflar"]}
    ders = {d["id"]: d["ad"] for d in veri["dersler"]}
    ogretmen = {o["id"]: o["ad"] for o in veri["ogretmenler"]}
    derslik = {d["id"]: d for d in veri.get("derslikler", [])}
    hayir = defaultdict(set)
    for z in veri["zaman"]:
        if z["durum"] == "hayir":
            hayir[z["ogretmen_id"]].add((z["gun"], z["saat"]))
    hatalar, uyarilar = [], []

    sinif_saat = defaultdict(int)
    ogretmen_saat = defaultdict(int)
    ogretmen_parca = defaultdict(set)
    derslik_saat = defaultdict(int)
    for a in veri["atamalar"]:
        try:
            parcalar = dagilim_coz(a["dagilim"])
        except VeriHatasi as e:
            hatalar.append(f"{sinif[a['sinif_id']]}: {e}")
            continue
        if max(parcalar) > max(gunluk):
            hatalar.append(f"{sinif[a['sinif_id']]}: {a['dagilim']} kartı günün saat sayısını ({max(gunluk)}) aşıyor")
        sinif_saat[a["sinif_id"]] += sum(parcalar)
        if a["ogretmen_id"] is None:
            hatalar.append(f"{sinif[a['sinif_id']]}: {ders.get(a['ders_id'], '?')} dersine öğretmen atanmamış")
        else:
            ogretmen_saat[a["ogretmen_id"]] += sum(parcalar)
            ogretmen_parca[a["ogretmen_id"]].update(parcalar)
        if a.get("derslik_id") is not None:
            derslik_saat[a["derslik_id"]] += sum(parcalar)

    for sid, ad in sinif.items():
        t = sinif_saat[sid]
        if t > izgara:
            hatalar.append(f"{ad}: haftalık {t} saat, ızgarada {izgara} saat var")
        elif 0 < t < izgara:
            uyarilar.append(f"{ad}: haftalık {t}/{izgara} saat; bazı günler erken biter")
        elif t == 0:
            uyarilar.append(f"{ad}: hiç ders ataması yok")

    for oid, ad in ogretmen.items():
        acik = sum(1 for g in range(1, G + 1) for s in range(1, gunluk[g - 1] + 1) if (g, s) not in hayir[oid])
        if ogretmen_saat[oid] > acik:
            hatalar.append(f"{ad}: {ogretmen_saat[oid]} saat dersi var, açık (✗ olmayan) saati {acik}")
        for L in ogretmen_parca[oid]:
            if not any(all((g, b + i) not in hayir[oid] for i in range(L))
                       for g in range(1, G + 1) for b in range(1, gunluk[g - 1] - L + 2)):
                hatalar.append(f"{ad}: {L} saatlik kart için art arda {L} açık saat yok")

    for did, t in derslik_saat.items():
        d = derslik[did]
        if t > d["kapasite"] * izgara:
            hatalar.append(f"{d['ad']}: haftalık {t} saat ders, derslikte {d['kapasite'] * izgara} saat yer var")

    return {"hatalar": hatalar, "uyarilar": uyarilar}
