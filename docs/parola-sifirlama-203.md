# 203 · Güvenli parola sıfırlama

31 Aralık 2026 · Yerel doğrulama

## Hesap seçimi ve onay

AdminSchoolWorkspace içindeki öğrenci ve öğretmen düzenleyicileri mevcut AdminLifecyclePanel akışını açar. Öğrencide tek kademe ve kaydedilmiş form, öğretmende iki kademe yetkisi gerekir. Hesap değiştiğinde önceki onay temizlenir.

Panel seçilen kimliği, adı, etkinlik durumunu ve sıfırlama iznini güncel işlem listesiyle karşılaştırır. Eşleşme yoksa işlem durur. Yönetici onayından sonra istek yalnızca hedef kimliği, işlem, sürüm ve istek kimliğini taşır. Geçici şifreyi mevcut sunucu işlemi üretir ve arayüz bir kez gösterir. Ortak parola kullanılmaz.

## Kontroller

10 dosyada 51 test geçti. Yerel Vite üretim derlemesi ve TypeScript denetimi başarılı.

- admin-reset-203.browser.test.ts ile öğrenci ekranı 390 pikselde, öğretmen ekranı 1280 pikselde sınandı. Sentetik API ile izin reddi, farklı liste sırası, hesap değişimi ve gönderilen istek kontrol edildi.
- Pencere kapandığında örnek şifrenin sayfa içeriğinde ve tarayıcının yerel ve oturum depolarında kalmadığı doğrulandı.
- adminLifecyclePreview.test.ts ile istemci parolası reddi ve tekrarlanan istekte şifrenin yeniden verilmemesi sahte RPC ile kontrol edildi.

Canlı sisteme bağlanılmadı. Gerçek parola değişikliği ve açık oturumların sonlandırılması denenmedi. Sunucu kodu ve veritabanı şeması değişmedi.
