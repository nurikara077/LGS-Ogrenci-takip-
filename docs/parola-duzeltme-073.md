# 073 · Yalıtılmış parola güvenliği düzeltmesi

23 Aralık 2026 · [070 bulguları](parola-oturum-070.md) · Başlangıç sürümü bff12ed

İlk aşamada yalıtılmış çalışma tamamlandı. Uygulama değişiklikleri yalnızca yerel çalışma alanındaki `work/isolated-073` kopyasında. İlk commit sadece proje hafızasını günceller. İlk aşamada test ve canlı uygulamaları değişmedi.

## Kararlar

- Eski öğretmen ve öğrenci parola sıfırlama işlemlerini kapatan seçenek uygulandı. Önizleme ve yürütme reddediliyor. Eski arayüz yöneticiyi kademe yönetimine yönlendiriyor. Güvenli portalın bulunmadığı kurulumlarda eski yöntemle sıfırlama yapılamayacak. Öğrenci pasifleştirme korunuyor.
- İlk girişte maskeli geçici parola alanı zorunlu. API oturum sahibinin güncel parola özetini doğruluyor. Hatalı veya eksik girişte kayıt değişmiyor. Doğrulamadan sonra başka bir sıfırlama gerçekleşirse eski isteğin üzerine yazmasını önlemek için eski depoda da güncelleme doğrulanmış özet ve ilk giriş işaretiyle sınırlandı.
- Portalın mevcut oturum iptali işlemi korundu. Şema geçişi, hesap dönüştürme veya toplu parola değişikliği yok. Eski hesap oluşturma akışlarının tamamı bu sıfırlama çalışmasının kapsamı dışında.

## Yalıtılmış doğrulama

- Vitest ile 15 dosyada 139 test geçti. Üç rolde yanlış ve eksik geçici parola reddi, geçerli değişiklik, ilk giriş API engeli, eski yönetim işlemlerinin reddi, eşzamanlı güncelleme koşulu ve arayüz işaretlemesi kontrol edildi. Eski sabit parolayı üretmeyi bekleyen testler yeni ret davranışına uyarlandı.
- [070](parola-oturum-070.md) kapsamındaki hedefli PGlite provası sentetik verilerle tekrar geçti. Sıfırlama öncesindeki iki öğrenci ve üç öğretmen oturumu reddedildi. Geçici bilgi değişimden sonra yeniden kabul edilmedi. Genel sınıf aktarımı ve öğretmen etkinleştirme senaryoları tekrarlanmadı.
- TypeScript, Vite ve sunucu derlemesi geçti. Vite bazı paketlerin 500 kB üzerinde olduğu uyarısını verdi. Tam test paketi, gerçek tarayıcı oturumu, uzak test ve canlı kontrolleri yapılmadı.

## Devam bilgisi

Yerel yama `work/isolated-073/073.patch` sekiz uygulama ve yedi test dosyasını kapsıyor. SHA-256 `e7e6d1ff6616de4371bbfdb8a000ef71fed9c4721b1260f5d73d04e650487c69`. Başlangıç sürümünde git apply --check geçti. Yama GitHub’da saklanmıyor. Başka bilgisayardan devam için yerel kopya gerekir. İlk aşamadan sonra staging aktarımı ve tarayıcı kontrolü onaylandı. #73 açık kalıyor.

## Staging aktarımı

[e87baf8](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/e87baf8d707978462c2b37b40954e25bc7264bdd) ile sekiz uygulama ve yedi test dosyası staging dalına aktarıldı. İçerikler yalıtılmış kopyayla eşleşti. 15 dosyada 139 test ve TypeScript kontrolü geçti. Vercel test projesinde sabit adresin dağıtımı dpl_4weXBxND63jEmZ4oXN2wb7wfB2D8, durumu READY ve kaynak commit kimliği e87baf8 olarak doğrulandı.

### Tarayıcı kabulü

- Korumalı [test adresi](https://lgs-ogrenci-takip-staging.vercel.app) yetkili Chrome oturumunda açıldı. Giriş ekranı ve iki sağlık uç noktası HTTP 200 döndü. Gerçek API oturumsuz parola değişikliği ve yönetim önizlemesi isteklerini HTTP 401 ile reddetti.
- Dağıtılmış arayüzde öğrenci, öğretmen ve kurum yöneticisi için sentetik oturum ve API yanıtları kullanıldı. Öğrenci formu 375 piksel genişlikte kontrol edildi. Üç rolde de maskeli alan zorunluydu. Boşken istek gitmedi. Hatalı girişte uyarı çıktı ve geçici parola temizlendi. Doğru girişte iki parola beklenen alanlarda iletildi ve zorunlu değişim formu kapandı.
- Mevcut hesaplarla parola değişimi veya yönetici sıfırlaması yapılmadı. Oturumlu sunucu işlemleri otomatik testlerde, oturum iptali önceki yalıtılmış SQL provasında doğrulandı. Uzak veritabanıyla uçtan uca parola değişimi sınanmadı. Koruma ayarları, uzak hesaplar, main ve canlı uygulama değişmedi.
