# 125 · LGS soru sınırları, netler ve belge puanı

27 Aralık 2026 · [Staging d56bc01](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/d56bc01) · İlk inceleme

## Son kabul · Tamamlandı

[Sabit test adresi](https://lgs-ogrenci-takip-staging.vercel.app) üzerinde Vercel staging dalındaki [d47a377](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/d47a377ad0f0db39cd07bf4f84186f707474c638) sürümünü READY gösterdi. Canlı ve main kullanılmadı.

- [Test geçişi](../supabase/migrations/20261227094000_lgs_individual_points.sql) öğretmen ve öğrenci için mevcut yetkili sonuçlara lgsPoint ekler. Eşleşme kurum, kademe, öğrenci, sonuç kimliği ve mevcut ders sonuçlarının özeti üzerinden yapılır. Soru verisi değişmişse eski puan gösterilmez. Netlerden puan türetilmez.
- [Ortak sonuç tablosu](../src/components/common/ExamScoreTable.tsx) puanı Türkçe biçimde en fazla beş ondalık basamakla gösterir. [Geçerlilik kontrolü](../src/utils/teacherSchoolExams.ts) analizle ortaktır. Geçerli LGS sonucunda puan yoksa bireysel alan boştur. Analiz tablosundaki mevcut çizgi korunur. YKS görünümü değişmedi.
- 14 dosyada 87 test geçti. [Yeni testler](../src/tests/lgs-individual-points.test.tsx) eksik, geçersiz ve sıfır puanı ayırıyor. TypeScript, Vite ve sunucu derlemeleri geçti. [SQL denemesi](../tests/sql/teacher-school-access/exam-analytics.sql) geçiş öncesinde yalıtılmış provada ve sonrasında test şemasının boş kopyasında çalıştı. Sentetik işlemler geri alındı.
- Yerel Chrome’da üç rol ve dört durum sınandı. Yönetici analizinde, öğretmen analizi ile bireysel sonucunda ve öğrenci sonucunda 412,34567 ve 0 değerleri eşleşti. Puan eksikse iki bireysel alan boş kaldı. Geçersiz LGS sonucunda puan ve net gösterilmedi. Geçerli örnekte sözel 35,33, sayısal 23, toplam 58,33 korundu.
- Geçiş öncesi ve sonrası sınav aktarımları, aktarım satırları, öğrenci sınav sonuçları, belge puanları, YKS sonuçları, öğrenciler ve öğretmenler için satır sayıları ve içerik özetleri aynı. Tarayıcı kontrollerinde yalıtılmış SQL çıktıları kullanıldı. Uzak gerçek hesapla giriş ve tam test paketi kapsam dışı kaldı.

## Aynı sınavın üç panelde karşılaştırması

Tek öğrencili ve tek sınavlı grupta yönetici ders ortalamaları, öğretmen ve öğrenci ayrıntısıyla eşleşti. Puan ayrı bir belge değeridir. Netlerden resmî puan hesaplanmadı.

| Ders | Soru | Doğru | Yanlış | Boş | Net |
| --- | ---: | ---: | ---: | ---: | ---: |
| Türkçe | 20 | 15 | 4 | 1 | 13,67 |
| İnkılap Tarihi | 10 | 8 | 1 | 1 | 7,67 |
| Din Kültürü | 10 | 9 | 0 | 1 | 9 |
| İngilizce | 10 | 6 | 3 | 1 | 5 |
| Matematik | 20 | 14 | 5 | 1 | 12,33 |
| Fen Bilimleri | 20 | 12 | 4 | 4 | 10,67 |
| Sözel | 50 | 38 | 8 | 4 | 35,33 |
| Sayısal | 40 | 26 | 9 | 5 | 23 |
| Toplam | 90 | 64 | 17 | 9 | 58,33 |

Oturumların doğru, yanlış ve boş toplamları kontrol hesabıdır. Üç panelde gösterilen sözel, sayısal ve toplam netler aynı. [Ortak hesap](../src/utils/teacherSchoolExams.ts) ham doğru sayısından yanlış sayısının üçte birini çıkarıyor. Yuvarlanmış ders netleri toplanırsa 58,34 çıkar. Doğru toplam 58,33.

## Düzeltme öncesi puan görünürlüğü

Yalıtılmış veritabanında 501 reddedildi. Kaydedilen 412,34567 değeri [yönetici ve öğretmen analizinde](../src/components/common/SchoolExamReport.tsx) hem SQL yanıtında hem Chrome’da görüldü. Toplam net oranı %64,81 ayrı gösterildi.

[Öğretmen bireysel sonucunda](../src/components/teacher/TeacherSchoolExamResults.tsx) ve [öğrenci sınavlarında](../src/components/student/StudentSchoolPortal.tsx) aynı sınavın belge puanı bulunmuyor. education_teacher_exam_preview ve education_student_progress_snapshot çıktılarındaki sınav nesneleri puan taşımıyor. parseExamSnapshot dönüşünde ve [ayrıntı tablosunda](../src/components/common/ExamScoreTable.tsx) da bu alan yok.

Aşağıdaki son kabulde bu eksik giderildi.

## İlk incelemenin kapsamı

- 12 dosyada 74 Vitest testi geçti. [Soru sınırları](../src/tests/lgs-question-limits.test.ts), [oturumlar](../src/tests/lgs-sessions.test.ts), eksik oturum, sıfır, negatif net ve yuvarlama kontrol edildi.
- Ek hesap testlerinde altı ders için toplam 24 geçersiz durum reddedildi. Tam doğru, tümü boş ve tam yanlış sınavlar sırasıyla 90, 0 ve −30 net verdi. Yedi puan örneğinde 0, 412,34567 ve 500 kabul edildi. Negatif, 501, fazla hassasiyet ve boş değer puan sıralamasına girmedi. Geçerli net korundu.
- Test şeması salt okunur alındı. 50 tabloluk boş PGlite kopyasında [kapsam](../tests/sql/teacher-school-access/exam-scope.sql), [analiz](../tests/sql/teacher-school-access/exam-analytics.sql) ve ek LGS senaryosu geçti. Geri alma sonrasında kurum, aktarım, öğrenci sonucu ve belge puanı tabloları boştu.
- Yerel Chrome’da üç rol için geçerli ve geçersiz olmak üzere altı deneme yapıldı. Sentetik SQL çıktıları uygulama ayrıştırıcılarından geçirilerek ağ yanıtı yerine kullanıldı. Türkçede 21 doğru içeren örnek üç panelde uyarı verdi ve net göstermedi. İlk denemelerde filtre sırası ve öğrenci yanıtının eksik aktarımı test düzeneğinde düzeltildi.
- Gerçek oturum, tam test paketi ve canlı kontrolü yapılmadı. Kod ve veritabanı değişmedi. 126 sonraki plan maddesidir.
