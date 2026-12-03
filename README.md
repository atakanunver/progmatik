# Progmatik

Google OR-Tools CP-SAT Tabanlı Web Ders Programı Planlayıcı

<p align="center">
  <img src="https://img.shields.io/badge/Python-3.11%2B-3776AB?style=flat-square&logo=python&logoColor=white" alt="Python">
  <img src="https://img.shields.io/badge/Google%20OR--Tools-CP--SAT%20Solver-4285F4?style=flat-square&logo=google&logoColor=white" alt="Google OR-Tools">
  <img src="https://img.shields.io/badge/FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white" alt="FastAPI">
  <img src="https://img.shields.io/badge/React%2019-TypeScript-61DAFB?style=flat-square&logo=react&logoColor=black" alt="React 19">
  <img src="https://img.shields.io/badge/Tailwind%20CSS-v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white" alt="Tailwind CSS">
  <img src="https://img.shields.io/badge/SQLite-WAL-003B57?style=flat-square&logo=sqlite&logoColor=white" alt="SQLite">
  <img src="https://img.shields.io/badge/License-AGPL%20v3-blue?style=flat-square" alt="License: AGPL v3">
</p>

Progmatik; ortaöğretim kurumları için haftalık ders dağıtımını matematiksel kısıt programlama (Constraint Programming) yaklaşımıyla optimize eden, modern web tabanlı bir ders programı planlama yazılımıdır (aSc Timetables alternatifi). Google OR-Tools CP-SAT çözücüsü ile öğretmen çakışmalarını, nöbet günlerini, boş saat cezalarını ve sınıf kısıtlarını saniyeler içinde çözerek resmi ders programını oluşturur.

> **Progmatik:** Modern web-based automated high school timetable planner powered by the Google OR-Tools CP-SAT constraint programming solver. Features an interactive React 19 drag-and-drop editor, independent validation engine, and direct export for the Farabi smart board ecosystem.


## Ekran Görüntüleri

> **Screenshots:** All screens use fictional demo data only (made-up school, teachers and classes).

| | |
|---|---|
| ![Özet](docs/ekranlar/1-ozet.png)<br>**Özet panosu** · Overview dashboard | ![Sınıf programı](docs/ekranlar/2-sinif-programi.png)<br>**Sınıf haftalık programı** · Class timetable (drag & drop) |
| ![Öğretmen programları](docs/ekranlar/3-ogretmen-programi.png)<br>**Öğretmen programları** · Teacher timetables | ![Kısıtlar](docs/ekranlar/4-kisitlar.png)<br>**Öğretmen kısıtları** · Teacher availability constraints |
| ![Mobil](docs/ekranlar/5-mobil.png)<br>**Mobil görünüm** · Mobile view | |

---

## Öne Çıkan Yetenekler

- 🧮 **Google OR-Tools CP-SAT Çözücü:** Öğretmenlerin boş gün talepleri, günlük maksimum ders limitleri, zümre dağılımları ve nöbet günü kısıtlarını katı ve yumuşak kısıtlar olarak modeller.
- ⚡ **Asenkron Çözüm Motoru:** Arka plan iş parçacığında asenkron plan üretimi; arayüzden canlı ilerleme, ceza skoru ve kalan süre takibi.
- 🖱️ **İnteraktif Sürükle-Bırak Düzenleyici:** React 19, TypeScript ve Tailwind 4 ile geliştirilmiş; kart taşıma sırasında anlık çakışma ve kural denetimi yapan görsel ders programı tablosu.
- 🛡️ **Bağımsız Doğrulama Motoru (`dogrula.py`):** Üretilen programı çözücü kodundan bağımsız bir kural motoruyla denetler; çakışma veya yönetmelik dışı yerleşim riskini sıfıra indirir.
- 📄 **Farabi ve e-Okul Uyumlu Çıktılar:** Onaylanan program tek tıkla Farabi akıllı tahtalarının ve yoklama sisteminin resmi girdi dosyalarına (`ders_programi.json`, `ogretmenler.json`) dönüştürülür.
- 🌐 **Yerel Ağ & CDN'siz Tasarım:** MEB okul ağında CDN engellerine takılmamak için tüm JavaScript/CSS bağımlılıkları `frontend/dist` içinde derlenmiş olarak sunulur.

---

## Çözücü Mimarisi ve Veri Akışı

