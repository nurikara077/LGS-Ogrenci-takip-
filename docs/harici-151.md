# 151 · Harici yedek kontrolü ve dal eşitleme

29 Aralık 2026 · Harici doğrulama bekleniyor.

[Görev 150](yedek-150.md) paketinin yerel ZIP dosyası 48.792.963 bayt. SHA-256 değeri ayrı kayıtla eşleşti. Paketin doğrulayıcısı yerel anahtarla salt okunur çalıştı ve çıkış kodu 0 oldu. Görev 115 kapsamındaki on eski aktarımın sınırlı kabulü değişmedi.

İlk kontrolde yalnızca bir fiziksel disk görüldü. Harici ortamlar bağlanınca ZIP özeti, ayrı anahtarın paketi açabildiği ve iki kopyanın farklı fiziksel ortamlarda olduğu kontrol edilecek.

Başlangıçta main f99af06 ve staging a9bfd33 arasında yalnızca Görev 150 belgeleri vardı. Dal eşitlemesi yalnız belgeleri kapsar. Uygulama koduna ve veritabanına müdahale edilmedi. Test ve canlı site kontrolleri bu kapsamda yapılmadı.

## 29 Aralık 2026 · Sonraki kontrol

[156 · Kurtarma hazırlığı](kurtarma-156.md) · Tek fiziksel disk görüldü. 150 yerel provası geçti. Harici doğrulama hâlâ açık.

## 1 Ocak 2027 · Yerel tekrar kontrolü

- Görev 150 ZIP arşivinin SHA-256 özeti ayrı kayıttaki değerle eşleşti. Arşivdeki 347 dosyanın tamamı açılmış yerel paketle dosya bazında eşleşti. Ayrı anahtarla verify.cjs çıkış kodu 0 oldu. Geri yükleme yapılmadı.
- Windows tek fiziksel disk bildirdi. Harici ZIP ve ayrı anahtarın bağımsız ortamlardaki kopyaları doğrulanmadı. 151 açık kalıyor. Sonraki adım bu kopyaları bağlayıp harici arşiv ve anahtar üzerinde kontrolü tekrarlamak.
- Kontrol sırasında main 4f50508 ve staging 4b03cda idi. Aradaki 31 dosya uygulama kodunu da içeriyor. Dal eşitlemesi yapılmadı. Test adresi Vercel kimlik doğrulamasına yönlendirdi (HTTP 302). Dağıtılan sürüm bu istekle doğrulanamadı.
