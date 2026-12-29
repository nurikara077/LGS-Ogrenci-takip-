# 092 · 066–067 öncesi ZIP ve çevrimdışı kurtarma

## 29 Aralık 2026 · Tamamlandı

Kullanıcı görevi yeniden başlattı. Aşağıdaki sonuçlar yerel tarihsel paket üzerinde doğrudan gözlemlendi. Harici ortamlardaki kopyalar ve ikinci bir fiziksel bilgisayar bu turda sınanmadı.

| Kontrol | Sonuç |
| --- | --- |
| Yenilenmiş ZIP | Paket oluşturulurken ayrı kaydedilen SHA-256 ile eşleşti. Şifreli temel kopya ayrıca 065 arşivindekiyle birebir aynı. |
| Bağımsız kurtarma | Yeni klasöre çıkarılan paketin kendi çalışma zamanı, bağımlılıkları ve ayrı anahtar kullanıldı. Kaynak depo, eski Windows profilinin DPAPI dosyaları ve uzak servisler gerekmedi. |
| Temel kopya | 51 tablo, 5.648 satır, 187 işlev ve 48 politika doğrulandı. |
| Şifreli fark | 057 geçişi ile bir oturum ve bir geçiş kaydı bellek içinde uygulandı. 51/51 içerik özeti ve 5.650 satır eşleşti. Oturum kullanılmadı. |
| İşlevler | İkinci kurtarmada 22 Aralık tarihli ayrı referansa göre 193/193 imza, gövde özeti ve sahip eşleşti. |
| Dosya | Tek PDF, 91.316 bayt. PDF başlığı, ETag, SHA-256 ve fark sonrası sınav bağlantısı doğrulandı. |

İlk turda paket doğrulayıcısı değiştirilmeden çalıştı. İkinci turda ayrı bir kontrol kopyası son işlevleri ve PDF bağlantısını da sınadı. Her iki çalıştırma üç PASS satırı ve sıfır çıkış koduyla bitti. İkinci turun referansı ilk kurtarmanın girdisi değildi.

Yalıtım süreç düzeyinde sağlandı. Node dosya okuma izinleri gerekli girdilerle sınırlandı, yazma ve alt süreç izni verilmedi. Ağ çağrıları süreç içinde engellendi. PGlite yalnız bellekte çalıştı. Bilgisayarın genel ağ ayarı değiştirilmedi. Açık veri dışa aktarılmadı. Canlı, main ve uzak veritabanları kullanılmadı.

Kapsam [066–067 öncesi uygulama verisidir](yayin-066-067.md). Sonraki kayıtları ve yönetilen hizmetin tamamını kapsamaz. Güncel kurtarma hazırlığı için [genel kapanış](kapanis-149.md) koşulları geçerlidir.

## Önceki karar ve doğrulama yönergesi

24 Aralık 2026 · Staging 682e42f · **Ertelendi. ZIP bütünlüğü ve anahtarla kurtarma doğrulanmadı.**

Kullanıcı yedek almadan devam edilmesini istedi. Yeni yedek alınmadı. Mevcut ZIP’e ilişkin sonuç gelmediği için aşağıdaki adımlar sonraya bırakıldı. Bu karar canlı erişimi, yayın veya yayın öncesi kurtarma koşullarından feragat yetkisi vermiyor. 093 önerisi, mevcut staging dosyalarından çevrimdışı SQL geçiş ve geri dönüş sırasını hazırlamak.

[091](kurtarma-hazirligi-091.md) sırasında kullanıcı ZIP ve anahtarın ayrı güvenli ortamlarda saklandığını teyit etti. 092 sırasında yenilenen ZIP’e ait ayrı SHA-256 kaydı ve paket yönergesinin de mevcut olduğunu bildirdi. Bu oturum Windows diskine ve harici ortamlara erişemiyor. Çalışma alanındaki iki ZIP tarayıcı test izidir. Yedek, anahtar ve paketle gelen fark doğrulayıcısı burada bulunmuyor. Mevcut kopyanın sağlamlığı ve anahtarın çalışması hakkında henüz yeni kanıt yok. Canlı bağlantısı, uzak SQL ve uygulama testi yapılmadı.

