# 070 · Parola sıfırlama, ilk giriş ve oturumlar

23 Aralık 2026 · staging a4895fc · İnceleme tamamlandı. İki güvenlik konusu açık. Bu çalışma bir yayın onayı veya düzeltme içermiyor.

## Sonuçlar

| Denetim | Gözlem |
| --- | --- |
| Okul portalında yönetici sıfırlaması | Sentetik öğrenci için iki, öğretmen için üç açık oturumun tümü reddedildi. İki hesapta da eski parola özetiyle yeni oturum açılamadı. Yeni geçici bilgiyle giriş ve zorunlu değişiklik işareti doğrulandı. Sınırlı yönetici öğretmen sıfırlamasını yapamadı. |
| İlk giriş | Korumalı API erişimi zorunlu değişiklik bitene kadar engellendi. Oturumsuz parola değişikliği reddedildi. [API](../api/auth.ts) normal değişimde mevcut parolayı doğruluyor. Zorunlu değişimde açık oturumu yeterli sayıyor. [Form](../src/components/auth/ForcePasswordChangeView.tsx) geçici parolayı yeniden istemiyor. #73 beklentisi kısmen karşılanıyor. |
| Değişiklik sonrası | Her iki hesapta zorunlu değişiklik işareti kalktı ve değişikliği yapan oturum korundu. Geçici bilgiyle tekrar giriş reddedildi. Öğrencinin eşzamanlı ikinci geçici oturumu geçersiz oldu. Öğretmenin çıkış yaptığı oturum yeniden doğrulanamadı. |
| Eski yönetim yolu | [Öğretmen](../api/_lib/supabaseTeacherPasswordReset.ts) ve [öğrenci](../api/_lib/supabaseStudentAccountManagement.ts) yordamları sabit başlangıç parolası kullanıyor. Eksik kimlik kaydı oluşturulabiliyor. [Yönetim API’si](../api/data.ts) okul portalı etkinse eski sıfırlama işlemlerini engelliyor. Eski yol için toplu oturum iptali doğrulanamadı. Bu bulgu çalışan ortamda erişim olduğu anlamına gelmez. |

## Kanıt ve sınırlar

- Yerel Vitest ile 13 dosyada 126 test geçti. Yönetici yaşam döngüsü, kimlik ve oturum depoları, iki eski sıfırlama yolu, ilk giriş koruması, oturum kapsamı, hatırlanan oturum ve arayüz testleri çalıştı. Testler mevcut davranışı ölçüyor. Bazıları eski sabit parola davranışını da bekliyor.
- Bellek içi PGlite üzerinde [yerel kurulum](../database/release/portal-check.mjs) ve depodaki portal SQL paketi kullanıldı. Gerçek kayıt yüklenmedi. Yerel şema örneğinde kullanıcı, sınıf ve ders etkinlik varsayılanları ile kimlik tablosunun kullanıcı birincil anahtarı tamamlandı. Zorunlu değişim işareti yalnızca yerel yardımcı işlevle gözlendi.
- [Yaşam döngüsü senaryosunun](../tests/sql/teacher-school-access/admin-lifecycle.sql) parola ile ilgili bölümlerine ek oturumlar ve eski kimlik bilgilerini reddetme kontrolleri eklendi. Bu uyarlama yalnızca bellekte çalıştı ve işlem geri alındı. Oturum yordamları sentetik parola özetleriyle sınandı. Tarayıcıdan gerçek giriş yapılmadı.
- Genel SQL senaryosu yerel örnekte sınıf aktarımı geçmişi kontrolünde durdu. Bu bölüm ayrılınca öğretmen yeniden etkinleştirme sonrası tablo okuma izni de eksik çıktı. Bu iki bölüm kapsam dışı bırakıldığında hedefli deneme geçti. Genel senaryo için başarı iddiası yok. Bu sonuçlar uygulamada aktarım hatası olduğunu tek başına kanıtlamıyor.
- Tam test paketi, derleme, uzak test ve canlı kontrolü yapılmadı. Uygulama, uzak şema ve hesaplar değişmedi.

## Öneri

Eski sıfırlama yollarını kullanım ihtiyacına göre devreden çıkarın veya aynı güvenli sıfırlama ve oturum iptali işlemine bağlayın. Zorunlu ilk değişimde geçici parolayı yeniden doğrulayın. Eksik ya da yanlış girişte oturum ve kimlik kaydının değişmediğini yalıtılmış ortamda sınayın. #73 ve 058 açık kalıyor.
