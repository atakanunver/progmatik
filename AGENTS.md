# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

# Progmatik

Web tabanlı ders programı planlayıcı (aSc Timetables yerine). Girdiler adım adım arayüzden girilir: 1 ders,
2 derslik, 3 öğretmen (gün/saat kapatma), 4 günlük ders sayısı, 5 sınıfta okutulan dersler, 6 öğretmenlere dağıtım; program OR-Tools CP-SAT ile üretilir; yayındaki çözüm Farabi'nin
ders programı girdisidir. Bağımsız yazılım: kendi özel deposu (`atakanunver/progmatik`), venv'i, SQLite'ı ve
systemd servisi. Farabi ana deposunda `.gitignore`'da.

- Servis `progmatik.service`, port **8060**, tek yönetici şifresi (`config/gizli.json`, `venv/bin/python auth.py`).
- Veri `veri/progmatik.db` (gitignore'lu). Okul verisine YAZMAZ; `okul_ana` yalnız `ice_aktar.py`'de salt-okunur okunur.
- Test: `venv/bin/python -m pytest tests -q`; tek test `venv/bin/python -m pytest tests/test_model.py::test_adi -q`
  (model testleri `conftest.py::kucuk_veri` ile 2 sınıflık veri kurar); düzenleyici kuralları `cd frontend && npm test`, tip denetimi `npm run typecheck`. Lint: `../.venv-tools/bin/ruff check . --exclude venv`.
- Kurulum: `uv venv venv --python 3.14` + `VIRTUAL_ENV=$PWD/venv uv pip install --native-tls -r requirements.txt -r requirements-dev.txt`.
- Arayüz: `frontend/` React 19 + TypeScript + Tailwind 4 + Framer Motion (Vite). Derleme sunucuda:
  `cd frontend && npm ci && npm run build` → `frontend/dist` (gitignore'lu), FastAPI `/app` altından sunar. Yollar
  `app.py::REACT_YOLLARI` ile `frontend/src/App.tsx` aynı olmalı; veri `/api/veri` (tek istek) + `/api/kayit/<tablo>`.
  Geliştirme: `npm run dev` (Vite `/api`'yi 8060'a vekiller; oturum çerezi gerekir). v2 adresleri `app.py::ESKI_YOLLAR` ile yönlenir.
  Jinja yalnız giriş sayfası (`templates/giris.html` + `static/stil.css`). PDF = rapor sayfasından tarayıcı yazdırma. Arayüz değişince build + `sudo systemctl restart progmatik`.

## Modüller
| Dosya | Görev |
|---|---|
| `db.py` | Şema, CRUD (`ALANLAR` beyaz listesi), `veri()` = çözücü girdisi, çözüm kayıtları. v3 öncesi DB açılışta `veri/yedek/`'e yedeklenip göç eder |
| `model.py` | CP-SAT: kart başlangıç değişkenleri `x[a,k,g,b]`; kesin: kart bir kez, sınıf boşluksuz (1. saatten başlar), öğretmen çakışmaz, ortak derslikte aynı saatte ≤ kapasite, gün başına ders sayısı (`gunluk_saat`), ideal dağılım (atama başına gün başına ≤ ⌈kart/gün⌉), ✗ hücre yasak. Amaç: 1000×(? hücreye düşen ders) + 100×boş saat sınırı aşımı + toplam öğretmen boş saati |
| `dogrula.py` | Çözücüden bağımsız denetçi; model cezası testlerde bununla karşılaştırılır |
| `kontrol.py` | Planlama öncesi kontrol (hata varsa üretim başlamaz; öğretmeni atanmamış sınıf dersi hatadır) |
| `uretim.py` | Arka plan iş parçacığında tek üretim; ilerleme `/api/uret/durum` |
| `ice_aktar.py` | Tek seferlik: `okul_ana.ders_programi` + `tahtayoklama/dashboard/config/ogretmenler.json` → DB; mevcut program "aSc (içe aktarılan)" çözümü olur. Dolu DB'de `--sifirla` ister |
| `cikti.py` | Çözüm anlık görüntüsü (`sonuc`, adlarla, derslik dahil) ve Farabi dosyaları |
| `duzenle.py` + `frontend/src/duzenleyici/mantik.ts` | Elle düzenleyici: yerleşim ↔ kart; bırakma/takas kuralları istemcide, kayıtta `dogrula` |

## Kurallar
- Çözüm `sonuc` alanı adlarla yazılmış anlık görüntüdür; girdiler değişse de eski çözümler bozulmaz. Yayın tek çözüm.
- Çıktılar Farabi biçimiyle birebir: `ders_programi.json` (`tahtayoklama/data/`) ve `ogretmenler.json`
  (`dashboard/config/`). aSc çözümünden üretilen dosya mevcut Farabi dosyalarıyla eşit (2026-11-14 doğrulandı).
  Farabi'ye kopyalama şimdilik elle; kalıcı bağ ileride `okul_ana.ders_programi`'ye (öğretmen dahil) yazmak.
- Atama (= sınıf dersi) anahtarı (sınıf, ders, öğretmen): aynı ders iki öğretmene bölünebilir (11-B/12-B TDE 5+5).
  `ogretmen_id` boş olabilir (adım 5'te girilir, 6'da dağıtılır).
- Derslik yalnız ortak mekânlar içindir (lab, spor salonu; `kapasite` = aynı anda kaç sınıf); sınıfın kendi dersliği tanımlanmaz.
- Kart 1-3 saat; çift dersin öğle arasını (5-6) aşması serbest (aSc programında 26 örnek var).
- CDN yok (okul ağı SSL denetimi): her şey derlenip yerelden sunulur; yeni npm paketi onay ister. Öğretmen adı/program
  verisi public depolara girmez.
- Kapsam dışı (henüz): derslik müsaitlik saatleri, sınıf başına farklı günlük saat, birleştirilmiş sınıf/grup, kart kilidi,
  aSc XML içe aktarma, Excel, sunucuda PDF.
