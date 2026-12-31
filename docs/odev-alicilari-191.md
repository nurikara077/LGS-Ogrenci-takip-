# 191 · Ödev alıcıları

30 Aralık 2026 · Yerel geliştirme

**Ödev Ver** formunda sınıf veya bireysel hedef ve ders seçildikten sonra **Alıcıları kontrol et** bölümünden geçerli liste incelenebilir. Öğrenci detayından tek bir öğrenciye sabitlenmiş akış kendi kimlik doğrulamasını korur.

| Akış | Kural |
| --- | --- |
| Özel öğrenci | Öğretmen ve öğrenci arasında aktif PRIVATE_TUTOR ilişkisi gerekir. Dönen tek öğrenci hedef kimliğiyle eşleşmelidir. |
| Tüm aktif sınıf | Öğretmen, ders, sınıf ve kademeye ait aktif ilişki gerekir. İstenen kimlikler güncel yetkili listenin tamamıyla eşleşmelidir. |
| Seçili öğrenciler | Liste boş veya tekrarlı olamaz. Her kimlik güncel yetkili sınıf listesinde bulunmalıdır. |

Öğrenci ve kullanıcı hesabı aktif olmalıdır. Sınıf içinden tek öğrenciye ödev vermek için Seçili öğrenciler kullanılabilir. Kitapsız bireysel formun mevcut hedef kuralları değişmedi. Konu ödevinde yalnızca kalan testlere göre dağıtım yapılır. Alıcı listesi dağıtım öncesindeki kapsamı gösterir.

Liste yenilenirken önceden seçilmiş bir kimlik artık görünmüyorsa gönderim durur. **Seçimi temizle** ile seçim sıfırlanır. Kalan öğrencilere kendiliğinden gönderim yapılmaz. Liste anlık izlenmez. Yazma sırasında sunucunun kendi alıcı doğrulaması da uygulanır.

## Veri ve geri dönüş

[SQL dosyası](../supabase/migrations/20261230235950_teacher_assignment_recipients.sql) mevcut portal_homework_targets filtresi üzerinde portal_assignment_recipients işlevini günceller. Aynı imza, sahiplik ve izinler korunur. Tablo değişikliği yoktur. Uzak ortama uygulanmadı. İleride ortak işlevin mevcut tanımı, seçenek sorgusu, konu ve paket yazma işlevleri birlikte doğrulanmalı. Geri dönüş gerekirse önceki doğrulanmış işlev tanımı ve form sürümü birlikte geri yüklenmeli.

## Yerel doğrulama

- Sentetik tarayıcı yanıtlarında tüm sınıf için üç, seçili için bir, bireysel için bir öğrenci kimliği doğrulandı. Değişen seçimin ve yanlış bireysel yanıtın gönderimi engellediği kontrol edildi. Yazma istekleri tarayıcı testinde taklit edildi.
- Bellek içi PGlite üzerinde mevcut hedef sorgusu, yeni alıcı işlevi ve mevcut sınıf yazma işlevinden alınan alıcı doğrulama bölümü çalıştırıldı. Pasif kullanıcı, pasif öğrenci, farklı öğretmen, yanlış kademe ve ders, eksik tüm sınıf, boş ve yinelenen seçim, yetkisiz bireysel hedef ve sonradan kaldırılan ilişkiler denetlendi. Tam yazma işlemi gerçek veritabanında çalıştırılmadı.
- 25 dosyada seçili 214 test, Vite derlemesi ve TypeScript kontrolü geçti. Derlenmiş CSS ile 320, 390, 768 ve 1440 pikselde güncel alıcı listesi ve değişen seçim uyarısı yatay taşma olmadan açıldı.
