# 146 · Test sitesinde ödev kabulü

28 Aralık 2026 · Sabit test adresi b6579fe READY · **Kısmi kabul**. Chrome öğretmen oturumu ve salt okunur test veritabanı sayımları kullanıldı. Bu turda SQL geçişi yapılmadı. [Daha sonraki ayrı prova](staging-odev-146.md) kendi geçici ödevleriyle tamamlandı. O provanın temizliği aşağıdaki kayıtları kapsamıyor. Canlıya bağlanılmadı.

| Aşama | Ortaokul 8A | Lise 9-A |
| --- | --- | --- |
| Matematik Test 1 | 11 soru, oluşturuldu | 15 soru, oluşturuldu |
| Düzenleme | Tek kayıt güncellendi | Tek kayıt güncellendi |
| Mükerrer kontrol | Test 1 kapalı, Test 2 seçilebilir | Test 1 kapalı, Test 2 seçilebilir |
| Silme | Başlanmamış Test 2, 11 soru | Başlanmamış Test 2, 16 soru |
| Öğrenci teslimi, öğretmen onayı ve geri alma | Bekliyor | Bekliyor |

Her kademede tek deneme öğrencisi seçildi. Açıklama değişince atama aynı kaldı. Silme öncesi iki ayrı Test 2 için sıfır ilerleme ve tek kayıt doğrulandı. Kullanıcının işlem anındaki onayıyla yalnız bu iki atama silindi. Her kademede iki yeni kaydın biri silinmiş, diğeri etkin. İki etkin Test 1 aynı test öğrenci hesabına ait. Önceden var olan ödevler üzerinde işlem yapılmadı.

İlk ortaokul Fen Bilimleri denemesinde Basınç Test 37 için “Ödev işlemi doğrulanamadı” görüldü. Salt okunur kontrolde yeni görev yoktu. Kod ve neden doğrulanamadı. Matematikte başarılı sonuç bu hatayı kapatmaz.

## Form bulguları

- Bireysel listede 9 öğrenciye karşılık 15 öğrenci ve ders seçeneği görüldü. [Form](../src/components/teacher/TeacherSchoolAssignmentForm.tsx) yalnız alıcı türünü filtreliyor. Doğrudan atama ile sınıftan gelen erişim ayrılmıyor.
- Kitap listesi yalnız kitap adını gösteriyor. Testteki seçenek yanıtında ayrı yayınevi alanı yok. Adın içinde yayınevi geçmesi tutarlı bir ayrım sağlamıyor. Aynı başlıklı iki seçenek bu örnekte ayrıca doğrulanmadı.
- Kitap seçilmeden önce geçmiş atama işareti görünmüyor. Konu açıldığında kısmi durum ve test kilidi doğru. İstenen görünümde daha önce ödev verilen kitaplar soluk ve yazılı durumla ayırt edilmeli. Kısmen verilen kitaplarda kalan testler erişilebilir kalmalı.

Form bulgularının devamı [bireysel atama ve kitap seçimi](kitap-secimi-146.md) raporunda.

Bu tarayıcı turuna dönüldüğünde mevcut iki Test 1 ile öğrenci teslimi, ardından öğretmen onayı ve onayı geri alma var. Yeni ödev oluşturmadan devam et. 146 açık, 147 bekliyor.
