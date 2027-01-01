# 216 · Açık yönetici ekranında yetki değişimi

1 Ocak 2027 · [Görev planı](../TASKS.md#plan-212) · [204 raporu](yonetici-raporlari-204.md)

## Değişiklik

Önceki sürümde yönetici raporu aynı sekmede açık kaldığında pencereye dönüş yeni kapsam isteği başlatmıyordu. Eklenen tarayıcı testi ilk çalıştırmada bu noktada başarısız oldu.

[useAdminReportScope](../src/hooks/useAdminReportScope.tsx) kademe modundaki Genel Bakış ve Yönetici Raporları için pencere odağı geri döndüğünde, sekme görünür olduğunda ve sayfa tarayıcı önbelleğinden geri geldiğinde kapsamı tekrar alır. Sekme gizlenince önceki kapsam ve bekleyen istek temizlenir. Görünür ekranda başarılı yanıttan 60 saniye sonra yeni kontrol başlar. Bu süre anlık bir yetki bildirimi sağlamaz.

Kontrol sırasında önceki liste, rapor ve ölçümler gösterilmez. 403, geçersiz yanıt veya 12 saniyelik zaman aşımında veriler gizli kalır. Yeniden deneme yeni bir kontrol başlatır. Önceki istek iptal edilse bile sonradan gelen sonuç kabul edilmez. [Rapor filtresi](../src/components/teacher/TeacherReports.tsx) seçili sınıf kapsamdan çıkarsa yalnızca erişilebilir sınıfların tümüne döner.

## Yerel doğrulama

[Sentetik Chrome senaryosu](../src/tests/admin-shortcuts-201.browser.test.ts) aynı açık ekranı ve aynı kurum önbelleğini kullandı. İptale rağmen tamamlanan eski yanıtı canlandırmak için testte ilk başarılı yanıt bekletildi. Güncel yetki reddedildikten sonra bu eski yanıt serbest bırakıldı.

| Durum | Gözlenen sonuç |
| --- | --- |
| İki kademe açıkken seçili lise sınıfına erişim kaldırıldı | Lise sınıfı ve öğrencisi kayboldu. İzinli ortaokul öğrencisi göründü. |
| Tüm izinler kaldırıldı | Hem Genel Bakış hem rapor eski verileri gizledi. Gecikmiş yanıt bunları geri getirmedi. |
| Sekme gizlendi ve tekrar açıldı | Eski liste gizlendi, yalnız yeni izin kapsamındaki sınıf döndü. |
| 60 saniyelik kontrol ve 12 saniyelik zaman aşımı | Tarayıcı test saati ilerletildi. Eski sayaçlar görünmedi. Yeniden deneme yalnız izinli liseyi getirdi. |
| Önbellekten geri dönüş ve sonraki otomatik kontrol | Kapsam yeniden sorgulandı. Sonraki ret ile sınıf listesi temizlendi. |

10 dosyada 107 hedefli test geçti. Yönetici kısayolları 2, rapor ve yönetim 21, API ve görünürlük kontrolleri 84 test. TypeScript kontrolü ve üretim derlemesi geçti. 500 kB üzeri paket uyarısı sürüyor.

Gerçek kullanıcı yetkileri, uzak veritabanı ve canlı site değiştirilmedi. Bu çalışma yönetici özet ve rapor ekranlarının görüntüleme kapsamıyla sınırlıdır. Tam test paketi, gerçek hesap ve fiziksel cihaz sınanmadı.

Sıradaki görev 217 · Staging otomatik kontrolleri.
