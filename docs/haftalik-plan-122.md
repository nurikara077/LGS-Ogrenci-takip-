# 122 · Haftalık plan ve onaylı ilerleme

26 Aralık 2026 · İlk inceleme 3a1de27

## Doğrulanan davranış

Ortaokul ve lisede [öğretmen](../src/components/teacher/TeacherSchoolLearning.tsx) ile [öğrenci](../src/components/student/StudentSchoolPortal.tsx) için aynı sentetik öğrencinin önceki ve güncel haftalarını karşılaştırdık. İki API’nin kullandığı SQL işlevlerinin çıktısını uygulamanın kendi ayrıştırıcılarından, [günlük dağılım](../src/utils/homeworkSchedule.ts) ve [durum](../src/utils/weeklyPresentation.ts) işlevlerinden geçirdik. Kademe başına 16 satırda gün, ödev, sayfa aralığı, hedef, durum, teslim, kontrol ve hatırlatma eşleşti.

| Pazar başlayan çalışma | Günlük sayfalar | Kontrol |
| --- | --- | --- |
| 15 sayfa, çarşamba teslim | Pazar 1–5, pazartesi 6–10, salı 11–15 | Çarşamba |
| 12 sayfa, pazartesi teslim ve kontrol | Pazar 1–12 | Pazartesi |
| 2 sayfa, çarşamba teslim | Pazar 1–2 | Çarşamba |
| 12 sayfa, pazartesi teslim, ayrı kontrol | Pazar 1–6, pazartesi 7–12 | Salı |

Kontrol hatırlatmaları yeni çalışma oluşturmadı. Bugüne kadar başlayan ve haftaya çalışma düşen 5 ayrı ödevin 1’i onaylı, 1’i onay bekliyor, 2’si gecikmiş ve 1’i açıktı. Öğretmen doğrudan onay verince öğrenci özeti 1/5’ten 2/5’e çıktı. Öğretmen verisinde de onay görüldü. Geri alma sonrasında tekrar 1/5 oldu.

## Düzeltme öncesindeki fark · Eski hafta eksik görünebiliyor

İki kademede de 510 silinmemiş ödevle aynı fark oluştu. Öğretmen seçili haftayı sorguluyor. Öğrenci planı son 500 ödev içinden haftayı seçiyor. Öğrenci panelinde ayrıntı sınırı hakkında genel uyarı var.

| Geçmiş hafta denemesi | Öğretmen listesi | Öğrenci listesi |
| --- | --- | --- |
| 501 eski ödev aynı haftada, 9 daha yeni ödev | 500 / 501 | 491 / 501 |
| 501 eski ödev ardışık günlerde, en eski haftada tek ödev | 1 / 1 | 0 / 1 |

Genel özet iki denemede de 509 uygun ödevden 502 onaylı ödevi saydı. Yarın başlayacak ödev özete girmedi. Fark haftalık ayrıntı listesinde. Kayıt kaybı saptanmadı.

Öneri, öğrencinin seçili haftasını yetki kapsamında ayrı sorgulamak ve iki panelde de 500’ü aşan haftaları sayfalayarak almak. Kabul için iki örnekte de ödev kimliklerinin tam eşleşmesini ve onay oranlarının korunmasını yeniden sınayın. Kod değişmedi.

## Kapsam

11 dosyada 79 Vitest kontrolü geçti. [Öğretmen kapsamı](../tests/sql/teacher-school-access/learning-scope.sql) ve [öğrenci ilerlemesi](../tests/sql/teacher-school-access/student-progress.sql) ile ek karşılaştırmalar test şemasının boş PGlite kopyasında çalıştı. Lise için kademe ve sınıf uyarlaması yalnız bellekte yapıldı. 50 tablo, 212 işlev ve 73 politika salt okunur şema sorgusundan alındı. Denemeler geri alındı ve ödev tablosu boş kaldı. Uzak kayıtlar, canlı ve main değişmedi. Tarayıcı ve tam test paketi çalıştırılmadı.

## 26 Aralık · Sayfalama düzeltmesi

Öğretmen planı seçilen haftayı 500 kayıtlık sayfalarla alır. Öğrenci planı tam listeyi kullanır, liste eksikse haftayı ayrıca sayfalar. İki kademede 510 ödevle 501/501 ve 1/1 kimlik eşleşmesi doğrulandı. Onay toplamı 502/509 olarak korundu. 98 hedefli test, TypeScript ve Vite derlemesi geçti.

[SQL testi](../tests/sql/teacher-school-access/week-pages.sql) her iki panelin sayfalarını beklenen sıralı kimliklerle karşılaştırır. Sentetik veriler geri alınır. [Uygulama testleri](../src/tests/week-pages.test.ts) eksik sayfa ve yinelenen kimlikleri de reddeder. Öğrencinin genel listesi ve ilerleme hesaplaması değişmedi.

Staging SQL provası geri alındı. Kalıcı geçiş ve canlı yayın bekliyor.
