# 196 · Eski LGS ve Tarhan360 sınav eşleştirmesi

31 Aralık 2026 · 30 Kasım sürümü d69f0cf ile yerel Tarhan360 çalışma ağacı

## Sonuç

Sentetik öğrenci s1 için 30 Kasım tarihli A sınavı, aynı kurum ve sonuç kimliğiyle altı derste eşleşti. TYT, AYT ve YDT eski LGS kapsamında bulunmadığından yalnızca yeni sistemde gösterildi. Gerçek öğrenci verileri karşılaştırılmadı. Bu çalışma, veri kaybı olup olmadığına dair canlı sistem tespiti değildir.

## Alanlar

| Eski kaynak | Tarhan360 | Karşılaştırma |
|---|---|---|
| Yetkili öğrenci ve kurum kapsamı | organizationId ve studentId | İkisi de zorunlu. Ad, sınıf veya numaradan kimlik türetilmez. |
| StudentExamResult.id | results[].id | Yalnızca LGS içinde birebir. Aynı gün ve başlık yeterli değildir. |
| importId, createdAt | Önizlemede ayrı alan yok | Aktarım kimliği eski kaynaktan rapora taşınır. Kayıt zamanı sınav tarihi yerine kullanılmaz. |
| title, examDate | title, examDate | Aynı kimlikteki tarih veya ad farkı ayrıca işaretlenir. |
| subjects[].subjectId ve subjectName | scores[].section | Eski kimlik korunur. Mevcut ders adı sözlüğü ortak anahtarı belirler. |
| correct, incorrect, questionCount | Aynı üç ölçü | Doğru ve yanlış ayrı karşılaştırılır. Eksik soru sayısında mevcut LGS ders sınırı kullanılır. |
| Eski modelde tür alanı yok | examType | Eski kayıt LGS olarak ele alınır. Belge puanı kimlik anahtarı değildir. |

## Sentetik LGS kaydı

| Ders | Anahtar | Oturum | Eski doğru / yanlış | Yeni doğru / yanlış |
|---|---|---|---|---|
| Türkçe | turkish | Sözel | 2 / 1 | 2 / 1 |
| İnkılap Tarihi | social | Sözel | 3 / 1 | 3 / 1 |
| Din Kültürü | religion | Sözel | 4 / 1 | 4 / 1 |
| İngilizce | english | Sözel | 5 / 1 | 5 / 1 |
| Matematik | math | Sayısal | 6 / 1 | 6 / 1 |
| Fen Bilimleri | science | Sayısal | 7 / 1 | 7 / 1 |

| Yeni sınav / oturum | Bölümler |
|---|---|
| TYT | Türkçe, Sosyal Bilimler, Temel Matematik, Fen Bilimleri |
| AYT | Edebiyat–Sosyal 1, Sosyal Bilimler 2, Matematik, Fen Bilimleri |
| YDT | Yabancı Dil |

TYT ve AYT içindeki MATH ve SCIENCE kendi sınavlarında tutulur. YDT yabancı dil sonucu LGS İngilizceye bağlanmaz.

## İnceleme gerektiren durumlar

- match tam eşleşme, partial iki tarafta da aynı derslerin eksik olması, changed ders veya sayı farklılığı, metadata-changed başlık veya tarih farkıdır.
- legacy-only ve current-only tek taraflı kayıtlardır. unconfirmed, 200 kayıt sınırından veya farklı kademeden dolayı doğrulanamayan kayıttır. Ders satırları yalnızca dönen sonuçları yansıtır.
- duplicate aynı sonuç kimliğinin tekrarını, invalid tanımsız veya tekrarlı dersi, boş sonucu ya da geçersiz sayıları bildirir. absent iki tarafta da bulunmayan derstir. Eksik derslere sıfır yazılmaz.

## Yerel doğrulama

- src/utils/examReconciliation.ts içindeki reconcileExamResults yetkili eski kayıtları ve parseExamSnapshot ile doğrulanmış güncel öğrenci listesini salt okunur karşılaştırır. Kullanıcı ekranına, veri yazma akışına veya şemaya müdahale edilmedi.
- src/tests/exam-reconciliation-196.test.ts dahil 12 dosyada 79 test geçti. TypeScript ve Vite üretim derlemesi başarılı.
- tests/sql/exam-reconciliation-196.cjs, tsx ve @electric-sql/pglite ile bellekte çalışır. Öğretmen önizleme fonksiyonunu ve iki belge puanı alanını kullanır. Yetki sağlayıcıları sentetiktir. Farklı öğrenci, kurum ve geçersiz aktarım dışlandı. Yetki kapsamı dışındaki sorgu 42501 döndürdü.
- Net gelişimi ve önceki geçerli sınav karşılaştırması 197. görevdedir.
