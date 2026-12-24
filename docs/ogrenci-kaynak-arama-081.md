# 081 · Öğrenci kaynakları

24 Aralık 2026 · [058 incelemesindeki](alti-dal-son-kontrol-058.md) kaynak araması test ortamında ele alındı.

[Öğrenci portalında](../src/components/student/StudentBookSearch.tsx) Kaynaklar bölümünde kitap veya yayınevi yazıp ders seçin. Filtreleri temizle tüm dersleri geri getirir. Boş sonuç ve yükleme hatası ayrı gösterilir. Kademe veya öğrenci değişince arama sıfırlanır. [Eski öğrenci ekranında](../src/components/student/StudentResourcesView.tsx) mevcut liste ve ders seçimi üzerinde de arama çalışır.

[API](../api/_lib/studentSchoolPreview.ts) öğrenciyi ve kurumu oturumdan belirler. [Sorgu](../supabase/migrations/20261224073221_student_book_search.sql) mevcut atama ve sayfa sınırlarını kullanır. Filtreler 24 kitaplık sayfalardan önce uygulanır. Ders listesi atanmış kitaplardan gelir. Türkçede noktalı ve noktasız i aramada eşdeğer kabul edildi. Yazarken 250 ms beklenir. Eski istekler iptal edilir.

## Doğrulama

- [Yalıtılmış SQL](../tests/sql/teacher-school-access/student-book-search.sql) 302 atanmış kitapla ilk ve son sayfa, 300 sonrası kitap, Türkçe arama, dersle birlikte arama, boş sonuç, yüzde karakteri, atanmamış kitap, öğretmen ve yanlış kademe denetimlerini geçti. İşlem geri alındı.
- 23 dosyada 223 test geçti. [Chrome](../src/components/student/StudentBookSearch.browser.test.ts) 375 pikselde sentetik API ile sayfalama, birleşik filtre, temizleme, gecikmiş yanıt, hata ve kademe geçişini doğruladı. [API testleri](../api/_lib/studentSchoolPreview.test.ts) hatalı kapsam, diğer roller, sahte öğrenci ve bozuk yanıtları reddetti.
- Test Supabase projesinde sekiz öğrenci örneğinde eski liste, ilerleme ve test bilgileri eşleşti. Başlık, yayınevi ve ders sorguları sekizinde de doğru sonuç verdi. Öncesinde ve sonrasında 22 kaynak, 2 bireysel atama, 27 sınıf ataması ve 26 çalışma vardı. Anonim ve doğrudan kullanıcı erişimi kapalı.
- TypeScript, Vite ve sunucu derlemeleri geçti. 500 kB paket uyarısı sürüyor. Tam test paketi ve gerçek hesapla tarayıcı kontrolü yapılmadı. Canlıya erişilmedi.

[229868a](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/229868a5c584068e2564135b2fe9d03610f6ee35) sabit test adresinde READY olarak doğrulandı. Uygulama ve veritabanı sağlık istekleri 200 döndü. Dağıtılan arayüzde sentetik API yanıtlarıyla ortaokul ve lise için arama, ders filtresi, boş durum ve temizleme Chrome’da geçti. GitHub Actions çalışması görülmedi.
