# Kararlar (tarih | karar | neden)

2026-11-14 | aSc Timetables yerine bağımsız web planlayıcı (FastAPI + SQLite + OR-Tools CP-SAT), kelebek deseninde | aSc 2020 masaüstü, .roz kapalı biçim; program Farabi'nin girdisi olmalı. ortools kullanıcı onaylı, yalnız bu venv'de
2026-11-14 | TimeForge/prabath1998 kodları alınmadı, model sıfırdan | ikisinde de lisans yok; TimeForge'un "boşluk" amacı aslında saatleri sabaha itiyor, blok (2+2+1) modeli yok
2026-11-14 | Değişken kart başlangıcı x[atama,kart,gün,saat]; ✗ hücreler değişken üretilmeden budanır; aynı uzunluktaki kartlara sıra kısıtı | slot×ders tamsayı modeline göre küçük ve hızlı; gerçek veri (7 sınıf, 102 atama) 10-50 sn'de OPTIMAL
2026-11-14 | Boş saat = Σ(ilk∧son) − Σmeşgul (önek/sonek max), sınırlar yumuşak (100/saat) | sınıflar 40/40 tam dolu; kesin sınır kolayca çözümsüz bırakır
2026-11-14 | Test verisi okul_ana + dashboard ogretmenler.json'dan; aSc programı karşılaştırma çözümü | okul_ana.ders_programi.ogretmen_id boş; öğretmen yalnız ogretmenler.json'da. aSc: 15 boş saat, ilk üretim: 0
2026-11-14 | Arayüz React 19 + TS + Tailwind 4 + Framer Motion'a (frontend/, Vite) aşamalı taşınıyor; ilk sayfa Özet (/), veri /api/ozet | Atakan Jinja arayüzünü pratik/güzel bulmadı, B seçeneğini (gerçek React) onayladı; CDN yasağı nedeniyle derleme sunucuda, dist /app'ten sunulur
2026-11-14 | v3 adım sırası (ders, derslik, öğretmen, günlük saat, sınıf dersleri, dağıtım, üret, düzenle, rapor); tüm sayfalar React, Jinja yalnız giriş | Atakan'ın istediği aSc benzeri adım adım akış; adım 5-6 ayrımı için atama.ogretmen_id boş olabilir
2026-11-14 | Derslik = çözücü kısıtı (ortak mekânda saat başına ≤ kapasite), gün başına ders sayısı ayar.gunluk_saat, PDF tarayıcı yazdırma | Atakan seçti; sunucu PDF'i yeni kütüphane isterdi. Farabi JSON biçimi değişmedi
2026-11-14 | Şema göçü süreç içi kilitle tek sefer; hata olursa rollback | İlk açılışta /api/ozet ve /api/veri eşzamanlı baglan() çağırıyor, ikinci göç 'duplicate column' ile BEGIN'i açık bırakıp DB'yi kalıcı kilitliyordu (test_eszamanli_ilk_acilista_goc_bir_kez_ve_kilitsiz)
