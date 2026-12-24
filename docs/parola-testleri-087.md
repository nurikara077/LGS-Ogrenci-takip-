# 087 · Yönetici parola testleri

24 Aralık 2026 · [Staging d914a26](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/d914a2692eed29ef9a77de9f59ccfc12c71d3343). [086](son-kabul-086.md) sırasında eski sabit parola düğmesini arayan üç senaryo güncellendi. Üçü de geçti.

| Senaryo | Sonuç |
| --- | --- |
| [Veri Yönetimi](../e2e/admin-student-account-management.pw.ts) · 1440 px | Öğrenci ve öğretmen için kademe yönetimi bilgisi göründü. Parola düğmesi ve parola alanı yok. Öğrenciyi pasife alma seçeneği korunuyor. |
| Aynı ekran · 390 px | Aynı kontroller telefonda geçti. |
| [Kademe yönetimi](../e2e/admin-account-reset-request.pw.ts) · sentetik Supabase yanıtları | Öğrenci profil kimliği ve öğretmen kullanıcı kimliği doğru. İki rolde ilk başarı ve yanıt kaybından sonra aynı isteğin tekrarı geçti. |

Onaydan önce sıfırlama isteği gönderilmedi. İstek içeriği işlem, hedef kimliği, beklenen sürüm, istek kimliği ve kademe açısından denetlendi. Tarayıcı parola veya özet göndermedi. İlk başarılı yanıttaki sentetik değer doğru kişiye ait pencerede gösterildi. Kapatıldığında sayfada ve tarayıcı depolarında kalmadı. Yanıt kaybında aynı istek kimliğiyle yeniden denendi. Tekrar yanıtında parola gösterilmedi. Eski yönetim işlemleri çağrılmadı.

[085](temizlik-085.md) ve 086 derlemelerinden yararlanıldı. Uygulama kodu aynı. Yalıtılmış Chromium ortamında yerel depolama için iki, Supabase sağlayıcısı için bir Playwright senaryosu çalıştırıldı. İki test dosyasının TypeScript kontrolü geçti. 086’daki diğer 19 senaryo ve 1.897 Vitest testi tekrarlanmadı. Birleşik sonuç 22/22. Bu sayı tek bir yeni tam çalıştırmayı ifade etmez.

Gerçek hesap, uzak API veya veritabanı kullanılmadı. Uygulama ve SQL değişmedi. 058 kabulünde 074 şema uyumu ve üç özel tablodaki RLS farkı açık. Yayın ayrıca onay gerektirir.
