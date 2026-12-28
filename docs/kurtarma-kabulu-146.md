# 146 · On belirsiz sınav aktarımını koruma ve tam kabul

28 Aralık 2026 · Staging tabanı [532da32](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/532da32f7fd8cfbbfc0aae3d09e6971cd8b0bc85)

**Karar — Kayıtları korumak için yalıtılmış kurtarma kullanılabilir. Tam kabul için yetersiz.** Kaynağı bilinmeyen aktarımda beklenen dosyayı mevcut arşivden çıkarmak mümkün değil. Türler boş kalmalı. [115](yedek-115.md) ve [146](yayin-hazirligi-146.md) açık, 147 bekliyor.

## Deney

[28 Aralık raporunda](yedek-146.md) gerçek kopyanın 51 tablosu ve 5.677 satırı için sınırlı doğrulama var. Bu turda gerçek paket açılmadı. Canlıya, uzak veritabanına ve nesne deposuna erişilmedi. [Kurtarma aracı](../database/recovery/restore.cjs) değiştirilmedi.

[Yeni test](../database/recovery/check-146.cjs) bir PDF bağlantısı, üç Excel düzeltme işareti ve aynı anda on belirsiz kaynak içeriyor. 14 başlığın kaynak türü ve ham dosya özeti boş. Altı sentetik tabloda 14 başlık, 230 aktarım satırı, 230 sonuç, 230 öğrenci, bir kullanıcı ve bir nesne kaydı var. PDF işaretli deneme baytları kullanıldı. Öğrenci sayısı ve puanlar yapaydır.

Node 24.24.0 ve PGlite 0.6.4 ile kurtarma dizininin geçici kopyasında `node --test check-format.cjs check-146.cjs` çalıştırıldı. **45 geçti, 0 başarısız, 0 atlandı.** Beklenen retler başarılı güvenlik kontrolleridir.

| Sınama | Gözlenen sonuç |
| --- | --- |
| Şifreli paket ve eşleşen envanter ile yalıtılmış kurtarma | 706 satırın tamamı içerik ve özet karşılaştırmasını geçti. 14 boş tür, 1 bağlantı, 3 işaret ve 10 belirsiz kaynak korundu. LIMITED, çıkış 2. |
| Dört başlığın türü sağlandı, on tür boş | Standart yol UNKNOWN_KIND ile tablo yüklemeden durdu. |
| Aynı pakette sırayla her belirsiz aktarım için PDF beklendi | 10/10 denemede MISSING_PDF. Gerçek dosya kaybı saptanmış sayılmaz. |
| Üreticinin önceden bildiği 1 PDF ve 13 Excel türü ayrı listede verildi | Standart yol aynı 706 satırla geçti. Bu dağılım gerçek aktarımlara uygulanamaz. |
| Satır sayısı korunarak bir puan değiştirildi, başlangıç özeti korundu | Değiştirilmiş deneme kopyası reddedildi. |

İlk dört sınamadan sonra şifreli arşiv ve envanter baytları başlangıçla aynıydı. Değişiklik deneyi geçici kopyada yapıldı. Test klasörleri temizlendi.

## Kabul sınırı

Aynı kayıtlar, gerçek türler bilinmeden hem Excel aktarımıyla hem eksik bir PDF ile uyumlu olabilir. Araç verilen listeyi sınar, listenin güvenilirliğini kanıtlamaz. Dosya yokluğundan Excel türü türetmek yanlış kabul üretebilir.

[123 incelemesi](aktarim-kaniti-123.md) doğrultusunda aynı veri anının 14 aktarım kimliği bağımsız yükleme kanıtlarıyla eşleştirilmeli. PDF bekleniyorsa özgün dosya, tam yol, boyut ve ham dosya özeti doğrulanmalı. Gerçek satırlara dokunmadan ayrı listeyle [105 denetimi](kurtarma-dogrulama-105.md) ve standart geri yükleme yalıtılmış ortamda geçmeli. Kaynak kanıtı bulunamazsa LIMITED sonucu korunmalı. Diğer yayın koşulları ayrıca geçerlidir.
