# 192 · Ödev seçenekleri ve karma paket

30 Aralık 2026 · Yerel geliştirme

**Ödev Ver → Diğer ödev seçenekleri → Ödev paketi** ekranında katalog testlerinin kaç alıcıya uygun olduğu gösterilir. Her paket parçası aynı gruba gittiğinden test ancak tüm alıcılara uygunsa seçilebilir. Alıcı değişiminde düzenlenmekte olan test seçimi temizlenir. Eklenmiş test parçaları korunur. Kapsam değişirse uyarı çıkar ve uygun alıcılar seçilene veya sorunlu parça kaldırılana kadar kayıt kapalı kalır.

Tekil **Konu ve test** akışı her öğrenciye kalan testleri ayrı dağıtabilir. Paket içindeki **Konu** seçeneği ise konunun sayfa aralığını kullanır. Test branşı kontrolü sayfa, soru ve süre hedeflerini engellemez.

| Deneme | Yerel sonuç |
| --- | --- |
| 3 test, kalan öğrenci sayıları 0, 1 ve 2 | Tekil konuda 2 test ve 20 soru seçildi. İki kişilik pakette yalnızca üçüncü test herkese uygundu. |
| Yalnız ikinci öğrenci seçili | İkinci test eklenebildi. Diğer öğrenci eklenince kayıt engellendi. Yeniden tek alıcıya dönüldüğünde taslak korundu. |
| Aynı kitapta 5–10 ve 10–15 | Ortak 10. sayfa nedeniyle paket parçası reddedildi. |
| 5–9 ve 10–15 | Bitişik aralıklar kabul edildi. |
| Karma paket | Konu, sayfa, 35 soru, 20 dakika ve bir test tek seçili öğrenci için tek sentetik kayıt isteğinde doğrulandı. |
| Branş | Uyuşmayan derste paket test seçeneği kapalıydı. Yerel SQL denetimi 42501 döndürdü. |

## Kapsam ve geri dönüş

- Bellek içi PGlite ile mevcut portal_target_missing_tests işlevi ve mevcut atama SQL dosyasından ayrılan branş ve çakışma koşulları çalıştırıldı. Eski konu, pasif test ataması, silinmiş görev ve taslak test kontrol edildi. Mevcut 10–15 aralığı için 5–10 ve 15–17 reddedildi. 5–9, 16–17 ve diğer kitaptaki 10–15 kabul edildi.
- Öğrenci kapsamı eksik eski yanıtlarda kime ait olduğu bilinmeyen kısmi sayıdan öğrenci kimliği çıkarılmaz. Kapsamı hiç bildirilmeyen testler mevcut sunucu denetimine tabidir.
- Tam paket kaydı tarayıcıda sentetik yanıtla sınandı. Gerçek veritabanına bağlanılmadı. Yeni SQL veya yayın yok. Geri dönüş için TeacherHomeworkPackageForm ve teacherSchoolAssignment birlikte önceki sürüme döndürülebilir.
- 27 dosyada seçili 232 test, Vite derlemesi ve TypeScript kontrolü geçti. Derlenen CSS ile 320, 390, 768 ve 1440 pikselde çakışma uyarısı ve karma paket görünümü yatay taşma olmadan doğrulandı.
