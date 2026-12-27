# 127 · Sınıf ve kurum sıralamaları

27 Aralık 2026 · [Staging 2a08857](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/2a08857ff4a243b86a74e4d620ab68386254d5fb) · Testte tamamlandı

## Sonuç

LGS, TYT, AYT ve YDT için net sırası ile LGS, TYT, SAY, EA, SÖZ ve DİL belge puanı sıraları ayrı hesaplandı. Yönetici her kademede yalnız o kademenin sınava giren beş öğrencisini gördü. Öğretmenin yetkisi A şubesiyle sınırlıydı ve listesine B şubesinden öğrenci girmedi. Tümü seçeneği yetkili kapsamı gösterir.

## Tekrar edilebilir örnek

Her kademede aynı tarih ve başlıkla A şubesinde dört, B şubesinde bir sentetik katılımcı kullanıldı. AYT örneğinde yalnız matematik testi girildi. Diğer kademedeki öğrencilere ayrı kimlikler verildi.

| Katılımcı | Net | LGS, TYT, SAY veya DİL puanı | EA | SÖZ |
| --- | ---: | ---: | ---: | ---: |
| A1 | 10 | 470,00001 | 450 | 440 |
| A2 | 13 | 450 | 470 | 440 |
| A3 | 13 | 450 | 430 | 470 |
| A4 | 16 | 430 | 450 | 420 |
| B1 | 8 | 410 | 490 | 400 |

- A şubesinde net birincisi A4, SAY birincisi A1, EA birincisi A2, SÖZ birincisi A3 oldu. Tüm ölçütlerde dereceler 1, 2, 2, 4 olarak hesaplandı.
- Kurum EA listesinde B1 ilk sıraya geldi. Dereceler 1, 2, 3, 3, 5 oldu. Diğer listelerde 1, 2, 2, 4, 5 görüldü. B şubesi tek başına seçildiğinde her tabloda B1 birinci oldu.
- Yönetici raporunda Tümü → A → B → Tümü geçişinde her öğrencinin adı ve derecesi kontrol edildi. Öğretmen raporunda yetkili öğrenci listesi aynı kontrollerden geçti. Kademeler ayrı rapor oturumlarında sınandı.

## Kanıt ve sınırlar

- 17 dosyada 120 hedefli test geçti. Eksik ve geçersiz belge puanı, kayıtlı sıfır, mükerrer katılım ve farklı test kümeleri de sınandı.
- Test şeması salt okunur alındı. Bellekte 50 tablo, 216 işlev ve 73 politikayla boş kopya oluşturuldu. Analiz ve sınav erişimi SQL testleri ile dört sınavın 16 kapsam karşılaştırması geçti. İşlemler geri alındı. Kurum, LGS ve YKS sonuçları ile belge puanı tabloları tekrar boştu.
- Yerel Chrome’da gerçek rapor bileşeni sentetik SQL yanıtlarıyla çalıştırıldı. Altı puan ve dört net tablosu beş görünümde kontrol edildi. 50 karşılaştırmanın tamamı geçti.
- Sabit test adresinde 2a08857 READY görüldü. Uzak kullanıcı oturumu, tam test paketi, derleme ve canlı kontrolü yapılmadı. Kod, uzak veritabanı ve mevcut kayıtlar değiştirilmedi.
