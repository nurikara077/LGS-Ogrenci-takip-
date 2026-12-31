# 146 · Yeni canlı yedek ve son yalıtılmış prova

28 Aralık 2026 · 22.59.17 TSİ (19.59.17 UTC) · [Staging eec294c](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/eec294ced71e5834865ccefd30d2891bfdb1f692) tabanı. **Bu veri anı için prova geçti.** **146 tamamlandı.** 147 başlatılmadı.

## Kapanış · 28 Aralık 2026

146 tamamlandı. Kullanıcı 22.59.17 TSİ yedeğinin ve ayrı kurtarma anahtarının harici kopyalarını doğruladığını bildirdi. Yerel dosya özetleri 4/4 eşleşti ve anahtarla bütünlük denetimi geçti. Harici ortamlar doğrudan incelenmedi. Önceki prova kanıtları kullanıldı. Bu adımda geri yükleme veya SQL çalıştırılmadı. Canlıya erişilmedi. 147 planlandı, başlatılmadı. Yayın onayı verilmedi. Bakım aralığında yazmaları durdurup bekleyen işlemleri, hedefi, yürütücü yetkilerini, 074 korumasını ve kesim anı güncelliğini doğrula. Fark varsa yeni yedek ve prova olmadan ilerleme.

## Kaynak ve kapsam

- Supabase CLI 3.8.0 ile proje listesinde canlı hedef testten ayrıldı. Yalnız salt okunur sorgular ve Storage indirmeleri yapıldı. transaction_read_only açık. Canlı yazma, SQL geçişi, trafik kesme, ayar veya main değişikliği yapılmadı.
- İlk sorguda 48 uygulama tablosu, Storage için iki tablo ve geçiş geçmişi aynı PostgreSQL görünümünden alındı. 51 tablo ve 5.678 satırın sayıları ve sıralı JSONB SHA-256 özetleri bağımsız ikinci okumayla eşleşti. Şema, izinler ve dosya envanteri tekrar karşılaştırıldı. auth.users boş. Bu bir uygulama yedeğidir. Platformun tam fiziksel imajını ve hizmet sırlarını içermez.
- [10.41.35 yedeği](yedek-146.md) ile 49 tablo eşleşti. Oturum sayısı 30'dan 31'e çıktı. Bildirimlerin sayısı 822 kaldı, içerik özeti değişti. Bu farklar yeni pakete dahil. 526 sütun, 202 işlev, 277 kısıt, 66 bağımsız indeks, 25 uygulama tetikleyicisi, 48 politika ve iki görünüm önceki kaynakla eşleşti.
- Tek PDF iki kez indirildi. Dosya ve Storage envanteri eşleşti. Yedekten çözülen 91.316 baytlık PDF'nin SHA-256 özeti aynıydı. Poppler bellekte boş olmayan sayfa üretti.
- [115](sinirli-kurtarma-115.md) için 14 başlık, 230 aktarım satırı, 230 öğrenci sonucu ve on belirsiz aktarımın kurum, kademe ve işlem kimliği kümesi önceki arşivle aynı. Bir PDF bağlantısı ve üç Excel işareti korunuyor. Tür tahmini yapılmadı. LIMITED (2) beklenen sonuç.

## Yerel paket

Tarhan360-146-20261228-final.zip · 5.959.939 bayt · 8/8 dosya CRC ve içerik kontrolünü geçti. Yeni rastgele 32 baytlık anahtar ayrı, kullanıcı erişimiyle sınırlandırılmış yerel dizinde. ZIP kabuğu şifresiz, hassas üç dosya AES-256-GCM ile şifreli. Anahtar, yedek ve gerçek kimlikler Git dışında. Önceki arşiv ve anahtarı korundu. Yeni paketin ayrı harici kopyaları kullanıcı teyitli.

| Dosya | SHA-256 |
| --- | --- |
| ZIP | e4c44a896ea638976b8be8e0fffe34ce3cc7d96c2e1d2a604da7ccc52ece9631 |
| backup.t360 | adcd3272c1125e316d680315f58f92f5a0c4604db64e6c43ddf2a2043c4a93a4 |
| inventory.t360 | d1a9076d4f77120ee75de6e1023c02641a8f131cc39e00513528a7f1a532b86b |
| permissions.t360 | ab1b4e92121c5e8cb79a841052d10467a1bcac95c50324d2ece1c0f98c47f0da |

## Prova

Node 22.22.0 ve PGlite 0.3.15 kullanıldı. Paket doğrulayıcısı geçti. Ayrı anahtarla restore.cjs --legacy-isolated yordamı 51 tablo, 5.678 satır, 202 işlev, 48 politika ve bir PDF doğruladı. [Birleşik test](../database/release/check-146-combined.mjs) artık yeni an için bağımsız envanterdeki her tabloyu sayı ve içerik özetiyle sınar. Eski prova varsayılanı korunur.

1. İleri sıra 20261226193000 → 20261227094000 → 20261227100500 → 20261227103317 → [20261228223000](devirsiz-gecis-146.md) → 20261228163900. Kısıtlı yerel postgres rolüyle 202 işlevden 217'ye geçildi. 111 yabancı anahtar, haftalık planlar, sınav analizi, iki kademede 8/8 ödev ve kaynak senaryosu geçti.
2. [Kalıcı paket](geri-donus-paketi-146.md) ile 6 → 4 → 3 → 2 → 1 geri alındı. Beşinci düzeltme kaldı. 213 işlevli hedef ve yeniden uygulama doğrulandı. Gerçek kopyada DIRECT_074 işareti yoktu. İki kademedeki sentetik işaretler geri dönüşü durdurdu. Bağımlılık, izin sapması, kesinti ve ikinci uygulama korumaları geçti.
3. [Önceki sürüm API testi](onceki-surum-146.md) yeni ve beşinci geçişin korunduğu şemada 12/12 geçti. Tam ters sıra 202 işlevli başlangıcı geri getirdi ancak 12/12 yazma yeniden 42501 verdi. Tam geri dönüş sonrasında bu işlemleri açma.
4. Her iki atomik tur sonunda satır içerikleri ve başlangıç izinleri korundu. 2.780 etkin izin ve 11 sütun izni eşleşti. [Yerel eşleştirmede](izin-provasi-146.md) 1.050 açık izin kaydına göre 80 eksik ve 20 ek gösterim farkı sürüyor. Kaynaklar arasında bu fark yok. Sentetik işlemler geri alındı.

## Yayın sınırı

Yazmalar durdurulmadı. Bu sonuç sonraki değişiklikleri kapsamaz. Paket değişirse harici kopya teyidini yenile. İzinli bakım aralığında yazmaları durdurup bekleyen işlemleri boşalt. [Yayın koşullarına](yayin-hazirligi-146.md) göre gerçek yürütücüyü, 074 korumasını, kesim anının yedeğini ve veri güncelliğini doğrula. Fark varsa yeni yedekle provayı tekrarla. Gerçek tarayıcı, canlı eşzamanlı yük ve dağıtım bu turda sınanmadı. Yayın için ayrıca onay gerekir.

## 29 Aralık 2026 · Sonraki kontrol

[156 · Kurtarma hazırlığı](kurtarma-156.md) · 28 Aralık tarihli iki 146 paketinin doğrulayıcıları ayrı anahtarlarla 0 döndürdü. Bu turda yalnız 150 geri yüklendi.
