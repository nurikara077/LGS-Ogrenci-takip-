# 133 · Kademe, sınıf ve şube geçişleri

27 Aralık 2026 · [Staging başlangıcı f03f995](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/f03f9959931d0b633ebb367c6506a96430e2122e) · Testte tamamlandı.

## Bulgular ve düzeltme

| Geçiş | Önce | Sonra |
| --- | --- | --- |
| Yönetici, 8-A → 8-B → Tümü / Bireysel | Seçili öğrenci Tümü kapsamına dahilken form kalıyordu. | Her şube değişiminde seçim kapanır. Kirli taslak için Vazgeç önceki seçimi korur, onaylanan geçiş formu kapatır. |
| Yönetici, sınıf seviyesi 8 → 7 → 8 | Ad düzenleme alanı geri dönünce eski taslağı gösteriyordu. | Form kapanır; geri dönüldüğünde yeniden seçim gerekir. |
| Yönetici, kaynak seviyesi 8 → 7 | Önceki kitabın ayrıntısı ve düzenleme formu açık kalıyordu. | Sınıf veya ders filtresi değişince kaynak seçimi kapanır. Kaynak araması seçili kaynağı dışlarsa ayrıntı kapanır. |

Yönetici yetki yenilemesinde filtreler sıfırlanır. Önizleme veya yazma sırasında liste filtreleri kilitlenir. Kaydedilmemiş öğrenci düzenlemesinde kademe değişiminde ve yetki yenilemesinde de mevcut onay kullanılır. Kayıt güncelleme veya silme kodu, erişim kapsamı, şema ve API değişmedi.

## Kabul

- Yeni [beş Chrome regresyon senaryosu](../src/tests/scope-transitions-133.browser.test.ts) geçti: yönetici şube/Tümü/Bireysel, iptal edilen taslak ve gecikmiş eski kademe yanıtı; sınıf seviyesi ve ad taslağı; kaynak seviyesi ve kitap taslağı; öğretmen 8-A→8-B alıcı/kitap/seçili öğrenci temizliği ve lise→ortaokul ödev düzenleme formu; öğrenci iki kademe arasında çalışma formu ve menü/filtre temizliği.
- 15 dosyada 118 hedefli Vitest testi (kademe, yetki, yönetim, kaynak, öğretmen ödevi, sınav, öğrenci portalı) geçti. Toplam 123 test.
- TypeScript, Vite ve sunucu derlemesi geçti. Mevcut 500 kB paket uyarısı sürüyor (139).
- İlk tarayıcı çalıştırmasında eksik Chromium ve test aracına ait CSS/locator sorunları vardı. Yalıtılmış Chromium ile üç gerçek eski davranış yeniden üretildi, düzeltme sonrası beş senaryo geçti.
- Testler tarayıcıda sentetik ve izinli okuma yanıtlarıyla çalıştı. Yazma isteği sayısı sıfır. Uzak Supabase sorgusu, SQL veya veri yazması yapılmadı. Gerçek hesapla oturum, tüm test paketi ve canlı doğrulaması yapılmadı.

## Dağıtım ve sonraki görev

Başlangıçta test adresi f03f995 READY, proje lgs-ogrenci-takip-staging. Düzeltilen [6199473](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/6199473e9634aa3633020f9ad8d3bb0aa13f7752) için sabit test adresi ve Vercel proje kimliği doğrulandı: staging dalı, READY. 133 tamamlandı. 134 kaynak/kitap/sayfa/test takibi sonraki plan maddesidir. 115 açık; 092 ertelendi. Canlı erişimi ve yayın yok.
