# 223 · Atama öncesi alıcı özeti

1 Ocak 2027 · [Görev listesi](../TASKS.md#plan-212)

[Öğretmen ödev formunda](../src/components/teacher/TeacherSchoolAssignmentForm.tsx) **Ödevi ver** düğmesinin hemen üzerinde Gönderim özeti bulunur. Kademe, sınıf veya bireysel öğrenci, ders, kapsam, öğrenci sayısı, başlangıç ve teslim tarihleri gösterilir. Konu ve test ödevinde kontrol tarihi de yer alır. Ayrı bir onay adımı eklenmedi.

## Alıcı sayımı

- [191 ile doğrulanan öğrenci listesi](odev-alicilari-191.md) kimliğe göre benzersizdir. İsimleri aynı olan iki öğrenci ayrı sayılır.
- [Konu ve test ödevlerinde](odev-secenekleri-192.md) seçili testlerden en az birini henüz almamış öğrenciler sayılır. Seçili öğrenciler kapsamı dışındakiler toplama katılmaz. Daha önce bütün testleri alanların sayısı ayrıca gösterilir.
- Eski bir yanıt öğrenci bazında eksik test bilgisini içermiyorsa tam sınıf için seçilen kişi sayısı ve kesin alıcı sayısının doğrulanamadığı uyarısı gösterilir. Seçili grup için mevcut kapsam koruması sürer.
- Hedef veya kaynak değiştiğinde önceki özet kaldırılır. Boş öğrenci seçimi, geçersiz alıcılar ve boş test seçimi hem düğmede hem gönderim sırasında engellenir.
- Sunucunun [sınıf listesini doğrulaması](../supabase/migrations/20261225093000_selected_topic_recipients.sql) için istek seçilen tüm kimlikleri korur. [Kayıp yanıt sonrası tekrar](atama-215.md) aynı istekle yapılır. Yeni test alacak öğrenciler biliniyorsa tekrar ekranındaki isimler de bu grubu gösterir.

## Sentetik senaryolar

[Chromium testinde](../src/tests/scope-transitions-133.browser.test.ts) sınıf, seçili grup, başka sınıf, bireysel öğrenci ve kademe geçişleri sınandı. Üç öğrenciden ikisinin adı aynıydı. Boş grupta doğrudan form gönderimi yazma isteği üretmedi.

| Lise örneği | Yeni test alacak öğrenci |
| --- | ---: |
| İlk test A ve B, ikinci test B | 2 |
| İki test seçili, kapsam A ve C | 1 |
| Tüm sınıf, yalnız ikinci test | 1 |
| Seçili test yok | 0 |

Başlangıç 6 Ocak, teslim 10 Ocak, kontrol 12 Ocak 2027 olarak doğrulandı. Son gönderimde sınıftaki üç öğrencinin kimliği ve yalnız ikinci test sunucuya iletildi. Gerçek ödev atanmadı. SQL ve uzak kayıtlar değişmedi.

Yerelde 37 hedefli test ve sekiz Chromium senaryosu geçti. Özetin 320 piksel genişlikte kendi kutusuna sığdığı derlenmiş stillerle doğrulandı. TypeScript kontrolü ve üretim derlemesi geçti. Sırada 224 var.
