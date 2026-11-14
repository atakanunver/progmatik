# Ceza dökümü ve kilit + yayındakine yakın üretim (progmatik v2)

## Amaç
- Atakan bir çözümde cezanın nereden geldiğini görebilsin: hangi öğretmen, hangi gün, hangi saat.
- Yıl ortasında bir öğretmen ya da ders değiştiğinde yeni program, yayındaki programdan olabildiğince az farklı olsun ("öğrencinin programı az değişsin", karar A). İstenen bloklar da kilitlenip hiç oynatılmasın.

## Yaklaşımlar
- **Seçilen:** CP-SAT modeline iki şey eklenir: kilit kısıtı (kesin) ve "yayındakinden fark" cezası (yumuşak). Timefold'daki "pinning + kısıt bazlı puan analizi" fikri buradan geldi, ama Java bağımlılığı alınmadı.
- **Elenen 1:** Yalnız çözüm ipucu (`add_hint`) vermek. Çözücü ipucundan sapabilir, değişiklik sınırlanmaz.
- **Elenen 2:** Yayındaki programı tümüyle sabitleyip yalnız değişen atamaları yerleştirmek. Sınıflar tam dolu (40/40) olduğu için çoğu zaman çözümsüz kalır.

## 1. Ceza dökümü
- `dogrula.dogrula` ek alanlar döndürür (mevcut alanlar aynı kalır):
  - `bos_hucreler`: öğretmenin iki dersi arasındaki boş saatler, `[(ogretmen_id, gun, saat)]`.
  - `kacin_hucreler`: ? işaretli saate düşen dersler, `[(ogretmen_id, gun, saat)]`.
  - `asimlar`: boş saat sınırı aşımları, `[{ogretmen_id, gun|None, fazla}]`; `gun=None` haftalık sınır demek.
- Çözüm kaydedilirken `ozet["dokum"]` alanına bu bilgi adlarla yazılır. Mevcut anlık görüntü (snapshot) ilkesi korunur, girdiler sonradan değişse de döküm bozulmaz:
  - `{"bos": [{ogretmen, gun, saat}], "kacin": [...], "asim": [{ogretmen, gun, fazla}]}`
- Çözüm sayfası:
  - "Ceza dökümü" kartında öğretmen başına bir satır: günlük boş saatler (Pzt..Cum), ? sayısı, sınır aşımı. Satırlar cezaya göre büyükten küçüğe sıralanır.
  - Öğretmen görünümünde boş hücreler amber renkte "boş" etiketiyle görünür; ? saatine düşen dersler amber çerçeveli olur.
  - Sınıf görünümünde ? saatine düşen dersler aynı çerçeveyi alır.
  - `dokum` alanı olmayan eski çözümlerde "Döküm yok (eski çözüm)" yazılır. aSc çözümü, `ice_aktar.py --sifirla` ile yeniden alınınca döküm kazanır.

## 2. Kilit
- Yeni tablo:
  - `kilit(atama_id INTEGER REFERENCES atama(id) ON DELETE CASCADE, gun, saat, PRIMARY KEY(atama_id, gun, saat))`
  - Hücre düzeyindedir. Bir blok kilitlenince bloğun her hücresi yazılır.
- `db.veri()` sonucuna `"kilitler": [{atama_id, gun, saat}]` eklenir.
- **Model:** kilitli her hücre (a, g, s) için, a'nın o hücreyi kapsayan kart değişkenlerinin toplamı 1 olur. Bu kesin kısıttır.
- **Denetçi:** kilitli hücrede o atama yoksa kesin ihlal sayılır.
- **Kontrol** şu durumlarda hata verir:
  - Aynı sınıf hücresinde iki farklı atama kilitli.
  - Aynı öğretmen hücresinde iki kilit var.
  - Kilit ✗ hücreye düşüyor.
  - Bir atamanın kilitli saat sayısı haftalık saatini aşıyor.
- **Arayüz (çözüm sayfası, sınıf görünümü):**
  - "Kilitle" düğmesi kilit modunu açar.
  - Hücreye tıklayınca o gündeki aynı atamanın bitişik bloğu kilitlenir ya da kilidi açılır (`POST /kilit`).
  - Sunucu, atamayı çözümün `yerlesim` id'lerinden bulur. Atama silinmişse ya da artık o sınıfta değilse "Bu ders artık yok, kilitlenemez" hatası verir.
  - Kilitli hücreler kilit ikonu taşır. "Tüm kilitleri kaldır" düğmesi var.
  - Kilit sayısı Üret sayfasında da gösterilir.

## 3. Yayındakine yakın üretim (karar A)
- Üret formunda "Yayındakine yakın üret" kutusu bulunur. Yayında çözüm varsa varsayılan olarak işaretlidir.
- **Taban:** yayındaki çözümün `sonuc` anlık görüntüsü. Her (sınıf adı, gün, saat) için o hücredeki ders adı alınır ve güncel sınıf ve ders id'lerine adla eşlenir. Öğretmen karşılaştırılmaz, böylece öğretmen değişse de dersin yeri korunabilir.
- **Ceza:** taban hücrede ders d varsa: `50 × (1 − Σ x[o hücreyi kapsayan, sınıfı ve dersi d olan kartlar])`.
  - Sınıf ya da ders artık yoksa o hücre cezasızdır (zaten değişmek zorunda).
- **Ağırlık sırası:** ? (1000) > boş saat sınırı aşımı (100) > değişen sınıf-saat (50) > öğretmen boş saati (1).
  - Bir takas en az 2 hücre değiştirir (100). Bu yüzden öğretmen boşlukları için program oynatılmaz, ama ? ve sınır ihlalleri hâlâ öncelikli.
- Ağırlık `model.py` içinde sabit (`AGIRLIK_DEGISIKLIK = 50`). Arayüzde ayar yok.
- **Ölçüm:** `dogrula`, tabana göre değişen sınıf-saat sayısını (`degisen`) döndürür. Çözümler tablosuna "Yayındakinden fark" sütunu eklenir. Çözüm özetine hangi tabana göre ölçüldüğü yazılır: `taban_cozum_id`.
- Yakın üretim kapalıysa ceza eklenmez ama fark yine ölçülür (yayında çözüm varsa).

## Kapsam dışı
- Sürükle-bırak ile elle taşıma.
- Ağırlıkları arayüzden ayarlama.
- Çözülemeyen durumda neden açıklama (çatışan kısıt çekirdeği).

## Doğrulama
- Birim testleri:
  - Kilitli bloklar çözümde yerinde kalır.
  - Çelişen kilitlerde kontrol hata verir.
  - Yakın üretimde bir atamanın öğretmeni, başka dersi olmayan yeni bir öğretmenle değiştirilince `degisen == 0`.
  - Yakın üretimde bir öğretmene ✗ eklenince `degisen` küçük kalır; yakın üretim kapalı yapılan bir üretimden belirgin biçimde azdır.
  - Ceza tutarlılığı: model cezası = 1000·kacin + 100·aşım + 50·degisen + boş (denetçiyle eşit).
- **Gerçek veri:**
  - aSc çözümünü yayınla.
  - Bir öğretmene bir günlük ✗ ekle, yakın üretimi çalıştır.
  - `degisen` sayısını ve süreyi raporla; 0 kesin ihlal olmalı.
