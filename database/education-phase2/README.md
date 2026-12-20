# Kademe altyapısı • hazırlık

foundation.sql yalnız birinci aşamadan sonra eski LGS şemasına yönelik adaydır. Mevcut staging veritabanına uygulanmaz. Aynı oturumda lgs.middle_only ayarının confirmed olması gerekir. İlk aşama SET LOCAL kullandığından bu onay otomatik taşınmaz. Her iki aşama arasında yeni kapsam veya veri değişikliği varsa yeniden değerlendirin.

26 ek tablo, ilk üç tabloyla birlikte 29 tabloyu ortaokul kapsamında tutar. Kurum ve kullanıcı birlikte doğrulanır. Erişim tablosu başlangıçta boştur. API hizmet rolü yalnız okur. Kademe seçimi kapalı kalmalıdır.

Lise açılmadan önce profil benzersizlikleri, kademe ve kurum içeren ilişkiler, yetki verme ve iptal denetimi, kaynak ve ödev işlemleri, sınav sonuçları ve YKS işlemleri ayrı geçiş gerektirir. public.exam_results canlıda bulunmadığı için bu dosyaya dahil edilmedi. Yalnız CHECK kısıtlarını kaldırmak veri ayrımı sağlamaz.

Hata halinde açık işlemi ROLLBACK ile kapatın. Başarılı uygulamadan sonra eski uygulamaya dönüşte ek alanları koruyun ve kademe seçimini kapalı tutun.
