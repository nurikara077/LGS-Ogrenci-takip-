# 077 · Giriş öncesi görünürlük ve eski hesap kurtarma

23 Aralık 2026 · [İncelenen staging sürümü](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/295d6abbbfe1fbeaa0726deb2bf6359a91897e78) · [058 son kontrolü](pr-son-kontrol-058.md)

## Öncelikli bulgu · Oturumsuz hesap dizini

[Giriş ekranı](../src/components/auth/LoginView.tsx) e-posta ve parola istiyor. Eski hızlı hesap dizinini çağıran bir uygulama bileşeni bulunmadı. Buna karşın [kimlik doğrulama API’si](../api/auth.ts) oturum doğrulamadan dizini döndürüyor. [Sentetik test](../api/auth.quick-menu.test.ts) bu durumda HTTP 200 bekliyor ve geçti. Bu başarı mevcut davranışı doğruluyor. Gizlilik sorunu açık.

- Uygun etkin öğretmen ve öğrenciler için ad, e-posta, rol, iç kimlikler ve ilk girişte parola değişikliği durumu görülebiliyor. Öğrenci profili, varsa okul numarası ve sınıf bilgisi de yanıta giriyor.
- Kurum ve etkinlik filtresi var. Yönetici hesapları, sınıfsız öğrenciler ve etkin özel ders ilişkisi olan öğrenciler listeden dışlanıyor. Sentetik yanıtta parola, özet ve oturum anahtarı bulunmadı. Önbellek yasağı erişimi sınırlamıyor.
- [Eski yardımcı](../src/utils/preAuthQuickMenu.ts) tarayıcıda dizin saklayabiliyor. Güncel ekranda kullanımı veya gerçek cihazlarda kayıt bulunması doğrulanmadı.

**Öneri** · Kullanılmayan giriş öncesi dizin yanıtını kapatın. E-posta ile giriş ve hatırlanan oturum davranışını koruyun. Eski dizin önbelleğini ayrıca değerlendirin. Oturumsuz isteğin hesap bilgisi döndürmediğini ve dizin sorgusu başlatmadığını test edin.

## Eski hesapların kurtarılması

Parola kaydı olmayan kullanıcı normal girişte genel hata alıyor. [073](parola-duzeltme-073.md) ile kapatılan eski sıfırlama yolları kapalı kalmalı. [076](hesap-olusturma-076.md) yeni hesapları kapsıyor. Mevcut, etkin ve uygun profilli öğrenci ve öğretmenler için kademe yönetiminin [sıfırlama yordamı](staging-migrations/admin_school_lifecycle.sql) eksik kimlik kaydını oluşturuyor veya mevcut kaydı güncelliyor. Öğretmen işleminde iki kademe yetkisi gerekiyor.

[Yönetim ekranı](../src/components/admin/AdminLifecyclePanel.tsx) geçici parolayı tarayıcıda üretmeye veya elle girmeye izin veriyor. [Doğrulama](../src/utils/adminLifecycle.ts) uzunluk ve karakter koşulları uyguluyor. [Sunucu](../api/_lib/adminLifecyclePreview.ts) parolayı özetleyip yordama iletiyor. #73’teki sunucuda üretip yalnızca başarıdan sonra gösterme yaklaşımı farklı. Eksik parola kaydı için ikinci bir kurtarma yolu açılması gerekmiyor. #73 açık kaldı.

## Yalıtılmış doğrulama

- 19 dosyada 317 Vitest testi geçti. Dizin, kimlik, yönetici işlemleri, ilk giriş ve oturum denetimleri kapsandı.
- [Yerel kurulum](../database/release/portal-check.mjs) ile bellekte PGlite çalıştırıldı. İlk kurulumda Windows satır sonları nedeniyle işlev kontrolü durdu. Üretilen SQL bellekte LF biçimine getirilince aynı kontrol geçti. Yerel örneğe etkinlik varsayılanları ve staging şemasındaki kullanıcı başına tek kimlik kaydı anahtarı eklendi.
- [Yaşam döngüsü örneğinden](../tests/sql/teacher-school-access/admin-lifecycle.sql) türetilen dört senaryo geçti. Ortaokul öğrencisi ve öğretmen için eksik ve mevcut parola kayıtları ayrı ayrı sınandı. Öğrenci yetkisiyle yönetim, yetkisiz kademe ve tek kademeli yöneticinin öğretmen sıfırlaması reddedildi.
- Her durumda tek parola kaydı, ilk değişim zorunluluğu, geçici kimlikle oturum ve zorunlu değişim doğrulandı. Mevcut hesap senaryolarında eski oturum reddedildi. İstek tekrarı yeni parolayı geri almadı. Geçici bilgi değişimden sonra geçersizdi. Her işlem geri alındı, örnek kullanıcı sayısı sıfır kaldı.
- Gerçek hesaplar ve uzaktaki dizin sorgulanmadı. Uzak veritabanı, canlı, tarayıcı ve gerçek parola teslimi sınanmadı. Tam test paketi ve derleme yapılmadı. Bu inceleme gerçek veri erişimi yaşandığına dair kanıt sunmuyor. Yalnızca proje belgeleri değişti.
