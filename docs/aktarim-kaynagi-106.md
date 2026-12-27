# 106 · Geçmiş sınav aktarımlarının kaynağı

27 Aralık 2026 · [123 incelemesi](aktarim-kaniti-123.md) · 011 toplu dağılımı destekledi. Altı test aktarımının türü belirsiz.

24 Aralık 2026 · [Staging 8ae8811](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/8ae88116bba2dd1ef31bd210c63dfccb0060d4c7) · **Bir PDF bağlantısı güçlü biçimde destekleniyor. Altı aktarımın türü belirsiz.** Yedi aktarımın hiçbirinde açık kaynak etiketi bulunmadı. Geçmiş kayıtları otomatik sınıflandırma.

## Staging’deki kapsam

lgs-takip-staging kimliği doğrulandı. Yalnız READ ONLY işlemlerle şema ve toplu sayılar incelendi. Yedi aktarımın tamamı ortaokul kapsamında. Toplam 34 aktarım satırı ve 20 öğrenci sonucu var. Her aktarımın satırı var ve yedi yol da beklenen biçimde. Satır ve sonuç sayılarının farkı dosya kaybı ölçüsü değildir.

| Gözlem | Aktarım | Sonuç |
| --- | ---: | --- |
| Beklenen tam yolda exam-result-pdfs nesnesi, application/pdf ve pozitif boyut | 1 | PDF bağlantısı için güçlü kanıt. İçerik indirilmedi. Ham dosya özeti ve özgün yükleme türü bağımsız doğrulanmadı. |
| Nesne yok, önizleme kullanım kaydı var | 2 | İki akış da önizleme kullanır. Tür belirsiz. |
| Nesne yok, yalnız değişiklik günlüğü bağlantısı var | 2 | Üç güncelleme olayı kaynak türü içermiyor. Tür belirsiz. |
| Nesne, önizleme kullanımı ve doğrudan günlük bağlantısı yok | 2 | Tür belirsiz. |

Önizleme kaydı ve günlük bağlantısı bulunan kümeler kesişmiyor. İncelenen alanda bağlantısız Storage nesnesi yok. Dosyasız altı kaydın Excel olduğu veya altı PDF kaybedildiği sonucuna varılamaz. Güncel staging sayıları başka ortama veya tarihsel ZIP’e taşınamaz.

## Hangi kanıt kullanılabilir?

- [Sunucu kayıt akışında](../api/_lib/examResultsRepository.ts) düzeltilen veya hariç tutulan satırlarda manual_correction.source alanına EXCEL veya PDF yazılabilir. [Kayıt yordamı](../supabase/migrations/202611220001_exam_result_manual_corrections.sql) bu bilgiyi aktarım satırına ve ilgili sonuçlara taşıyabilir. Aynı aktarım kimliği, kurum ve kademede tüm mevcut etiketler tutarlı olmalı. Sonuç satırı aynı bilginin kopyası olabilir. Çelişki varsa incelemeye ayır. Staging’de her iki tabloda da bu etiketler sıfır. has_manual_corrections bayrağı tek başına tür belirtmez.
- İki akış da pdf_path üretir. pdf_sha256 alanı standartlaştırılmış sonuç verisinden hesaplanır. content_fingerprint, önizleme belirteci özeti ve ad/tarih değişikliği dosya türünü kanıtlamaz. Önizlemedeki ham PDF özeti kalıcı bir kaynak alanı değildir. Nesne varlığı bağlantı kanıtıdır. Yokluğu Excel kanıtı değildir.
- [Ayrı lise YKS akışı](school-level-rollout.md) tarayıcıda okunan dosyanın sonuçlarını kaydedebilir. [YKS makbuzu](staging-migrations/teacher_portal_exam_results.sql) tek başına dosya türü belirtmez. Staging’de bu makbuz tablosu boştu. Yedi ortaokul aktarımı üzerinden lise doğrulaması yapılmadı.

## Karar

[105](kurtarma-dogrulama-105.md) için bağımsız ve güvenilir bir kaynak listesi bu gözlemlerden üretilemez. Kaynağı bilinmeyen kaydı EXCEL olarak işaretleyerek eksik PDF denetimini geçersiz kılma. PDF olduğu ayrıca doğrulanan dosyasız kaydı eksik olarak değerlendir. Belirsiz geçmiş kayıtlar için aktarım kimliğine bağlı güvenilir özgün işlem kanıtı gerekir.

**107 önerisi** · Yeni aktarımlarda kaynak türünü sunucunun işlediği akıştan belirleyip aynı veritabanı işleminde sakla. PDF akışında doğrulanmış ham dosya özetini sonuç özetinden ayrı tut. Eski çağrıların uyumluluğunu ve belirsiz geçmiş kayıtları koru. Bu değişiklik geçmiş altı kaydı kendiliğinden çözmez.

Yedek alınmadı. Dosya, anahtar, kişi bilgisi ve satır içeriği dışarı çıkarılmadı. Uygulama, veritabanı ve sınıflandırmalar değiştirilmedi. Canlıya erişilmedi. 105 testleri tekrarlanmadı. [092](cevrimdisi-kontrol-092.md) ertelendi, [103](yayin-karari-103.md) kararı sürüyor.
