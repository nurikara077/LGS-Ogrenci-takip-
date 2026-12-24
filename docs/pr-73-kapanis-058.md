# 058 · PR #73 son kabul ve kapanış

24 Aralık 2026 · [PR #73](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/73) 07.20 UTC’de birleştirilmeden kapatıldı. Altı commit ve 31 dosyalık taslağın [kaynak ucu](https://github.com/nurikara077/LGS-Ogrenci-takip-/tree/89f05b615b94aab4d1bd379dae01c3e3df3aa806) kapanıştan sonra da aynıydı. GitHub kapalı durumunu ve açık PR kalmadığını doğruladı.

## Kabul dayanakları

[İncelenen staging](https://github.com/nurikara077/LGS-Ogrenci-takip-/tree/85eb347d9ad8896d7af65362953d5ab23cb108d0) ile 080 uygulama sürümü c2e663d arasında yalnız belge farkları vardı. Kabul, portalın onaylı davranışlarına göre yapıldı.

- [073](parola-duzeltme-073.md), [076](hesap-olusturma-076.md) ve [078](hesap-dizini-078.md) ilk giriş doğrulaması, zorunlu değişiklik, sabit başlangıç parolasının kaldırılması ve giriş öncesi dizinin engellenmesini karşılıyor. Mevcut parola yeniden seçilemiyor.
- [077](hesap-guvenligi-077.md) ve [058](parola-teslimi-058.md) kapsamında kurum, yetki, etkin hedef ve rol denetimleri, eksik kimlik kaydını kurtarma, sunucuda üretim ve önbelleğe alınmadan ilk başarılı yanıtta tek gösterim doğrulandı. [Şema arşivinde](schema-recovery/staging/constraints.sql) kullanıcı başına tek kayıt birincil anahtarla sağlanıyor. Taslağın eski indeks geçişine ihtiyaç yok.
- [079](eski-parola-079.md) kararıyla eski ortak parola hemen reddediliyor. Taslaktaki 60 günlük geçiş bilinçli olarak kapsam dışı. İki kademeye yetkili yöneticiye yalnızca kurum toplamı gösteriliyor.
- [Önceki açık ölçüt](pr-73-kabul-079-sonrasi.md) [080](oturum-yenileme-080.md) ile karşılandı. Üç rolde eski çerezle geri yükleme, parola değişimi ve korumalı erişim reddediliyor. Yeni oturum Beni hatırla tercihini koruyor.

## Son kontrol

21 dosyada 350 hedefli test geçti. Bellekte altı oturum senaryosu ve mevcut veya eksik kimlik kaydıyla öğrenci ve öğretmen için dört kurtarma senaryosu geçti. Sıfırlama tekrarı, eski oturumdan gecikmiş değişiklik, yeni çerez için oturum kimliği ve hata halinde geri alma kontrol edildi. Örnek kullanıcı kalmadı. İşlem sıraları tek bağlantıda sınandı.

Tam paket, eşzamanlı iki bağlantı ve gerçek hesapla tarayıcı testi bu adımda çalıştırılmadı. Uzak veritabanlarına ve canlıya bağlanılmadı. Yalnız staging belgeleri güncellendi. [058 devir planı](oturum-devri-058.md) açık.
