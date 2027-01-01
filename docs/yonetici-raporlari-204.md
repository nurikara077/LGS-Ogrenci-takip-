# 204 · Yönetici raporları ve kademe yetkileri

31 Aralık 2026 · Yerel doğrulama

## Kapsam

- useAdminReportScope, kademe modunda ekran açıldığında yönetici yetkilerini yeniden alır. Yüklü kurum kayıtlarını izinli kademelerin dizinleri ve görev kimlikleriyle karşılaştırır. İki kademeye yetkili yöneticide toplamlar her iki kademeyi kapsar.
- InstituteDashboard aynı hesaba bağlı öğretmen profillerini bir kez sayar. Sınıf tablosu ve mobil kartlar aynı öğrenci ve görev listesini kullanır. Yükleme veya hata sırasında sayılar gizlenir.
- TeacherReports yöneticiye izinli sınıfları seçtirir. Göreve bağlı çalışma kaydının öğrenciyle eşleşmesi gerekir. Görevsiz çalışmalar öğrenci kapsamında değerlendirilir.
- DataManagementView kademe modunda öğretmen, öğrenci, kaynak ve ödev işlemlerini kendi yetki kontrolünü yapan ekranlara yönlendirir. Eski modun önizleme ve onay yolu korunur.

## Yerel testler

11 dosyada 48 test geçti. admin-shortcuts-201.browser.test.ts içindeki genişletilmiş tarayıcı senaryosunda aynı önbellek farklı izinlerle sınandı.

| Senaryo | Beklenen ve gözlenen |
| --- | --- |
| Ortaokul ve lise | 2 öğrenci, 1 öğretmen, %50 tamamlama |
| Ortaokul sınıfı seçimi | Lise öğrencisi rapordan çıktı |
| Yalnız ortaokul | 1 öğrenci, %100 tamamlama, lise şubesi gizli |
| Yetki yok | Rapor verisi gizli |
| Yeniden deneme, yalnız lise | Yalnız lise öğrencisi göründü |
| Veri yönetimi | Dört bölüm de yetkili lise ekranına geçti |

Başka kurumun öğrencisi ve izinli görev listesinde bulunmayan ödev toplamları etkilemedi.

## Sınırlar

Dizin yanıtı belirtilen sayıdan kısa olduğunda eksik toplam gösterilmez. Kontroller arayüz ve mevcut sunucu sözleşmeleriyle sınırlıdır. Gerçek veritabanı izinleri, açık ekran sırasında anlık yetki değişimi ve canlı yazma işlemleri sınanmadı. Sunucu, SQL ve canlı sistem değişmedi.

[216 · Açık yönetici ekranında yetki değişimi](yetki-216.md) · 1 Ocak 2027 tarihinde aynı ekran açıkken kapsam daralması, tam ret ve gecikmiş yanıt senaryoları sentetik oturumla doğrulandı.
