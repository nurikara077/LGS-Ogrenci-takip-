# 146 · Geçmiş sınav aktarımlarının işlem kimlikleri

28 Aralık 2026 · [Staging 09500b2](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/09500b2a089460b561de25c7f58de1f00254364a)

## Güncel sonuç · Gerçek iki arşiv karşılaştırıldı

Staging 935ad8f üzerinden scope-146.cjs çevrimdışı çalıştırıldı. Çıktı **MATCH 146/114: 10/10. LIMITED**, çıkış 2. Dört dosyanın beklenen SHA-256 değerleri ve şifreli envanterler doğrulandı. Adayların kurum, kademe ve aktarım kimliği kümeleri çift yönlü eşleşti. Aktarım başlıkları (14), aktarım satırları (230) ve öğrenci sonuçları (230) aynı sırada ve aynı içerikte. Kimlikler bellekte kaldı. Dosya türleri kanıtlanmadı. Bu sonuç yalnız bu iki veri anına ait. [Yayın değerlendirmesi](yayin-hazirligi-146.md) geçerlidir.

## Önceki inceleme

**Gerçek kapsam doğrulanamadı.** Çalışma alanında ve erişilebilir kayıtlı dosyalarda 146 ve 114 yedekleri ile şifreli envanterleri bulunamadı. Kullanıcının iki harici kopya teyidi geçerli. Gerçek kimlikler okunmadı. Canlıya, uzak veritabanına ve Storage’a erişilmedi.

## Sonraki yerel kontrol

153a350 sonrasında bu bilgisayarda 114 ve 146 paketleri bulundu. İki backup.t360 ve iki inventory.t360 SHA-256 özeti ilgili raporlarla eşleşti. İçerikler bu kontrolde açılmadı. Bu bulgu MATCH sonucu değildir.

## Kapsam kuralı

[İstisna taslağı](istisna-146.md) için aday küme yalnız doğrulanmış 146 paketinden türetilir. [Araç](../database/recovery/scope-146.cjs) güvenilir depo kopyasındaki [146](yedek-146.md) ve isteğe bağlı [114](yedek-114.md) raporlarından beklenen arşiv ve envanter özetlerini okur. Dosya özetleri, şifreli içerik ve yan envanter doğrulanmadan sonuç üretmez.

[Kurtarma denetimi](../database/recovery/restore.cjs) kapsam, sahip, dosya, satır ve sonuç ilişkilerini doğrular. Bu veri anında 14 etiketsiz başlık, 230 aktarım satırı, 230 sonuç, bir dosya bağlantısı ve dosyasız üç Excel düzeltme işareti beklenir. Yalnız türü ve ham PDF özeti boş, eşleşen dosyası ve Excel düzeltme işareti olmayan on başlık adaydır. Staging arşivindeki altı kayıt dahil edilmez.

On adayın kurum, kademe ve aktarım kimliği üçlüleri yalnız bellekte tutulur. Sabit arşiv ve sınıflandırma kuralı aynı kümenin yeniden elde edilmesini sağlar. İki paket verilirse çift yönlü küme eşitliği ve üç sınav tablosunun sıralı satır eşitliği de aranır. Herhangi bir farkta durulur. Yeni yedeklere otomatik istisna uygulanmaz.

## Yalıtılmış ortamda çalıştırma

Güvenilir staging depo kopyası ve Node.js yeterli. Paket klasörlerinde backup.t360 ile inventory.t360 bulunmalı. Anahtarlar ayrı ortamda kalmalı. Depo kökünden aşağıdaki yer tutucuları yalnız yerel dosya yollarıyla değiştir. Gerçek anahtarı komuta yazma. Araç ağ kullanmaz, paketten SQL çalıştırmaz, liste veya açık veri dosyası oluşturmaz.

```sh
node database/recovery/scope-146.cjs "KLASOR_146" "ANAHTAR_DOSYASI_146"
node database/recovery/scope-146.cjs "KLASOR_146" "ANAHTAR_DOSYASI_146" "KLASOR_114" "ANAHTAR_DOSYASI_114"
```

- İlk komut 146 kümesini belirler. Tarihsel karşılaştırma yapılmadığını belirtir.
- İkinci komutta MATCH 146/114 yalnız bu iki veri anındaki kimlik ve satır eşitliğini bildirir. İki durumda da LIMITED ve çıkış 2 beklenir. STOP ve çıkış 1 durumunda kapsamı onaylama.
- Sadece toplu sonucu, kullanılan sürümü ve doğrulama tarihini kaydet. Arşiv, anahtar, işlem kimliği veya kişisel veri paylaşma.

## Deneyler ve karar

Node 24.24.0 ve PGlite 0.6.4 ile geçici kopyada `node --test check-format.cjs check-146.cjs` çalıştı. 46 geçti, 0 başarısız, 0 atlandı. [Yeni test](../database/recovery/check-146.cjs) sıra değişimini kabul etti. Kimlik, kurum, kademe, puan, arşiv veya envanter farklılığını ve sayısı aynı kalan farklı kümeyi reddetti.

Ayrıca geçici sentetik raporlar ve şifreli paketlerle dört komut denemesi yapıldı. Tek paket sınırlı sonuç, eşleşen iki paket MATCH verdi. Yanlış anahtar ve aynı sayıda farklı adaylar STOP verdi. Çıktıda işlem kimliği görülmedi. Girdi dosyalarının özetleri çalıştırma öncesiyle eşleşti. Geçici dosyalar temizlendi.

İlk incelemede açık olan kimlik kapsamı yukarıdaki gerçek karşılaştırmayla bu iki paket için doğrulandı. Eşleşme sağlansa bile [kaynak tamlığı](kurtarma-kabulu-146.md), istisna kararı ve yayın onayı ayrı değerlendirilir. 115 ve 146 açık, 147 başlamadı.
