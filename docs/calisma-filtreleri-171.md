# 171 · Çalışma filtreleri

30 Aralık 2026 · Yerel staging · 4b7f2bc üzerine çalışma ağacı

StudentStudyFilters iki ekranda aynı karşılaştırmayı kullanır. Başlangıç ve bitiş günleri dahildir. Tarihlerden biri boşsa o yönde sınır uygulanmaz. Ders ve kaynak koşulları tarih aralığıyla birlikte sağlanmalıdır.

- Performansım ekranında okul yılına ait ders dağılımı ve Ekim–Kasım sayfa karşılaştırması süzülür. Genel soru, süre, ödev ve test göstergeleri kapsamlarını korur.
- Çalışmalarım ekranında mevcut çalışma geçmişi süzülür. Günlük özet korunur.
- Ders değiştiğinde yalnızca uyumsuz kaynak seçimi temizlenir. Ders veya kaynağı olmayan kayıtlar ayrı seçeneklerle bulunabilir. Seçimler ekranlar arasında taşınmaz.
- Ters tarih aralığı uyarı verir. Geçerli fakat boş seçimde eski sonuçlar gizlenir. Filtreleri temizle dört alanı sıfırlar ve başlangıç listesini geri getirir.
- Mevcut çalışma geçmişi son 300 kayıtla sınırlıdır. Ders ve kaynak adları kullanılır. Aynı adlı kaynaklar aynı ders içinde ayrılamaz.

## Yerel doğrulama

scope-transitions-133.browser.test.ts içindeki beş kayıtlı örnek her iki ekranda denendi. 26–27 Aralık, Fen ve Kitap A seçimi 2 kayıt, 30 soru ve 10 dakika getirdi. Tek güne daraltıldığında 1 kayıt, 10 soru ve 5 dakika kaldı. Ters tarih, boş sonuç, kaynak uyumluluğu, kaynaksız çalışma ve temizleme doğrulandı.

14 dosyada 88 ilgili test, TypeScript ve Vite ön yüz derlemesi geçti. Tam regresyon paketi çalıştırılmadı. Chromium 156 üzerinde ortaokul ve lise için iki ekran 320, 390, 768 ve 1440 px genişliklerde sınandı. 16 denemede de filtrelenmiş liste, tarih uyarısı, boş durum ve dört alanın temizlenmesi doğrulandı. Yatay taşma, konsol veya sayfa hatası görülmedi.

Yalnız yerel sentetik veriler kullanıldı. Canlı sisteme veya kalıcı veritabanına bağlanılmadı. Sırada 172 var.
