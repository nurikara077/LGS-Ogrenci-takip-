# Tarhan360 kaynak karşılaştırması

Ortak dal `integration/reconcile-tarhan360`. Bu kayıt bir yayın onayı değildir.
Canlı ve sabit test adresleri ile veritabanları değiştirilmedi.

## Canlı kaynaklar

`0b87464b9dc715d6fdd2fe218f25185488904f0d` kaydı, d69f0cf tabanı üzerinde
27 kaynak dosyasının Vercel ile birebir doğrulanmış kopyasını içerir.
Bu kayıt tüm yayının yedeği değildir. Veritabanı, oturum bilgileri ve ortam
değişkenleri dahil değildir. Dosyaları tek tek karşılaştırmak için örnek komut

    git diff 0b87464 HEAD -- api/data.ts

İlk altı dosyaya ek olarak scripts/recover-vercel.py içindeki canli listesinde
yer alan 21 dosya da kurtarıldı. Birleştirme sırasında satır sonları dışında
beş dosyada ortak dalın ilave değişiklikleri korundu.

- api/data.ts içinde kademe erişim denetimleri eski test ödevi ve katalog yollarından önce çalışır.
- api/_lib/supabaseDailyTasksRepository.ts öğretmen onayı ve geçmiş çalışma işlemlerini korur.
- TeacherTasksView.tsx öğretmenin doğrudan onay seçeneğini korur.
- AppContext.tsx kademe ve onay akışlarını korur.
- okulistikExcelParser.ts yanlış uzantılı PDF uyarısını korur.

## Yayından önce

- Normal oturumlar için auth_sessions tablosu gerekir. SQL uygulanmadı.
  İlk giriş parolası çalışması #73 ayrıca incelenmelidir.
- Limit kataloğu ve test ödevlerinin özellik bayrakları, veritabanı fonksiyonları
  ve sınıf yetkileri ayrı test ortamında doğrulanmalıdır. Kademe önizlemesinde
  eski öğretmen ve öğrenci API yolları kapalı kalır.
- Öğretmen ataması, öğrenci teslimi, onay, geri alma, geçmiş kayıtlar ve
  kademe izolasyonu gerçek kullanıcı rolleriyle sınanmalıdır.
- Ayrı test yayınındaki 60 dosyalık önceki karşılaştırma listesi yeniden
  değerlendirilmelidir. Bu sayı güncel eksik özellik sayısı değildir.
