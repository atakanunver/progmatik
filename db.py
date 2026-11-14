"""progmatik.db: planlayıcının kendi SQLite deposu. Okul verisine (okul_ana) yazılmaz."""
import json
import os
import sqlite3
import threading
import time
from datetime import datetime
from pathlib import Path

KOK = Path(__file__).resolve().parent
DB_YOLU = Path(os.environ.get("PROGMATIK_DB", KOK / "veri" / "progmatik.db"))

GUN_ANAHTAR = ["pazartesi", "sali", "carsamba", "persembe", "cuma", "cumartesi", "pazar"]
GUN_ADI = ["Pazartesi", "Salı", "Çarşamba", "Perşembe", "Cuma", "Cumartesi", "Pazar"]
AZAMI_PARCA = 3  # bir kart en çok 3 ardışık saat
AZAMI_SAAT = 14  # bir günde en çok ders

SEMA = """
CREATE TABLE IF NOT EXISTS ayar (
    anahtar TEXT PRIMARY KEY,
    deger   TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS derslik (
    id       INTEGER PRIMARY KEY,
    ad       TEXT NOT NULL UNIQUE,
    kisa_ad  TEXT NOT NULL DEFAULT '',
    kapasite INTEGER NOT NULL DEFAULT 1 CHECK (kapasite >= 1)
);
CREATE TABLE IF NOT EXISTS ders (
    id         INTEGER PRIMARY KEY,
    ad         TEXT NOT NULL UNIQUE,
    kisa_ad    TEXT NOT NULL DEFAULT '',
    derslik_id INTEGER REFERENCES derslik(id)
);
CREATE TABLE IF NOT EXISTS sinif (
    id     INTEGER PRIMARY KEY,
    ad     TEXT NOT NULL UNIQUE,
    seviye INTEGER
);
CREATE TABLE IF NOT EXISTS ogretmen (
    id               INTEGER PRIMARY KEY,
    ad               TEXT NOT NULL UNIQUE,
    kisa_ad          TEXT NOT NULL DEFAULT '',
    max_gunluk_bos   INTEGER,
    max_haftalik_bos INTEGER
);
CREATE TABLE IF NOT EXISTS atama (
    id          INTEGER PRIMARY KEY,
    sinif_id    INTEGER NOT NULL REFERENCES sinif(id),
    ders_id     INTEGER NOT NULL REFERENCES ders(id),
    ogretmen_id INTEGER REFERENCES ogretmen(id),
    dagilim     TEXT NOT NULL,
    derslik_id  INTEGER REFERENCES derslik(id),
    UNIQUE (sinif_id, ders_id, ogretmen_id)
);
CREATE TABLE IF NOT EXISTS zaman_tablosu (
    ogretmen_id INTEGER NOT NULL REFERENCES ogretmen(id) ON DELETE CASCADE,
    gun         INTEGER NOT NULL,
    saat        INTEGER NOT NULL,
    durum       TEXT NOT NULL CHECK (durum IN ('kacin', 'hayir')),
    PRIMARY KEY (ogretmen_id, gun, saat)
);
CREATE TABLE IF NOT EXISTS cozum (
    id       INTEGER PRIMARY KEY,
    ad       TEXT NOT NULL,
    zaman    TEXT NOT NULL,
    durum    TEXT NOT NULL,
    sure_sn  REAL,
    ceza     INTEGER,
    ozet     TEXT NOT NULL,
    sonuc    TEXT NOT NULL,
    yerlesim TEXT NOT NULL,
    yayinda  INTEGER NOT NULL DEFAULT 0
);
"""

VARSAYILAN_AYAR = {"gun_sayisi": "5", "saat_sayisi": "8", "zil": "[]"}

# Genel CRUD'a açık tablolar ve düzenlenebilir kolonları
ALANLAR = {
    "derslik": ("ad", "kisa_ad", "kapasite"),
    "ders": ("ad", "kisa_ad", "derslik_id"),
    "sinif": ("ad", "seviye"),
    "ogretmen": ("ad", "kisa_ad", "max_gunluk_bos", "max_haftalik_bos"),
    "atama": ("sinif_id", "ders_id", "ogretmen_id", "dagilim", "derslik_id"),
}


