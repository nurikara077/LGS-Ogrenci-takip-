# 117 · Ödev silme ve yeniden atama

26 Aralık 2026 · [Staging 02e7772](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/02e7772f1c32a603aaa7a53fa12edbb0939f940c) · **Güncel portal için kabul tamamlandı.** İki kademe arasında tek fark, incelenen eski konu grubunda üyelik değiştiğinde görüldü. Kurallar değiştirilmedi.

## Güncel test ödevleri

[111 senaryosunda](../tests/sql/teacher-school-access/partial-class-homework-delete.sql) dört öğrenciye aynı iki test atandı. Ortaokulda 8, lisede 10. sınıf kullanıldı. İlk öğrenci iki testi, ikinci öğrenci bir testi çözecek şekilde ayrı denemeler yapıldı.

| Durum | Ortaokulda silinen ve yeniden alan | Lisede silinen ve yeniden alan |
| --- | --- | --- |
| Yalnız ilk öğrenci bitirdi | 2, 3, 4 | 2, 3, 4 |
| İlk öğrenci bitirdi, ikinci başladı | 3, 4 | 3, 4 |
| Yalnız ikinci öğrenci başladı | 1, 3, 4 | 1, 3, 4 |

Altı denemede de çalışmadan önceki silme onayı PT409 ile reddedildi. Yeni önizlemede toplu düzenleme kapalıydı. Silinen öğrenci kümesi, iki testin eksik alıcıları ve yeniden atama yanıtı birebir eşleşti. Başlanan ve biten ödevler, çalışma ve test ilerleme satırları silme ve yeniden atama sonrasında aynı kaldı. Dört etkin ödev kaldı. Konu tekrar kapandı ve ikinci atama reddedildi.

Ayrı kontrolde silme onayı alındıktan sonra dördüncü öğrenci sınıftan çıkarıldı. Her iki kademede yeni TEST_TARGET grubunda silme kapandı. Önceki onay PT409 döndürdü. Tüm ödev satırları aynı kaldı.

## Eski konu grupları

[110 senaryosu](../tests/sql/teacher-school-access/legacy-group-removal.sql) iki yayımlanmış test ve tam sınıfa yeniden atama ile genişletildi. Üçüncü öğrenci tamamlamıştı. Dördüncü öğrenci yalnız üyelik değişimi örneğinde sınıf dışındaydı.

| TOPIC_TARGET | Ortaokul | Lise |
| --- | --- | --- |
| Üyelik aynı | 1, 2, 4 silindi ve yeniden aldı | 1, 2, 4 silindi ve yeniden aldı |
| Üyelik değişmiş | 1 ve 2 silindi ve yeniden aldı. 3 ve 4 korundu. | Silme kilitli, uygun kayıt sıfır. Kayıtlar korundu ve tekrar atama reddedildi. |

[Grup işlevi](../supabase/migrations/20261225160000_partial_class_homework_delete.sql) eski konu ödevinde sınıfı değişmiş öğrenci varsa yalnız ortaokul için dar bir istisna tanıyor. Sınıfta kalan, öğretmenin görebildiği ve başlamamış uygun ödevler seçiliyor. Lisede grubun tamamı kilitli kalıyor. Bu gözlem lise yetkisini genişletme kararı oluşturmaz.

## Yöntem ve sınırlar

- Test Supabase projesinden yalnız katalog tanımları okundu. 50 boş tablo, 212 işlev ve 73 politikayla kurulan yerel PGlite üzerinde sentetik işlemler geri alındı. Her denemeden sonra kurum, ödev, görev testi, çalışma ve test ilerleme tablolarının boşluğu doğrulandı. Canlı ve mevcut kayıtlar kullanılmadı.
- 111 dosyası özgün ortaokul örneğinde geçti. Yalnız sınıf ve kademe değiştirilince eski test_homework_submit lise çalışma kaydında study_records_level_resource_id_fk hatası verdi (23503). Bu yol silmeye ulaşmadı. İlk portal denemesinde boş soru değeri 22023 ile reddedildi.
- Son ölçüm [öğrenci bileşeni](../src/components/student/StudentSchoolPortal.tsx) ve [API](../api/_lib/studentSchoolPreview.ts) ile aynı giriş biçimini kullandı. Her test için education_student_portal_write çağrısında operation TEST, questions 0 ve test yanıtları entry içinde gönderildi. Silmeden önce COMPLETED ve IN_PROGRESS durumları doğrulandı. Denemeler yalnız bellekte uyarlandı. Depodaki eski test yordamı düzeltilmedi. [121 incelemesinde](odev-yonetimi-121.md) kademe kapsamlı iki yol geçti. Kapsamsız lise çağrısı 23503 verdi.
- Bu çalışma SQL iş kurallarını sınadı. Uzak tarayıcı kabulü ve yayın yapılmadı. [109](odev-kapsami-109.md) form kontrolü ve [118](../TASKS.md#plan-112) geçmiş karşılaştırması ayrı izlenir.
