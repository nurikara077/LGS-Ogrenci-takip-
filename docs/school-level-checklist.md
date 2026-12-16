# Tarhan360 — Kademe geçişi kontrol listesi
Tek kurum, tek yönetici paneli, tek öğretmen e-posta hesabı. Okul kademesi seçiminden sonra bütün veriler ve işlemler sunucuda yeniden yetkilendirilir. Ortaokul ve lise aynı işlevleri kullanır. 
   
**Çalışma kuralı:** Her aşama staging şemasında yalnız sentetik/geri alınan veriyle, GitHub CI ve mümkünse uçtan uca tarayıcıyla kontrol edilir. Bir aşamanın kodlanması canlıda kullanılabilir olduğu anlamına gelmez. Canlıya alma en son; yedek, fark denetimi, geri dönüş planı ve kabul testleri olmadan birleştirme yok.

| Sıra | İş | Kabul ölçütü | Durum |
|---|---|---|---|
| 1 | Kademe temeli | 5–8/9–12, doğru ders ve sınıf seviyeleri | Staging hazır |
| 2 | Otomatik erişim | Tek/çift/atamasız, iptal, bireysel öğrenci | Staging hazır |
| 3 | Üst menü geçişi | Tek kademe sabit ad, ikili başlangıç ortaokul, temiz kapsam | Staging hazır |
| 4 | Öğrenci/sınıf listesi ve detay | Aktif atama, filtreler, öğrenci ayrıntısı | Liste hazır, ayrıntı açık |
| 5 | Ödev yönetimi | Bireysel, sınıf, alt grup, kitap/test, onay, kilit ve geçmiş | Temel hazır; karma/çoklu sayfa/konu/yüzde ve bildirim farkı açık |
| 6 | Kaynak kütüphanesi | Yetkili kitap, konu/test kataloğu, sınıf/bireysel atama ve ilerleme; admin katalog yazma | Öğretmen okuma güncellemesi; admin ayrı |
| 7 | Haftalık plan | Görüntüleme, oluşturma, düzenleme, görev bağı, güvenli silme | Açık |
| 8 | Çalışma kayıtları | Yetkili öğrenci/ders/kitap, aktif çalışma/test sonuçları ve geçmiş | Açık |
| 9 | Raporlar ve öğrenci ayrıntısı | Tutarlı tarih, soru, süre, ödev, sınav istatistikleri | Açık |
| 10 | Sınav | LGS ve YKS TYT/AYT ayrı formatlar, sonuç içe aktarma, net/puan, roller | Açık |
| 11 | Sayaçlar | Resmî LGS/YKS tarihleri | Açık |
| 12 | Bildirimler | Hesap ve kademe kapsamı; okundu, yeni ödev/onay | Açık |
| 13 | Yönetici paneli | Kademe filtreleri, kaynak/sınıf/öğrenci/branş, otomatik öğretmen ataması; tek panel | Kısmen |
| 14 | Öğrenci portalı | Otomatik kademe, ödev teslimi, çalışma/kitap, plan, sınav, bildirim | Açık |
| 15 | UX | Tüm sayfalarda mobil/masaüstü ve erişilebilirlik | Açık |
| 16 | Veri geçişi | Mevcut kaynak/ödev/çalışma/sınav kayıtları, şema farkı, yedek/geri dönüş | Açık |
| 17 | Uçtan uca | Gerçek test hesabı, no-cache, izolasyon, bütün API yüzeyi ve işlev eşitliği | Açık |
| 18 | Yayın | Staging kabulü, sıfır veri kaybı, üretim sonrası doğrulama | En son |

Ayrıntılı migration ve doğrulama kaydı: [school-level-rollout.md](school-level-rollout.md).
