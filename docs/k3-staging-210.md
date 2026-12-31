# 210 · K3 düzeltmesi ve altı senaryonun tekrarı

1 Ocak 2027 · [Staging](https://lgs-ogrenci-takip-staging.vercel.app) · Uygulama 502fdf9 · Teknik sonuç 6/6. Gerçek kullanıcı kararları 0/6, tümü bekliyor.

Öğretmen ana panelinde aşağıdaki karta dokunulduğunda pencere eski kaydırma konumunu koruyordu. TeacherSchoolPortalPreview artık yalnızca ana panelden ayrılırken ilk çizimden önce konumu sıfırlıyor. Öğrenci detayından filtreli listeye dönüş ayrı tutuldu.

| Ekran | Önce 320 px | Sonra 320 / 360 / 390 / 430 px |
|---|---:|---:|
| Öğrenciler | 201 px | 0 / 0 / 0 / 0 |
| Kaynaklar | 733 px | 0 / 0 / 0 / 0 |
| Haftalık plan | 202 px | 0 / 0 / 0 / 0 |
| Raporlar | 274 px | 0 / 0 / 0 / 0 |

## Senaryolar

- **K1 · Öğrenci · Ortaokul** geçti. Bugün 0, geciken 1, öğretmen onaylı 1. Üç sayaç listeyle eşleşti. Onaylı görev gecikmiş listede görünmedi. LGS sonuçları açıldı.
- **K2 · Öğrenci · Lise** geçti. Plan ve kaynaklar açıldı. Sonuç yokken sıfır gösterilmedi. TYT 86, AYT 51,5 ve YDT 54,25 net. Örnek belge puanı 412,34567 ayrı gösterildi.
- **K3 · Öğretmen · Ortaokul** geçti. Öğrenciler, kaynaklar, haftalık plan, raporlar ve sınavlar 320, 360, 390 ve 430 px genişlikte en üstten açıldı.
- **K4 · Öğretmen · Lise** geçti. Yetkili sınıf ve dersle serbest ödev taslağı girildi. Ortaokula geçilince taslak alanı kapandı ve LGS analizi açıldı. Ödev gönderilmedi. Yetkisiz alıcı denetimi önceki 191 ve 209 testleriyle destekleniyor.
- **K5 · Yönetici · Ortaokul** geçti. Tek kademe örneğinde şube, öğrenci, rapor ve veri yönetimi açıldı. Şube detayından dönüşte eski düzenleme temizlendi. Kaynaklar kısayolundan dönüş çalıştı. Önceki onayın temizliği için 203 testi ek kanıt.
- **K6 · Yönetici · Lise** geçti. İki profilli öğretmen bir kez sayıldı. Öğretmen şifresi sıfırlama düğmesi tek kademede yok, iki kademede var. Katılımcısız sınav raporu açıldı. Parola değiştirilmedi.

## Kanıt ve kapsam

- Staging dağıtımından indirilen 64 JS/CSS dosyası yerel derlemeyle birebir aynı. Chromium testleri bu dosyalarla yalıtılmış ortamda sentetik oturum ve API yanıtları kullandı. K4 ilk turunda lise için 8. sınıf kitabı reddedildi. Kademeye uygun test verisiyle tekrar geçti.
- Staging veritabanında ayrı salt okunur kontroller geçti (12/12 kademe, 10/10 ek kontrol). Gerçek hesapla uçtan uca kabul ve kullanıcı imzası bekliyor.
- Yerelde 320×568 regresyon testi önce 403 px ile başarısız oldu, düzeltmeyle 0 px ölçüldü. Listeye dönüş dahil iki tarayıcı testi ve 22 ilgili test geçti. TypeScript ve derleme başarılı. Büyük paket uyarısı sürüyor.
- Canlıya ve veritabanı kayıtlarına müdahale edilmedi. Diğer mobil bulgular, 151 ve yayın kararı bu çalışmanın dışında.