```mermaid
flowchart TD
  subgraph ARAYUZ["Kullanıcı Arayüzü (React 19 + TypeScript)"]
    AdminPaneli["Ders, Sınıf ve Öğretmen Tanımları"]
    KisitArayuzu["Öğretmen Boş Gün & Nöbet Kısıtları"]
    GorselDuzenleyici["İnteraktif Sürükle-Bırak Program Düzenleyici"]
  end

  subgraph BACKEND["FastAPI Servisi (:8060)"]
    API["FastAPI Rotaları (/api/veri, /api/kayit, /api/uret)"]
    Kontrol["Veri Tutarlılık Denetimi (kontrol.py)"]
    UretimWorker["Asenkron İş Parçacığı (uretim.py)"]
    ModelCPSAT["OR-Tools CP-SAT Modeli (model.py)"]
    Dogrulayici["Bağımsız Kural Denetleyicisi (dogrula.py)"]
    CiktiUretici["Çıktı Motoru (cikti.py)"]
  end

  subgraph VERI["Veri Saklama"]
    DB[("SQLite WAL (veri/progmatik.db)")]
  end

  subgraph CIKTI_HEDEFLERI["Okul Ekosistemi Çıktıları"]
    DersProgramiJSON["tahtayoklama/data/ders_programi.json"]
    OgretmenlerJSON["tahtayoklama/dashboard/config/ogretmenler.json"]
    CarsafPDF["Öğretmen ve Sınıf Haftalık Çarşaf Çizelgeleri"]
  end

  ARAYUZ -->|REST API & JSON| API
  API <--> DB
  API --> Kontrol
  Kontrol --> UretimWorker
  UretimWorker --> ModelCPSAT
  ModelCPSAT --> Dogrulayici
  Dogrulayici --> CiktiUretici
  CiktiUretici --> CIKTI_HEDEFLERI
```

---

## Desteklenen Kısıt Tipleri

| Kısıt Grubu | Kısıt Adı | Açıklama |
|---|---|---|
| **Zorunlu (Hard)** | Öğretmen Çakışması | Bir öğretmen aynı saatte birden fazla sınıfta ders veremez |
| **Zorunlu (Hard)** | Sınıf Çakışması | Bir sınıfta aynı saatte tek ders yapılabilir |
| **Zorunlu (Hard)** | Ders Blok Bütünlüğü | 2 saatlik blok dersler bölünemez ve aynı gün ardışık işlenir |
| **Zorunlu (Hard)** | Günlük Saat Limiti | Bir sınıfın günlük ders saati toplamı haftalık müfredata eşittir |
| **Esnek (Soft)** | Öğretmen Boş Günü | Öğretmenin talep ettiği günde ders planlanmaması hedeflenir |
| **Esnek (Soft)** | Pencere / Boş Saat | Öğretmenin gün içi dersleri arasındaki boş saatler minimize edilir |
| **Esnek (Soft)** | Nöbet Günü Yoğunluğu | Öğretmenin nöbetçi olduğu güne dengeli ders atanır |
| **Esnek (Soft)** | Zümre Dengesi | Aynı branş derslerinin haftanın farklı günlerine homojen dağılımı |

---

## Hızlı Başlangıç ve Yerel Geliştirme

Gereksinimler: Python 3.11+, Node.js 20+, SQLite3.

```bash
# Depoyu klonlayın
git clone https://github.com/atakanunver/progmatik.git
cd progmatik

# Python sanal ortamı kurun ve bağımlılıkları yükleyin
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt

# React arayüzünü derleyin
cd frontend
npm install
npm run build
cd ..

# Backend geliştirme sunucusunu başlatın
uvicorn app:app --reload --port 8060
```

Tarayıcınızda `http://localhost:8060` adresini açarak uygulamaya erişebilirsiniz.

---

## Testler

```bash
# Backend birim ve entegrasyon testleri
pytest tests -q

# CP-SAT kısıt çözücü model testleri
pytest tests/test_model.py -q

# React arayüz mantık testleri
cd frontend && npm test
```

---

## Klasör Yapısı

```text
progmatik/
├── app.py              # FastAPI giriş noktası ve API uçları
├── model.py            # Google OR-Tools CP-SAT kısıt programlama modeli
├── dogrula.py          # Çözücüden bağımsız kural doğrulama motoru
├── kontrol.py          # Planlama öncesi veri tutarlılık denetimi
├── uretim.py           # Asenkron plan üretimi ve ilerleme takibi
├── cikti.py            # Farabi ders_programi.json ve ogretmenler.json üretimi
├── db.py               # SQLite WAL veritabanı katmanı
├── auth.py             # Kimlik doğrulama ve oturum yönetimi
├── frontend/           # React 19 + TypeScript + Tailwind 4 arayüzü
│   ├── src/            # Bileşenler, sürükle-bırak paneli ve tipler
│   └── dist/           # Derlenmiş üretim paketleri (CDN bağımsız)
├── tests/              # pytest test senaryoları
├── LICENSE             # GNU AGPL v3 lisansı
└── requirements.txt    # Python bağımlılıkları (ortools, fastapi, uvicorn...)
```

---

## Lisans

Bu proje **GNU Affero General Public License v3.0 (AGPL-3.0)** ile lisanslanmıştır. Detaylar için [`LICENSE`](LICENSE) dosyasını inceleyebilirsiniz.

---

## Geliştirici ve Okul

**Şehit Murat Ustaoğlu Anadolu Lisesi** — Kurşunlu / Çankırı  
Bilişim Teknolojileri Öğretmenliği · Geliştirici: **Atakan Ünver**
