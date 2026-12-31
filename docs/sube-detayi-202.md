# 202 · Şube detayları ve düzenleme durumu

## Kullanım

Yönetim → Sınıflar → Şube detayı yolunda seçili şubenin öğrencileri, branş öğretmenleri ve sınıfa doğrudan atanmış kaynakları ayrı listeler halinde açılır. Şube seçimi geçerli arama ve sınıf seviyesi filtresine uyar. Sınıf listesine dön düğmesi filtreleri korur. Yeni detay salt okunurdur.

- Öğrencide ad ve okul numarası, öğretmende ad ve branş, kaynakta kitap adı ve varsa ders gösterilir. Arşivdeki aktif atamalar işaretlenir. Silinen kaynaklar ve pasif atamalar dışlanır.
- Kurum ve yönetici kimliği sunucudaki oturumdan alınır. Liste sorgusu etkin yönetici, kademe izni ve aktif şube denetimi yapar. Öğretmenin branşı ve aktif şube ilişkisi eşleşmelidir. Aynı ilişki tekrarlandığında kayıt çoğalmaz.
- Şube detayı açılınca ad düzenleme taslağı temizlenir. Kademe ve şube geçişleri önceki isteği iptal eder. Eski görünümde de seçilen şube bulunamazsa başka sınıfa otomatik geçilmez. Formlar, kaynak seçimi ve bildirimler şubeye göre yeniden oluşturulur.

## Doğrulama

| Senaryo | Sonuç |
|---|---|
| 8-A → 8-B | Üç liste değişti. A kayıtları kalmadı. B kaynağının arşiv etiketi görüldü. |
| Gecikmiş A yanıtı → B | Yükleme sırasında önceki liste temizlendi. Geç dönen yanıt B verisini değiştirmedi. |
| 8-C erişim hatası → yeniden dene | Üç boş liste ayrı gösterildi. |
| Düzenle → detay → liste | Önceki taslak kapandı. Yeniden düzenlemede kayıtlı ad geldi. |
| Ortaokul → lise | Eski detay kaldırıldı, lise sınıfları açıldı. |
| Yetki ve veri sınırları | Yabancı kurum, yanlış kademe, pasif sınıf, öğretmen hesabı, iptal edilen yetki ve doğrudan authenticated çağrısı reddedildi. |

17 dosyada 80 test, Vite üretim derlemesi ve TypeScript kontrolü geçti. Chromium üzerinde yönetici sınıf bileşeni sentetik API ile 390 ve 1440 pikselde kontrol edildi. Eski sınıf ekranı için kaynak izolasyon testi çalıştırıldı. SQL testi mevcut yönetici kapsam işlevlerini ve yeni sorguyu bellek içi PGlite üzerinde çalıştırdı. Gerçek kullanıcı verisi kullanılmadı.

## Dosyalar

- src/components/admin/AdminSchoolWorkspace.tsx ve ClassDetailView.tsx
- api/_lib/adminSchoolPreview.ts ve src/utils/adminSchoolManagement.ts
- src/tests/admin-class-detail-202.browser.test.ts ve api/_lib/adminSchoolPreview.test.ts
- tests/sql/admin-class-detail-202.cjs
- [Yeni SQL işlevi](../supabase/migrations/20261231140000_admin_class_detail.sql)

SQL yalnızca yerel bellekte çalıştırıldı. Yeni kademe ekranının gerçek verileri okuyabilmesi için ilgili ortamda SQL işlevinin kurulması gerekir. Canlı sisteme dokunulmadı.
