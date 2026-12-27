# 138 · Panel açılışları ve sorgular

27 Aralık 2026 · [Staging 5c27ace](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/5c27ace515fac2102aed8db0d6dcaed07bbaa1b0) sabit test adresinde READY. [025](performans-025.md) ve [046](performans-046.md) ile karşılaştırma.

## Tarayıcı

Önceki yöntemle yerel Vite derlemesi bellekte, Chromium 158, 1280 × 800, her açılışta yeni bağlam, dış ağ kapalı ve her sentetik API yanıtında 50 ms bekleme. Yönetici, öğretmen ve öğrenci sırasıyla altı tur. İlk tur ısınma, sonraki beş turun medyanı. Yönetici iki kademeli, ortaokul öğretmeni bir öğrencili ve ödevsiz, lise öğrencisi boş listeli. 137 ile uygulama dosyaları değişmedi.

| Panel | İlk görünüm ms · 025 / 046 / 138 | 138 aralık ms | Son yanıt ms · 025 / 046 / 138 | API · 025 / 046 / 138 |
| --- | --- | --- | --- | --- |
| Yönetici | 441 / 345 / 241 | 206–313 | 523 / 437 / 317 | 5 / 4 / 4 |
| Öğretmen | 533 / 499 / 301 | 238–429 | 603 / 572 / 371 | 4 / 4 / 4 |
| Öğrenci | 594 / 508 / 357 | 351–468 | 654 / 576 / 431 | 4 / 4 / 4 |

İlk görünüm gezinmeden menü metninin DOM'a eklenmesine kadar ölçüldü. Yönetici için Deneme Sonuçları, öğrenci için Ödevlerim kullanıldı. Öğretmende Ödevleri Yönet yerine güncel Ödevleri Düzenle kullanıldı. Son yanıt gezinmeden son API yanıt başlıklarına kadar geçen süredir. Bu iki sütun toplanmaz. 046'ya göre ilk görünüm medyanları yaklaşık %30, %40 ve %30 daha düşük. Makine, tarayıcı sürümü ve veri örnekleri birebir sabitlenemedi. Sonuçlar gerçek ağ hızını, tam etkileşimi veya belirli bir değişikliğin etkisini kanıtlamaz.

## İstekler

18 açılışta 72 API isteği. Her açılış içinde uç nokta ve istek gövdesiyle karşılaştırıldığında 0 tekrar. Oturum geri yükleme dahil. Aşağıdaki değerler gezinmeden yanıt başlıklarına kadar medyan ms değerleridir.

- Yönetici · restore-session 225, admin-school-management-access 316, snapshot 316, scopedSnapshot 317. Genel ve rol kapsamlı istekler farklı. Açılışta alıcı önizlemesi yok.
- Öğretmen · restore-session 219, teacher-school-portal-preview 294, school-notifications-list 370, teacher-school-homework-preview 371.
- Öğrenci · restore-session 219, student-school-levels 279, student-school-portal 339, school-notifications-list 431. Dört adım sıralı. Uzun süreli yenileme ve hata tekrarları kapsam dışı.

## Staging Supabase

Salt okunur işlem ve ROLLBACK. Etkin ve ilgili kademeye yetkili ilk uygun hesap seçildi. Her işlevde clock_timestamp ile çağrı ve metne dönüştürme birlikte ölçüldü. Sekiz senaryonun aynı işlemde tamamlandığı tur kullanıldı. İlk çağrı ayrı, sonraki beşin medyanı. İlk çağrı soğuk sunucu ölçümü değildir. Hesap bilgisi ve sonuç içerikleri çıkarılmadı.

| İşlev (education_ öneki) | 025 ms | 046 ms | 138 ilk ms | 138 medyan ms | 138 bayt |
| --- | ---: | ---: | ---: | ---: | ---: |
| admin_school_access | 0,126 | 0,125 | 4,651 | 0,127 | 51 |
| school_announcement_preview · öğretmen, ortaokul | 3,881 | 3,883 | 11,532 | 4,041 | 162 |
| school_announcement_preview · öğretmen, lise | 3,875 | 4,060 | 3,787 | 3,798 | 160 |
| admin_school_directory · sınıflar, ortaokul | 2,353 | 2,339 | 9,475 | 2,277 | 511 |
| teacher_portal_students_preview · ortaokul | 1,699 | 1,709 | 5,589 | 1,741 | 1.581 |
| teacher_homework_preview · ortaokul | 22,915 | 23,269 | 49,376 | 24,579 | 25.378 |
| student_portal_snapshot · ortaokul | 31,468 | 30,200 | 44,821 | 28,827 | 139.587 |
| student_portal_snapshot · lise | 15,087 | 14,616 | 27,461 | 8,919 | 28.301 |

En uzun iki sorgu ortaokul öğrenci özeti ve öğretmen ödevleri. Öğretmen ödevlerinin çıktısı 22.922 bayttan 25.378 bayta yükseldi. Medyan 1,310 ms arttı. Tek ölçüm grubuyla kalıcı yavaşlama sonucu çıkarılamaz.

## Ayrı takip

İlk tanılama sorgusu öğrenci hesabını bildirim yetkisiyle seçtiği için lisede aday bulamadı. Son ölçümde öğrenci özetinin kendi kademe yetkisi kullanıldı. Tek etkin lise öğrencisi hesabında birden çok etkin profil ve kademe yetkisi bulunuyor. Özet döndü ancak school_notification_access olumsuz sonuç verdi. 135'teki tek kademeli öğrenci senaryosuna çoklu profil örneği eklenmeli. Bildirim listeleme gecikme kaydı üretebildiğinden gerçek hesapla çalıştırılmadı. Erişim politikası, kayıtlar, uygulama ve canlı değişmedi.
