# 134-A · Öğretmen ve öğrenci test sayaçları

27 Aralık 2026 · Staging kabulü tamamlandı. [134 bulgusu](kaynak-takibi-134.md) kapandı.

[20261227103317](../supabase/migrations/20261227103317_teacher_catalogue_test_count.sql) yalnızca öğretmen kaynak okuyucusundaki tamamlanan test sayısını değiştirir. Ödev ilerlemesi ve bağımsız çözüm aynı öğrenci, kurum, kademe ve kitapta yayımlı test kimliği üzerinden UNION ile birleşir. Bağımsız çözümün sürümü güncel testle eşleşmelidir. Mevcut ödev ve çalışma kaydı kontrolleri korunur. Soru, süre, onay ve sayfa hesapları değişmedi.

## Kabul

[Kaynak kapsamı testi](../tests/sql/teacher-school-access/resource-scope.sql) iki öğrenciyle hem 8. hem 9. sınıfta çalıştırıldı. Öğrenci kitap aramasındaki tamamlanma işareti öğretmen kitap sayısıyla karşılaştırıldı.

| Senaryo | İlk öğrenci | İkinci öğrenci |
| --- | --- | --- |
| Çözüm yok | 0/1 | 0/1 |
| Bağımsız çalışma | 1/1 | 0/1 |
| Yalnızca ödev | 1/1 | 0/1 |
| Bağımsız çalışma ve aynı testin ödevi | 1/1 | 0/1 |

Eski okuyucuyla yerelde bağımsız çözüm kontrolü başarısız oldu. Staging’de ilk denemede doğrudan ödev ekleme korumaya takıldı ve geri alındı. Son test normal öğretmen atama ve öğrenci teslim işlevleriyle geçti. Her senaryo ayrı geri alındı. Yalıtılmış PGlite şemasında eksik varsayılanlar ve çalışma/ilerleme birincil anahtarları tamamlanarak iki SQL testi geçti. 16 dosyada 83 Vitest testi geçti. Tarayıcıda oturum açılmadı.

## Kayıt koruması ve geri dönüş

Staging öncesi ve sonrası 11 öğrenci, 47 ödev, 26 çalışma, 7 ödev test ilerlemesi ve 0 bağımsız çözüm kaydı. Sentetik kurum kalmadı. İşlev izinleri, SECURITY DEFINER ve boş search_path korundu. Canlıya erişilmedi.

Geri dönüş yalnızca onaylı hedefte ve yeni sorgu tek kez eşleşiyorsa yapılır. Geçiş dosyasının kopyasında string_to_array kontrolünde previous yerine revised kullan, EXECUTE satırında replace(definition, revised, previous) çalıştır. Yeni sürümlü geçiş olarak uygula ve yetkileri karşılaştır. Yerelde geri dönüş ve tekrar uygulama sınandı. Geri dönüş bağımsız çözümleri öğretmen sayacından çıkarır, kayıtları silmez.
