# 193 · Haftalık planda günlük hedefler

31 Aralık 2026 · Yerel geliştirme

Öğretmen panelindeki **Haftalık Plan** ekranında öğrenci ve hafta seçildiğinde yedi günün her birinde soru ve süre hedefleri ile gerçekleşen çalışma ayrı satırlarda gösterilir.

- Soru ve dakika hedefleri haftalık raporla aynı şekilde ödevin başlangıç gününe bir kez yazılır. Çok günlük sayfa dağılımı ve kontrol hatırlatmaları hedefi çoğaltmaz. Hedef yoksa Belirlenmedi görünür.
- Eski test ödevlerinin kayıtlı süre hedefleri korunur. Hedef, gerçekleşen süreye eklenmez. Süre hedefi olmayan testlere varsayılan dakika atanmaz.
- Gerçekleşen sorular ve dakikalar çalışmanın gününe aittir. Eksik dakika, kayıtlı sıfır, çalışma kaydı olmayan gün ve gelecekteki gün ayrıdır. Kısmi sürelerde bilinen dakikaların yanında eksik kayıt sayısı yer alır.

## Veri ve geri dönüş

[SQL dosyası](../supabase/migrations/20261231095000_teacher_week_actuals.sql) mevcut yetkili hafta sorgusunu çağırır. İlk yanıta dailyStudy alanında pazartesiden pazara yedi gün ekler. Sonraki görev sayfalarında yeniden toplama yapılmaz. Çalışma geçmişinin 300 kayıtlık ayrıntı sınırı toplama uygulanmaz. Kurum, kademe ve öğrenci kapsamı portal_learning_study ile korunur. İstanbul tarihinden sonraki kayıtlar hariçtir. Eski yanıtta alan yoksa çalışma verisinin alınamadığı belirtilir, hedef ve ödevler korunur.

Yayın yapılmadı. Geri dönüşte public.education_teacher_weekly_preview işlevini önceki education_private.teacher_weekly_preview çağrısına döndürün. Ardından gerekiyorsa education_private.teacher_week_actuals(text,text,public.education_level,text,date) kaldırılabilir. Tablo veya eski görev kayıtları değiştirilmedi.

## Yerel kontroller

- Sentetik PGlite ile 29 Aralık 2025 – 4 Ocak 2026 haftasında 30 dakika test hedefi ve 27 soru, 12 dakika, 1 eksik süre kaydı doğrulandı. Pazar günündeki 301 kayıt eksiksiz toplandı. Yetki dışı öğrenci, silinen satır, başka öğretmen, sonraki hafta, geçersiz hafta başlangıcı ve gelecek hafta denetlendi.
- Tarayıcı testinde 40 soru ve 30 dakika hedef, 27 soru ve 12 dakika gerçekleşen çalışma, hedefsiz süre, 0 dakika, eksik süre, boş gün ve hafta geçişi denetlendi. Gün sırası ve eksik veri doğrulaması birim testine eklendi.
- 27 dosyada seçili 234 test, Vite derlemesi ve TypeScript kontrolü geçti. Derlenmiş CSS ile 320, 390, 768 ve 1440 pikselde yedi günlük özetler yatay taşma olmadan açıldı.
