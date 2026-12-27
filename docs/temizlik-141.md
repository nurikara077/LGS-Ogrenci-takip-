# 141 · Kullanılmayan kod, dosya ve bağımlılık taraması

27 Aralık 2026 · [staging e950a70](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/e950a70f770aa0e9d112e3cfb9a9a3785cd8bb60) · [085 sonrası durum](temizlik-085.md)

**Karar** — İlk temizlik adayı öğretmen kaynak ekranındaki yedi kullanılmayan simge içe aktarımı. Güvenle kaldırılabileceği doğrulanmış bir paket bulunmadı. İki sunucu dosyasının harici kullanım durumu belirsiz. Bu görevde yalnızca belgeler değişti.

## Kapsam ve yöntem

Git'in izlediği 791 dosyadan 482 JS/TS dosyası (JSX, TSX, MJS ve CJS dahil) TypeScript sözdizimi ağacıyla tarandı. Sabit import, yeniden dışa aktarım, metin sabitli import() ve require çağrıları yerel yollar ve @/ kısayoluyla çözüldü. src/main.tsx, server.ts ve dokuz API girişinden 237 dosyaya ulaşıldı. Çözülemeyen sabit yerel başvuru bulunmadı. Ardından test, araç, HTML, önizleme ve Vite başvuruları karşılaştırıldı. Dış araçlar, değişkenle oluşturulan yollar ve saklanmış dosya adresleri bu yöntemle dışlanamaz.

## 085 sonrası dosyalar

QuickSwitchModal, StudentOverdueTasksView ve ClassAnalytics dosyaları geri gelmemiş. Uygulama girişlerinden erişilmeyen 11 src ve api modülü şu şekilde ayrılıyor.

| Grup | Kanıt ve karar |
| --- | --- |
| 2 sunucu dosyası · yüksek risk | [educationDatabaseClient](../api/_lib/educationDatabaseClient.ts) kademe erişim belirteci ve istemci oluşturuyor. [supabaseUsersRepository](../api/_lib/supabaseUsersRepository.ts) kullanıcı özetlerini okuyor. Dışa açılan işlevlerin kendi dosyaları dışında depo içinde çağrısı yok. Harici tanılama ve kurtarma betikleri doğrulanmadan silinmemeli. |
| 7 test bağımlılığı · orta veya yüksek risk | supabaseTeacherPasswordReset, mockData, import-fen-8-resources, bookProgress, cryptoUtils, quickMenu ve studentHomeworkPageSummary testlerde kullanılıyor. Silme derlemeyi veya testleri bozabilir. Önce ilgili testlerin güncel uygulamayı kapsadığını doğrula. [preAuthQuickMenu](../src/utils/preAuthQuickMenu.ts) ayrıca ana girişte kullanılıyor. |
| 2 önizleme modülü · orta risk | studentDashboardPreview ve studentDashboardPreviewContext, [HTML girişi](../student-dashboard-preview.html) ve [Vite yönlendirmesi](../vite.student-preview.config.ts) ile bağlı. Silme öğrenci önizlemesini bozabilir. |

Ek dosyalar arasında metadata.json için çalıştırılabilir bir tüketici bulunmadı. Harici proje araçları doğrulanana kadar koru. Arayüz WebP kullanıyor ancak [sentetik test](../e2e/t08-synthetic-ui.pw.ts) hâlâ tarhan-logo.png dosyasını avatar olarak kullanıyor. 1.272.709 baytlık PNG'yi kaldırmak ilk açılışta aynı miktarda kazanç sağlamaz. Eski avatar adresleri de etkilenebilir.

## Kod öncelikleri

Standart `npm run lint` (tsc --noEmit) geçti. Ek `tsc --noEmit --noUnusedLocals --noUnusedParameters` denetimi geçmedi. [058](kod-taramasi-058.md) ölçümündeki 94 tanıya karşı 36 dosyada 90 tanı var. TS6133 sayısı 88, TS6196 ve TS6198 birer adet. Test yollarında 20, diğerlerinde 70 tanı bulundu. Bir tanı birden fazla sembolü kapsayabilir.

1. Düşük risk · [ResourcesView](../src/components/teacher/ResourcesView.tsx) içinde Sparkles, Clock, CheckCircle2, FileText, UserCheck, Info ve GraduationCap kullanılmıyor. Ayrı bir değişiklikte yalnız bu adları kaldırıp TypeScript ve kaynak ekranını doğrula. Paket kazancı ölçülmedi.
2. Orta risk · Test verileri ve kullanılmayan parametrelerde önce eksik beklenti veya geri çağırım sözleşmesi olup olmadığını kontrol et.
3. Yüksek risk · [Sınav içe aktarımında](../api/_lib/examResultsRepository.ts) verifyExcelPreviewToken ve ensureQuestionCountsResolvable, [çalışma kayıtlarında](../api/_lib/supabaseStudyRecordsRepository.ts) authorizedTask işaretlendi. Doğrulama akışlarını ve yan etkileri sınamadan kaldırma. Tanılar tek başına işlev hatası göstermez.

## Bağımlılıklar

[Manifest](../package.json) ve [kilit](../package-lock.json) içinde motion, @google/genai ve autoprefixer yok. Vite yalnız dependencies içinde ve sunucuda kullanılıyor. npm ls --depth=0 geçti.

17 uygulama ve 8 geliştirme bağımlılığından 17'si doğrudan modül başvurularında görüldü. Kalan sekizinin kullanım kanıtı var.

- npm ls react-is çıktısında Recharts aynı react-is kurulumunu kullanıyor.
- [Vite](../vite.config.ts) tesseract.js-core ve @tesseract.js-data/tur dosyalarını OCR için kopyalıyor. tailwindcss CSS üzerinden yükleniyor.
- @types/express ve @types/node tür desteği veriyor. tsx ve typescript komut dosyalarında kullanılıyor.

Yeni kurulum, derleme ve panel testi tekrarlanmadı. Kod, bağımlılık, kullanıcı verisi veya ortam ayarı değişmedi. Canlıya ve veritabanlarına erişilmedi. Sonraki görev 142.
