"""Tek yönetici şifresi (scrypt) + imzalı oturum çerezi. Sır: config/gizli.json (gitignore'lu).
Şifre ayarı: venv/bin/python auth.py"""
import hashlib
import hmac
import json
import os
import secrets
import time
from pathlib import Path

GIZLI = Path(os.environ.get("PROGMATIK_GIZLI", Path(__file__).resolve().parent / "config" / "gizli.json"))
COOKIE = "progmatik_oturum"
OTURUM_SN = 12 * 3600


def _oku() -> dict:
    return json.loads(GIZLI.read_text())


def sifre_hash(sifre: str, tuz: bytes | None = None) -> str:
    tuz = tuz or secrets.token_bytes(16)
    h = hashlib.scrypt(sifre.encode(), salt=tuz, n=2**14, r=8, p=1)
    return f"{tuz.hex()}${h.hex()}"


def sifre_dogru(sifre: str) -> bool:
    try:
        tuz, h = _oku()["sifre_hash"].split("$")
    except (OSError, KeyError, ValueError):
        return False
    return hmac.compare_digest(sifre_hash(sifre, bytes.fromhex(tuz)).split("$")[1], h)


def token_uret() -> str:
    zaman = str(int(time.time()))
    imza = hmac.new(bytes.fromhex(_oku()["imza_anahtari"]), zaman.encode(), "sha256").hexdigest()
    return f"{zaman}.{imza}"


def token_gecerli(token: str | None) -> bool:
    try:
        zaman, imza = (token or "").split(".")
        beklenen = hmac.new(bytes.fromhex(_oku()["imza_anahtari"]), zaman.encode(), "sha256").hexdigest()
        return hmac.compare_digest(imza, beklenen) and 0 <= time.time() - int(zaman) < OTURUM_SN
    except (OSError, KeyError, ValueError):
        return False


if __name__ == "__main__":
    import getpass
    s = getpass.getpass("Yönetici şifresi: ")
    if len(s) < 8 or s != getpass.getpass("Tekrar: "):
        raise SystemExit("En az 8 karakter ve iki giriş aynı olmalı.")
    GIZLI.parent.mkdir(parents=True, exist_ok=True)
    GIZLI.write_text(json.dumps({"sifre_hash": sifre_hash(s), "imza_anahtari": secrets.token_hex(32)}))
    GIZLI.chmod(0o600)
    print("Yazıldı:", GIZLI)
