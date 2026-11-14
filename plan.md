# Progmatik v3: adım adım program hazırlama

Kaynak istek (2026-11-14): aSc benzeri sihirbaz sırası. 1 Ders tanımı, 2 Derslik tanımı, 3 Öğretmen tanımı
(gün/saat kapatma dahil), 4 Günlük ders sayısı, 5 Sınıfta okutulan dersler, 6 Öğretmenlere ders dağıtımı,
son olarak Raporlar (PDF) ve Çıktı. Örnek program verilmedi; mevcut koyu React arayüz dilinde kurulur.

## Kararlar (Atakan, 2026-11-14)
- Derslik **çözücü kısıtı**: ortak derslikte (lab, spor salonu) aynı saatte kapasitesinden fazla ders olmaz.
- Günlük ders sayısı **gün başına ayrı** (ör. Pzt-Per 8, Cuma 7).
- PDF **tarayıcıdan yazdırma** (`@media print`, yeni kütüphane yok).
- Kuruluş yeri: mevcut Progmatik (:8060); ayrı uygulama yok.

## Benim önerilerim (itiraz edilebilir)
- Derslik alanları: `ad`, `kisa_ad`, `kapasite` (aynı anda kaç sınıf; varsayılan 1). Sınıfın kendi dersliği
  tanımlanmaz, kısıt yalnız ortak derslikler içindir. Derslik müsaitlik tablosu yok.
- Derslik bağı "sınıfta okutulan ders" satırında (`atama.derslik_id`, boş olabilir); dersin varsayılan dersliği
  (`ders.derslik_id`) yeni satır eklenirken ön doldurulur. Böylece fizik lab'ı yalnız bazı sınıflarda kullanılabilir.
- Adım 5 ile 6 ayrılır: `atama.ogretmen_id` boş olabilir. Öğretmeni boş ders varken kontrol **hata** verir,
  üretim başlamaz. 11-B/12-B TDE 5+5 gibi bölünmüş ders = aynı sınıf+ders için iki satır.
- Adım 6 ekranı: solda öğretmenler ve canlı yükleri (saat toplamı / boş hücre sayısı), sağda öğretmensiz
  sınıf dersleri; kart sürüklenip öğretmene bırakılır ya da açılır listeden seçilir.
- Günlük saat: `ayar.gunluk_saat` = `[8,8,8,8,7]`; `saat_sayisi` = en büyüğü (geriye dönük uyum, Farabi JSON
  biçimi değişmez). Gün sonundaki saatler modelde değişken üretilmeden kapanır.
- Menü sırası: 1-6 veri adımları, 7 Üret, 8 Düzenle, 9 Raporlar ve Çıktı. Her adım tamam/eksik rozeti taşır.
- Raporlar: sınıf çizelgeleri, öğretmen çizelgeleri, derslik çizelgeleri, çarşaf (tüm okul) program,
  öğretmen ders yükü listesi. Her biri yazdırmaya uygun beyaz sayfa, sayfa başına bir çizelge.

## Uygulama (fazlar; her faz ayrı commit, testler geçmeden sonrakine geçilmez)
0. Taban → doğrula: mevcut düzenleyici çalışması commit edilir, `pytest` 44/44.
   (Not: çalışma ağacında kaynağı bu oturum olmayan `model.py` `kismi` modu + testi var; dokunulmaz, ayrı sorulur.)
1. Veri modeli → doğrula: yeni testler + `pytest`.
   - `derslik` tablosu, `ders.derslik_id`, `atama.derslik_id`, `atama.ogretmen_id` NULL olabilir
     (SQLite tablo yeniden kurma göçü; göçten önce `veri/progmatik.db` yedeği `veri/yedek/` altına).
   - `gunluk_saat` ayarı; eski DB'de `saat_sayisi`'ndan doldurulur.
2. Çözücü/denetçi/kontrol → doğrula: TDD testleri (derslik kapasitesi aşılmaz, Cuma 7. saat sonrası boş,
   öğretmensiz atama kontrol hatası); gerçek veride üretim 120 sn içinde OPTIMAL/FEASIBLE ve `dogrula` 0 ihlal.
   - `model.py`, `dogrula.py`, `kontrol.py`, `duzenle.py`, `cikti.py` (derslik bilgisi `sonuc`'a eklenir).
3. API → doğrula: `TestClient` testleri. Adım başına `GET/POST/PUT/DELETE /api/<tablo>`, `/api/ayar`, `/api/kontrol`.
4. React kabuk + adım 1-4 → doğrula: `npm run build`, tarayıcıda her adımda ekle/düzenle/sil.
   Sol adım menüsü, istemci tarafı yönlendirme (yeni paket yok).
5. Adım 5-6 → doğrula: aynı; sürükle-bırak dağıtım ve canlı öğretmen yükü.
6. Düzenleyici güncellemesi → doğrula: `mantik.ts` testleri; gün başına saat ve derslik çakışması kuralları.
7. Raporlar ve Çıktı → doğrula: her raporun yazdırma önizlemesinde tek sayfa ekran görüntüsü.
8. Jinja sayfaları kaldırılır (yalnız giriş kalır) → doğrula: `pytest`, eski yollar React'e yönlenir.
9. Servis → doğrula: `sudo systemctl restart progmatik`, `curl localhost:8060/saglik`; AGENTS.md/DECISIONS.md.

## Kapsam dışı
- Derslik müsaitlik saatleri, sınıf başına farklı günlük saat, birleştirilmiş sınıf/grup.
- Sunucuda PDF üretimi, Excel, aSc içe aktarma.
