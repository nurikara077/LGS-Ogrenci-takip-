# 082 · Öğrenci ilerlemesi

24 Aralık 2026 · [058 dal incelemesinin](alti-dal-son-kontrol-058.md) haftalık ve genel gösterim kararı. İki oran birlikte sunulur. Ödev olmayan haftaya genel oran taşınmaz.

## Hesap

- [Öğrenci portalında](../src/components/student/StudentProgress.tsx) onaylanan ödev sayısı toplam ödev sayısına bölünür. Yüzde en yakın tam sayıya yuvarlanır. Boş dönemlerde oran yerine açıklama gösterilir.
- İstanbul tarihine göre pazartesi başlayan haftada bugüne kadar verilmiş ve bu haftaya çalışma düşen her ödev bir kez sayılır. Sayfa dağılımı önceki haftada başlasa da devam eden görev sayılır. Tek başına kontrol hatırlatması sayılmaz. Paket parçaları ayrıdır.
- Genel oran bugüne kadar verilen tüm uygun görevleri kapsar. Gelecek görevler, silinmiş ödevler ve katılım öncesi muafiyetler dışarıda kalır. Öğretmen onayı bekleyen teslimler, gecikmiş ve diğer açık ödevlerden ayrılır. Son tarih bugünse gecikme yoktur.
- [SQL özeti](../supabase/migrations/20261224074143_student_progress_snapshot.sql) mevcut yetkili yanıtı korur. 500 sınırı ayrıntı listesi içindir. [Eski öğrenci ekranına](../src/components/student/StudentDashboard.tsx) da mevcut genel göstergenin yanında haftalık onay oranı eklendi.

## Kanıt

[Yalıtılmış SQL](../tests/sql/teacher-school-access/student-progress.sql) boş dönem, farklı kullanıcı ve kademe, 511 görevden 509 uygun genel görev ve 5 haftalık görev, onay, sayfa dağılımı ve kontrol günü kontrollerini geçti. 500 ayrıntı satırı korundu. İşlem geri alındı. Örnek öğrenci kalmadı.

31 dosyada 278 test, [oran ve boş durum testleri](../src/tests/student-progress-082.test.tsx), TypeScript ve iki derleme başarılı. Vite 500 kB uyarısı sürüyor. Test veritabanında 9 ortaokul ve 1 lise profilinin mevcut yanıtı, genel toplamı, onay ve onay bekleyen sayıları ile haftalık toplamı eşleşti. Öncesi ve sonrasında 11 öğrenci, 47 ödev, 26 çalışma vardı. Tam paket ve gerçek hesapla tarayıcı kontrolü yapılmadı. Canlıya erişilmedi.

[c104d80](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/c104d8042584942243da6b54a0f4d00b389e500b) sabit test adresinde doğrulandı. Sağlık ve veritabanı istekleri 200 döndü. Chrome’da 375 ve 1440 piksel genişlikte sentetik yanıtlarla ortaokulda haftalık %25 ve genel %40, lisede boş hafta ve genel %40 görüntülendi. Yatay taşma görülmedi. Dört senaryoda da 081 kaynak araması geçti. GitHub Actions çalışması görülmedi.
