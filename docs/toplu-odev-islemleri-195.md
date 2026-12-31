# 195 · Toplu ödev işlemleri ve geçmiş kararlar

31 Aralık 2026 · Yalnızca yerel ve sentetik veriler

## Davranış

- Eski sınıf atamasında bir öğrencinin ilerlemesi, teslimi, kararı veya etkin çalışma kaydı varsa toplu düzenleme ve silme kilitlenir. Bireysel düzenleme ve okul panelindeki ayrı kısmi test silme akışı değiştirilmedi.
- Yerel depoda onay veya ret değişirken önceki öğretmen, tarih ve not karar geçmişinde saklanır. Yeniden teslim beklemede görünür, eski ret açıklaması güncel karar olarak gösterilmez.
- Okul panelinde onayı geri alma beklemeye döner. Ayrı bir ret düğmesi eklenmedi. Onay ve geri alma mevcut denetim kaydını kullanır.
- [SQL değişikliği](../supabase/migrations/20261231110000_class_decision_locks.sql) eski sınıf işlemlerini satır kilidinden sonra kontrol eder. Değişen ret kararlarını aynı işlemde özel tabloya kaydeder. Genel geçmişe not eklemez. Daha önce kaybolmuş verileri kurtarmaz.

## Doğrulama

| Deneme | Sonuç |
|---|---|
| İki planlı ödev ve grup dışındaki üçüncü kayıt | İki kayıt düzenlendi ve mantıksal olarak silindi. Üçüncü kayıt değişmedi. |
| Devam, ret, onay, öğrenci teslim zamanı, öğretmen doğrulama zamanı ve etkin çalışma | 6 durum × 2 toplu işlem engellendi. Tüm görev satırları önceki değerlerle eşleşti. |
| Gerçek öğretmen onay fonksiyonu | Onay, eski istek için PT409, geri alma ve yeniden onay doğrulandı. Üç denetim kaydı korundu. |
| Ret ve yeniden teslim | Geri alınan işlem arşive yazmadı. Tekrarda tek kayıt kaldı. authenticated rolünün tablo okuma yetkisi yok. |
| Yerel testler | 7 dosyada 82 test geçti. Vite üretim derlemesi, TypeScript ve git diff --check başarılı. |

## Tekrar çalıştırma ve sınırlar

- Vitest için src/tests/homework-actions-195.test.ts ve ilgili sınıf ataması, depo, ödev ve haftalık görünüm testleri kullanıldı.
- @electric-sql/pglite erişilebilirken proje kökünden `node tests/sql/class-decisions-195.cjs` çalıştırılır. Geçici bellekte iki sınıf fonksiyonu ve öğretmen onay fonksiyonu kullanılır. Kademe ve görünürlük sağlayıcıları sentetiktir.
- Ret yerel deponun rejectTask işlemiyle sınandı. SQL tarafında ret ve yeniden teslim için durum geçişleri doğrudan uygulandı. Tam öğrenci yazma çağrısı ve tarayıcı akışı bu testin kapsamında değildi.
- SQL yalnızca bellek içinde denendi. Gerçek veritabanına veya canlı sisteme uygulanmadı. Dağıtım öncesinde özel notların saklama süresi ve hedef fonksiyon sürümleri incelenmeli.
