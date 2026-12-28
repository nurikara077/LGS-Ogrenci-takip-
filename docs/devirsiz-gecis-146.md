# 146 · Sahiplik devri olmadan beşinci geçiş

28 Aralık 2026 · [Staging 0c9054f](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/0c9054f105e0cc8b782e683d77bb9c34db71432a) tabanı · Yalnızca [146 yedeğinin](yedek-146.md) 10.41.35 TSİ anından yalıtılmış bellek kopyası. Uzak uygulama, Supabase veya Storage erişimi yok.

## Uygulama sınırı

[İleri SQL](../database/reconcile/20261228223000_scoped_homework.sql) ve [ters SQL](../database/reconcile/rollback-20261228223000_scoped_homework.sql) elle seçilen alternatiftir. [Altı adımlı sırada](birlesik-gecis-146.md) yalnız beşinci dosya değişir. 20261228114602 ve test düzenine ait 20261228123845 ile birlikte çalıştırma. Otomatik geçiş dizinine eklenmedi.

- Önceki dosya dört yardımcı işlevin sahipliğini devretmeyi gerektiriyordu. Yeni sürüm mevcut dört portal işlevindeki tek sabit çağrıyı değiştirir. Asıl dağıtıcı, roller, üyelikler, tablo varsayılanları, politikalar ve mevcut erişim izinleri korunur. Yeni GRANT, sahip değişikliği veya rol geçişi yok.
- Mevcut portal işlevleri tablo sahibinin yetkileriyle çalıştığından eski çalışma rolünün satır politikalarına güvenilemez. Bu nedenle özel şemada 22 sınırlandırılmış görünüm, 10 ödev işlevinin kapsamlı kopyaları ve bir dağıtıcı oluşturulur. Yeni işlevler çağıran yetkisiyle çalışır. Yeni nesnelere uygulama rollerine doğrudan izin verilmez. Kurum ve kademe doğrulaması, yalnız kurum düzeyindeki kullanıcı tablosu, kapsamlı yazma varsayılanları ve görünüm denetimleri korunur. Ön katılım görünümü mevcut kurum ve görev anahtarlarıyla kullanılır.
- Bu kopyalar bakım gerektirir. Eski yordamlar veya veri modeli değişirse kapsam yeniden incelenmelidir. Kaynak gövde özetleri ve yeni nesne çakışmaları denetlenir. Ters geçiş, yeni nesne tanımlarında sapma görürse P7146 ile durur. Dört çağrıyı geri getirir, ek nesneleri bağımlılıklar varsa silmez.

## Yalıtılmış doğrulama

[Bellek testi](../database/release/check-146-combined.mjs) için checkCombined146(db, eff, cols, {scoped:true}) kullanıldı. Kopyanın ilk kuruluşu ve [izin eşleştirmesi](izin-provasi-146.md) ayrıcalıklı yerel kurulumla yapıldı. İleri ve ters geçişlerin tümü kısıtlı postgres rolüyle çalıştı.

- ZIP, şifreli veri, envanter ve izin dosyalarının dört özeti eşleşti. 51 tablo ve 5.677 satır başlangıçla aynı kaldı. 111 yabancı anahtar kontrol edildi. İşlev sayısı 202 → 206 → 217 → 206 → 202. İki kesinti ve ikinci atomik tur geçti.
- postgres süper kullanıcı değil, çalışma rolüne geçemiyor. Çalışma rolünde özel şema CREATE yok. 2.780 etkin izin, 11 sütun izni, 48 politika ve üyelikler korundu. Yerel kurulumun açık izin gösteriminde önceden bilinen 80 eksik ve 20 ek kayıt var. Bu fark geçişten önce de vardı.
- Her iki kademede seçim, yönetim, kısmi silme ve kaynak senaryoları 8/8 geçti. Oluşturma, düzenleme, teslim, doğrudan ve teslim sonrası onay, geri alma ve ilerleme koruması sınandı. Haftalık plan, sınav analizi ve katalog kontrolleri de geçti.
- Yanlış kurum ve kademede okuma ile yazma engellendi. Üç uygulama rolünün yeni dağıtıcıya doğrudan çağrısı ve geçersiz aktör reddedildi. Tekrar uygulama ve değiştirilmiş görünümle geri dönüş durdu. Sentetik yazmalar geri alındı.
- [115](sinirli-kurtarma-115.md) uyarınca LIMITED ve çıkış 2 beklenen sonuçtur. Kaynak tamlığı iddiası yok.

**146 açık.** [Önceki hedef incelemesinde](hedef-kontrol-146.md) saptanan oturum ve bildirim farkları nedeniyle bu prova kesim anı için yeterli değildir. Ters SQL eski 42501 davranışını da geri getirir. Önceki uygulamanın geçiş sonrası ve geri dönüş sonrası uyumunu yalıtılmış ortamda doğrula. Kesim anı yedeği, gerçek yürütücü kontrolü ve açık yayın onayı bekliyor. 147 başlamadı.
