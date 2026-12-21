# 025 · Panel performansı için başlangıç ölçümü

21 Aralık 2026 · [staging cf8e31a](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/cf8e31a32c05f5a79e0bcfd18b46b503d94f7593). Sabit test yayını READY. Ana sayfa, /api/health ve /api/db-health HTTP 200. Canlıya erişilmedi. Uygulama, ayar, veri veya şema değişikliği yapılmadı.

## Tarayıcı

Yerel Vite üretim derlemesi bellekte çalıştırıldı. Chrome 1280 × 800, her açılışta yeni tarayıcı bağlamı, ağ dışarıya kapalı, sentetik API yanıtlarına 50 ms bekleme eklendi. Sıra yönetici, öğretmen, öğrenci. İlk tur ısınma, sonraki beş turun medyanı. İlk süre gezinme başlangıcından ilgili menü metninin DOM’a eklenmesine, ikincisi son API yanıt başlıklarına kadardır. Süreler birbirine eklenmez. Gerçek kullanıcı oturumu, ağ, yük altında performans, LCP ve tam etkileşim süresi ölçülmedi.

| Panel ve gözlenen metin | İlk görünüm ms (min–maks) | Son yanıt ms | API sayısı |
| --- | ---: | ---: | ---: |
| Yönetici · Deneme Sonuçları | 441 (416–670) | 523 | 5 |
| Öğretmen · Ödevleri Yönet | 533 (516–610) | 603 | 4 |
| Öğrenci · Ödevlerim | 594 (577–708) | 654 | 4 |

18 açılışta panel metinleri geldi. Beklenmeyen API eylemi veya yakalanmamış sayfa hatası görülmedi. Her rolde oturum geri yükleme sayıya dahil. Küçük sentetik listeler kullanıldı. Gerçek hesap hızları bu değerlerden çıkarılamaz.

- Yönetici iki kademeye yetkili. Genel ve rol kapsamlı veri çağrıları farklı. Geçersiz kapsamla ilk denemede genel çağrı tekrarlandı, doğru kapsamla tekrarlanmadı. AdminSchoolAnnouncements açılışta iki kademe için öğretmen alıcı önizlemelerini paralel çalıştırıyor. Sonuçlardan yalnızca izin verilen kademeleri çıkarıyor. Yetkiyi sunucudan hafif bir sorguyla alıp alıcı hesabını form açılışına ertelemeyi değerlendir. Gönderim öncesi güncel kitle kontrolünü koru.
- Öğretmen ortaokulda bir öğrenci, boş ödev listesi. Öğrenci önizlemesinden sonra bildirim ve ödev paralel. Öğrenci lise hesabı, boş çalışma listeleri. Kademe, portal ve bildirim sıralı. Kademe doğrulamasını koruyarak bildirimlerin daha erken başlatılabilirliğini incele. Aynı eylem ve kapsamda gereksiz tekrar saptanmadı.

## Test veritabanı

lgs-takip-staging üzerinde salt okunur işlem ve ROLLBACK. Her işlev için etkin, kademe yetkisi olan ilk uygun hesapla altı çağrı. Aynı sorguda clock_timestamp ile işlev ve sonucun metne dönüşümü ölçüldü. İlk çağrı ayrı, sonraki beşin medyanı aşağıda. İlk çağrı soğuk sunucu anlamına gelmez. Tarayıcı sürelerinden bağımsızdır. Kimlikler ve içerikler dışarı alınmadı.

| education_ önekli işlev | İlk ms | Medyan ms | Metin bayt |
| --- | ---: | ---: | ---: |
| school_announcement_preview · öğretmen, ortaokul | 9,363 | 3,881 | 162 |
| school_announcement_preview · öğretmen, lise | 9,262 | 3,875 | 160 |
| admin_school_access | 4,641 | 0,126 | 51 |
| admin_school_directory · sınıflar, ortaokul | 26,025 | 2,353 | 511 |
| teacher_portal_students_preview · ortaokul | 11,748 | 1,699 | 1.581 |
| teacher_homework_preview · ortaokul | 65,665 | 22,915 | 22.922 |
| student_portal_snapshot · ortaokul | 157,872 | 31,468 | 139.533 |
| student_portal_snapshot · lise | 55,821 | 15,087 | 28.301 |

Yönetici erişim ve sınıf dizini ek örneklerdir. Genel snapshot ve scopedSnapshot için uçtan uca süre ölçülmedi. Öğrenci örneklerinin veri hacmi farklı. Kademe tek başına hız farkını açıklamaz. Daha büyük örneklerde öğrenci özeti ve öğretmen ödevlerini yeniden ölç.

## Paket ve öncelikler

1. public/images/tarhan-logo.png 1.272.709 bayt. Üç açılışta da istendi. İlk hedef küçük ekran boyutlarına uygun sıkıştırılmış sürüm. Görsel keskinliğini kontrol et.
2. Vercel test derleme günlüğünde giriş JS 226,30 kB, App 1.528,34 kB, iki CSS toplam 112,08 kB. Toplam 1.866,72 kB, gzip tahmini 485,94 kB. HTML, logo ve API hariç. Gerçek ağ aktarımı önbelleğe ve sıkıştırmaya bağlı. Yerel derlemede aynı dört parçanın toplamı 1.871.496 bayt, gzip 487.365 bayt. JS dosya kimlikleri farklı. Rol ve modüle göre geç yüklemeyi incele.
3. ExcelJS 940,03 kB, PDF 365,12 kB, PDF worker 1.375,84 kB ve yerel OCR dosyaları yaklaşık 6,21 MB. İlk açılışta istenmediler. Açılışı hızlandırmak için bunları kaldırma.
4. Sonraki onaylı iyileştirmede aynı rol sırası, veri hacmi, tarayıcı, gecikme ve tekrar sayılarıyla karşılaştır. Yetki sınırlarını, duyuru ve bildirimleri tekrar doğrula. Değişiklik sonrası ölçüm bu incelemenin dışında.
