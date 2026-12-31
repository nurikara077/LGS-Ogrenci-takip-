# 163 · Haftalık Programım

29 Aralık 2026 · Yerel staging · 4b7f2bc üzerindeki çalışma ağacı

## Kart ve plan

StudentSchoolPortal.tsx içindeki kart okulun güncel pazartesi–pazar aralığını açar. Daha önce başka bir haftaya gidilmiş olsa da karttan dönüşte bu hafta ve planın üst kısmı gösterilir. Planda Önceki ve Sonraki ile tarih aralığı ve özet birlikte değişir.

- Kart ve plan özeti aynı weeklyPlan sonucunu kullanır. Birkaç güne yayılan ödev, kimliğiyle bir kez sayılır. Ayrı paket parçaları ayrı görevlerdir. Kontrol hatırlatması tek başına görev sayılmaz.
- Tamamlanan sayı yalnız öğretmen onaylı (VERIFIED) görevlerdir. Teslim edilmiş ama onay bekleyenler toplamda kalır.
- Program haftanın gelecek günlerini de içerir. İlerleme kartındaki dönem bugüne kadar verilen ödevlerle sınırlıdır.
- Boş haftada kartta “Bu hafta görev yok.” görünür. Yükleme ve hata durumları sıfırdan ayrı gösterilir. 500 kayıt aşılırsa mevcut haftalık sayfalama kullanılır.

## Yerel doğrulama

- scope-transitions-133.browser.test.ts içinde 28 Aralık–3 Ocak haftası için üç güne dağıtılmış onaylı görev, onay bekleyen teslim ve pazar görevi toplam 3 görev ve 1 onay verdi. Önceki haftadan kalan kontrol hatırlatması ek görev oluşturmadı. Sonraki hafta 1 görev ve 1 onay çıktı. Boş hafta ve 501 görevli hafta da sınandı.
- 9 dosyada 65 ilgili test ve TypeScript geçti. Kaydırma düzeltmesinden sonra ön yüz yeniden derlendi ve 163 senaryosu tekrarlandı. Tam regresyon paketi çalıştırılmadı.
- Chromium 156 üzerinde ortaokul ve lise, 320, 390, 768 ve 1440 px, dolu ve boş hafta olmak üzere 16 görünüm sınandı. Kart ile plan eşleşti. Plan üstten açıldı. Yatay taşma, konsol veya sayfa hatası görülmedi.
- Yalnızca yerel sentetik veriler kullanıldı. Canlı sistem ve kalıcı veritabanına bağlanılmadı. Sırada 164 var.
