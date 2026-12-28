# 146 · 28 Aralık yedeğinde izin ve geri dönüş provası

[Sonraki 42501 provası](odev-izin-146.md) iki kademede geçti. Aşağıdaki bulgular ilk izin provasına aittir.

**Kısmi kabul.** 17 etkin izin farkı yalnız bellek kopyasında giderildi. Geçiş ve geri dönüş veriyi korudu. Öğretmenin test ödevi oluşturma senaryosu 42501 verdi. 146 açık, 147 beklemede.

## Tekrar yöntemi ve sınırlar

- Staging c718b16, [28 Aralık 2026 paketi](yedek-146.md) ve paket sonrasında alınmış şifreli izin ölçümü kullanıldı. Canlı, main ve uzak test veritabanına erişilmedi. Veri, envanter ve izin dosyalarının SHA-256 özetleri prova öncesi ve sonrası eşleşti.
- Yerel prova aracı restore.cjs kurtarmasını --legacy-isolated ile bellekte çalıştırdı. check-145.mjs adımları için sentetik başlangıç hazırlığı atlandı. Kontroller doğrudan geri yüklenen kayıtlarla başladı. Prova araçları depo dışında kaldı. ZIP ve standart kurtarıcı değişmedi. Yeni bir standart kurulumda rol uyarlaması otomatik yapılmaz.
- Önce beş rolün her biri için 556 izin karşılaştırıldı. Başlangıçta 2.763 eşleşme ve 17 fark yeniden üretildi. PGlite yönetici rolü ayrı tutuldu. Yerel postgres NOLOGIN NOSUPERUSER olarak oluşturuldu. Uygulama tabloları, görünümler ve işlevlerin sahiplikleri düzenlendi. 202 işlevin sahibi envanterle eşleşti. education_private.assessment_rpc sahibi lgs_education_runtime olarak kaldı. Böylece postgres için fazladan görünen EXECUTE kalktı.
- Kaynakta proacl NULL olan guard_lgs_page_submission, reject_class_task_assignment_batch_mutation, set_updated_at ve sync_lgs_plan için anon, authenticated, service_role ve lgs_education_runtime rollerine bellekte açık EXECUTE verildi. 16 eksik sonuç kapandı. Genel PUBLIC izni açılmadı.
- Sonuç 2.780/2.780 etkin izin ve 11/11 sütun izni. Açık yetki kayıtlarının gösterimi hâlâ farklı. Kaynağın 1.050 kaydına göre 80 eksik ve 20 ek kayıt var. Sahiplik, örtük izin ve açık yetki satırları ayrı ölçülür. Test kapsamı dışındaki roller ve tüm katalog için eşitlik iddiası yok.

## Geçiş ve geri dönüş

51 tablo ve 5.677 satır bağımsız envanterle eşleşti. 277 kısıt, 48 politika, 25 tetikleyici ve iki görünüm sayıldı. 111 dış anahtardan daha önce doğrulanmamış biri işlem içinde doğrulanıp geri alındı. Bir PDF (91.316 bayt) doğrulandı. Kurtarma sonucu LIMITED (çıkış 2). 14 etiketsiz aktarım içinde bir dosya bağlantısı ve üç Excel ipucu var. 10 kaynak belirsiz kaldı. Hiçbir kayıt dönüştürülmedi.

[145 sırası](gecis-145.md) ile 122, 125, 126 ve 134-A uygulandı. Haftalık dört işlev eklendi (202 → 206). Bunlarda service_role çalıştırabiliyor, anon, authenticated ve lgs_education_runtime çalıştıramıyor. Üç mevcut işlevin tanımı değişti. Her adımda tablo sayıları ve içerik özetleri, eski etkin izinler, roller, üyelikler, varsayılan izinler, nesne izinleri ve satır güvenliği karşılaştırıldı.

Kasıtlı kesilen geçiş ve kesilen geri dönüş beklenen durumu korudu. Yeni dört işlev kaldırılıp eski tanımlar aynı kopyadan geri getirildi. Tekrar uygulama ve ikinci tam geri dönüş geçti. Son durumda 202 işlev, başlangıç verileri ve düzeltilmiş izinler eşleşti.

## İşlev testleri ve yayın kararı

- week-pages, weekly-pages ve exam-analytics geçti. [resource-scope](../tests/sql/teacher-school-access/resource-scope.sql) geçiş sonrasında teacher_assignment_create içinden assessment_rpc çağrısında 42501 verdi.
- Tam test eski sürümde ve dönüşte önce 134-A sayaç beklentisinde P0001 verdi. Bu nedenle aynı sentetik verilerle yalnız atama dalı (adım 2) sayaç karşılaştırmasından bağımsız çalıştırıldı. Üç durumda da aynı 42501 görüldü. Bu hata yalıtılmış modelde geçişten önce de mevcut. Canlı davranışı sınanmadı.
- Geçiş sonrası tek deneme işleminde postgres için ilgili assessment_rpc imzasına EXECUTE eklendiğinde tam kaynak testi geçti. İşlem geri alındı ve 2.780 izin tekrar eşleşti. Bu deneme kabul sayılmadı. Kalıcı yetki genişletilmedi.
- Sırada çağrı zincirini ve işlev sahiplerini yalıtılmış kopyada en dar yetkiyle sınamak, yetkisiz erişim ve iki kademe kontrollerini tekrarlamak var. 115, 10 belirsiz kaynak, yeni paket ile anahtarın ayrı harici teyidi, sorumlular ve yayın onayı bekleniyor. 114 için alınan teyit bu paketi kapsamaz.
