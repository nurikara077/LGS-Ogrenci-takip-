# 235 · Sürüm kabul raporu

2 Ocak 2027 · [212–235 planı](../TASKS.md#plan-212) · [İncelenen staging sürümü](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/8db65a1)

**Karar — Teknik inceleme tamamlandı. Canlı yayın bekliyor.** [Genel CI](https://github.com/nurikara077/LGS-Ogrenci-takip-/actions/runs/53272039822) 224 dosyada 2.130 testi, tip denetimini ve derlemeyi geçti. [Yalıtılmış kontroller](https://github.com/nurikara077/LGS-Ogrenci-takip-/actions/runs/53272039820) başarılı. Aşağıdaki görev sonuçları kendi raporlarındaki test koşullarıyla sınırlıdır.

## Görev sonuçları

| Kanıt | Doğrulanan davranış |
| --- | --- |
| [212](oturum-212.md) | Yanıtsız oturum isteği iptal ediliyor. Yeniden denemede doğrulama öncesi panel kapalı kalıyor. |
| [213](panel-213.md) | Alt ekran yükleme hatasında kullanıcı tekrar deneyebiliyor veya panele dönebiliyor. |
| [214](teslim-214.md) | Kayıp teslim yanıtının aynı kimlikle tekrarı tek kayıt verdi. İçerik değişirse istek reddedildi. |
| [215](atama-215.md) | Tekrar gönderimde 7 ödev ve 7 bildirim sabit kaldı. Geçersiz parçada paket geri alındı. |
| [216](yetki-216.md) | Yönetici raporu odağa dönüşte yetki kapsamını yeniden denetliyor. |
| [217](ci-217.md) | Staging gönderimi ve çekme isteği için belge, test, tip ve derleme kontrolleri etkin. |
| [218](form-218.md) | Dolu öğrenci formundan Geri, Kaynaklar ve Vazgeç ile ayrılmadan önce uyarı çıkıyor. |
| [219](takvim-219.md) | Bugün ve haftalık plan okul tarihini kullanıyor. Gece yarısını geçen açık ekran elle yenilenmeli. |
| [220](hafta-220.md) | 501 ödevli haftada ikinci sayfa hatası kısmi toplam göstermedi. Yeniden denemede hafta korundu. |
| [221](sinav-221.md) | Sınav karşılaştırması tür, ders ve soru sayısı eşleşen görünür sonuçlarla sınırlı. |
| [222](bildirim-222.md) | Öğrenci ve öğretmen bildirimleri ilgili kayda yönlendiriliyor. Erişim kapsamı korunuyor. |
| [223](alici-223.md) | Gönderim öncesi özet, seçilen kapsamda uygun alıcıları sayıyor. |
| [224](teslim-224.md) | Üç dönüş yolunda filtre, sıra, kaydırma ve odak korundu. Kademe değişiminde seçim temizlendi. |
| [225](odev-durumlari-225.md) | 10 satırda 2 onaylı, 3 kontrol bekleyen, 3 aktif ve 2 gecikmiş ödev ayrıştırıldı. |
| [226](kaynak-arama-226.md) | Türkçe karakter ve yayıneviyle izinli kitaplar arandı. Ayrı yazar alanı yok. |
| [227](adas-ogrenci-227.md) | Adaşlar sınıf, şube ve maskeli numarayla ayrıldı. Belirsiz eşleşme otomatik kaydedilmedi. |
| [228](buyuk-sinav-inceleme-228.md) | 500 satır ve 1.000 adayda açık seçici en fazla 25 seçenek gösterdi. Eşleşme korundu. |
| [229](lgs-aktarim-229.md) | Sentetik PDF ve XLSX tekrarlarında dosya başına tek sonuç kaldı. |
| [230](yonetici-raporlari-230.md) | Eksik dizin, boş sınıf ve sıfır ayrıldı. İzinli toplamlar %100, %0 ve birleşik %50 çıktı. |
| [231](kurtarma-231.md) | Eksik kanıtta tam kurtarma sonucu engellendi. Beş sentetik kontrol geçti. |
| [232](klavye-232.md) | Altı pencerede 320 ve 768 px genişlikte %200 yazıyla 12 klavye ve odak senaryosu sınandı. |
| [233](hiz-233.md) | Üç rol × üç genişlik × dört koşul × on tekrar. 360 ham ölçümden 36 grubun ortanca ve p90 değerleri yeniden hesaplandı. Süre, CLS, bayt, FCP ve LCP eşleşti. Taşma yok. |
| [234](izole-testler-234.md) | Ayrı işlerde tarayıcı 19 geçti, 5 atlandı. Bellek içi SQL 7/7 geçti. |

## 210 · Teknik geçiş 6/6, kullanıcı kabulü 0/6

[Staging oturum kayıtları](gercek-oturum-210.md) ve [K3 tekrar testi](k3-staging-210.md) önceki sürüme aittir. Bu turda gerçek hesaplarla tekrar yapılmadı.

| Senaryo | Teknik sonuç | Kullanıcı kararı |
| --- | --- | --- |
| K1 Ortaokul öğrencisi | Geçti · Ödev sayıları ve LGS grafiği | Bekliyor |
| K2 Lise öğrencisi | Geçti · Plan, kaynak ve eksik sınav sonucu | Bekliyor |
| K3 Ortaokul öğretmeni | Geçti · Panel geçişi ve atanmış sınıf sınırı | Bekliyor |
| K4 Lise öğretmeni | Geçti · Taslak ve alıcı kapsamı, gönderim yapılmadı | Bekliyor |
| K5 Ortaokul yöneticisi | Geçti · Sınıf raporu ve önizleme temizliği | Bekliyor |
| K6 Lise yöneticisi | Geçti · Tekil hesap ve sıfırlama yetkisi, parola değiştirilmedi | Bekliyor |

## Açık kararlar ve sınırlar

- [151](harici-151.md) için yedek paketi ve ayrı anahtarın bağımsız harici kopyaları doğrulanmalı. [210](staging-kabul-210.md) fiziksel telefon ve tablet denemeleri ertelendi. Altı kullanıcı kararı ayrı kaydedilmeli. [211](devir-211.md) için canlı yasağının kalkması ve ayrıca açık yayın onayı gerekiyor.
- [225–232 kapanışı](kapanis-225-232.md) kapsamında eski haftalık gecikme hesabı farkı sürüyor. 231 için on eski aktarımda kaynak kanıtı eksik. Kurtarma sonucu LIMITED (2) olarak kalıyor.
- 233 ölçümü 297f3df sürümünde sentetik verilerle yapıldı. En yüksek p90 hazır süresi öğretmende 768 px için 541,4 ms. Yönetici 390 px gecikmesiz açılışındaki 0,16847 p90 CLS ayrıca incelenmeli. 234 kapsamında Supabase derlemesi isteyen hesap sıfırlama, iki giriş ve çıkış, iki geçmiş sorgusu testi atlandı.

## Geri alma

1. Yetki dışı görünüm, çift kayıt veya eksik sonuç görülürse yayını durdur. Etkilenen rolü, sürümü ve zamanı kaydet. Sonucu belirsiz işlemi tekrar göndermeden önce geçmişi denetle.
2. Staging için son başarılı dağıtımın kimliğini ve şema uyumunu doğrula. İlgili değişikliği ayrı bir geri alma kaydıyla geri çevir veya doğrulanmış önceki uygulama dağıtımını seç. 235 yalnız belge değişikliğidir. Rapor hatasında yalnız bu kaydı düzelt.
3. Uygulama geri dönüşü yazılmış verileri geri almaz. Veri uyuşmazlığında kayıtları koru, 151 ve 231 kanıtlarını incele. Ayrı onay olmadan uzak SQL veya yedekten yükleme çalıştırma.
4. Genel CI ve yalıtılmış işleri yeniden çalıştır. Etkilenen rolü, K1–K6 kapsamını, tekil kayıt sayılarını ve 233 ölçümlerini karşılaştır. Sonucu kaydet. Canlı işlemleri 211 kapsamında tut.
