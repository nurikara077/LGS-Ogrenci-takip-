# 057 · Canlı yayın ve kayıt kontrolü

22 Aralık 2026 · Kullanıcı yedek ve uyumluluk kontrollerinin geçmesi koşuluyla canlı yayını onayladı.

## Sürüm ve kapsam

- [Önceki uygulama](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/8fc74e75008da7be8095a4439e07c0c09032baf5) Vercel dağıtımı dpl_57gnrua6f1XiXuzEjr9aXwSbEo9Y.
- [Yayımlanan uygulama](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/2bca3bb0c961e0ed1d6907c30ef9a4542e6bed8f) önce sabit test adresinde doğrulandı. main dalı 90 commit ileri alındı. GitHub'da iki dalın kimliği eşleşti. [Canlı adres](https://lgs-ogrenci-takip.vercel.app) main kaynaklı üretim dağıtımı dpl_6bnJ16qRGuWwJ5tT6LJfCm9nicED üzerinde READY oldu. Bu kayıt için sonraki belge commitleri uygulamayı değiştirmez.
- [055 kabulünden](son-kabul-055.md) beri uygulama dosyaları değişmedi. Tam test paketi yeniden çalıştırılmadı. Uzak test veritabanı ve Vercel ayarları değiştirilmedi.

## Veri ve geçiş

[056 yedeği](yedek-056.md) ve [065 paketi](kurtarma-065.md) kullanıldı. ZIP bütünlüğü ve 51 tablonun tamamında SHA-256, 5.648 satır, 187 işlev gövdesi ve sahibi eşleşti. Storage nesne kaydı eşleşti. PDF yeniden indirilmedi. Harici kopya yok. Yeni yazımlar bu yayın öncesi yedeğe dahil değildir.

PostgreSQL 17.6, rol üyelikleri, sahiplik, RLS, olay tetikleyicisi, imzalar, bekleyen geçişler ve 063 önkoşulu kontrol edildi. İzinlerin kalıcı uygulama sonrası geri dönüşü ve birleşik paket önce bellek içi kopyada geçti. Canlıda 20261222195038_tarhan_portal_release_057 tek işlem olarak uygulandı. Yazma kilidi çakışmasında veya önceki ve sonraki veri özetleri eşleşmezse işlem duracak şekilde hazırlandı.

1. 028 konu ödevi, 034 kitap ilerlemesi, 035 öğrenci sayfa renkleri ve 036 haftalık plan uygulandı.
2. [063](tekrar-korumasi-063.md) ile mevcut ortak sınav koruması korunarak YKS özeti, benzersiz indeks ve tetikleyici eklendi. 043 doğrudan uygulanmadı.
3. [064](izin-provasi-064.md) kapsamındaki izin değişiklikleri uygulandı. Altı öğretmen imzası ve dört sınav imzası geçti. 152 gereksiz istemci izni kaldırıldı. 48 uygulama tablosunda RLS etkin. ensure_rls bağlantısı korundu.
4. Geçiş hemen sonrasında tek ek satır geçiş geçmişiydi. Yayın sonrasında ayrıca bir oturum satırı gözlendi. Önceki 12 oturum dahil 5.648 satırın içerik özetleri yeniden eşleşti. Yeni oturumun kaynağı araştırılmadı.

Geçiş geçmişinde tek birleşik sürüm bulunur. Eski betikleri yeniden uygulama. Otomatik toplu geçiş öncesi bu farkı uzlaştır. Geri dönüş gerekirse yeni kayıtları koru, önce eski uygulamanın uyumluluğunu denetle. İzinleri ve RLS'yi geri çevirmek erişimi genişletebilir. Ayrı değerlendirme olmadan geri alma. Yeni YKS özetleri varsa 063 ters işlemi engeller. [051](kurtarma-051.md) korumasını doğrulamadan özet sütununu kaldırma.

## Panel kabulü

- Ana sayfa, uygulama ve veritabanı sağlık yanıtları HTTP 200. Oturumsuz oturum yenileme ve üç rolün erişim sorguları HTTP 401.
- Canlıdan alınan HTML, JS ve CSS ile yerel tarayıcıda 3 rol × 2 kademe × 2 ekran boyutu geçti. Giriş, menü, sınav tablosu, grafik, form ve taşma kontrollerinde 12/12 başarı. API yanıtları ve oturumlar sentetikti. Canlıya örnek kayıt yazılmadı.
- Gerçek kullanıcı hesaplarıyla uçtan uca oturum açılmadı.
