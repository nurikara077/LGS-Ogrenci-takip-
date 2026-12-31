# 210 · Gerçek hesaplarla staging tarayıcı testleri

1 Ocak 2027 · Chrome · Uygulama 502fdf9 · K1–K6 teknik akışları geçti. İnsan kabul kararı 0/6. Canlıya erişilmedi.

İlk turda mevcut test hesapları, ek turda dört geçici hesap kullanıldı. Tarayıcıda gerçek oturum ve staging API yanıtları kullanıldı. Yetki kontrolleri arayüz kapsamındadır.

| Senaryo | Gözlem |
|---|---|
| K1 · Ortaokul öğrencisi | İlk turda bugün 0, geciken 1, onaylı 11. Filtreler ve sayılar eşleşti. LGS tablosu ve grafiği açıldı. |
| K2 · Lise öğrencisi | İlk profilde plan ve iki kaynak açıldı, eksik sonuç sıfır gösterilmedi. Geçici 10-A profilinde her filtre tek doğru denemeyi gösterdi. |
| K3 · Ortaokul öğretmeni | İlk turda 320×568 ekranda beş geçişte kaydırma 0 px. Yalnız 8A atanmış profilde 6 öğrenci vardı. 8B araması 0 sonuç verdi. |
| K4 · Lise öğretmeni | Taslak türler arasında korundu, kademe değişiminde temizlendi. Sınırlı profilde yalnız 9-A Türk Dili ve Edebiyatı sunuldu. Tek alıcı seçeneği vardı. 10-A öğrencisi aramada ve alıcılarda görünmedi. Ödev gönderilmedi. |
| K5 · Ortaokul yöneticisi | 3 sınıf, 9 öğrenci, 13 kaynak. Raporlarda yalnız 5Z, 8A ve 8B. Veri yönetimine dönüş çalıştı. 8A düzenlemesi 8B detayından dönüşte kapandı. Önizlemede öğrenci değişimi kilitlendi. Vazgeçip notu attıktan sonra ikinci öğrencide eski not ve onay görünmedi. |
| K6 · Lise yöneticisi | Geçici verilerle 4 sınıf, 2 öğrenci ve 2 öğretmen. İki profilli öğretmen tek hesap olarak sayıldı. Aynı öğretmenin sıfırlama düğmesi iki kademeli yöneticide göründü, tek kademeli iki yöneticide görünmedi. Parola sıfırlanmadı. |

## 30 Aralık tarihli örnek denemeler

| Tür | Doğru / yanlış / boş | Öğrenci neti | Belge puanı | Yönetici ortalaması | Katılım |
|---|---|---:|---:|---:|---:|
| TYT | 91 / 20 / 9 | 86 | 412,34567 | 86 | 1/2 |
| AYT · yalnız matematik | 24 / 6 / 10 | 22,5 | 412,34567 | 22,5 | 1/2 |
| YDT | 58 / 15 / 7 | 54,25 | 412,34567 | 54,25 | 1/2 |

İlk sentetik TYT kaydı tek bölüm içerdiği için öğrenci paneli yüklenemedi. Dört zorunlu bölüm tamamlanınca aynı oturumda Tekrar dene başarılı oldu. Bu bulgu aşağıdaki tekrar testinde kapatıldı.

## Temizlik

Dört hesap pasife alındı. Geçici kimlik bilgileri, öğretmen profilleri ve bağlantıları, üç deneme ve belge puanları kaldırıldı. Son sorguda etkin hesap, yetki, oturum, etkin öğrenci, kimlik bilgisi, öğretmen profili, sonuç ve puan sayıları ayrı ayrı sıfırdı. Pasif kullanıcı ve öğrenci kayıtları ile oturum ve denetim geçmişi korundu. Şema ve uygulama kodu değişmedi.

## 210 · Eksik TYT tekrarı · 1 Ocak 2027

Staging 202e603 · Öğrenci paneli eksik TYT kayıtlarını liste, grafik ve hesaplardan çıkarır. Tümü ve TYT filtrelerinde kaç kaydın dışlandığını gösterir. Öğretmen doğrulaması ve sınav yazma kuralları değişmedi. Veri onarımı yapılmaz.

- Düzeltme öncesinde iki regresyon testi başarısız oldu. Sonrasında beş dosyada 36/36 test ve TypeScript kontrolü geçti.
- Chrome, gerçek geçici lise hesabı. Tek bölümlü TYT ile birlikte tam TYT (75 net) ve AYT (28 net) doğru göründü. 320×568 boyutunda TYT filtresinde uyarı ve tek tam kayıt, AYT’de yalnız AYT, YDT’de boş sonuç görüldü. Ödevler, haftalık plan ve ana sayfa açıldı.
- Yalnız eksik TYT bırakıldığında sayfa yenilendi. Panel açıldı, sınavlarda bir eksik kayıt uyarısı ve boş liste görüldü. Sıfır net üretilmedi.
- Üç örnek kaldırıldı. Geçici hesap ve öğrenci pasife alındı. Etkin oturum, yetki, hesap, profil, parola kaydı ve sınav toplamı sıfır. Pasif kayıtlar ve denetim geçmişi korundu. Canlıya erişilmedi.
