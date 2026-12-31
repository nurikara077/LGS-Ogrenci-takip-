# 181 · Ders ve branş dağılımı

30 Aralık 2026 · Yerel doğrulama

Öğretmen → Öğrencilerim → Öğrenci detayı → Ders ve branş dağılımı

Yeni sekme, oturumdaki öğretmenin yetkili dersleri için haftalık görev sayısını, soru hedefini, çözülen soruları, oranı, süreyi ve planlanan kaynakları gösterir. Eski örnekteki sabit öğretmen ve sınıf isimleri kullanılmaz. Öğretmene başka bir öğretmenin ayrıntılarını açan bağlantı verilmez.

## Ölçüm ve erişim

- Hedef bu haftaya planlanan ödevlerden, gerçekleşen sayı pazartesiden bugüne kadar yapılan ve öğretmenin yetkili ödevlerine bağlı çalışmalardan hesaplanır. Bir ödeve bağlı iki çalışma hedefi iki kez artırmaz.
- Serbest çalışmalar ve ders kimliği görevle çelişen kayıtlar dağılıma katılmaz. Bu nedenle genel çalışma raporuyla fark olabilir. Hedefi olmayan derste yüzde gösterilmez.
- Yeni işlem yalnızca öğrenci kimliği alır. Kurum ve öğretmen oturumdan belirlenir. Sorgu kademe ve öğrenci erişimini denetler. Öğretmen sahipliği ve ders kimliği doğrulandıktan sonra yalnızca toplu sonuçlar döner.
- Yetki kaybı, boş liste ve yeniden deneme ayrı ele alınır. Günlük kayıtlar ve haftalık özet sekmeleri korunur.

## Aynı öğrenciyle yerel SQL deneyi

| Öğretmen | Ders | Hedef | Çözülen | Oran |
| --- | --- | ---: | ---: | ---: |
| A | Matematik | 80 | 60 | %75 |
| A | İngilizce | 0 | 0 | Hedef yok |
| B | Fen | 100 | 90 | %90 |
| C | Matematik | 40 | 12 | %30 |

Geçici PGlite veritabanında sentetik tablolarla projenin gerçek öğrenci, ödev hedefi, görünür görev ve çalışma sorguları kullanıldı. Kademe izin listesi, kaynak izinleri ve onay yardımcısı örnek işlevlerle sağlandı. Aynı branşta A ve C birbirlerinin çalışmalarını görmedi. A'nın matematik ataması kaldırılınca yalnızca İngilizce kaldı. Tüm atamalar kaldırılınca sorgu reddedildi. Farklı öğrenci, yanlış kademe ve doğrudan kullanıcı rolü ile çağrı da reddedildi.

18 dosyada 153 hedefli test, derleme ve tip kontrolü geçti. Derlenmiş CSS ile 320, 390, 768 ve 1440 piksel genişliklerde dört ek tarayıcı kontrolü geçti. Ekran görüntüleri sentetik verilerle hazırlandı. Tüm proje testleri çalıştırılmadı.

## Uygulama ve geri dönüş

[SQL dosyası](../supabase/migrations/20261230220000_teacher_subject_distribution.sql) yalnızca geçici veritabanında denendi. Uygulama öncesinde öğretmen ödev ve rapor işlevleri bulunmalıdır. SQL kurulmadan sekme dağılımı yükleyemez. Geri dönüşte önce sekme ve API değişikliklerini geri alın. Ardından bu sürümün public.education_teacher_subject_distribution ve education_private.teacher_subject_distribution işlevlerini sırasıyla kaldırın. İki işlevin parametre türleri text, text, public.education_level, text şeklindedir. Veri tabloları değişmedi.

Yerel staging çalışma ağacında hazırlandı. Commit, GitHub gönderimi, test sitesi veya canlı site yayını yapılmadı. 151 bağımsız olarak açık. Sıradaki 182. görev yetkili işlem geçmişi ve denetim izleridir.