## 1. ZIP bütünlüğü

[Son yedek kaydındaki](yayin-066-067.md) yenilenmiş ZIP’i ve o ZIP oluşturulduğunda güvenilir bir yerde saklanan SHA-256 değerini kullan. 065 temel ZIP’inin özeti bu karşılaştırma için geçerli değildir. Bugün aynı dosyadan üretilen iki özeti karşılaştırma.

Windows’ta ağ bağlantısını kes. PowerShell’de aşağıdaki bloğu tek seferde çalıştır. Önce yerel ZIP yolunu, sonra eski kayıttaki yalnızca 64 haneli SHA-256 değerini gir. Bu adım anahtar istemez, arşivi açmaz ve dosya yazmaz.

```powershell
& {
    $zip = (Read-Host 'ZIP dosyasinin tam yolu').Trim().Trim('"')
    if ($zip -notmatch '^[A-Za-z]:\\.+\.zip$') { 'ZIP YOLUNU KONTROL ET'; return }
    $expected = (Read-Host 'Bu ZIP icin onceden kaydedilen SHA-256').Trim()
    if ($expected -notmatch '^[0-9a-fA-F]{64}$') { 'REFERANS GECERSIZ'; return }
    try {
        $actual = (Get-FileHash -LiteralPath $zip -Algorithm SHA256 -ErrorAction Stop).Hash
        if ($actual -eq $expected) { 'ZIP ESLESTI' } else { 'ZIP ESLESMEDI' }
    } catch { 'ZIP OKUNAMADI' }
}
```

Güvenilir referans eksikse veya sonuç ZIP ESLESTI değilse dur. Paketten program çalıştırma ve anahtarı kullanma. Özgün dosyaları koru. Kaynağı, paket sürümünü ve bağımsız kopyayı incele.

## 2. Anahtarla kurtarma

Yalnızca eşleşen, güvenilir ZIP’i çevrimdışı, yalıtılmış ve yeni bir klasöre tamamen çıkar. Paket yönergesinden temel yedeği ve şifreli farkı birlikte sınayan aracı belirle. Bu aracı kendi yönergesine göre ayrı 065 anahtarıyla yalnızca doğrulama modunda çalıştır. Araç veya fark bulunamazsa dur. Açık veri dışa aktarma, mevcut veritabanına yazma, eski oturumları etkinleştirme. Depodaki [065 aracı](../database/recovery/restore.cjs) tek başına farkı uygulamaz.

| Kontrol | Bu tarihsel paket için beklenen sonuç |
| --- | --- |
| Temel yedek ve şifreli fark | Anahtarla açıldı ve fark uygulandı |
| Veritabanı | 51 tablo özeti eşleşti, toplam 5.650 satır |
| İşlevler | 193 işlevin gövdesi ve sahibi eşleşti |
| Storage | Bir PDF, 91.316 bayt, sınav bağlantısı, ETag ve SHA-256 eşleşti |

5.648 satır ve 187 işlev yalnızca temel pakete aittir. Beklenen sayılar tek başına içerik doğrulaması sağlamaz. Eksik sonuçları açık bırak.

## 3. Sonuç kaydı

Yalnızca eşleşme durumu, farkın uygulanma sonucu, toplamlar ve hata varsa kişisel bilgi içermeyen kısa hata türünü bildir. Anahtar, özet, ZIP, ekran görüntüsü, tam günlük veya dosya yolu paylaşma. Kullanıcı tarafından bildirilen sonuç ile doğrudan gözlemlenen sonucu ayır. Bu tarihsel paket geçse de [090](yayin-kabul-090.md) kapsamındaki güncel yedek, hedef provası ve ayrı yayın onayı gerekir.
