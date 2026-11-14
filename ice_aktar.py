"""Tek seferlik test yükleyicisi: okul_ana (salt-okunur) + dashboard ogretmenler.json -> progmatik.db.

Mevcut (aSc'de üretilmiş) program, karşılaştırma için "aSc (içe aktarılan)" çözümü olarak kaydedilir.
Kullanım: venv/bin/python ice_aktar.py [--sifirla]
"""
import argparse
import json
import os
import sys
from collections import defaultdict
from pathlib import Path

import db
from cikti import sonuc_uret
from dogrula import dogrula

OGRETMEN_JSON = Path(os.environ.get(
    "PROGMATIK_OGRETMEN_JSON", "/home/ata/farabi/tahtayoklama/dashboard/config/ogretmenler.json"))
BAGLAC = {"ve", "ile"}


def kisalt(ad: str) -> str:
    """'türk dili ve edebiyatı' -> 'TDE', 'matematik' -> 'MAT'."""
    kelimeler = [k for k in ad.split() if k not in BAGLAC]
    if len(kelimeler) > 1:
        return "".join(k[0] for k in kelimeler).replace("i", "İ").upper()
    return ad[:3].replace("i", "İ").upper()


def okul_ana_oku(dsn: str | None = None) -> dict:
    import psycopg
    from psycopg.rows import dict_row
    dsn = dsn or os.environ.get("OKUL_ANA_DSN") or (Path.home() / ".config/okul-ana/baglanti").read_text().strip()
    with psycopg.connect(dsn, row_factory=dict_row, connect_timeout=5) as c:
        c.read_only = True
        c.execute("SET search_path = okul_ana")
        yil = "(SELECT id FROM ogretim_yili WHERE aktif)"
        return {
            "siniflar": list(c.execute(f"SELECT ad, seviye FROM sinif WHERE yil_id = {yil} ORDER BY id")),
            "program": list(c.execute(
                f"SELECT s.ad AS sinif, p.gun, p.ders_no, p.ders FROM ders_programi p "
                f"JOIN sinif s ON s.id = p.sinif_id WHERE p.yil_id = {yil}")),
            "zil": [[str(r["baslangic"])[:5], str(r["bitis"])[:5]] for r in c.execute(
                f"SELECT baslangic, bitis FROM zil WHERE yil_id = {yil} AND gun_tipi = 'normal' ORDER BY ders_no")],
        }


def donustur(okul: dict, ogretmen_json: dict) -> dict:
    """Saf dönüşüm: blokları (aynı ders + öğretmen art arda saatler) kartlara, kartları atamalara çevirir."""
    hucre = {(r["sinif"], r["gun"], r["ders_no"]): r["ders"] for r in okul["program"]}
    G = max(g for _, g, _ in hucre)
    S = max(s for _, _, s in hucre)
    eksik = []
    ogr = {}
    for (sinif, g, s) in hucre:
        adlar = ogretmen_json["program"].get(sinif, {}).get(db.GUN_ANAHTAR[g - 1], {}).get(str(s))
        if not adlar:
            eksik.append(f"{sinif} gün {g} saat {s}")
        else:
            ogr[sinif, g, s] = adlar[0]
    if eksik:
        raise db.VeriHatasi(f"Öğretmeni bulunamayan {len(eksik)} saat: {', '.join(eksik[:5])}")

    parcalar = defaultdict(list)
    yerlesim = []  # (anahtar, gun, saat)
    for sinif in {k[0] for k in hucre}:
        for g in range(1, G + 1):
            s = 1
            while s <= S:
                if (sinif, g, s) not in hucre:
                    s += 1
                    continue
                anahtar = (sinif, hucre[sinif, g, s], ogr[sinif, g, s])
                bas = s
                while (sinif, g, s + 1) in hucre and (sinif, hucre[sinif, g, s + 1], ogr[sinif, g, s + 1]) == anahtar:
                    s += 1
                uzunluk = s - bas + 1
                while uzunluk > db.AZAMI_PARCA:
                    parcalar[anahtar].append(2)
                    uzunluk -= 2
                parcalar[anahtar].append(uzunluk)
                yerlesim.extend((anahtar, g, h) for h in range(bas, s + 1))
                s += 1

    return {
        "gun": G,
        "saat": S,
        "zil": okul["zil"],
        "siniflar": okul["siniflar"],
        "dersler": sorted({k[1] for k in parcalar}),
        "ogretmenler": sorted({k[2] for k in parcalar}),
        "kisa_ad": ogretmen_json.get("kisa_ad", {}),
        "atamalar": {k: "+".join(map(str, sorted(v, reverse=True))) for k, v in parcalar.items()},
        "yerlesim": yerlesim,
    }


def yaz(conn, d: dict) -> int:
    """Dönüştürülmüş veriyi boş DB'ye yazar; aSc çözümünün id'sini döndürür."""
    db.ayar_yaz(conn, [d["saat"]] * d["gun"], d["zil"])
    sid = {s["ad"]: db.ekle(conn, "sinif", ad=s["ad"], seviye=int(s["seviye"])) for s in d["siniflar"]}
    did = {ad: db.ekle(conn, "ders", ad=ad, kisa_ad=kisalt(ad)) for ad in d["dersler"]}
    oid = {ad: db.ekle(conn, "ogretmen", ad=ad, kisa_ad=d["kisa_ad"].get(ad, "")) for ad in d["ogretmenler"]}
    aid = {k: db.ekle(conn, "atama", sinif_id=sid[k[0]], ders_id=did[k[1]], ogretmen_id=oid[k[2]], dagilim=dg)
           for k, dg in d["atamalar"].items()}
    v = db.veri(conn)
    yerlesim = [(aid[k], g, s) for k, g, s in d["yerlesim"]]
    r = dogrula(v, yerlesim)
    ozet = {"bos_toplam": r["bos_toplam"], "kacin": r["kacin"], "sinir_asimi": r["sinir_asimi"],
            "ihlal": len(r["ihlaller"]), "ihlaller": r["ihlaller"][:50]}
    return db.cozum_kaydet(conn, "aSc (içe aktarılan)", "ICE_AKTARILAN", None, r["bos_toplam"],
                           ozet, sonuc_uret(v, yerlesim), yerlesim)


def main():
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--sifirla", action="store_true", help="progmatik.db'deki tüm planlama verisini sil")
    args = p.parse_args()
    conn = db.baglan()
    if not db.bos_mu(conn):
        if not args.sifirla:
            sys.exit("progmatik.db dolu; üzerine yazmak için --sifirla kullanın")
        db.sifirla(conn)
    d = donustur(okul_ana_oku(), json.loads(OGRETMEN_JSON.read_text(encoding="utf-8")))
    cid = yaz(conn, d)
    c = db.cozum(conn, cid)
    print(f"{len(d['siniflar'])} sınıf, {len(d['dersler'])} ders, {len(d['ogretmenler'])} öğretmen, "
          f"{len(d['atamalar'])} atama; aSc çözümü #{cid}: {c['ozet']['ihlal']} ihlal, "
          f"{c['ozet']['bos_toplam']} öğretmen boş saati")


if __name__ == "__main__":
    main()
