# 071 · Öğretmen onayı ve geçmiş çalışma

23 Aralık 2026 · İnceleme tamamlandı. #103 kapsamındaki iki özellik okul portalında eksik. Uygulama ve veritabanı değişikliği yapılmadı.

## Sonuçlar

| Senaryo | Bulgular |
| --- | --- |
| Öğrenci tamamlamadan doğrudan onay | Ödevleri Yönet ekranında teslim edilmemiş ödev için onay düğmesi çıkmadı. Yalıtılmış SQL denemesinde onay reddedildi (PT409). |
| Geçmiş çalışma ekleme | [Geçmiş çalışma formu](../src/components/teacher/PriorWorkForm.tsx) eski StudentDetail ekranında. [Okul portalında](../src/components/teacher/TeacherSchoolHomeworkPreview.tsx) çalışmayı tek adımda onaylı kaydetme seçeneği bulunamadı. Geçmiş tarihli serbest ödev oluşturma denemesi PLANNED ve PENDING döndürdü. Onaya uygun değildi. |
| Tamamlanan tekil ödev | Öğretmen onaylayabildi. Onaylayan öğretmen ve zaman kaydedildi. Öğrencinin onaylama ve geri alma denemeleri 42501 ile reddedildi. |
| Onayı geri alma | VERIFIED durumundan PENDING durumuna geçti. Öğretmen ve onay zamanı temizlendi. Öğrencinin tamamlandı bilgisi, COMPLETED durumu ve teslim zamanı korundu. Eski durumla yinelenen işlemler reddedildi. Yeniden onay başarılı oldu. |

## Kanıt ve sınırlar

- [Sabit test sitesi](https://lgs-ogrenci-takip-staging.vercel.app) Vercel dağıtımı dpl_4weXBxND63jEmZ4oXN2wb7wfB2D8, uygulama e87baf8. Staging 10c3a49 ile fark sadece belgelerdi. Chrome’da sentetik ortaokul öğretmeni ve iki örnek soru hedefi kullanıldı. Yalnızca teslim edilende onay düğmesi vardı. Onay ve geri alma isteklerinin ödev kimliği, beklenen durum ve işlem yönü doğrulandı. Tarayıcıdaki API yanıtları sentetikti.
- [Portal provasındaki](../database/release/portal-check.mjs) öğretmen senaryosu bellekteki PGlite üzerinde genişletildi. Teslim edilmemiş ödev, geçmiş tarihli serbest çalışma, öğrenci yetkisi, eski durumla işlem, geri alma ve yeniden onay sınandı. İşlem geri alındı. Geçici tasks tablosunda sıfır kayıt kaldı.
- Altı dosyada 57 Vitest testi geçti. Kapsam görev oluşturma, öğretmen onayı, ödev listeleme, sıralama ve yönetim. Tam paket, derleme, uzak hesaplarla yazma, paket onayını geri alma ve lise için ayrı tarayıcı senaryosu çalıştırılmadı.

## Karar bekleyen işler

Öğretmene teslim beklemeden onay ve geçmiş çalışmayı doğrudan onaylı kaydetme yetkisi verilecekse öğrenci beyanı ile öğretmen kaydı ayrı tutulmalı. Geri alma öğrenciye ait olmayan teslim zamanı veya soru sayısı üretmemeli. Bu iki akış için ayrı geliştirme öneriliyor. #103 açık kalıyor.
