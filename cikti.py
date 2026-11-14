"""Çözüm anlık görüntüsü ve Farabi'ye giden dosyalar (tahtayoklama/data/ders_programi.json ve
dashboard/config/ogretmenler.json biçimleri)."""
import json
import os
import re
from pathlib import Path

from db import GUN_ANAHTAR, KOK

CIKTI_DIZINI = Path(os.environ.get("PROGMATIK_CIKTI", KOK / "cikti"))


def _sinif_sirasi(ad: str):
    m = re.match(r"(\d+)", ad)
    return (int(m.group(1)) if m else 99, ad)


def sonuc_uret(veri: dict, yerlesim: list) -> dict:
    """Girdiler sonradan değişse de bozulmayan, adlarla yazılmış program."""
    atama = {a["id"]: a for a in veri["atamalar"]}
    sinif = {s["id"]: s["ad"] for s in veri["siniflar"]}
    ders = {d["id"]: d for d in veri["dersler"]}
    ogretmen = {o["id"]: o for o in veri["ogretmenler"]}
    derslik = {d["id"]: d["ad"] for d in veri.get("derslikler", [])}
    siniflar = {ad: {} for ad in sorted(sinif.values(), key=_sinif_sirasi)}
    for aid, g, s in sorted(yerlesim, key=lambda t: (t[1], t[2])):
        a = atama[aid]
        gun = siniflar[sinif[a["sinif_id"]]].setdefault(GUN_ANAHTAR[g - 1], {})
        hucre = {"ders": ders[a["ders_id"]]["ad"],
                 "ogretmen": ogretmen[a["ogretmen_id"]]["ad"] if a["ogretmen_id"] is not None else ""}
        if a.get("derslik_id") is not None:
            hucre["derslik"] = derslik[a["derslik_id"]]
        gun[str(s)] = hucre
    return {
        "gun": veri["gun"],
        "saat": veri["saat"],
        "gunluk": veri.get("gunluk") or [veri["saat"]] * veri["gun"],
        "siniflar": siniflar,
        "ders_kisa": {d["ad"]: d["kisa_ad"] for d in ders.values()},
        "ogretmen_kisa": {o["ad"]: o["kisa_ad"] for o in ogretmen.values()},
    }


def ders_programi_json(cozum: dict) -> dict:
    return {
        "_kaynak": "progmatik",
        "_uretim_araci": f"progmatik çözüm #{cozum['id']} ({cozum['ad']}, {cozum['zaman']})",
        "siniflar": {s: {g: {saat: h["ders"] for saat, h in saatler.items()} for g, saatler in gunler.items()}
                     for s, gunler in cozum["sonuc"]["siniflar"].items()},
    }


def ogretmenler_json(cozum: dict) -> dict:
    sonuc = cozum["sonuc"]
    program, dersler, siniflar = {}, {}, {}
    for s, gunler in sonuc["siniflar"].items():
        program[s] = {g: {saat: [h["ogretmen"]] for saat, h in saatler.items()} for g, saatler in gunler.items()}
        for saatler in gunler.values():
            for h in saatler.values():
                dersler.setdefault(h["ogretmen"], set()).add(h["ders"])
                siniflar.setdefault(h["ogretmen"], set()).add(s)
    return {
        "ogretmenler": [{"ad_soyad": o, "dersler": sorted(dersler[o]), "siniflar": sorted(siniflar[o])}
                        for o in sorted(dersler)],
        "program": program,
        "kisa_ad": {o: sonuc["ogretmen_kisa"].get(o, "") for o in sorted(dersler)},
    }


def dosyalari_yaz(cozum: dict, dizin: Path | None = None) -> list[Path]:
    """Yayındaki çözümü atomik olarak cikti/ altına yazar."""
    dizin = Path(dizin or CIKTI_DIZINI)
    dizin.mkdir(parents=True, exist_ok=True)
    yazilan = []
    for ad, icerik in (("ders_programi.json", ders_programi_json(cozum)),
                       ("ogretmenler.json", ogretmenler_json(cozum))):
        hedef = dizin / ad
        gecici = hedef.with_suffix(".tmp")
        gecici.write_text(json.dumps(icerik, ensure_ascii=False, indent=2), encoding="utf-8")
        os.replace(gecici, hedef)
        yazilan.append(hedef)
    return yazilan


def ogretmen_izgarasi(sonuc: dict) -> dict:
    """{ogretmen: {gun_anahtar: {saat: {'sinif', 'ders'}}}}"""
    iz = {o: {} for o in sorted(sonuc["ogretmen_kisa"])}
    for s, gunler in sonuc["siniflar"].items():
        for g, saatler in gunler.items():
            for saat, h in saatler.items():
                iz.setdefault(h["ogretmen"], {}).setdefault(g, {})[saat] = {"sinif": s, "ders": h["ders"]}
    return {o: v for o, v in iz.items() if v}
