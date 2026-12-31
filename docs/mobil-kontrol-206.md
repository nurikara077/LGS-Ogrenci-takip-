# 206 · Mobil kullanım kontrolü

31 Aralık 2026 · 204 yerel derlemesi · Chromium 156 · Sentetik oturumlar

## Sonuç

320×568, 360×800, 390×844 ve 430×932 boyutlarında yedi görünüm incelendi. 28 ölçümde sayfa düzeyinde yatay taşma yok. Bileşen içinde iki okunabilirlik sorunu ve küçük dokunma hedefleri bulundu. İnceleme kapsamında arayüz değiştirilmedi.

| Alan | Deneme ve bulgu |
|---|---|
| Öğrenci menüsü | Yatay gezinme alanının sonuna ulaşıldı. Performansım ve Sınavlar dokunma ile açıldı. 320 px menüde 413 px iç kaydırma var. |
| Öğrenci kartları | Uzun isimle selamlama ve iki ilerleme göstergesi görüntülendi. 205’teki dikey sayaç düzeni sayfayı yatay genişletmedi. |
| Performans | Tarih alanları 38 px, ders ve kaynak seçimleri 39 px yüksekliğinde. Filtreler ana sayfa genişliğini aşmadı. |
| Sınav tablosu ve grafikler | İki grafik/gösterge ve üç tablo algılandı. 340 px tablonun iç kaydırma mesafesi sırasıyla 86, 46, 16 ve 0 px. Son sütuna erişildi. Grafiklerde sayfayı genişleten taşma görülmedi. |
| Öğretmen kartı | **320 px’te Aktif ödevler etiketi 13 px taşıyor ve Aktif ödevleri görüntüle açıklamasıyla çakışıyor.** Diğer üç boyutta aynı taşma ölçülmedi. Okul seçimi 320 px’te üç nokta ile kısalıyor. |
| Yönetici ve öğrenci listesi | Yönetici kısayolundan öğrenci listesine ve yeni öğrenci formuna dokunarak geçildi. Uzun ad listede bulundu. |
| Form ve sınıf seçimi | İpek Şule Çağrı Öztürk Güneş Uzunsoy Kırçiçeği Yıldırımoğlu değeri dört genişlikte formda korundu. 8-A İleri Türkçe Çalışmaları Şubesi Güneşli Öğrenciler seçildi, doğru kimlik okundu. Kapalı alan 260/300/330/370 px, metin yaklaşık 458 px. Tam ad sığmıyor. Kayıt gönderilmedi. |

## Dokunma alanları

Görünür boyutu olan bağlantı, etkin düğme, giriş, select, textarea ve düğme rollerinin sınırlayıcı dikdörtgenleri ölçüldü. 448 ölçümün 143’ünde en az bir kenar 44 CSS pikselin altında. Tekrarlanan kontroller ve ekranın aşağısındaki öğeler dahil. Yuvarlanmış boyutlarda 24 px altı görülmedi. 44 px burada rahat kullanım hedefidir. Sonuç bir erişilebilirlik uygunluk belgesi değildir.

320 px örnekleri arasında Bildirimler ve Çıkış 36×36 px, Yenile 35 px yüksekliğinde, Yeni öğrenci 36 px, Yetkiyi yenile ve Göster 38 px yüksekliğinde.

## Takip

1. 320 px öğretmen özetinde açıklamayı ayrı satıra almayı ve komşu kartların hizasını doğrulamayı önceliklendir.
2. Uzun okul ve sınıf adlarını seçimden sonra tam okuyabilmek için ek metin alanını değerlendir.
3. Küçük kontrollerin dokunma alanlarını genişletirken yatay menü ve filtreleri yeniden ölç.

Tarayıcıda mobil görünüm ve dokunma benzetimi kullanıldı. Kaydırma sınırı programlı olarak sınandı. Fiziksel cihaz, yerel işletim sistemi seçim penceresi, sanal klavye, grafik ipuçları ve tüm alt ekranlar kapsam dışı. Görünür metinde bozuk karakter işareti bulunmadı. Gerçek hesap, canlı API ve veritabanı kullanılmadı.

[207 · Dokuz boyutta görsel karşılaştırma ve gezinme](gorsel-gezinme-207.md)

[210 · Staging kabul durumu ve açık riskler](staging-kabul-210.md)
