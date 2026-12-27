# 137 · Üç panelin ekran kontrolleri

27 Aralık 2026 · [staging 0ed80f1](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/0ed80f1ce555b5ad68490a5f5e389b8400adeb94) · Sabit test adresinde READY doğrulandı.

Onaylı geçici Vercel bağlantısından alınan staging HTML, JavaScript, CSS ve görselleri Chromium’da çalıştırıldı. Aynı dağıtımın dosyaları test boyunca önbellekten tekrar kullanıldı. Oturum ve veri API isteklerine sentetik yanıt verildi. Gerçek hesapla oturum, fiziksel cihaz, başka tarayıcı ve veri yazma testi yapılmadı.

## Ortaokul ve lise

Her kademede üç rol ve üç boyut için 9 senaryo çalıştı. Toplam 18 senaryoda ana ekran ve aşağıdaki alt ekranlar açıldı. 36 görünümde belge genişliği ekranı aşmadı. Ölçülen düğme, başlık ve form alanlarında kontrol genişliğini aşan içerik veya görünür hata uyarısı bulunmadı. Kendi içinde kayan sekmeler ayrı değerlendirildi.

| Panel ve kontrol | 375 × 812 | 768 × 1024 | 1440 × 900 |
| --- | --- | --- | --- |
| Yönetici · Öğrenciler açıldı, Yeni öğrenci düğmesi göründü | Geçti | Geçti | Geçti |
| Öğretmen · Öğrencilerim açıldı, atanmış öğrenci göründü | Geçti | Geçti | Geçti |
| Öğrenci · Ödevlerim açıldı, Bekleyen filtresi göründü | Geçti | Geçti | Geçti |

## Kartlar

[083 ölçümleri](ogrenci-kartlari-083.md) ile aynı ekran boyutları kullanıldı. Ek ortaokul kontrolünde bir açık ödevle 375 pikselde dört karttan ikisi ilk ekrana tamamen sığdı. Kaynaklarım ve Çalışmalarım için aşağı kaydırmak gerekti. Son kartın alt kenarı 901 pikseldeydi. Boş haftada 797 piksel ölçüldü. Dolu örnekte tablet ve masaüstünde dört kartın tamamı ilk ekrandaydı ve son kart 565 pikselde bitti. Örnek içerikleri farklı olduğundan ölçümler tasarım değişikliği kanıtı sayılmadı.

Sadece belgeler güncellendi. Uygulama, kayıtlar ve canlı ortam değişmedi. Sırada 138 var.
