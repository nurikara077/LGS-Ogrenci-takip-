# 091 · Yedek ve geri yükleme hazırlığı

24 Aralık 2026 · Staging 2270c2b · **Değerlendirme tamamlandı. Güncel kurtarma doğrulanmadı.**

[090](yayin-kabul-090.md) sonrasında yalnızca depo geçmişi, kurtarma araçları ve erişilebilen dosya envanteri incelendi. Canlıya, main dalına veya uzak veritabanlarına bağlanılmadı. Anahtar içeriği okunmadı. Kayıtlar, yedekler ve uygulama değiştirilmedi.

## Hangi kopya neyi kapsıyor?

| Kayıt | Önceki provanın sonucu | Sınır |
| --- | --- | --- |
| [041](../DATABASE_CHANGES.md) · 21 Aralık | 51 tablo, 5.645 satır ve PDF | Aynı Windows profiline bağlı tarihsel kopya. |
| [056](yedek-056.md) ve [065](kurtarma-065.md) · 22 Aralık | 51 tablo, 5.648 satır, 187 işlev, 48 politika, bir PDF | Aynı verinin özgün ve taşınabilir biçimi. Ayrı anahtarla aynı cihazda kurtarıldı. |
| [066–067 öncesi](yayin-066-067.md) · 22 Aralık | 057 sonrası temel paket ve iki tabloya ait şifreli farkla 51 tablo, 5.650 satır, 193 işlev ve bir PDF doğrulandı. | Son belgelenen paket. Ayrı 065 anahtarı gerekiyor. 066–067 değişikliklerini ve sonraki kayıtları kapsamıyor. |

Son pakette PDF yeniden indirilmeden önceki dosyanın 91.316 baytlık içeriği ve bağlantısı kontrol edildi. Bu sonuçlar tarihsel karşılaştırma içindir. Güncel kayıt sayısı, dosya listesi ve yönetilen hizmet ayarları bu sayılardan çıkarılamaz.

## Erişim ve araçlar

- Erişilebilen çalışma alanı ve kayıtlı dosyalarda projeye ait kurtarma ZIP’i, şifreli yedek, doğrulama özeti veya ayrı anahtar tespit edilmedi. Yerel Windows diski ve harici ortamlar bu incelemeye açık değildi. Dosyaların kaybolduğu sonucu çıkarılamaz.
- 24 Aralık 2026 tarihinde kullanıcı, 066–067 öncesi yenilenen ZIP ile 065 anahtarının ayrı güvenli ortamlarda saklandığını teyit etti. Saklama ayrılığı kullanıcı beyanıyla doğrulandı. Ek ZIP kopyası, dosya bütünlüğü ve anahtarla açılabilirlik teknik olarak doğrulanmadı.
- [Dönüştürücü](../database/recovery/pack.cjs) her paketlemede yeni anahtar oluşturuyor. Eski anahtarı yeniden üretmek için kullanılmamalı. Mevcut dosyaları koru. Anahtarı, yedeği veya kişisel verileri sohbete ve Git deposuna ekleme.
- [065 doğrulayıcısı](../database/recovery/restore.cjs) 9b70e87 sonrasında değişmemiş. Tek backup.t360 dosyasını okuyor ve tam bir Storage nesnesi ile bir PDF bekliyor. Yenilenen ZIP’in şifreli farkını tek başına uygulamıyor. 5.648 satırlık başarı, 5.650 satırlık paketi doğrulamaz. Yeni yedekte dosya sayısı farklıysa tüm dosyalar için doğrulama hazırlanmalı.

## Kurtarma kabulü için gereken kanıt

1. En yeni ZIP, kendi bütünlük kaydı, paketle gelen fark doğrulayıcısı ve ayrı 065 anahtarı erişilebilir olmalı. Temel dosyayı ve farkı birlikte koru. Doğru sürümün bütünlük kaydı yoksa bunu açık bırak.
2. Güvenli bağımsız kopyayı ve ayrı saklanan anahtarı doğrula. Kopyanın bütünlüğünü güvenilir kaynak kaydıyla karşılaştır. Eşleşmezse dur. Özgün dosyaların üzerine yazma.
3. Uzak bağlantısız, yalıtılmış ortamda paket sürümüne uygun doğrulayıcıyı kullan. Tarihsel kopyanın tablo özetleri, işlevler ve sahipleri, dosya içeriği ve sınav bağlantısını ilgili satırla karşılaştır. Yalnızca sürüm, toplamlar ve başarı durumunu kaydet. Eski oturumları etkinleştirme.
4. Yeni yayın öncesinde ayrıca yetkilendirilmiş güncel veritabanı ve Storage yedeği, bağımsız kopya ve yalıtılmış geri yükleme gerekir. Güncel kaynakla kayıt, şema, yetki ve dosya eşleşmesi sağlandıktan sonra [090 geçiş planını](yayin-kabul-090.md) kopyada prova et. Eski yedekle başarılı prova bu adımı kapatmaz.

Gerçek paket ve anahtar erişilebilir olmadığından yeni geri yükleme yapılmadı. Önceki biçim ve uygulama testleri tekrarlanmadı. 058 açık. **092 önerisi** yenilenen ZIP’in bütünlüğünü ve ayrı anahtarla geri yüklemeyi paketin kendi fark doğrulayıcısıyla çevrimdışı sınamak. Yayın ayrıca açık onay gerektirir.
