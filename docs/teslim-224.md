# 224 · Teslim inceleme sırasında konumu koru

1 Ocak 2027 · [Görev listesi](../TASKS.md#plan-212)

Öğretmen, **Ödevlerim** ekranında öğrenci adını arayıp **Kontrol bekleyen** filtresini seçtiğinde liste zaten doğru sırayla geliyordu. İlk Chromium denemesinde aşağıdaki bir satırdan **Kontrol / yönet** açılınca panelin üst kenarı görünür alanın yaklaşık 2.300 piksel yukarısında kaldı.

## Listeye dönüş

- [Ödev listesi](../src/components/teacher/TeacherSchoolHomeworkPreview.tsx) seçilen düğmenin konumunu bellekte tutar. [İnceleme paneli](../src/components/teacher/TeacherSchoolHomeworkManagement.tsx) açılınca görünür ve klavye odağını alır.
- Kapat, üst menüdeki Geri veya tarayıcıda geri ile filtreler ve mevcut sıralama korunur. Liste yenilenmişse düğme yeniden bulunur. Kayıt artık görünmüyorsa önceki kaydırma mesafesi kullanılır. Erişim hatasında eski liste geri getirilmez.
- [Öğretmen portalı](../src/components/teacher/TeacherSchoolPortalPreview.tsx) kademe değişiminde incelemeyi kapatır ve listeyi sıfırlar. [Gezinme geçmişine](../src/hooks/usePortalHistory.ts) yalnızca oturuma ait rastgele anahtar ve sıra numarası yazılır.

## Doğrulama

[Chromium senaryosu](../src/tests/scope-transitions-133.browser.test.ts) 390 × 760 görünümde iki öğrenciye ait 42 sentetik ödev kullanır. Üç dönüş yolunda da öğrenci araması, etkin filtre, bütün başlıkların sırası, klavye odağı ve satır konumu (2 pikselden az fark) kontrol edilir. Tarayıcıyla dönüş öncesinde liste yeniden alınır. Panel açıkken ortaokuldan liseye geçildiğinde eski satır ve seçimler temizlenir.

33 hedefli test geçti. Gerçek öğrenci hesabıyla işlem yapılmadı. SQL, uzak veritabanı ve canlı yayın kapsam dışındadır. Sırada 225 var.
