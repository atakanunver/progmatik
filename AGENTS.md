# Progmatik

Web tabanlı ders programı planlayıcı (aSc Timetables yerine). Girdiler (ders, sınıf, öğretmen, ders atamaları,
öğretmen zaman tabloları) arayüzden girilir; program OR-Tools CP-SAT ile üretilir; yayındaki çözüm Farabi'nin
ders programı girdisidir. Bağımsız yazılım: kendi özel deposu (`atakanunver/progmatik`), venv'i, SQLite'ı ve
systemd servisi. Farabi ana deposunda `.gitignore`'da.

- Servis `progmatik.service`, port **8060**, tek yönetici şifresi (`config/gizli.json`, `venv/bin/python auth.py`).
- Veri `veri/progmatik.db` (gitignore'lu). Okul verisine YAZMAZ; `okul_ana` yalnız `ice_aktar.py`'de salt-okunur okunur.
- Test: `venv/bin/python -m pytest tests -q`. Lint: `../.venv-tools/bin/ruff check . --exclude venv`.
- Kurulum: `uv venv venv --python 3.14` + `VIRTUAL_ENV=$PWD/venv uv pip install --native-tls -r requirements.txt -r requirements-dev.txt`.
- Arayüz (geçiş sürüyor): `frontend/` React 19 + TypeScript + Tailwind 4 + Framer Motion (Vite). Derleme sunucuda:
  `cd frontend && npm ci && npm run build` → `frontend/dist` (gitignore'lu), FastAPI `/app` altından sunar; `/` = React Özet,
  veri `GET /api/*`. Diğer sayfalar henüz Jinja (`templates/`). Arayüz değişince build + `sudo systemctl restart progmatik`.

## Modüller
| Dosya | Görev |
|---|---|
| `db.py` | Şema, CRUD (`ALANLAR` beyaz listesi), `veri()` = çözücü girdisi, çözüm kayıtları |
| `model.py` | CP-SAT: kart başlangıç değişkenleri `x[a,k,g,b]`; kesin: kart bir kez, sınıf boşluksuz (1. saatten başlar), öğretmen çakışmaz, ideal dağılım (atama başına gün başına ≤ ⌈kart/gün⌉), ✗ hücre yasak. Amaç: 1000×? + 100×boş saat sınırı aşımı + toplam öğretmen boş saati |
| `dogrula.py` | Çözücüden bağımsız denetçi; model cezası testlerde bununla karşılaştırılır |
| `kontrol.py` | Planlama öncesi kontrol (hata varsa üretim başlamaz) |
| `uretim.py` | Arka plan iş parçacığında tek üretim; ilerleme `/api/uret/durum` |
| `ice_aktar.py` | Tek seferlik: `okul_ana.ders_programi` + `tahtayoklama/dashboard/config/ogretmenler.json` → DB; mevcut program "aSc (içe aktarılan)" çözümü olur. Dolu DB'de `--sifirla` ister |
| `cikti.py` | Çözüm anlık görüntüsü (`sonuc`, adlarla) ve Farabi dosyaları |

## Kurallar
- Çözüm `sonuc` alanı adlarla yazılmış anlık görüntüdür; girdiler değişse de eski çözümler bozulmaz. Yayın tek çözüm.
- Çıktılar Farabi biçimiyle birebir: `ders_programi.json` (`tahtayoklama/data/`) ve `ogretmenler.json`
  (`dashboard/config/`). aSc çözümünden üretilen dosya mevcut Farabi dosyalarıyla eşit (2026-11-14 doğrulandı).
  Farabi'ye kopyalama şimdilik elle; kalıcı bağ ileride `okul_ana.ders_programi`'ye (öğretmen dahil) yazmak.
- Atama anahtarı (sınıf, ders, öğretmen): aynı ders iki öğretmene bölünebilir (11-B/12-B TDE 5+5).
- Kart 1-3 saat; çift dersin öğle arasını (5-6) aşması serbest (aSc programında 26 örnek var).
- CDN yok (okul ağı SSL denetimi): her şey derlenip yerelden sunulur; yeni npm paketi onay ister. Öğretmen adı/program
  verisi public depolara girmez.
- Kapsam dışı (henüz): derslik/lab, birleştirilmiş sınıf/grup, çözüm üzerinde sürükle-bırak/kilit, aSc XML içe aktarma, Excel.
