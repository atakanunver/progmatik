"""Arka planda tek üretim işi: kontrol -> CP-SAT -> denetim -> çözümü kaydet."""
import threading
import time
from datetime import datetime

import db
from cikti import sonuc_uret
from dogrula import dogrula
from kontrol import kontrol
from model import Cozucu


class Uretim:
    def __init__(self):
        self._kilit = threading.Lock()
        self._cozucu = None
        self._durum = {"calisiyor": False}

    def durum(self) -> dict:
        with self._kilit:
            d = dict(self._durum)
        if d["calisiyor"]:
            d["gecen_sn"] = round(time.monotonic() - d.pop("_bas"), 1)
        else:
            d.pop("_bas", None)
        return d

    def baslat(self, sure_sn: float) -> None:
        with self._kilit:
            if self._durum["calisiyor"]:
                raise db.VeriHatasi("Bir üretim zaten çalışıyor")
            self._durum = {"calisiyor": True, "_bas": time.monotonic(), "sure_sn": sure_sn,
                           "asama": "hazırlanıyor", "en_iyi": None, "cozum_sayisi": 0}
        threading.Thread(target=self._calis, args=(sure_sn,), daemon=True).start()

    def durdur(self) -> None:
        if self._cozucu is not None:
            self._cozucu.durdur()

    def _guncelle(self, **alan):
        with self._kilit:
            self._durum.update(alan)

    def _bildir(self, d):
        with self._kilit:
            self._durum["en_iyi"] = d["ceza"]
            self._durum["cozum_sayisi"] += 1

    def _calis(self, sure_sn):
        sonuc = {"calisiyor": False}
        conn = None
        try:
            conn = db.baglan()
            veri = db.veri(conn)
            k = kontrol(veri)
            if k["hatalar"]:
                sonuc.update(hata="Kontrolde hata var; üretim başlatılmadı", hatalar=k["hatalar"])
                return
            self._cozucu = Cozucu(veri)
            self._guncelle(asama="çözülüyor")
            s = self._cozucu.coz(sure_sn=sure_sn, bildir=self._bildir)
            if not s["yerlesim"]:
                neden = {"INFEASIBLE": "Bu kısıtlarla program yok (kesin kısıtlar çelişiyor)",
                         "DURDURULDU": "Durduruldu", "UNKNOWN": "Süre içinde çözüm bulunamadı"}
                sonuc.update(hata=neden.get(s["durum"], f"Çözücü durumu: {s['durum']}"))
                return
            r = dogrula(veri, s["yerlesim"])
            ozet = {"bos_toplam": r["bos_toplam"], "kacin": r["kacin"], "sinir_asimi": r["sinir_asimi"],
                    "ihlal": len(r["ihlaller"]), "ihlaller": r["ihlaller"][:50],
                    "durduruldu": s["durduruldu"]}
            ad = f"Üretim {datetime.now():%d.%m.%Y %H:%M}"
            cid = db.cozum_kaydet(conn, ad, s["durum"], s["sure_sn"], s["ceza"], ozet,
                                  sonuc_uret(veri, s["yerlesim"]), s["yerlesim"])
            sonuc.update(cozum_id=cid, durum=s["durum"])
        except Exception as e:  # noqa: BLE001 — iş parçacığı sessizce ölmesin: nedeni arayüze taşı
            sonuc.update(hata=f"Beklenmeyen hata: {type(e).__name__}: {e}")
        finally:
            self._cozucu = None
            if conn is not None:
                conn.close()
            with self._kilit:
                self._durum = sonuc
