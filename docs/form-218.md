# 218 · Çalışma formundan ayrılma

1 Ocak 2027 · [Görev planı](../TASKS.md#plan-212)

[Öğrenci portalı](../src/components/student/StudentSchoolPortal.tsx) açılıştaki soru, süre, sayfa, doğru, yanlış, boş ve not değerlerini formdaki değerlerle karşılaştırır. Değişiklik varsa öğrenci kaydetmeden ayrılmayı onaylar veya formda kalır. Başlangıç değerlerine dönünce uyarı kalkar. Kayıt başarılı olduğunda form doğrudan kapanır.

[Geçmiş yönetimi](../src/hooks/usePortalHistory.ts) öğrenci ayrılmayı reddederse aynı geçmiş konumuna döner. Menü, Vazgeç, Yenile, farklı ödev, kademe ve çıkış işlemleri aynı kararı kullanır. Belgeden ayrılma uyarısı tarayıcının desteğine bağlıdır. Taslak kalıcı depoya veya geçmişe yazılmaz. Onaylanan profil değişiminde silinir.

## Yerel doğrulama

[Chromium testleri](../src/tests/scope-transitions-133.browser.test.ts) sentetik verilerle yapıldı. Düzeltme öncesinde Geri, Kaynaklar ve Vazgeç için üç test de uyarı verilmediğini gösterdi. Sonrasında yedi hedefli senaryo geçti.

- Her üç yolda boş form, değişiklikten sonra kalma, ayrılma ve ilk değerlere dönüş sınandı.
- Hazır sayfa aralığı uyarı vermedi. Değiştirilen aralık Yenile ve başka ödeve geçiş reddedilince korundu.
- Kademe geçişi reddedilince not korundu. Onaylanınca diğer kademenin formu boş açıldı.
- [214](teslim-214.md) kapsamındaki iki tekrar deneme senaryosu geçti.

Öğrenci portalı, önizleme ve çalışma dönemleri için 21 test geçti. TypeScript kontrolü ve üretim derlemesi başarılı. SQL değişikliği veya uzak öğrenci kaydı işlemi yapılmadı. Fiziksel telefonda denenmedi. Sırada 219 var.
