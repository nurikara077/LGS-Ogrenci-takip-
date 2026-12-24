# 092 · 066–067 öncesi ZIP ve çevrimdışı kurtarma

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
