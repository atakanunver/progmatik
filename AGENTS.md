# Progmatik (`progmatik/`)

Web tabanlı ders programı planlayıcı (aSc Timetables alternatifi). Google OR-Tools CP-SAT çözücüsü ile kısıt bazlı ders dağıtımı yapar; üretilen program Farabi sisteminin resmi ders programı çıktısını oluşturur.

- Servis: `progmatik.service` (systemd, port 8060, `progmatik/` dizini)
- Framework: **FastAPI** + React 19 / TypeScript / Tailwind 4 (`frontend/dist`, Vite) + Jinja2 (giriş)
- Veritabanı: SQLite WAL (`veri/progmatik.db`)
- Kimlik Doğrulama: Tek yönetici şifresi (`config/gizli.json`, `auth.py`)

## Komutlar
```bash
venv/bin/uvicorn app:app --reload --port 8060              # yerel backend geliştirme
venv/bin/python -m pytest tests -q                         # Python testleri
venv/bin/python -m pytest tests/test_model.py -q          # çözücü model testleri
cd frontend && npm test                                   # React / TS düzenleyici mantık testleri
cd frontend && npm run typecheck                          # TypeScript tip denetimi
cd frontend && npm run build                              # arayüzü derleme -> frontend/dist
sudo systemctl restart progmatik                          # servisi yeniden başlatma
journalctl -u progmatik.service -f                        # canlı servis logları
```

## Önemli Dosyalar ve Sorumlulukları
| Dosya / Dizin | Sorumluluk |
|---|---|
| `app.py` | FastAPI giriş noktası, API rotaları (`/api/veri`, `/api/kayit/*`, `/api/uret/*`), React SPA sunumu (`/app`) |
| `model.py` | OR-Tools CP-SAT kısıt programlama modeli (öğretmen çakışmaları, boş saat cezaları, ortak derslik kapasitesi) |
| `dogrula.py` | Üretilen ders programının kural ihlallerini çözücüden bağımsız denetleyen motor |
| `kontrol.py` | Planlama öncesi veri tutarlılığı denetimi (ataması yapılmamış dersleri engelleme) |
| `uretim.py` | Arka plan iş parçacığında asenkron plan üretimi ve ilerleme takibi |
| `cikti.py` | Çözüm anlık görüntüsü ve Farabi formatında `ders_programi.json` ile `ogretmenler.json` üretimi |
| `ice_aktar.py` | `okul_ana` veritabanından mevcut ders programını sisteme aktarma |
| `duzenle.py` | İnteraktif program düzenleme ve kart taşıma kuralları |
| `frontend/` | React 19 + TypeScript + Tailwind 4 tabanlı interaktif sürükle-bırak ders programı arayüzü |

## Çıktılar ve Entegrasyon
Progmatik tarafından onaylanan ders programı çıktısı Farabi dosya formatıyla birebir uyumludur:
- `tahtayoklama/data/ders_programi.json`
- `tahtayoklama/dashboard/config/ogretmenler.json`
Okul yerel ağında CDN engelleri nedeniyle tüm JavaScript bağımlılıkları `frontend/dist` içinde derlenmiş olarak yerelden sunulur.
