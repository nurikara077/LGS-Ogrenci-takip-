# 213 · Alt ekran yükleme hatasından dönüş

1 Ocak 2027 · [Görev planı](../TASKS.md#plan-212)

Önceki sürümde öğretmen raporlarının JavaScript dosyası engellendiğinde genel PanelBoundary yalnızca sayfayı yeniden yüklemeyi öneriyordu. İlk uygulama açılışının ve genel hataların mevcut koruması devam ediyor.

[PanelRecovery](../src/components/common/PanelRecovery.tsx) başarısız alt ekranın yerine üç seçenek sunuyor. Tekrar dene aynı ekranı açar. Ana menüye dön ilgili panelin başlangıcına götürür. Sorun devam ederse kullanıcı sayfayı kendisi yenileyebilir. Başarılı dosyalar korunur. Başarısız React.lazy bileşeni hata görünümü ekrana geldikten sonra değiştirilir. Kendiliğinden istek veya sayfa yenileme döngüsü başlatılmaz.

## Kanıt

- [Tarayıcı testi](../src/tests/panel-recovery-213.browser.test.ts) aynı belgede iki engellenmiş yüklemeyi, arada menüye dönüşü ve üçüncü istekte başarıyı doğruladı. Her açma girişimi bir istek üretti.
- Yerel üretim derlemesi ve sentetik hesaplarla Chrome testinde her ekran için dosya iki kez engellendi. Önce menüye dönüldü. Ekran tekrar açıldıktan sonra engel kaldırılıp Tekrar dene seçildi. Hata görünümünde yatay sayfa taşması yoktu.

| Rol | Genişlik | Başarılı dönüş |
| --- | ---: | --- |
| Öğretmen | 320 px | Raporlar → Analiz ve Raporlar |
| Öğrenci | 390 px | Sınavlar → Net gelişimi |
| Yönetici | 390 px | Öğretmenler → Kademe ve branş atamaları |

Vitest 7 dosyada 47/47 geçti. TypeScript ve üretim derlemesi başarılı. 500 kB paket uyarısı sürüyor. Tam paket, fiziksel cihaz, diğer tarayıcılar ve gerçek hesaplar sınanmadı. Eski dağıtımın dosyası artık sunulmuyorsa sayfayı yenilemek gerekebilir. SQL ve yetki kuralları değiştirilmedi.

Sıradaki görev 214 · Öğrenci tesliminde kayıp yanıt.