class VeriHatasi(ValueError):
    """Kullanıcıya gösterilebilir doğrulama hatası."""


def baglan(yol: Path | None = None) -> sqlite3.Connection:
    yol = Path(yol or DB_YOLU)
    yol.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(yol, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    _goc(conn, yol)
    conn.execute("PRAGMA foreign_keys = ON")
    conn.executescript(SEMA)
    for k, v in VARSAYILAN_AYAR.items():
        conn.execute("INSERT OR IGNORE INTO ayar(anahtar, deger) VALUES (?, ?)", (k, v))
    conn.commit()
    return conn


def _kolonlar(conn, tablo: str) -> set[str]:
    return {r[1] for r in conn.execute(f"PRAGMA table_info({tablo})")}


def _goc(conn, yol: Path) -> None:
    """v3 öncesi DB: atama.ogretmen_id NOT NULL ve derslik kolonları yok. Önce yedek, sonra tabloyu yeniden kur.
    İlk açılışta birden çok istek aynı anda gelir: koşul kilidin içinde yeniden denetlenir."""
    with _GOC_KILIDI:
        if "id" not in _kolonlar(conn, "atama") or "derslik_id" in _kolonlar(conn, "atama"):
            return
        yedek = yol.parent / "yedek" / f"progmatik-{time.strftime('%Y%m%d-%H%M%S')}.db"
        yedek.parent.mkdir(exist_ok=True)
        hedef = sqlite3.connect(yedek)
        conn.backup(hedef)
        hedef.close()
        try:
            conn.executescript(_GOC_SQL)
        except sqlite3.Error:
            conn.rollback()  # yarım kalan işlem yazma kilidini açık tutmasın
            raise


_GOC_KILIDI = threading.Lock()
_GOC_SQL = """
        PRAGMA foreign_keys = OFF;
        BEGIN;
        CREATE TABLE IF NOT EXISTS derslik (
            id INTEGER PRIMARY KEY, ad TEXT NOT NULL UNIQUE, kisa_ad TEXT NOT NULL DEFAULT '',
            kapasite INTEGER NOT NULL DEFAULT 1 CHECK (kapasite >= 1));
        ALTER TABLE ders ADD COLUMN derslik_id INTEGER REFERENCES derslik(id);
        CREATE TABLE atama_yeni (
            id INTEGER PRIMARY KEY, sinif_id INTEGER NOT NULL REFERENCES sinif(id),
            ders_id INTEGER NOT NULL REFERENCES ders(id), ogretmen_id INTEGER REFERENCES ogretmen(id),
            dagilim TEXT NOT NULL, derslik_id INTEGER REFERENCES derslik(id),
            UNIQUE (sinif_id, ders_id, ogretmen_id));
        INSERT INTO atama_yeni (id, sinif_id, ders_id, ogretmen_id, dagilim)
            SELECT id, sinif_id, ders_id, ogretmen_id, dagilim FROM atama;
        DROP TABLE atama;
        ALTER TABLE atama_yeni RENAME TO atama;
        COMMIT;
"""


def dagilim_coz(metin: str) -> list[int]:
    """'2+2+1' -> [2, 2, 1]. Geçersizse VeriHatasi."""
    try:
        parcalar = [int(p) for p in str(metin).replace(" ", "").split("+")]
    except ValueError:
        raise VeriHatasi(f"Dağılım anlaşılamadı: {metin!r} (örnek: 2+2+1)") from None
    if not parcalar or any(p < 1 or p > AZAMI_PARCA for p in parcalar):
        raise VeriHatasi(f"Dağılımdaki her parça 1-{AZAMI_PARCA} saat olmalı: {metin!r}")
    return parcalar


def ayarlar(conn) -> dict:
    a = {r["anahtar"]: r["deger"] for r in conn.execute("SELECT anahtar, deger FROM ayar")}
    gun, saat = int(a["gun_sayisi"]), int(a["saat_sayisi"])
    # gunluk_saat v3'te geldi; eski DB'de her gün saat_sayisi kadar
    gunluk = json.loads(a["gunluk_saat"]) if "gunluk_saat" in a else [saat] * gun
    return {"gun_sayisi": gun, "saat_sayisi": saat, "gunluk_saat": gunluk, "zil": json.loads(a["zil"])}


def ayar_yaz(conn, gunluk_saat: list[int], zil: list) -> None:
    """gunluk_saat: gün başına ders sayısı, ör. [8, 8, 8, 8, 7]; gün sayısı listenin uzunluğudur."""
    if not 1 <= len(gunluk_saat) <= 7 or not all(1 <= int(s) <= AZAMI_SAAT for s in gunluk_saat):
        raise VeriHatasi(f"Gün sayısı 1-7, her günün ders sayısı 1-{AZAMI_SAAT} olmalı")
    gunluk_saat = [int(s) for s in gunluk_saat]
    with conn:
        for k, v in (("gun_sayisi", str(len(gunluk_saat))), ("saat_sayisi", str(max(gunluk_saat))),
                     ("gunluk_saat", json.dumps(gunluk_saat)), ("zil", json.dumps(zil, ensure_ascii=False))):
            conn.execute("INSERT OR REPLACE INTO ayar(anahtar, deger) VALUES (?, ?)", (k, v))


def _temizle(tablo: str, alan: dict) -> dict:
    if tablo not in ALANLAR:
        raise VeriHatasi(f"Bilinmeyen tablo: {tablo}")
    temiz = {k: (None if v == "" else v) for k, v in alan.items() if k in ALANLAR[tablo]}
    if "ad" in temiz and not (temiz["ad"] or "").strip():
        raise VeriHatasi("Ad boş olamaz")
    if "ad" in temiz:
        temiz["ad"] = temiz["ad"].strip()
    if tablo == "atama" and "dagilim" in temiz:
        temiz["dagilim"] = "+".join(map(str, dagilim_coz(temiz["dagilim"])))
    if tablo == "derslik" and "kapasite" in temiz:
        try:
            temiz["kapasite"] = int(temiz["kapasite"] or 1)
        except ValueError:
            raise VeriHatasi("Kapasite bir sayı olmalı") from None
        if temiz["kapasite"] < 1:
            raise VeriHatasi("Kapasite en az 1 olmalı")
    return temiz


def ekle(conn, tablo: str, **alan) -> int:
    temiz = _temizle(tablo, alan)
    kolon = ", ".join(temiz)
    try:
        with conn:
            cur = conn.execute(f"INSERT INTO {tablo} ({kolon}) VALUES ({', '.join('?' * len(temiz))})",
                               tuple(temiz.values()))
    except sqlite3.IntegrityError as e:
        raise VeriHatasi(_butunluk_mesaji(e)) from None
    return cur.lastrowid


def guncelle(conn, tablo: str, id_: int, **alan) -> None:
    temiz = _temizle(tablo, alan)
    if not temiz:
        return
    try:
        with conn:
            conn.execute(f"UPDATE {tablo} SET {', '.join(f'{k} = ?' for k in temiz)} WHERE id = ?",
                         (*temiz.values(), id_))
    except sqlite3.IntegrityError as e:
        raise VeriHatasi(_butunluk_mesaji(e)) from None


def sil(conn, tablo: str, id_: int) -> None:
    if tablo not in ALANLAR:
        raise VeriHatasi(f"Bilinmeyen tablo: {tablo}")
    try:
        with conn:
            conn.execute(f"DELETE FROM {tablo} WHERE id = ?", (id_,))
    except sqlite3.IntegrityError:
        raise VeriHatasi("Bu kayda bağlı ders ataması ya da ders var; önce onları değiştirin") from None


def _butunluk_mesaji(e: sqlite3.IntegrityError) -> str:
    m = str(e)
    if "UNIQUE" in m and "atama" in m:
        return "Bu sınıfa bu ders bu öğretmenle zaten atanmış"
    if "UNIQUE" in m:
        return "Bu ad zaten kayıtlı"
    if "FOREIGN KEY" in m:
        return "Seçilen sınıf, ders, öğretmen ya da derslik bulunamadı"
    if "CHECK" in m:
        return "Kapasite en az 1 olmalı"
    return "Kayıt kaydedilemedi"


def liste(conn, tablo: str) -> list[dict]:
    if tablo not in ALANLAR:
        raise VeriHatasi(f"Bilinmeyen tablo: {tablo}")
    sira = {"atama": "id", "sinif": "seviye, ad"}.get(tablo, "ad")
    return [dict(r) for r in conn.execute(f"SELECT * FROM {tablo} ORDER BY {sira}")]


def zaman_tablosu(conn, ogretmen_id: int) -> dict[tuple[int, int], str]:
    return {(r["gun"], r["saat"]): r["durum"] for r in conn.execute(
        "SELECT gun, saat, durum FROM zaman_tablosu WHERE ogretmen_id = ?", (ogretmen_id,))}


def zaman_tablosu_yaz(conn, ogretmen_id: int, hucreler: dict[tuple[int, int], str]) -> None:
    """hucreler: {(gun, saat): 'evet'|'kacin'|'hayir'}; 'evet' satır tutmaz."""
    with conn:
        conn.execute("DELETE FROM zaman_tablosu WHERE ogretmen_id = ?", (ogretmen_id,))
        for (g, s), d in hucreler.items():
            if d in ("kacin", "hayir"):
                conn.execute("INSERT INTO zaman_tablosu VALUES (?, ?, ?, ?)", (ogretmen_id, g, s, d))


def veri(conn) -> dict:
    """Çözücü/denetçi girdisi: tüm planlama verisi tek sözlükte."""
    a = ayarlar(conn)
    return {
        "gun": a["gun_sayisi"],
        "saat": a["saat_sayisi"],
        "gunluk": a["gunluk_saat"],
        "siniflar": liste(conn, "sinif"),
        "dersler": liste(conn, "ders"),
        "derslikler": liste(conn, "derslik"),
        "ogretmenler": liste(conn, "ogretmen"),
        "atamalar": liste(conn, "atama"),
        "zaman": [dict(r) for r in conn.execute("SELECT * FROM zaman_tablosu")],
    }


def cozum_kaydet(conn, ad: str, durum: str, sure_sn: float | None, ceza: int | None,
                 ozet: dict, sonuc: dict, yerlesim: list) -> int:
    with conn:
        cur = conn.execute(
            "INSERT INTO cozum (ad, zaman, durum, sure_sn, ceza, ozet, sonuc, yerlesim) "
            "VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
            (ad, datetime.now().isoformat(timespec="seconds"), durum, sure_sn, ceza,
             json.dumps(ozet, ensure_ascii=False), json.dumps(sonuc, ensure_ascii=False),
             json.dumps(yerlesim)))
    return cur.lastrowid


def _cozum_satiri(r) -> dict:
    d = dict(r)
    for k in ("ozet", "sonuc", "yerlesim"):
        d[k] = json.loads(d[k])
    return d


def cozumler(conn) -> list[dict]:
    return [_cozum_satiri(r) for r in conn.execute("SELECT * FROM cozum ORDER BY id DESC")]


def cozum(conn, id_: int) -> dict | None:
    r = conn.execute("SELECT * FROM cozum WHERE id = ?", (id_,)).fetchone()
    return _cozum_satiri(r) if r else None


def yayindaki(conn) -> dict | None:
    r = conn.execute("SELECT * FROM cozum WHERE yayinda = 1").fetchone()
    return _cozum_satiri(r) if r else None


def yayinla(conn, id_: int) -> None:
    with conn:
        conn.execute("UPDATE cozum SET yayinda = 0 WHERE yayinda = 1")
        conn.execute("UPDATE cozum SET yayinda = 1 WHERE id = ?", (id_,))


def cozum_sil(conn, id_: int) -> None:
    with conn:
        conn.execute("DELETE FROM cozum WHERE id = ? AND yayinda = 0", (id_,))


def bos_mu(conn) -> bool:
    return not any(conn.execute(f"SELECT 1 FROM {t} LIMIT 1").fetchone()
                   for t in ("ders", "derslik", "sinif", "ogretmen", "atama", "cozum"))


def sifirla(conn) -> None:
    with conn:
        for t in ("cozum", "zaman_tablosu", "atama", "ogretmen", "sinif", "ders", "derslik"):
            conn.execute(f"DELETE FROM {t}")
