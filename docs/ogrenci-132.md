# 132 · Öğrenci paneli kabulü

27 Aralık 2026 · [Staging 3fbde21](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/3fbde2154928b92454bca16b39c6edb4b0d97632) · Testte tamamlandı

## Menü ve profil

Yerel Chrome’da ortaokul 390 piksel, lise 1280 piksel genişlikte sınandı. Ana Sayfa, Ödevler, Kaynaklar, Çalışmalarım, Haftalık Plan ve Sınavlar açıldı. Ad ve kademe ana sayfada, sınıf üst çubukta doğrulandı. Sınıfsız örnekte önceki sınıf gösterilmedi. Aktif profil yokken yeniden deneme ve iki kademe arasından profil seçimi geçti. Yenilemede farklı kullanıcı kimliğine sahip yanıt reddedildi. Eski ad ekranda kalmadı. Geçerli yanıtla tekrar giriş görünümü düzeldi.

## Ödev, kaynak ve haftalık plan

- Bekleyen, Tamamlanan ve Tümü filtreleri sonuçları ayırdı. Bekleyen sayfa ödevinde çalışma formu açıldı ve Vazgeç ile kapandı. Onaylanmış örnekte çalışma giriş düğmesi yoktu. Kitapta 3/20 sayfa, çalışmada 17 soru ve 23 dakika görüldü. Boş listeler de sınandı.
- 21–23 Aralık 2026 için günlük hedefler 1–3, 4–6 ve 7–9 oldu. Teslim 23 Aralık, kontrol 24 Aralık olarak tanımlandı. Kontrol kartı dördüncü gündeydi.
- Önceki haftaya geçince yedi günde de planlanmış ödev olmadığı gösterildi. Geri dönünce ödev yeniden geldi. 501 kayıtlı örnekte ana listede olmayan geçmiş ödev için 21 → 14 → 21 Aralık hafta sorguları doğrulandı. Tamamen boş profilin haftasında da yedi boş gün vardı.

## Sınav ayrıntıları

Yalıtılmış veritabanında oluşturulan 20 sınavın öğrenci yanıtları sonuç ve öğrenci kimliğiyle eşleşti. Her türden bir örnekte ders ve toplam doğru, yanlış, boş ve net hücreleri ile altı belge puanı alanı tarayıcıda karşılaştırıldı. LGS 58,33, TYT 86, AYT 105,25 ve YDT 54,25 net gösterdi. Lise tür filtresi ve boş sonuç iletisi geçti.

## Kapsam

21 dosyada 109 hedefli test, 10 SQL senaryosu ve ek sentetik sınav karşılaştırması geçti. Test şeması salt okunur alındı. Boş bellek kopyasındaki işlemler geri alındı. Tarayıcıda yalnız sentetik okuma yanıtları kullanıldı. Gerçek öğrenci hesabıyla oturum, tam test paketi, derleme ve canlı kontrolü yapılmadı. Sabit test adresinde 3fbde21 READY doğrulandı. Yalnız belgeler değişti.
