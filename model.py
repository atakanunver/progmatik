"""CP-SAT ders programı modeli. Girdi db.veri() sözlüğü, çıktı dogrula.py'nin okuduğu yerleşim."""
import math
import time
from collections import defaultdict

from ortools.sat.python import cp_model

from db import dagilim_coz

AGIRLIK_KACIN = 1000  # ? işaretli saate düşen her ders
AGIRLIK_SINIR = 100   # boş saat sınırını aşan her saat
AGIRLIK_BOS = 1       # her öğretmen boş saati


class _Izleyici(cp_model.CpSolverSolutionCallback):
    def __init__(self, bildir):
        super().__init__()
        self.bildir = bildir

    def on_solution_callback(self):
        self.bildir({"ceza": int(self.objective_value), "sure_sn": round(self.wall_time, 1)})


class Cozucu:
    def __init__(self, veri: dict, kismi: bool = False):
        self.veri = veri
        self.kismi = kismi
        self._solver = None
        self._durduruldu = False
        self._kur()

    def _kur(self):
        v = self.veri
        G, S = v["gun"], v["saat"]
        gunluk = v.get("gunluk") or [S] * G  # gün başına ders sayısı; sonrası kapalı
        if any(a["ogretmen_id"] is None for a in v["atamalar"]):
            raise ValueError("Öğretmeni atanmamış ders var; önce kontrol çalıştırılmalı")
        kapasite = {d["id"]: d["kapasite"] for d in v.get("derslikler", [])}
        m = self.m = cp_model.CpModel()
        hayir = {(z["ogretmen_id"], z["gun"] - 1, z["saat"] - 1)
                 for z in v["zaman"] if z["durum"] == "hayir"}
        kacin = {(z["ogretmen_id"], z["gun"] - 1, z["saat"] - 1)
                 for z in v["zaman"] if z["durum"] == "kacin"}

        self.kartlar = []  # (atama, uzunluk, {(g, b): var})
        sinif_kapsa = defaultdict(list)
        ogretmen_kapsa = defaultdict(list)
        derslik_kapsa = defaultdict(list)
        for a in v["atamalar"]:
            oid = a["ogretmen_id"]
            did = a.get("derslik_id")
            parcalar = sorted(dagilim_coz(a["dagilim"]), reverse=True)
            gun_kartlari = defaultdict(list)
            onceki = None
            for k, L in enumerate(parcalar):
                x = {}
                for g in range(G):
                    for b in range(gunluk[g] - L + 1):
                        if any((oid, g, b + i) in hayir for i in range(L)):
                            continue
                        x[g, b] = m.new_bool_var(f"x{a['id']}_{k}_{g}_{b}")
                        gun_kartlari[g].append(x[g, b])
                        for i in range(L):
                            sinif_kapsa[a["sinif_id"], g, b + i].append(x[g, b])
                            ogretmen_kapsa[oid, g, b + i].append(x[g, b])
                            if did is not None:
                                derslik_kapsa[did, g, b + i].append(x[g, b])
                if self.kismi:
                    m.add_at_most_one(x.values())
                else:
                    m.add_exactly_one(x.values())
                # Aynı uzunluktaki kartlar birbirinin yerine geçer: başlangıç sırasını sabitle.
                if not self.kismi and onceki is not None and onceki[0] == L:
                    m.add(_baslangic(x, S) > _baslangic(onceki[1], S))
                onceki = (L, x)
                self.kartlar.append((a, L, x))
            # İdeal dağılım: kartlar günlere yayılır.
            gun_basi = math.ceil(len(parcalar) / G)
            for l in gun_kartlari.values():
                m.add(sum(l) <= gun_basi)

        # Ortak derslik: aynı saatte kapasitesinden fazla ders olmaz.
        for (did, _, _), l in derslik_kapsa.items():
            if len(l) > kapasite[did]:
                m.add(sum(l) <= kapasite[did])

        # Sınıf: aynı saatte en çok bir ders, gün 1. saatten başlar, arada boşluk yok.
        for sinif in v["siniflar"]:
            for g in range(G):
                dolu = [sum(sinif_kapsa.get((sinif["id"], g, h), [])) for h in range(S)]
                for h in range(S):
                    m.add(dolu[h] <= 1)
                    if h + 1 < S:
                        m.add(dolu[h] >= dolu[h + 1])

        ceza = []
        for o in v["ogretmenler"]:
            oid = o["id"]
            if not any(k[0] == oid for k in ogretmen_kapsa):
                continue
            haftalik_bos = []
            for g in range(G):
                mesgul = []
                for h in range(S):
                    l = ogretmen_kapsa.get((oid, g, h), [])
                    b = m.new_bool_var(f"m{oid}_{g}_{h}")
                    m.add(sum(l) == b)  # çakışma yok: en çok bir kart
                    mesgul.append(b)
                    if (oid, g, h) in kacin:
                        ceza.append(AGIRLIK_KACIN * b)
                bos = self._bos_saat(mesgul, f"{oid}_{g}")
                haftalik_bos.append(bos)
                ceza.append(AGIRLIK_BOS * bos)
                if o["max_gunluk_bos"] is not None:
                    ceza.append(AGIRLIK_SINIR * self._asim(bos, o["max_gunluk_bos"], S))
            if o["max_haftalik_bos"] is not None:
                ceza.append(AGIRLIK_SINIR * self._asim(sum(haftalik_bos), o["max_haftalik_bos"], G * S))
        if self.kismi:
            # Önce yerleşen saatleri en çokla, sonra mevcut cezayı azalt.
            # Ceza üst sınırı, her olası hücre ve boşluk için güvenli sınırdır.
            ust = (AGIRLIK_KACIN + 2 * AGIRLIK_SINIR + AGIRLIK_BOS) * G * S * len(v['ogretmenler'])
            yerlestirilen = sum(L * sum(x.values()) for _, L, x in self.kartlar)
            m.minimize(sum(ceza) - (ust + 1) * yerlestirilen)
        else:
            m.minimize(sum(ceza))

    def _bos_saat(self, mesgul, ad):
        """ilk[h]: h'de ya da önce ders var; son[h]: h'de ya da sonra; pencere = ilk ∧ son."""
        m = self.m
        S = len(mesgul)
        ilk = [m.new_bool_var(f"i{ad}_{h}") for h in range(S)]
        son = [m.new_bool_var(f"s{ad}_{h}") for h in range(S)]
        m.add(ilk[0] == mesgul[0])
        m.add(son[S - 1] == mesgul[S - 1])
        for h in range(1, S):
            m.add_max_equality(ilk[h], [ilk[h - 1], mesgul[h]])
            m.add_max_equality(son[S - 1 - h], [son[S - h], mesgul[S - 1 - h]])
        pencere = []
        for h in range(S):
            p = m.new_bool_var(f"p{ad}_{h}")
            m.add_min_equality(p, [ilk[h], son[h]])
            pencere.append(p)
        return sum(pencere) - sum(mesgul)

    def _asim(self, ifade, sinir, ust):
        a = self.m.new_int_var(0, ust, "")
        self.m.add(a >= ifade - sinir)
        return a

    def coz(self, sure_sn: float = 120, bildir=None, is_parcacigi: int = 8) -> dict:
        solver = self._solver = cp_model.CpSolver()
        solver.parameters.max_time_in_seconds = sure_sn
        solver.parameters.num_workers = is_parcacigi
        bas = time.monotonic()
        if self._durduruldu:
            return {"durum": "DURDURULDU", "sure_sn": 0, "ceza": None, "yerlesim": [], "durduruldu": True}
        durum = solver.solve(self.m, _Izleyici(bildir) if bildir else None)
        sonuc = {"durum": solver.status_name(durum), "sure_sn": round(time.monotonic() - bas, 1),
                 "ceza": None, "yerlesim": [], "durduruldu": self._durduruldu}
        if durum in (cp_model.OPTIMAL, cp_model.FEASIBLE):
            sonuc["ceza"] = int(solver.objective_value)
            eksik = []
            for a, L, x in self.kartlar:
                yerlesti = False
                for (g, b), var in x.items():
                    if solver.boolean_value(var):
                        yerlesti = True
                        sonuc["yerlesim"].extend((a["id"], g + 1, b + i + 1) for i in range(L))
                if not yerlesti:
                    eksik.append({"atama_id": a["id"], "saat": L})
            if self.kismi:
                sonuc["yerlesmeyen"] = eksik
                sonuc["ceza"] = None  # Amaç değeri yerleşen saat ödülünü de içerir.
        return sonuc

    def durdur(self):
        self._durduruldu = True
        if self._solver is not None:
            self._solver.stop_search()


def _baslangic(x: dict, S: int):
    return sum((g * S + b) * var for (g, b), var in x.items())
