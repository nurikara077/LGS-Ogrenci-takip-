# 120 · Ödev sayıları, tekrar engeli ve konu kilidi

26 Aralık 2026 · [Staging 1a78625](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/1a786257c3691057c7e158fb8bf5f79b72af7eee) · **Kontrol tamamlandı.** İki kademede de test seçimleri ve kayıtlar eşleşti. [118](odev-kapsam-118.md) kapsamında bağımsız sayfa ve test ödevlerinin çakışması sürüyor.

## Test kataloğu

| Kademe | Kitap | Konu | Yayımlanmış test | Soru |
| --- | ---: | ---: | ---: | ---: |
| Ortaokul | 14 | 104 | 826 | 5.909 |
| Lise | 8 | 74 | 431 | 4.795 |
| Toplam | 22 | 178 | 1.257 | 10.704 |

Salt okunur sorgu arşivlenmemiş ve silinmemiş kitaplara aynı kurum, kademe ve kitap üzerinden bağlanan konuları ve bunların yayımlanmış testlerini saydı. Bu katalog toplamları tek bir öğretmenin yetkili listesini göstermez.

## Chrome ve SQL birlikte

[Öğretmen formu](../src/components/teacher/TeacherSchoolAssignmentForm.tsx) yerel Chrome’da 390 × 844 görünümde çalıştırıldı. Seçenek ve oluşturma istekleri yerel bağlantı üzerinden doğrudan test şemasının boş PGlite kopyasındaki işlevlere iletildi. Geçmiş liste yanıtı sentetikti. Oturum ve uzak API katmanı sınanmadı. [Dört öğrencili örnek](../tests/sql/teacher-school-access/partial-class-homework-delete.sql) ikinci kitapla genişletildi. Her akış 8. ve 10. sınıfta ayrı denendi.

- İlk kitapta iki konu vardı. Testi olmayan konu kapalıydı. Diğerinde yayımlanmış iki test seçilebildi, taslak gösterilmedi. İkinci kitapta aynı adlı tek konuda yalnız 7 soruluk test göründü. İlk kitap kilitlenince ikinci kitap açık kaldı.
- İlk kitapta 12 ve 10 soruluk iki test 22 soru gösterdi. Önce 12 soruluk test dört öğrenciye verildi. Yeniden açılınca ilk test kapalı, yalnız 10 soruluk test seçiliydi. İkinci kayıtla öğrenci başına iki test ve 22 soru doğrulandı. Konu seçeneği ve gönderim kapandı. Yeni istekle aynı test PT409 aldı.
- Ayrı denemede bir öğrenci 12 soruluk testi önceden aldı. Tüm sınıf seçilince form iki test ve 22 soru gösterdi. İlk test için üç, ikinci test için dört alıcı gösterildi. Bu işlemde 76 soru dağıtıldı. İlk öğrencinin yeni yükü 10, diğer üçünün 22 soruydu. Her öğrencinin birikimli kaydı iki test ve 22 soru oldu. Konu kapandı.
- İlk tarayıcı denemesinde seçenek kilidi genel durum kontrolüyle okunamadı. Tekrarda doğrudan option.disabled alanı ve SQL yanıtı doğrulandı. Uygulama değiştirilmedi.

## Aynı öğrenci, kitap ve 1–4. sayfalar

| Yeni istek sırası | Ortaokul | Lise |
| --- | --- | --- |
| Sayfa ardından aynı sayfa | PT409, tek kayıt | PT409, tek kayıt |
| Test ardından aynı test | PT409, tek kayıt | PT409, tek kayıt |
| Sayfa ardından test | İki kayıt | İki kayıt |
| Test ardından sayfa | İki kayıt | İki kayıt |

Sekiz SQL denemesi [kapsam işlevinin](../supabase/migrations/20261225110000_legacy_topic_exact_pages.sql) bağımsız PAGE_TARGET kaydını test bağlantısı olarak saymadığını doğruladı. Aynı içeriğin iki kez verilmesi mümkün. Öneri, tek yayımlanmış testle kesin eşleşmede öğretmeni uyarmak ve engelleme kararını 134 kapsamında ayrıca değerlendirmek. Belirsiz eşleşmeleri dönüştürme. Kalıcı kural değişikliği yapılmadı.

Tüm denemeler geri alındı. Yerel ödev tablosunun boşluğu doğrulandı. Uzak test kayıtları değişmedi. Canlıya erişilmedi.
