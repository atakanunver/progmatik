import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))


def kucuk_veri(gun=2, saat=4, atamalar=None, zaman=None, sinir=(None, None)):
    """2 sınıf (A, B), 3 öğretmen (1, 2, 3), 3 ders. Varsayılan: her sınıf 2 gün x 4 saat tam dolu."""
    if atamalar is None:
        atamalar = [
            # id, sinif, ders, ogretmen, dagilim
            (1, 1, 1, 1, "2+1"),
            (2, 1, 2, 2, "2+2"),
            (3, 1, 3, 3, "1"),
            (4, 2, 1, 1, "2+1"),
            (5, 2, 2, 3, "2+2"),
            (6, 2, 3, 2, "1"),
        ]
    return {
        "gun": gun,
        "saat": saat,
        "siniflar": [{"id": 1, "ad": "A", "seviye": 9}, {"id": 2, "ad": "B", "seviye": 9}],
        "dersler": [{"id": i, "ad": f"d{i}", "kisa_ad": f"D{i}"} for i in (1, 2, 3)],
        "ogretmenler": [{"id": i, "ad": f"o{i}", "kisa_ad": f"O{i}",
                         "max_gunluk_bos": sinir[0], "max_haftalik_bos": sinir[1]} for i in (1, 2, 3)],
        "atamalar": [{"id": i, "sinif_id": s, "ders_id": d, "ogretmen_id": o, "dagilim": dg}
                     for i, s, d, o, dg in atamalar],
        "zaman": [{"ogretmen_id": o, "gun": g, "saat": s, "durum": d} for o, g, s, d in (zaman or [])],
    }


@pytest.fixture
def veri():
    return kucuk_veri()
