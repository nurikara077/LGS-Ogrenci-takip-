# 225 · Ödev durumlarını uzlaştır

1 Ocak 2027 · [Görev listesi](../TASKS.md#plan-212)

## Başlangıç bulgusu

Ödev listesinin toplamı sunucudan, filtrelenmiş satırlar ise en yeni 500 kayıttan geliyordu. Öğrenci/ödev aramasından sonra sayaç değişmiyordu. Reddedilmiş tamamlanma işaretli kayda “Kontrol bekliyor” yazılıyor; karma paket sadece tüm parçaları tamamlandığında kontrol bekleyen filtresine giriyordu.

## Sayım kapsamı

[Ortak durum yardımcısı](../src/utils/teacherSchoolHomeworkStatus.ts) [öğretmen ana ekranı](../src/components/teacher/TeacherSchoolPortalPreview.tsx) ve [ödev listesinde](../src/components/teacher/TeacherSchoolHomeworkPreview.tsx) aynı kuralları kullanır. Öğrenci detayının [179 sayımı](gorev-dogrulama-179.md) ile dört temel durum eşleşir. Onaylı veya geçerli teslim kontrol bekliyor; ret geçerli teslim sayılmaz. İstanbul tarihine göre son günü bugün olan açık ödev gecikmiş sayılmaz.

| Sentetik 10 satır | Sayı |
| --- | ---: |
| Tümü | 10 |
| Teslim edilen | 5 |
| Onaylanan | 2 |
| Kontrol bekleyen | 3 |
| Teslim bekleyen | 5 |
| Aktif | 3 |
| Geciken | 2 |
| Reddedilen | 2 |

Teslim edilen = kontrol bekleyen + onaylanan. Teslim bekleyen = aktif + geciken. Reddedilen, yeniden teslim bekleyenlerin alt kümesidir; toplamlarına ikinci kez eklenmez. 179 öğrenci ayrıntısındaki açık (henüz teslim edilmemiş) sayı, teslim bekleyenden reddedilenler çıkarılarak karşılaştırılır. Öğrenci ayrıntısı haftanın başından bugüne, Ödevlerim tüm alınan yetkili satırlara bakar; farklı tarih aralığı toplamları eşit kabul edilmez. Eski haftalık gecikme listesi ham `is_completed` işaretine göre çalışır; bu işaret durumla çelişen eski kayıtlarda (örneğin tamamlanmış işaretli ret veya teslim durumlu fakat tamamlanmamış işaretli kayıt) yeni durum temelli gecikme listesinden farklı olabilir. Bu görevde öğrenci ayrıntısının tamamlanma kategorileri uzlaştırıldı; haftalık ham gecikme sorgusu değiştirilmedi.

Paket kartları ilgili parçaların durumunu özetler, ayrıca ödev sayılmaz. Karma paket, filtreye uyan parçası varsa görünür. Paket başlığı üzerinden aramada eşleşen parça satırları da gelir. Sayfa sınırı nedeniyle ayrıntısı alınmayan parça sayımı tahmin edilmez; Tümü ile paket yönetimine erişim korunur. En yeni 500/501 örneğinde sayaç ve liste 500 satırdır; toplam yetkili sayı ayrı belirtilir.

## Doğrulama

- 20/20 hedefli Node senaryosu geçti (sekiz filtre, sıralama, arama, karma paket, ret, bugünkü son tarih ve 500 satır sınırı).
- [Birim testleri](../src/tests/teacher-school-homework-status.test.ts) ve [Chromium senaryosu](../src/tests/scope-transitions-133.browser.test.ts) eklendi. Yerel ortamda proje bağımlılıkları ve Chromium ikilisi bulunmadığından tam uygulama testi başlatılmadı. İlk değişiklik staging üzerinde READY oldu. Sentetik öğrenci raporundaki iki gecikme satırı, eski rapor şemasıyla uyumlu olacak şekilde tamamlandı; son değişiklik staging üzerinde READY oldu. GitHub Actions 53192703802: 218/218 test dosyası, 225 tarayıcı senaryosu, TypeScript ve derleme başarıyla tamamlandı.
- SQL, uzak veritabanı kayıtları, yedekler ve canlı ortam değiştirilmedi.

CI ve staging kod doğrulaması tamamlandı. Yukarıda belirtilen eski haftalık ham gecikme hesabı farkı açık sınırlamadır. Ana görev listesi ve geçmiş operasyon belgeleri bu değişikliğe dahil edilmedi.

[2 Ocak 2027 · Kapanış kontrolü](kapanis-225-232.md) · Kabul ölçütleri doğrulandı.
