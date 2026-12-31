# 208 · İşlevsel ve görsel regresyon

31 Aralık 2026 · [553 kontrol ve 40 grup](kanit-208.md) · [Gezinme bulguları](gorsel-gezinme-207.md)

## Sonuçlar

Yalıtılmış kopyada src ve api altındaki TS, TSX ve CSS dosyaları test öncesi proje ile karşılaştırıldı. Fark yoktu. Yerel Chromium'da oturum ve API yanıtları sentetiktir. Dış ağ istekleri engellendi. Canlı sistem, veritabanı ve uygulama davranışı değiştirilmedi.

| Rol | Ortaokul çekimleri | Lise çekimleri | Toplam alt ekran dönüşü |
|---|---:|---:|---:|
| Öğrenci | 12 | 12 | 20 |
| Öğretmen | 18 | 18 | 32 |
| Yönetici | 20 | 20 | 36 |

390×844 ve 1440×900 boyutlarında her rol ve kademe için ayrı oturum kullanıldı. Gözlenen kademe alanlı istekler seçilen düzeyle eşleşti. 88 alt ekranın tamamında uygulama içi dönüş doğrulandı. Son turda sayfa hatası, açık hata uyarısı veya belge genişliğini aşan sayfa görülmedi. Tarayıcı geçmişi ve 320 px sorunları bu sonuçla kapanmaz.

Lise öğretmeni için sentetik sınıf ve varsayılan kademe düzeltildi. Lise yönetici sınav raporu ilk denemede sınıfta bir öğrenci varken toplam sıfır geldiği için reddedildi. Önce boş sınıf listesi, ardından bir öğrenci ve sıfır sonuçla tutarlı örnek doğrulandı. Uygulamadaki sayı denetimi korundu.

## Görsel kanıt

gorsel-208.zip içindeki index.html ile 100 güncel görüntü ve karşılaştırmaları açılır. M ortaokul, H lise anlamına gelir. Dosya adında ekran kodu ve genişlik bulunur. RGB kanallarında 16 birimden büyük farklar sayıldı.

- 50 ortaokul çekiminin 40’ı 207 ile eşleşti. Farklı 10 görüntü öğretmen paneline ait. Bu tur tek kademe erişimiyle çalıştığından iki kademe seçicisi yok. 390 px öğretmen ana ekranında %27,89 fark görüldü.
- Öğrenci ve öğretmen lise ana panellerinin dört çekiminde 155 lise referansları kullanıldı. Diğer 46 lise çekiminde aynı ekranın 207 ortaokul görünümü kullanıldı. Bu 46 karşılaştırma yalnız kademeler arası düzen incelemesidir. Lise için birebir geçmiş sürüm onayı sayılmaz.
- 206 ve 207’de kaydedilen küçük dokunma hedefleri, öğretmen açılış kayması ve tarayıcı Geri davranışı açık.

## Otomatik testler

İlk tam Vitest koşusunda 213 dosyada 2.055 testin 2.053’ü geçti. İki test güncellendi.

1. module-scroll-consistency eski bağımlılık listesini arıyordu. Mevcut rol ve kademe yönetimi bağımlılıkları da beklenen listeye alındı. Bu test kaynak yapısını kontrol eder.
2. school-sitting-ranks, yalnız matematik içeren TYT sonucunu sıralamaya sokmaya çalışıyordu. Dört bölümlü örnek kullanıldı. Eksik TYT’nin belge puanı varken dahi dışlanması için ayrı test eklendi.

Dört ilgili dosya yeniden çalıştırıldı ve 40/40 geçti. İlk koşudaki diğer 209 dosya ile birlikte son sonuçlar 2.056 geçen testtir. Tam paket ikinci kez çalıştırılmadı. testler-208.csv her testin hangi koşudan geldiğini gösterir.

Geçici kökteki ölçüm betikleriyle ilk TypeScript çalıştırmasında JSX çözümlemesi başarısız oldu. Projede bulunmayan kök CJS yardımcıları, dist ve node_modules doğrudan girdi dışında tutularak proje ayarlarıyla tsc --noEmit geçti. Proje tsconfig dosyası değişmedi.

## Kapsam sınırı

153 ve 154 kaynak bağlantılarının 553/553’ü aynı sırada ve eski satır mevcut. Güncel dosyalarda 484 başlangıç satırı eşleşti, 36 çoklu aday, 5 değişen satır ve 28 kaldırılmış bileşen satırı kaydedildi. Satır eşleşmesi eski uygulama kodunu da kapsar. Portalda aynı işlevin etkin olduğunu tek başına göstermez. 40 grupta test dosyaları, alt detay ve stil satırlarında ilgili önceki kayıtlar bağlandı. 553 ayrı kullanıcı etkileşimi yürütülmedi.

[209 · Yalıtılmış karşılaştırma](yalitilmis-kontrol-209.md)

[210 · Staging kabul durumu ve açık riskler](staging-kabul-210.md)
