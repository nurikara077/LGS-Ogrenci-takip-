# 107 · Yeni sınav aktarımlarında kaynak türü ve ham PDF özeti

24 Aralık 2026 · [Başlangıç sürümü](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/28a48a7432583cc65ffe650927f24dd2cb81a612) · [Staging geçişi 20261224193317](../supabase/migrations/20261224193317_record_exam_upload_source.sql) uygulandı.

## Kayıt kuralları

- [Ortak aktarım](../api/_lib/examResultsRepository.ts) türü sunucuda belirler. public.exam_result_imports.source_kind değeri EXCEL veya PDF olur. PDF için source_pdf_sha256 sunucunun Storage’dan okuduğu gerçek baytların SHA-256 değeridir. Excel için boştur. pdf_sha256 standartlaştırılmış sonuç özeti olarak kaldı. İstemcinin beyanı dosya özeti yerine kullanılmaz.
- Önizlemeli, doğrudan ve kademe kapsamlı yordamlar aynı p_rows dizisini iletir. Sunucunun ilk satıra eklediği import_source aktarım başlığına aynı INSERT ile yazılır. Öğrenci puanına veya düzeltme bilgisine eklenmez. İşlev imzaları değişmedi.
- [YKS dosya ekranında](../src/components/admin/YksFileImportPanel.tsx) ham PDF cihazda kalır. Tarayıcı dosyayı ayrıştırmadan önce özetini hesaplar. [YKS makbuzunda](../src/utils/teacherSchoolExams.ts) education_private.yks_import_receipts.client_source_kind ve client_pdf_sha256 tarayıcı bildirimi olarak saklanır. Bu özet sunucu doğrulaması veya Storage nesnesi kanıtı değildir. PDF ve EXCEL yanında [değiştirilmemiş CSV, TSV ve TXT](../src/components/admin/AdminYksResultsSection.tsx) dosya seçimleri de tanınır. Elle giriş, yapıştırma ve sonradan düzenlenen metinlere dosya türü atanmaz.
- Eski istemciler iki boş alanla çalışabilir. Boş türü Excel sayma. PDF için küçük harfli 64 haneli onaltılık özet zorunlu. Diğer türlerle PDF özeti reddedilir. Önceden açık ekranları yeni yükleme öncesinde yenile.

## Kontroller

- lgs-takip-staging hedefi doğrulandı. İki yazıcının beklenen gövdeleri kontrol edildi. Kilit alınamazsa işlem duracak şekilde iki tablo ve iki yazıcı tek işlemde güncellendi. İki kısıt etkin. Mevcut işlevlerin kimlikleri, yetkileri ve gövde dışındaki nitelikleri eşleşti.
- Öncesi ve sonrası yedi aktarımın eski alanları, aktarım satırları ve öğrenci sonuçlarının toplu içerik özetleri aynı. [106](aktarim-kaynagi-106.md) içindeki altı nesnesiz kayıt dahil yedi aktarımın yeni alanları boş. YKS makbuz sayısı sıfır kaldı. Staging’e deneme kaydı eklenmedi.
- İlgili dört dosyada 79 test geçti. İlk koşuda yeni YKS testinin HTTP durum beklentisi hatalıydı. Beklenti düzeltilip yalnız bu test tekrarlandı. TypeScript denetimi geçti. Bellek içi PostgreSQL provasında staging yazıcı tanımları ve sentetik bağımlılıklarla eski kayıt, önizlemeli PDF, Excel, hatalı tür ve özet reddi, YKS makbuzu ve tekrar denetimi doğrulandı. Gerçek hesapla dosya yüklenmedi.
- Canlıya erişilmedi. Yeni yedek alınmadı. [092](cevrimdisi-kontrol-092.md) ve [103](yayin-karari-103.md) koşulları değişmedi.

## Yayın ve geri dönüş

107’yi yayın adaylarına ekle. Ayrı yetkiyle hedefte iki yazıcının gövdelerini, sahiplerini, yetkilerini ve 063 mükerrer kayıt korumasını kontrol et. Güncel yalıtılmış kopyada prova et. Uyuşmazlık varsa dur. Şema ve yazıcıları uygulamadan önce kur. Aksi halde eski işlevler yeni alanları yok sayabilir.

Sorunda yeni aktarımları durdur. Önce uyumlu önceki uygulamaya dön. Ek sütunları ve kaydedilen özetleri koru. İşlevleri geri almak zorunluysa ayrı onayla önceki tanımları ve izinleri doğrula. Eski yazıcılar kaynak türü saklamaz. Sütun silme, geçmişi tahminle doldurma.

108 önerisi, [105 kurtarma denetiminde](kurtarma-dogrulama-105.md) yeni sunucu alanlarını bağımsız envanterle karşılaştırmak. Eski belirsiz kayıtları ve cihaz bildirimlerini ayrı değerlendir.
