# 121 · Ödev yönetimi, onay ve ilerleme

26 Aralık 2026 · Staging 8b00f03 · Doğrulama tamamlandı.

Test Supabase şemasını salt okunur aldık. PGlite belleğinde 50 boş tablo, 212 işlev ve 73 politika ile yalnız sentetik veri kullandık. Denemeleri geri aldık. Kurum, ödev, çalışma, ödev testi ve test ilerlemesi tablolarında toplam sıfır satır kaldığını kontrol ettik. Uzak kayıtlara yazmadık. Tarayıcı, canlı ve tam test paketi kapsam dışı kaldı.

## Ortaokul ve lise sonuçları

- [Yönetim senaryosunda](../tests/sql/teacher-school-access/management-scope.sql) sınıf testi düzenlendi, iki öğrenciye ait test tanımları korundu. Bireysel sayfa aralığı 21–24 oldu. Eski düzenleme isteği reddedildi. Planlı silme denetim kaydı bıraktı. Etkin çalışma kilidi 6 soru ve 8 dakikayı korudu.
- [Silme senaryosunda](../tests/sql/teacher-school-access/partial-class-homework-delete.sql) dört öğrenci ve iki test kullanıldı. Sırasıyla yalnız tamamlayan, hem tamamlayan hem kısmen yapan, yalnız kısmen yapan bulunduğunda 3, 2 ve 3 başlamamış ödev kaldırıldı. Aynı öğrencilere yeniden atandı. İlerleyenlerin ödevleri, çalışma ve ilerleme satırları aynı kaldı. Tam kapsama dönünce tekrar engellendi.
- Her kademede planlı ve kısmi ödev doğrudan, tamamlanmış ödev normal yoldan onaylandı. Altı durumda da COMPLETED ve VERIFIED görüldü. Geri alınınca durum, onay, öğrenci bitirme zamanı ve tamamlanma işareti ilk değerlerine döndü. Test tanımları, ilerleme ve çalışma içeriği korundu. Çalışma karşılaştırmasında güncelleme zamanı ve onay alanları hariç tutuldu. Eski durumla yinelenen onay reddedildi.

## 117’deki lise farkı

Aynı senaryoda doğrudan test_homework_submit ortaokulda geçti, lisede study_records_level_resource_id_fk için 23503 verdi. Yordam çalışma eklerken education_level belirtmiyor. assessment_write_level yalnız eğitim çalışma rolü, etkin değerlendirme kapsamı ve lise bilgisi birlikte bulunduğunda lise döndürüyor. Kapsamsız çağrı ortaokula düşüyor.

- [Öğrenci API’sinin](../api/_lib/studentSchoolPreview.ts) education_student_portal_write çağrısı her iki kademede geçti. Her test ayrı TEST işlemiyle gönderildi.
- [Eski API eylemi](../api/data.ts) test-homework-submit hâlâ mevcut. [Depo katmanı](../api/_lib/supabaseTestHomeworkRepository.ts) adı yapılandırmaya göre seçiyor. [RPC yönlendirmesi](../api/_lib/assessmentRpc.ts) kapsam varsa education_assessment_rpc kullanıyor. Bu çağrıda aynı toplu yanıtlar iki kademede geçti. Kapsam yoksa doğrudan çağrı seçilebiliyor. Bu olasılığın gerçek bir lise oturumunda kullanıldığı gösterilmedi.

## Test bakımı

Dört Vitest dosyasında 39 test geçti. Özgün management-scope doğrudan onayın reddini beklediği için durdu. Bu beklenti güncellenince kısmi silmeyi de tümden kilitli beklediği görüldü. Yalnız bellekte 074 ve 111 kurallarını uygulayıp öğrenci girişini portal üzerinden tekrarladık. Özgün SQL dosyalarını değiştirmedik. 143 öncesi bu beklentileri ve lise testinin kademe bağlamını güncellemek, kapsamsız çağrıyı ayrı olumsuz senaryo olarak tutmak önerilir.

Sırada [122 · Haftalık plan](../TASKS.md#plan-112) var.
