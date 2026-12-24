# 102 · Staging’de bekleyen öğretmen işlemlerinin korunması

24 Aralık 2026 · lgs-takip-staging · [101 kaynak sürümü](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/84107e0880fae3ed7d4f17b8abbbd3bb1a02612f) · [Uygulanan geçiş](../supabase/migrations/20261224191237_protect_pending_homework_writers.sql)

## Sonuç

Staging’de 101 etkin. 074 geri alınırsa kilitte bekleyen onay ve geçmiş çalışma istekleri eski sürümde yazamaz. Bu davranış [101](bekleyen-islemler-101.md) sırasında yalıtılmış PostgreSQL üzerinde sınandı. Staging’de geri dönüş yapılmadı.

- 074, 080, 081, 082 ve 089 geçmişi doğrulandı. Tek yardımcı public şemasında. Üç 074 gövdesi kaynakla eşleşti. Eski iki yazıcının gövdeleri de [074 kaynağında](../supabase/migrations/20261223081055_teacher_direct_prior_work.sql) doğrulandı. Yeni yedek alınmadı.
- Hedef adı ve proje kimliği yazmadan önce tekrar eşleştirildi. 074 yeniden çalıştırılmadı. homework074.py protect --schema public çıktısının iki işlevi tek atomik blokta kuruldu. public.tasks yazma kilidi beklemeden alındı. Kilit altında başta ve sonda başka açık istemci işlemi veya tablo kilidi kuyruğu saptanmadı. Uygulama trafiği ayrıca kapatılmadı. Veritabanına ulaşmamış istekler gözlemlenemez.
- Geçiş geçmişinde 20261224191237 görüldü. teacher_homework_approval ve teacher_homework_create gövdeleri test edilen korumalı sürümle eşleşti. Dört işlevin kimlikleri, sahipleri, izinleri ve diğer nitelikleri aynı kaldı. İki yardımcı gövdesi değişmedi.
- Önce ve sonra sıralı satır içeriklerinin özetleri ve sayılar eşleşti. 47 ödev, 83 bildirim, 31 denetim kaydı, 11 öğrenci, 22 kaynak ve 13 kullanıcı kontrol edildi. Kayıtlar ve özetler rapora alınmadı.
- Salt okunur işlemde kimlik ve kademe olmadan onay ve geçmiş çalışma çağrıları beklenen 42501 hatalarıyla reddedildi. Gerçek kullanıcıyla yazma, tarayıcı ve yalıtılmış yarış testleri tekrarlanmadı. Uygulama kodu değişmedi.

## Geri dönüş ve sınırlar

İşlem içinde beklenmeyen tanım, eşzamanlı işlem veya yetki farkı geçişi iptal eder. Kurulum sonrasında sorun çıkarsa yazmaları durdur, kuyruğu boşalt ve tanımları doğrula. Öncelik ileri düzeltmedir. Sadece 102 geri alınacaksa ayrı onayla, kilit altında 074 kaynağındaki iki eski yazıcıyı tek işlemde geri yükle ve önceki tanımları ve yetkileri karşılaştır. Bu işlem 100 riskini yeniden açar. 074 geri dönüşünü bu amaçla kullanma.

Bu SQL mevcut public yardımcılı staging kurulumu içindir. Başka hedefe otomatik taşıma. [095](yayin-karari-095.md) bekliyor. Canlı bağlantısı veya yayını yapılmadı. 092 ertelenmiş durumda.
