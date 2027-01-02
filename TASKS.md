# Tarhan360 – Görev listesi

<a id="plan-212"></a>
## 1 Ocak 2027 · 212–235 geliştirme planı

[İnceleme ve öncelik gerekçeleri](docs/inceleme-212.md) · 24/24 tamamlandı. [Sürüm kabul raporu](docs/kabul-235.md) · Kullanıcı kabulü ve yayın kararı açık. Her maddede önce mevcut davranışı test et. Karşılanan ölçüt için kanıt ekle, yalnız eksik davranışı değiştir. Yeni özellikler öneridir. Bu plan canlı yayın veya uzak veri değişikliği onayı vermez.

### 212–217 · Önce erişim ve kayıt güvenilirliği

- [x] **212** · [Test sonuçları](docs/oturum-212.md) · **Oturum bekleme süresini sınırla** — startupSession.ts ve AppContext.tsx içinde yanıt vermeyen oturum isteğini süre sonunda iptal et. Gecikme, çevrimdışı durum ve tekrar denemede tek etkin istek kalsın. Doğrulama öncesinde panel açılmasın.
- [x] **213** · [Test sonuçları](docs/panel-213.md) · **Alt ekran yükleme hatasından dönüş** — App.tsx içinde geç yüklenen bir ekranın dosyasını testte engelle. Kullanıcı anlaşılır hata görsün, menüye dönebilsin ve bağlantı yeniden kurulduğunda ekranı açabilsin. Otomatik yenileme döngüsü oluşmasın.
- [x] **214** · [Test sonuçları](docs/teslim-214.md) · **Öğrenci tesliminde kayıp yanıt** — Sunucu kaydı tamamladıktan sonra yanıtın kaybolmasını sentetik veriyle canlandır. Tekrar denemede çalışma, soru sayısı ve teslim bir kez işlensin. Sonuç doğrulanana kadar başarı gösterilmesin.
- [x] **215** · [Test sonuçları](docs/atama-215.md) · **Öğretmen toplu ödevinde tekrar deneme** — Tek öğrenci, sınıf ve paket atamasında çift tıklamayı ve kesilen yanıtı sına. Hedef başına beklenen kayıt sayısını doğrula. Başarılı atamalar yinelenmeden eksik hedefler görülebilsin.
- [x] **216** · [Test sonuçları](docs/yetki-216.md) · **Açık ekranda yetki değişimi** — 204 raporundaki açık senaryoyu sentetik oturumla tamamla. Yetki kaldırılıp panel yeniden doğrulandığında eski liste ve rapor temizlensin. Geciken eski yanıt ekranı geri getirmesin.
- [x] **217** · [Test sonuçları](docs/ci-217.md) · **Staging otomatik kontrolleri** — ci.yml içine staging gönderimlerini ekle. Çekme isteği ve staging için test, tip kontrolü ve derlemeyi doğrula. Belge değişikliklerinde bağlantı ve görev numarası kontrolü çalışsın.

### 218–222 · Öğrencinin günlük kullanımı

- [x] **218** · [Test sonuçları](docs/form-218.md) · **Formdan ayrılırken emeği koru** — StudentSchoolPortal içindeki çalışma formunda Geri, menü ve iptali boş ve düzenlenmiş formda sına. Vazgeçince değerler korunsun. Profil değişiminde taslak taşınmasın.
- [x] **219** · [Test sonuçları](docs/takvim-219.md) · **Bugün ve haftalık plan tutarlılığı** — Pazar gecesi, pazartesi sabahı ve yıl geçişini İstanbul saatine göre sına. Ana kart, günlük liste ve haftalık planda aynı ödev tek sayılıp yalnız kontrol günleri ayrı gösterilsin.
- [x] **220** · [Test sonuçları](docs/hafta-220.md) · **Uzun ödev geçmişinde hata kurtarma** — İkinci sayfası geciken ve hata veren haftayı sına. Eksik yükleme boş hafta gibi görünmesin. Tekrar deneme seçilen haftayı korusun ve yinelenen satır üretmesin.
- [x] **221** · [Test sonuçları](docs/sinav-221.md) · **Öğrencinin sınav gelişimini açıklama** — Aynı sınav türündeki son iki karşılaştırılabilir sonucu ders bazında göster. Farklı türleri karıştırma. Tek sınav, eksik ders ve sıfır net için ayrı örneklerle hesapları doğrula.
- [x] **222** · [Test sonuçları](docs/bildirim-222.md) · **Bildirimden ilgili kayda dönüş** — Öğrenci ve öğretmende mevcut bildirim hedeflerini listele. Geçerli hedef doğru kaydı açsın. Silinmiş veya erişimi kapanmış hedefte açıklama gösterilsin. Geri dönüşte liste konumu korunsun.

### 223–226 · Öğretmen iş akışları

- [x] **223** · [Test sonuçları](docs/alici-223.md) · **Atama öncesi alıcı özeti** — TeacherSchoolAssignmentForm içinde son onaydan önce kademe, sınıf, benzersiz öğrenci sayısı ve tarihi göster. Hedef değişince özeti yenile. Boş hedefte gönderimi engelle.
- [x] **224** · [Test sonuçları](docs/teslim-224.md) · **Teslim inceleme sırasında konumu koru** — Ödev ve öğrenci filtrelerini seçip bir teslimi incele. Listeye dönünce filtre, sıra ve kaydırma korunsun. Kademe değişince eski seçim temizlensin.
- [x] **225** · [Test sonuçları](docs/odev-durumlari-225.md) · **Ödev durumlarını uzlaştır** — Bekleyen, teslim edilen, onaylı ve geciken sayılarını tekil ve paket ödevlerde öğrenci detaylarıyla karşılaştır. Örtüşen durumları açıkla. Sayaçtan açılan liste aynı kapsamı versin.
- [x] **226** · [Test sonuçları](docs/kaynak-arama-226.md) · **Kaynak aramayı kolaylaştır** — Öğretmen kaynak seçiminde Türkçe I/İ, yazar veya yayınevi ve benzer kitap adlarını sına. Yalnız izinli kaynaklar listelensin. Arama temizlenince önceki sınıf ve ders seçimi korunsun.

### 227–231 · Yönetici ve sınav işlemleri

- [x] **227** · [Test sonuçları](docs/adas-ogrenci-227.md) · **Adaş öğrenci eşleştirmesi** — AdminExamResultsView içindeki yalnız ad gösteren seçimde izinli sınıf, şube ve gerektiğinde maskeli okul numarası kullan. Aynı adlı iki adayın ayrılabildiğini ve belirsiz eşleşmenin otomatik kaydedilmediğini doğrula.
- [x] **228** · [Test sonuçları](docs/buyuk-sinav-inceleme-228.md) · **Büyük sınav dosyasında inceleme** — 500 sentetik sonuç ve 1.000 adayla seçim sayısını, açılışı ve düzeltme süresini ölç. Tüm adayları her satırda çoğaltmayı kaldır. Sayfa ve filtre değişiminde düzeltmeler kaybolmasın.
- [x] **229** · [Test sonuçları](docs/lgs-aktarim-229.md) · **LGS aktarımını uçtan uca doğrula** — 200 çalışmasındaki taklit kayıt çağrısını yalıtılmış test deposuyla tamamla. Sentetik PDF ve Excel için önizleme, düzeltme, kayıt ve tekrar okuma toplamları eşleşsin. Yinelenen dosya ikinci sonuç üretmesin.
- [x] **230** · [Test sonuçları](docs/yonetici-raporlari-230.md) · **Yönetici raporlarında veri kapsamı** — Eksik dizin, boş sınıf ve gerçek sıfır değerini ayrı göster. Ortaokul ve lise filtrelerinde rapor toplamlarını izinli satırlardan bağımsız hesaplayıp karşılaştır.
- [x] **231** · [Test sonuçları](docs/kurtarma-231.md) · **Eski aktarımların kurtarma sınırı** — 156 ve 209 kayıtlarındaki on eski aktarım için eksik kanıt türünü ve karar gereksinimini listele. Sentetik provada eksik kaynak tam başarı sayılmasın. Gerçek veriye müdahale etme.

### 232–235 · Ortak kalite ve kapanış

- [x] **232** · [Test sonuçları](docs/klavye-232.md) · **Klavye ve büyük yazı kontrolü** — Üç rolde bildirim, çalışma ve ödev pencerelerini Tab, Shift+Tab ve Escape ile sına. Odak açan düğmeye dönsün. 320 ve 768 px tarayıcıda yüzde 200 metin büyütmeyle ana işlemler erişilebilir kalsın.
- [x] **233** · [Sonuçlar](docs/hiz-233.md) · **Tekrarlanabilir hız ölçümü** — 210 ölçümlerini kişisel veri içermeyen bir test komutuna dönüştür. 320, 390 ve 768 px için rol ve gecikme koşulu başına en az 10 tekrar yap. Ortanca, p90, CLS ve aktarılan baytı aynı sürüm tabanıyla raporla.
- [x] **234** · **Tarayıcı ve SQL testlerini otomatikleştir** — scripts/run-e2e.mjs ile tests/sql altındaki yalıtılmış senaryoları ayrı kontrollerde çalıştır. Gerçek servis bilgisi gerektirmeyen örnekler seç. Atlanan testleri ve başarısızlıkları ayrı raporla. [Sonuçlar](docs/izole-testler-234.md)
- [x] **235** · [Sonuçlar](docs/kabul-235.md) · **Sürüm kabul raporu** — 212–234 sonuçlarını, açık maddeleri ve geri alma adımlarını tek raporda topla. 210 K1–K6 teknik sonuçları ile kullanıcı kabulünü ayrı göster. 151, fiziksel cihaz ve 211 kararlarını kendi numaralarında bırak.

> [151 · Yerel yedek kontrolü](docs/harici-151.md) · 1 Ocak 2027 · ZIP özeti ve 347/347 dosya eşleşti. Anahtarla doğrulama geçti. Tek fiziksel disk görüldü. Harici doğrulama açık. 210 fiziksel cihaz testi kullanıcı kararıyla ertelendi. 211 için yayın onayı yok.

> [210 · 320 px tekrar ölçümü](docs/dosya-yukleme-210.md) · 1 Ocak 2027 · 108 açılışta önceki gerileme tekrarlanmadı. Mevcut sürüm 533 ms, yerel deneme 559,5 ms. Uygulama kodu korundu. Fiziksel cihaz kontrolü açık.

> [210 · Dosya yükleme ölçümleri](docs/dosya-yukleme-210.md) · 1 Ocak 2027 · Başlangıç JS ve CSS toplamı gzip ile 245,81 → 215,84 kB. Sabit gecikmede genel ortanca 566 → 559 ms, 320 px ekran 12,5 ms daha geç hazır oldu. 124 hedefli test geçti. Fiziksel cihaz doğrulaması açık.

> [210 · Öğrenci mobil açılışı](docs/ogrenci-mobil-acilis-210.md) · 1 Ocak 2027 · Oturum ve dosya gecikmeli testlerde 35,5–41 ms iyileşme. 100/100 hedefli test geçti. Yalnız dosya gecikmesinde kazanç doğrulanmadı. Fiziksel telefon ölçümü açık.

> [210 · Öğretmen yükleme kartları](docs/ogretmen-yukleme-210.md) · 1 Ocak 2027 · 320 px kart kayması 12,78 → 0 px. 14 genişlikte 42/42 konum ve 17/17 hedefli test geçti. Fiziksel cihazda büyük yazı kontrolü açık.

> [210 · Tablet ve öğrenci açılışı](docs/tablet-mobil-210.md) · 1 Ocak 2027 · 768 px öğretmen kayması 0,1079 → 0,0011. Öğrenci haftalık içeriği daha erken hazır, genel kare süresi açık. 95/95 hedefli test geçti. Sırada cihazda çizim ve gecikme kontrolü var.

> [210 · Mobil ve tablet açılışı](docs/acilis-210.md) · 1 Ocak 2027 · Statik dosya başına 80 ms gecikmeli yerel testte dört panelin hazır olma süresi %12–32 kısaldı. İlk içerik 8–20 ms gecikti. 26/26 test geçti. Sırada fiziksel cihazda ve staging dağıtımında tekrar ölçüm var.

> [1 Ocak 2027 · 210 ve 211 güncellemesi](docs/devir-211.md) · 4f50508 yayımlandı. Geri ve İleri ayrı ayrı 18/18 geçti. Staging SQL geçmişi 19/19. 210 · Öğretmen mobil kayması staging için azaltıldı, 16/16 test geçti. Cihaz, süre, harici yedek ve kabul kontrolleri açık. Önceki yayın bekleme notları tarihseldir.

> [210 · Yönetici kademe geçişi](docs/yonetici-kademe-210.md) · 3b336ea · Eski kademe istekleri giderildi. Staging kontrolü ve iki işçili tam test turu 2064/2064 geçti.

> [210 · Yayın hazırlığı](docs/yayin-hazirligi-210.md) · 1 Ocak 2027 · Yayını bekletin. SQL geçmişi, kurtarma ve kullanıcı kararları açık. 211 başlamadı.

> [210 · Eksik TYT tekrar testi](docs/gercek-oturum-210.md) · 202e603 · Eksik TYT panel hatası staging’de kapandı. 36 test ve gerçek öğrenci oturumuyla tekrar doğrulandı.

> [210 · Gerçek oturumlar](docs/gercek-oturum-210.md) · 1 Ocak 2027 · Staging tarayıcı kontrolleri 6/6 geçti. Geçici erişimler kapatıldı. Kullanıcı kararı 0/6, yayın onayı yok.

Her numara bağımsız takip edilir. Tamamlanan işi işaretle, tarih ve kanıtı [CHANGELOG.md](CHANGELOG.md) dosyasına ekle. Engel varsa [KNOWN_ISSUES.md](KNOWN_ISSUES.md) ile ilişkilendir. [AGENTS.md](AGENTS.md) uyarınca her görev için ayrı rapor ver.

- [x] **001** · Codex talimatını ve altı proje hafızası dosyasını `staging` köküne ekle. Dosya kapsamını ve bağlantıları doğrula.

<a id="plan-152"></a>
## 29 Aralık 2026 · LGS özelliklerini Tarhan360’a geri kazandırma

152–209 tamamlandı. 210 staging aktarımı tamamlandı. K3 düzeltildi, kullanıcı kabulü bekliyor. 211 kapsam dışı. 151 bağımsız ve açık. Güncel durum için aşağıdaki kutuları izle.

30 Kasım görünümünü güncel yetkiler ve kademe ayrımıyla birleştir. Önce mevcut karşılığı ara. Yeni ödev, sınav, bildirim ve hesap güvenliği özelliklerini koru. Canlı erişim ve yayın izni yok.

### Faz 1 · Envanter ve başlangıç kontrolleri

- [x] **152** · [Referans sürümleri ve başlangıç durumunu doğrula](docs/referans-152.md). Dalı, uzak sürümü ve yerel değişiklikleri kaydet.
- [x] **153** · [153 · Eski LGS envanteri](docs/envanter-153.md) · [Kontrol dizini](docs/kontroller-153.md) · 30 Kasım LGS ekranlarını rol, giriş yolu, kart, sekme, düğme, grafik, filtre ve işlem bazında listele. Öğrenci ve sınıf detaylarını dahil et.
- [x] **154** · [154 · LGS ve Tarhan360 eşleştirmesi](docs/eslestirme-154.md) · [553 arayüz tanımının karşılıkları](docs/kontrol-esleme-154.md) · Her öğeyi güncel LGS ve Tarhan360 ekranlarıyla eşleştir. Korunan, taşınan, eksik, bilinçli kısıtlanan ve doğrulanamayan işlevleri kanıtlarıyla ayır.
- [x] **155** · [155 · Ekran referansları](docs/ekranlar-155.md) · Aynı örnek verilerle her sürümün kendi CSS kaynaklarından masaüstü, tablet ve mobil ekran görüntüleri al. Yükleme, boş ve hata durumlarını da kaydet.
- [x] **156** · [156 · Yerel yedek ve geri dönüş kontrolü](docs/kurtarma-156.md) · Mevcut yedek ve geri dönüş kanıtlarını incele. Yalıtılmış ortamda kurtarma hazırlığını değerlendir. 151’in açık harici doğrulamasını ayrı izle.
- [x] **157** · [157 · Yerel başlangıç ölçümleri](docs/baslangic-157.md) · Yerel otomatik test, derleme, tarayıcı hatası ve performans sonuçlarını başlangıç ölçümü olarak kaydet. Önceden var olan hataları ayır.

### Faz 2 · Öğrenci ana paneli

- [x] **158** · [158 · Öğrenci ana sayfası](docs/ogrenci-kartlari-158.md) · Eski kart düzenini, yazı ölçülerini, renk ve boşlukları yeni panele uyarla. Kademe, geri sayım, bildirim ve profil erişimini koru.
- [x] **159** · [159 · Bugünkü görevler](docs/bugunku-gorevler-159.md) · Bugünkü görevler sayacını filtreli listeye bağla. Tarih sınırlarında sayı ile listeyi karşılaştır.
- [x] **160** · [160 · Tamamlanan görevler](docs/tamamlanan-gorevler-160.md) · Tamamlanan görevler kartını geri getir. Teslim edilen ve öğretmen onaylı kayıtların kapsamını açıkça belirt.
- [x] **161** · [161 · Geciken ödevler](docs/geciken-odevler-161.md) · Geciken ödev sayacını, uyarıyı ve doğrudan filtreli erişimi geri getir. Tamamlananları gecikmiş sayma.
- [x] **162** · [162 · Öğrenci ilerleme kartları](docs/ilerleme-162.md) · Haftalık ve genel ilerlemeyi eski kart tasarımına yerleştir. Onay kuralını ve ödev bulunmayan durumu göster.
- [x] **163** · [163 · Haftalık Programım](docs/haftalik-program-163.md) · Haftalık Programım kartında haftalık görev ve tamamlanma sayılarını planla eşleştir.
- [x] **164** · [164 · Kaynaklarım](docs/kaynaklar-164.md) · Kaynaklarım kartında atanmış kitap sayısı, ilerleme ve tamamlanma özetini kaynak listesiyle doğrula.
- [x] **165** · [165 · Performansım](docs/performans-karti-165.md) · Performansım kartını tamamlanan görev, günlük çalışma ve soru özetleriyle ekle. Çalışmalarım ve Sınavlar erişimini koru.

### Faz 3 · Öğrenci performansı ve çalışma kayıtları

- [x] **166** · [166 · Performansım ekranı](docs/performans-166.md) · Performansım ekranını öğrencinin kendi verileriyle aç. Eski göstergeleri mevcut çalışma geçmişiyle eşleştir.
- [x] **167** · [167 · Soru toplamları](docs/soru-toplamlari-167.md) · Günlük, haftalık, aylık ve eğitim yılı soru toplamlarını doğrula. Tarih sınırlarında çift sayımı önle.
- [x] **168** · [168 · Çalışma süresi](docs/sure-hedefi-168.md) · Hedef süre, gerçekleşen süre ve yüzdeyi göster. Hedef yokken yanıltıcı oran üretme.
- [x] **169** · [169 · Ders dağılımı](docs/ders-dagilimi-169.md) · Ders bazında soru, süre ve başarı dağılımını ayrıntı kayıtlarıyla karşılaştır.
- [x] **170** · [170 · Ödev grafikleri](docs/odev-grafikleri-170.md) · Ödev tamamlama, öğretmen onayı ve bekleyen görev grafiklerini liste sayılarıyla eşleştir.
- [x] **171** · [171 · Çalışma filtreleri](docs/calisma-filtreleri-171.md) · Tarih aralığı, ders ve kaynak filtrelerini birlikte sınayıp temizleme ve boş sonuç durumlarını doğrula.
- [x] **172** · [172 · Ödev durumları](docs/odev-durumlari-172.md) · Ret, gecikme, devam, teslim, onay ve geç tamamlama durumlarını ayır. Ret açıklamasını varsa göster. Kart, liste ve planda aynı örnekleri doğrula.

### Faz 4 · Öğretmen için öğrenci detayı

- [x] **173** · [173 · Öğrenci detayı](docs/ogrenci-detayi-173.md) · Öğrencilerim listesinden yetkili öğrenci detayına geçiş ekle. Çalışma raporu ve Sınavlar kısayollarını koru.
- [x] **174** · [174 · Öğrenci bilgileri](docs/ogrenci-bilgileri-174.md) · Öğrencinin okul, sınıf, numara ve yalnızca izinli iletişim bilgilerini göster. Öğrenci değişiminde önceki veriyi temizle.
- [x] **175** · [175 · Kaynak Ata](docs/kaynak-ata-175.md) · Kaynak Ata kısayolunu mevcut yetkili atama akışına bağla. Öğrenci ve kademe eşleşmesini denetle.
- [x] **176** · [176 · Haftalık Programını Aç](docs/haftalik-plan-176.md) · Haftalık Programını Aç ile doğru öğrencinin planına git ve geri dönüşte liste konumunu koru.
- [x] **177** · [177 · Haftalık soru hedefi](docs/haftalik-soru-177.md) · Haftalık soru hedefi, gerçekleşen sayı ve oranı öğrenci görünümüyle karşılaştır.
- [x] **178** · [178 · Çalışma süresi](docs/calisma-suresi-178.md) · Hedef ve gerçekleşen çalışma sürelerini aynı birimde göster. Eksik süreyi sıfırdan ayır.
- [x] **179** · [179 · Görev tamamlama ve doğrulama](docs/gorev-dogrulama-179.md) · Tamamlama ve öğretmen doğrulama kartlarında onaylı ve bekleyen sayıları ayrıştır.
- [x] **180** · [180 · Günlük görevler ve çalışma kayıtları](docs/gunluk-kayitlar-180.md) · Günlük görevler ve çalışma kayıtları sekmesini tarih, durum ve ayrıntı bilgileriyle geri getir.
- [x] **181** · [181 · Ders ve branş dağılımı](docs/ders-brans-181.md) · Ders ve branş dağılımını çoklu öğretmen senaryosunda doğrula. Yetkisiz öğretmenin kayıtlarını açma.
- [x] **182** · [182 · İşlem geçmişi ve denetim izleri](docs/islem-gecmisi-182.md) · İşlem geçmişi ve denetim izlerini yetkiye göre göster. Geçmiş çalışma ekleme işlevini koru.

### Faz 5 · Kaynaklar, sayfa matrisi ve testler

- [x] **183** · [183 · Kitap kartları](docs/kitap-kartlari-183.md) · Eski kitap kartı düzenini yayınevi, ders, sayfa aralığı ve ilerleme bilgileriyle birleştir.
- [x] **184** · [184 · Kaynak bazlı ödev grafikleri](docs/kaynak-odev-grafikleri-184.md) · Öğrenci detayında kaynak bazlı atanan, tamamlanan ve yapılmayan ödev grafiklerini göster.
- [x] **185** · [185 · Sayfa matrisi](docs/sayfa-matrisi-185.md) · Sayfa matrisini kitap başlangıç ve bitiş sınırlarına göre oluştur. Mobilde sayfa numaralarını okunabilir tut.
- [x] **186** · [186 · Sayfa durumları](docs/sayfa-durumlari-186.md) · Atanmış, tamamlanmış, yapılmamış ve atanmamış sayfaları metin ve renkle ayır. Çakışan aralıkları bir kez say.
- [x] **187** · [187 · Katalog ilerlemesi](docs/katalog-ilerlemesi-187.md) · Ünite, konu ve test ilerlemesini sayfa ilerlemesinden ayrı göster. Eski sayfa ödevlerini koru.
- [x] **188** · [188 · Test sonuçları](docs/test-sonuclari-188.md) · Test başına doğru, yanlış, boş, çözülen soru, teslim ve onay durumunu doğrula. Tekrar teslimi çift sayma.
- [x] **189** · [189 · Kaynak filtreleri](docs/kaynak-filtreleri-189.md) · Kaynak, yayınevi, ders, sınıf ve ilerleme filtrelerini tek tek ve birlikte dene. Temizleme ve yeniden deneme akışını kontrol et.

### Faz 6 · Ödev verme ve haftalık plan

- [x] **190** · [190 · Hızlı ödev seçimi](docs/hizli-odev-190.md) · Eski formdaki hızlı erişimi yeni ödev formuyla birleştir. Taslakları, branş denetimini ve alternatif ödev seçeneklerini koru.
- [x] **191** · [191 · Ödev alıcıları](docs/odev-alicilari-191.md) · Bireysel, tüm sınıf ve seçili öğrenci akışlarında alıcıları doğrula. Pasif ve yetkisiz kayıtları dışla.
- [x] **192** · [192 · Ödev seçenekleri](docs/odev-secenekleri-192.md) · Sayfa, soru, süre, konu, test ve karma paket seçeneklerinde kalan testleri, sayfa çakışmasını ve branş kısıtlarını sınayıp doğrula.
- [x] **193** · [193 · Haftalık planda günlük hedefler](docs/haftalik-gunluk-hedef-193.md) · Haftalık planda günlük hedefi, gerçekleşen soru ve süreyi göster. Test ödevlerinde eski süre bilgisini kontrol et.
- [x] **194** · [194 · Teslim ve kontrol günleri](docs/haftalik-hatirlatmalar-194.md) · Kontrol günü, teslim günü ve günlük sayaçları eşleştir. Yalnız hatırlatma olan günü ve hafta geçişini sına.
- [x] **195** · [195 · Toplu ödev işlemleri](docs/toplu-odev-islemleri-195.md) · Toplu düzenleme, silme, onay, ret ve yeniden teslimi sentetik verilerle sına. Başlanmış işleri ve geçmiş kararları koru.

### Faz 7 · Sınavlar ve gelişim grafikleri

- [x] **196** · [196 · Sınav sonuçlarını eşleştirme](docs/sinav-eslestirme-196.md) · Eski ve yeni sınav sonuçlarını öğrenci, ders, oturum ve sınav türü bazında eşleştir.
- [x] **197** · [197 · Net gelişimi ve ders grafikleri](docs/net-gelisimi-197.md) · Net gelişimi, ders grafikleri ve önceki geçerli sınav karşılaştırmasını birden fazla tarih ve eksik sonuçlarla kontrol et.
- [x] **198** · [198 · Sınav sıralamaları ve ortalamalar](docs/sinav-siralamalari-198.md) · Sınıf, şube ve kurum sıralamaları ile ortalamaları doğrula. Katılmayan öğrenciyi sıfır sayma.
- [x] **199** · [199 · Sınav netleri ve belge puanları](docs/sinav-hesaplari-199.md) · LGS, TYT, AYT ve YDT hesaplarını ayrı doğrula. Belge puanı ile neti ayır ve geçersiz sonuçları dışla.
- [x] **200** · [200 · PDF ve Excel sınav aktarımı](docs/sinav-aktarimi-200.md) · Örnek PDF ve Excel dosyalarıyla önizleme, öğrenci eşleştirme, mükerrer kayıt ve aktarımı yalıtılmış ortamda sına. Kaynak bilgilerini koru.

### Faz 8 · Yönetici paneli

- [x] **201** · [201 · Yönetim kısayolları ve geri dönüş](docs/yonetim-kisayollari-201.md) · Eski yönetim kısayollarını yeni kademe ekranlarına eşleştir. Yetkili yönetici için erişim ve geri dönüş yollarını doğrula.
- [x] **202** · [202 · Şube detayı ve geçişler](docs/sube-detayi-202.md) · Sınıf detayında öğrenci, branş öğretmeni, kaynak listeleri ve şube geçişlerini doğrula. Eski düzenleme durumunu temizle.
- [x] **203** · [203 · Güvenli parola sıfırlama](docs/parola-sifirlama-203.md) · Öğrenci ve öğretmen hesap yönetimini güvenli parola sıfırlamaya bağla. Ortak parola yöntemini geri getirme.
- [x] **204** · [204 · Yönetici raporları ve kademe yetkileri](docs/yonetici-raporlari-204.md) · Yönetici raporları, sınıf analizleri, kurum istatistikleri ve veri yönetimini kademe yetkileriyle doğrula.

### Faz 9 · Tasarım ve mobil uyumluluk

- [x] **205** · [205 · Görsel karşılaştırma](docs/gorsel-karsilastirma-205.md) · Renk, yazı, kart, ikon, gölge, kenarlık ve boşlukları 155 referanslarıyla karşılaştır. Bilinçli farkları belgele.
- [x] **206** · [206 · Mobil kullanım kontrolü](docs/mobil-kontrol-206.md) · Mobil menü, kart, tablo, grafik, açılır liste ve formlarda uzun adları, Türkçe karakterleri, dokunma alanlarını ve taşmayı kontrol et.
- [x] **207** · [207 · Görsel karşılaştırma ve gezinme](docs/gorsel-gezinme-207.md) · Referans ekranlarla görsel karşılaştırmayı tüm hedef boyutlarda tekrarla. Yüklenme kaymalarını ve gezinme sorunlarını kaydet.

### Faz 10 · Son doğrulama ve yayın kararı

- [x] **208** · [208 · İşlevsel ve görsel regresyon](docs/regresyon-208.md) · Üç rol ve iki kademede işlevsel ve görsel regresyon testlerini çalıştır. 153–154 envanterindeki her satırı kanıta bağla.
- [x] **209** · [209 · Yalıtılmış karşılaştırma](docs/yalitilmis-kontrol-209.md) · Yetkiler, veri izolasyonu, performans, kayıt bütünlüğü ve geri dönüşü yalıtılmış ortamda 157 ölçümleriyle karşılaştır.
- [x] **210** · [210 · Staging kabul raporu](docs/staging-kabul-210.md) · [210 · Staging testleri](docs/staging-test-210.md) · [210 · K3 tekrar testi](docs/k3-staging-210.md) · 6 teknik geçiş, K3 kapandı. Kullanıcı kabulü 0/6. Staging kabulü için karşılaştırmalı rapor hazırla. Test ortamındaki kullanıcı kabulünü, açık riskleri ve sonuçları kaydet.
- [ ] **211** · Yalnızca canlı yasağı kaldırılıp ayrıca açık yayın onayı verilirse kontrollü yayın, son kontroller ve belge kapanışını yap. Şu anda kapsam dışı.

### Ortak kabul ölçütleri

Her görevde ilgili rol, kademe, veri kapsamı, beklenen ve gözlenen sonuç, test kanıtı, kalan risk ve geri dönüş yolunu kaydet. Uygulama değişikliklerinde ilgili otomatik testleri, derlemeyi ve tarayıcı hatalarını kontrol et. Gerçek kullanıcı verisi yerine sentetik örnekler kullan. Görsel kontrollerde 320×568, 360×800, 390×844, 430×932, 768×1024, 1024×768, 1366×768, 1440×900 ve 1920×1080 boyutlarını kapsa.

## Yol haritası sonrası bağımsız görevler

- [ ] **151** · [151 · Harici yedek kontrolü ve dal eşitleme](docs/harici-151.md) · Yerel ZIP özeti ve ayrı anahtarla paket doğrulaması geçti. Harici kopyaların yolları bekleniyor.

- [x] **150** · **Tamamlandı** · [150 · Güncel uygulama yedeği](docs/yedek-150.md) · 29 Aralık 2026 · 12.41.34 TSİ · 51 tablo, 6.390 satır ve tek PDF yalıtılmış ortamda geri yüklendi. 115 kapsamındaki aynı 10 eski aktarım için LIMITED sürüyor. Harici kopyalar teyit edilmedi.

<a id="plan-112"></a>
## 26 Aralık 2026 · 40 görevlik yol haritası

Öncelik yukarıdan aşağıya okunur. 115 sınırlı risk kabulüyle tamamlandı. **092** sonradan tamamlandı. 40 tamamlandı, 0 açık, 0 ertelendi ve 0 planlandı. 092 ve 109 mevcut numaralarıyla bu plana dahildir. 117, 110 ve 111'in birlikte doğrulanmasıdır.

Her görevde durum, kanıt ve kalan işi aynı satırda güncelle. Tamamlandığında kutuyu işaretle. Açık işte kısmi kanıt vardır. Ertelenen iş yeni kararı bekler. Planlanan iş henüz başlamamıştır. Geçerli eski kanıtı sürümüyle kullan, değişen kapsamı yeniden sına. Her görev için ayrı rapor ver. Bu liste canlı erişim, yazma, silme veya yayın onayı vermez.

### 1 · Proje hafızası ve veri güvenliği · 6 görev

- [x] **112** · **Tamamlandı** · 26 Aralık 2026 · [Hafıza ve görev durumu](CHANGELOG.md) uzlaştırıldı. Sadece belgeler değişti.
- [x] **113** · **Tamamlandı** · 26 Aralık 2026 · [113 incelemesi](docs/ortam-karsilastirma-113.md) ile GitHub, Vercel ve Supabase karşılaştırıldı. Şema farkları 114–116 ve 145 için kaydedildi.
- [x] **092** · **Tamamlandı** · [092 · Çevrimdışı kurtarma](docs/cevrimdisi-kontrol-092.md) · 29 Aralık 2026 · Tamamlandı. Ayrı özet eşleşti. Temel yedek ve şifreli fark doğrulandı. 51 tablo, 5.650 satır, 193 işlev ve bir PDF geçti. Yol haritası 40/40. Yeni iş için kullanıcı kararı bekleniyor.
- [x] **114** · **Tamamlandı** · 26 Aralık 2026 · [114 · Canlı yedeği](docs/yedek-114.md) ile 51 tablo, bir PDF, envanter ve ayrı anahtar doğrulandı. Geçmiş kaynak türleri 115 ve 123 kapsamında.
- [x] **115** · **Tamamlandı** · 28 Aralık 2026 · [115 · Sınırlı risk kabulü](docs/sinirli-kurtarma-115.md) · [Geri yükleme](docs/yedek-115.md) ve [10/10 eşleşme](docs/kimlik-146.md) temelinde yalnız kaynak belirsizliği kabul edildi. LIMITED korunur.
- [x] **116** · **Tamamlandı** · 26 Aralık 2026 · [116 · Sentetik rol kontrolleri](docs/rol-kapsami-116.md) yerel staging kopyasında üç rol için geçti. 148/148. Uzak RLS kabulü kapsam dışı.

### 2 · Ödev sistemi · 7 görev

- [x] **109** · **Tamamlandı** · 26 Aralık 2026 · [109 · Ödev verme son kabulü](docs/odev-kapsami-109.md) iki kademe SQL, dört Chrome senaryosu ve 62/62 test ile geçti.
- [x] **117** · **Tamamlandı** · 26 Aralık 2026 · [117 · Silme ve yeniden atama](docs/odev-silme-117.md) iki kademede güncel portal yolu için geçti. Eski grup istisnası ve lise test yordamı farkı kaydedildi.
- [x] **118** · **Tamamlandı** · 26 Aralık 2026 · [118 · Ödev türleri ve tekrar engeli](docs/odev-kapsam-118.md) iki kademede karşılaştırıldı. Türler arası tekrar olasılığı kaydedildi. Dönüşüm yapılmadı.
- [x] **119** · **Tamamlandı** · 26 Aralık 2026 · [119 · Ödev alıcıları](docs/odev-alicilari-119.md) iki kademede 16 SQL ve 12 Chrome senaryosuyla doğrulandı.
- [x] **120** · **Tamamlandı** · 26 Aralık 2026 · [120 · Kitap, konu ve test sayıları](docs/odev-sayilari-120.md) ile konu kilidi ve alıcı başına testler doğrulandı. 118 çakışması 134’e bağlı.
- [x] **121** · **Tamamlandı** · [121 · Ödev yönetimi](docs/odev-yonetimi-121.md) iki kademede doğrulandı. Kapsamsız eski lise çağrısı ve eski SQL beklentileri raporlandı.
- [x] **122** · **Tamamlandı** · [122 · Haftalık plan](docs/haftalik-plan-122.md) iki kademede geçmiş hafta, günlük dağılım, teslim, kontrol ve onay doğrulandı. 501 ve 1 ödevli haftalar eksiksiz eşleşti.

### 3 · Sınav ve akademik takip · 7 görev

- [x] **123** · **Tamamlandı** · [123 · Aktarım kanıtları](docs/aktarim-kaniti-123.md) incelendi. Testte 6, 114 yedeğinde 10 kaynak belirsiz. Üç Excel işareti ve bir PDF bağlantısı kaydedildi. 115 sınırlı risk kabulüyle kapandı.
- [x] **124** · **Tamamlandı** · [124 · Excel ve PDF kabulü](docs/sinav-yukleme-124.md) iki kademede ad ve tarih düzeltme, öğrenci eşleştirme, önizleme ve mükerrer kayıt kontrolleri geçti.
- [x] **125** · **Tamamlandı** · [125 · LGS kabulü](docs/lgs-kabul-125.md) soru sınırları, doğru, yanlış, boş, ders ve oturum netleri, toplam ve belge puanı üç panelde doğrulandı.
- [x] **126** · **Tamamlandı** · [126 · YKS kabulü](docs/yks-kabul-126.md) bölüm sınırları, netler, beş belge puanı ve eksik puan gösterimi testte doğrulandı.
- [x] **127** · **Tamamlandı** · [127 · Sınıf ve kurum sıralamaları](docs/siralama-127.md) için puan, net, kademe ve eşitlikte 1, 2, 2, 4 kuralı doğrulandı.
- [x] **128** · **Tamamlandı** · [128 · Gelişim grafikleri](docs/gelisim-128.md) için filtreler, önceki geçerli sonuçlar ve eksik sınavlar doğrulandı.
- [x] **129** · **Tamamlandı** · [129 · Üç panelde sınav sonuçları](docs/roller-129.md) kimlik, değer ve görünürlük sınırları açısından karşılaştırıldı.

### 4 · Üç panelin genel kabulü · 7 görev

- [x] **130** · **Tamamlandı** · [130 · Yönetici kabulü](docs/yonetici-130.md) menü, temel işlemler, boş liste, hata ve yeniden deneme kontrolleri testte geçti.
- [x] **131** · **Tamamlandı** · [131 · Öğretmen paneli](docs/ogretmen-131.md) menü, atama, ödev, rapor ve hata kontrolleri geçti. Eski SQL beklentisi 143-A ile güncellendi.
- [x] **132** · **Tamamlandı** · [132 · Öğrenci paneli](docs/ogrenci-132.md) menü, profil, ödev, dolu ve boş plan ile sınav ayrıntıları testte doğrulandı.
- [x] **133** · **Tamamlandı** · [133 · Kademe ve şube geçişleri](docs/kademe-gecisleri-133.md) için 6199473 düzeltmeleri 5c22047 üzerinde tekrar doğrulandı. Beş Chrome senaryosu dahil 126 test geçti.
- [x] **134** · **Tamamlandı** · 27 Aralık 2026 · [134 · Kaynak ve öğrenci ilerlemesi](docs/kaynak-takibi-134.md) ve [134-A · Test sayaçları](docs/test-sayaclari-134-a.md) iki kademede geçti. 118 ve 120 için kesin eşleşmede uyarı önerildi.
- [x] **135** · **Tamamlandı** · 27 Aralık 2026 · [135 · Bildirim ve duyuru kontrolleri](docs/bildirimler-135.md) iki kademede yönetici, öğretmen ve öğrenci için geçti. Hedef kitle ve okunma ayrımı doğrulandı.
- [x] **136** · **Tamamlandı** · 27 Aralık 2026 · [136 · Parola ve oturum akışları](docs/parola-oturum-136.md) kapsamında parola üretimi, tek gösterim, ilk giriş, sıfırlama, oturum yenileme, Beni hatırla ve çıkış katman bazında geçti.

### 5 · Performans ve teknik temizlik · 6 görev

- [x] **137** · **Tamamlandı** · 27 Aralık 2026 · [137 · Üç panelin ekran kontrolleri](docs/paneller-137.md) telefon, tablet ve masaüstünde geçti. [083](docs/ogrenci-kartlari-083.md) ölçümleriyle karşılaştırıldı.
- [x] **138** · **Tamamlandı** · 27 Aralık 2026 · [138 · Panel açılışları ve sorgular](docs/performans-138.md) ile 025 ve 046 karşılaştırıldı. 18 açılışta gereksiz tekrar saptanmadı.
- [x] **139** · **Tamamlandı** · 27 Aralık 2026 · [139 · Paket boyutları ve derleme uyarıları](docs/paketler-139.md) incelendi. Açılış yükü ve öncelikli iyileştirmeler ölçüldü. [139-A · Sekiz ekranın geç yüklenmesi](docs/paketler-139-a.md) staging’de tamamlandı (%17,6 azalma).
- [x] **140** · **Tamamlandı** · 27 Aralık 2026 · [140 · Eski dallar](docs/eski-dallar-140.md) karşılaştırıldı. 34 aday, 13 koruma önerisi. Silme yapılmadı. 084 geçerli.
- [x] **141** · **Tamamlandı** · 27 Aralık 2026 · [141 · Kullanılmayan kod ve bağımlılıklar](docs/temizlik-141.md) tarandı. [085](docs/temizlik-085.md) sonrası silme riskleri kaydedildi. Silme yapılmadı. 0a1562d üzerinde tekrar doğrulandı. Silme yapılmadı.
- [x] **142** · **Tamamlandı** · 27 Aralık 2026 · [142 · Staging Supabase izinleri](docs/supabase-142.md) ve yapılandırma incelendi. 19 bilgi notu ve düzeltme etkileri raporlandı. İzin değişmedi.

### 6 · Nihai kabul ve yayın · 7 görev

- [x] **143** · **Tamamlandı** · 27 Aralık 2026 · [143 · Otomatik test ve derlemeler](docs/testler-143.md) aynı sürümde raporlandı. [143-A · SQL testleri ve geçişler](docs/sql-143-a.md) ile yedi başarısız dosya ve iki geçiş yerelde geçti.
- [x] **144** · **Tamamlandı** · 27 Aralık 2026 · [144 · İki kademede panel kabulü](docs/paneller-144.md) katman bazında geçti. Altı sentetik akış, on tarayıcı testi ve 31 SQL dosyası. Uzak hesap sınanmadı.
- [x] **145** · **Tamamlandı** · 28 Aralık 2026 · [Geçiş ve geri dönüş](docs/gecis-145.md) 146 kapsamında 114 yedeğiyle doğrulandı. Kayıtlar ve izinler korundu.
- [x] **146** · **Tamamlandı** · 28 Aralık 2026 · [146 · Kapanış ve harici kopya teyidi](docs/son-yedek-146.md) · [146 · Canlı hedef ve geri dönüş](docs/hedef-kontrol-146.md) · [146 · Sahiplik devri olmadan beşinci geçiş](docs/devirsiz-gecis-146.md) · Yalıtılmış prova geçti. [146 · Önceki sürüm uyumu](docs/onceki-surum-146.md) · Tam dönüşte 42501. Yeni şema veya 5 korunarak sınanan çağrılar geçti. [146 · Kalıcı geri dönüş paketi](docs/geri-donus-paketi-146.md) yalıtılmış provayı geçti. [146 · Güncel yedek ve prova](docs/son-yedek-146.md) · 22.59.17 provası geçti. Yazmalar durdurulmadı. Harici kopyalar kullanıcı teyitli. Kesim kontrolü 147 kapsamında. · [146 · Son yayın değerlendirmesi](docs/yayin-hazirligi-146.md) · Yayın anı koşulları 147 kapsamında. 147 başlamadı. · [146 · Aday testleri](docs/aday-testleri-146.md) · Yerel otomatik kontroller geçti. [146 · Gerçek panel oturumları](docs/panel-oturumlari-146.md) · Üç rol iki kademede doğrulandı. Öğrenci çıkışı ve yenileme geçti. · [146 · İzin ve geri dönüş provası](docs/izin-provasi-146.md) · 17 fark bellekte kapandı. [146 · Ödev yetkisi](docs/odev-izin-146.md) · 42501 oluşturma ve teslim için bellekte çözüldü. [146 · Ödev yönetimi](docs/odev-yonetimi-146.md) · [146 · Sürümlü ödev geçişi](docs/odev-gecis-146.md) · İleri ve geri SQL bellekte geçti. [146 · Test uyumluluğu](docs/test-uyumu-146.md) · [146 · Test şemasına özel geçiş](docs/test-gecis-146.md) · [146 · Staging ödev testi](docs/staging-odev-146.md) · Staging geçişi, tarayıcı 6/6 ve SQL 8/8 geçti. [Yeni yedeğin](docs/yedek-146.md) ve anahtarın ayrı harici kopyaları kullanıcı teyitli. [146 · Kurtarma kabulü](docs/kurtarma-kabulu-146.md) · 45/45 geçti. Sınırlı kurtarma tam kabul sağlamıyor. [146 · İstisna değerlendirmesi](docs/istisna-146.md) · On eski aktarım için risk kabul edildi. [146 · İşlem kimliği kontrolü](docs/kimlik-146.md) · Yerel paket özetleri 4/4 eşleşti. [146 · Yayın değerlendirmesi](docs/yayin-hazirligi-146.md) · 114 ve 146 paketlerinde 10/10 kimlik ve üç sınav tablosu eşleşti. Kaynak türleri hâlâ belirsiz, sonuç LIMITED. [146 · Katalog geçişi](docs/katalog-gecis-146.md) · 146 kopyasına özel 20261228163900 iki turda ileri ve geri geçti. 51 tablo, 5.677 satır ve izinler korundu. 20261228153300 ile birlikte çalıştırma. [146 · Birleşik prova](docs/birlesik-gecis-146.md) · 146 arşivinde altı geçiş, ters sıra ve iki kesinti kontrolü geçti. 51 tablo, 5.677 satır, 2.780 etkin izin ve 11 sütun izni eşleşti. [146 · İlk tarayıcı turu](docs/tarayici-durum-146.md) · İki kademede teslim, öğretmen onayı ve geri alma 6/6 geçti. Prova geri alındı. İki ödev ilk durumunda, dokuz tablo özeti aynı. [146 · Bireysel atama ve kitap seçimi](docs/kitap-secimi-146.md) · 20261228153300 yalnız lgs-takip-staging üzerinde uygulandı. İki kademede hedef, yayınevi ve ödev geçmişi eşleşti. Dokuz tablonun kayıt özetleri korundu. [146 · Basınç Test 37](docs/fen-brans-146.md) · Branş uyarısı düzeltildi. Gerçek öğretmen oturumunda 8A ve 9-A için ödev ve paket kontrolleri geçti. Ödev kaydedilmedi. Dokuz tablo özeti önceki ölçümle aynı. Kalan [yayın koşulları](docs/yayin-hazirligi-146.md) bekliyor.
- [x] **147** · **Tamamlandı** · 28 Aralık 2026 · [147 · Yayın tamamlandı](docs/yayin-147.md) · Altı geçiş uygulandı. Canlıda üç oturum kontrol edildi. Öğrenci ekranında 9 bekleyen, 8 tamamlanan ödev ve %47 ilerleme tutarlı. Oturum ve geçiş geçmişi dışında 49 tablo yedekle aynı. Yönetici ödevlerinde eksik ad gösterimi ve dolu öğrenci sınav ayrıntısı 148 kapsamında izlenecek.
- [x] **148** · **Tamamlandı** · 29 Aralık 2026 · [148 · Canlı kabul tamamlandı](docs/kabul-148.md) · 2b9d850 yönetici ekranında doğrulandı. 393 görünür ödevin 20 satırında ad ve pasif etiketi var. Eksik ad mesajı kalmadı. 436 ödev korundu. SQL geçişi yok. Sırada 149 var.
- [x] **149** · **Tamamlandı** · 29 Aralık 2026 · [Genel kapanış](docs/kapanis-149.md) raporlandı. O sırada ertelenen 092 aynı gün tamamlandı.

## Önceki görevlerin kabul kayıtları

Aşağıdaki tarihlerdeki bulgular ilgili çalışmanın kapsamını gösterir. 092 ve 109 yukarıdaki planda izlenir. 108 için bu sürümde doğrulanabilir görev kaydı yoktur. Numara korunur ve tamamlanmış sayılmaz.

### Önceki aşama 1 – Yayın sonrası kabul

Canlıdaki gerçek hesap kontrollerinde kullanıcı kendisi oturum açar. Onaylanmış görüntüleme kapsamı içinde kal. Yeni test kaydı oluşturmayı gerektiren senaryoları test ortamında yürüt.

- [x] **002** · Yönetici girişi ve iki kademeye erişim. Doğru kurum ve iki kademe seçeneği görünmeli.
  - 20 Aralık 2026 canlı kabulünde kurum ve yönetici rolü ekran kanıtıyla doğrulandı. Kullanıcı Sınıflar, Öğrenciler, Öğretmenler ve Kaynaklar bölümlerinde Ortaokul ve Lise düğmelerinin çalıştığını ve listelerin seçilen kademeye göre doğru güncellendiğini doğruladı.
- [x] **003** · Öğretmen girişi. Etkin atamaların izin verdiği sınıflar ve öğrenciler görünmeli.
  - 20 Aralık 2026 canlı kabulünde kullanıcı öğretmen hesabıyla giriş yaptı. Öğrencilerim bölümünde yalnızca etkin atamalardaki sınıfların göründüğünü ve öğrenci listelerinin atamalarla eşleştiğini doğruladı.
- [x] **004** · Öğrenci girişi. Doğru profil, kendi ödevleri ve sınav sonuçları görünmeli.
  - 20 Aralık 2026 tarihinde kullanıcı canlı öğrenci hesabında yalnızca kendi profilini, ödevlerini ve sınav sonuçlarını gördüğünü doğruladı.
- [x] **005** · Kademe geçişi. Sınıf, ders, kaynak, ödev ve sınav listelerinde önceki kademeden veri kalmamalı.
  - 20 Aralık 2026 tarihinde kullanıcı canlı yönetici oturumunda Ortaokul ve Lise arasında geçiş yaptı. Beş listenin tamamında önceki kademeye ait veri kalmadığını doğruladı.
- [x] **006** · Geçiş öncesi kayıtların ekranlardaki görünümünü doğrula. Sınıfsız aktif ve pasif öğrencilerin durumu korunmalı.
  - 21 Aralık 2026 · Kullanıcı canlıda 20 aktif öğrencinin 2 tanesinin sınıfsız olduğunu, 6 pasif öğrencinin ve eski ödev, çalışma ve sınav kayıtlarının göründüğünü doğruladı. [Kontrol sonuçları](CHANGELOG.md)

### Önceki aşama 2 – Veritabanı ve güvenlik

- [x] **007** · Supabase güvenlik uyarılarını incele. Gerekli izinleri belirle, düzeltme önerisini ve etkisini kaydet.
  - 21 Aralık 2026 · Yalnızca test ortamında dört sınav işlevi düzeltildi. Danışmanda 0 hata, 0 uyarı, 16 bilgi. [Sonuçlar ve geri dönüş](DATABASE_CHANGES.md)
- [x] **008** · Yönetici, öğretmen ve öğrenci izinlerini test ortamında kontrol et. Başka kuruma, yetkisiz kademeye ve başka öğrenciye erişim reddedilmeli.
  - 21 Aralık 2026 · Test projesinde salt okunur liste ve sahiplik kontrolleri geçti. İkinci kurum ve sınırlı kademe kontrolleri [yalıtılmış senaryoda](tests/sql/teacher-school-access/three-role-scope.sql) doğrulandı.
- [x] **009** · Oturum sonlandırma, süre aşımı ve yetki iptalini test et. Geçersiz oturum yeniden açılamamalı.
  - 21 Aralık 2026 · Test projesinde 13 iptal edilmiş oturum reddedildi. Çıkış, süre sınırı, tekrar kullanım ve kademe yetkisi iptali [yalıtılmış senaryoda](tests/sql/teacher-school-access/session-revocation.sql) doğrulandı.
- [x] **010** · Veritabanı ve dosya depolaması için yedek kapsamını, maliyeti ve saklama yöntemini belirle.
  - 21 Aralık 2026 · Veritabanı ve özel dosyalar için [yedekleme planı](CHANGELOG.md) hazırlandı. Otomasyon etkinleştirilmedi.
- [x] **011** · Yalıtılmış ortamda geri yüklemeyi doğrula. Kurtarma adımlarını, veri karşılaştırmasını ve geri dönüş sınırlarını kaydet.
  - 21 Aralık 2026 · Şifreli test yedeğinden 53 tablo, 2.038 satır ve 256 anahtar kısıtı doğrulandı. Kullanıcı PDF-Dogrula.cmd ile 91.316 baytlık dosyanın geri yükleme kontrolünün geçtiğini bildirdi. [Kapsam](DATABASE_CHANGES.md)

### Önceki aşama 3 – Modül eksikleri

Aşağıdaki maddeler mevcut işlevlerde eksik kontrolü içindir. Önce geçerli kanıtları incele. Daha önce doğrulanmış ve etkilenmemiş senaryoları yeniden çalıştırma.

- [x] **012** · Üç panelin menüleri, temel işlevleri ve hata durumları. Rol bazlı eksikleri listele. 21 Aralık 2026 · [Sentetik test sonuçları ve kapsam](CHANGELOG.md). Haftalık plan bulgusu 016 ile kapandı. Panel bulguları 032 ile kapandı.
- [x] **013** · Sınıf, ders, öğrenci profili ve öğretmen atamaları. Kademe ve şube filtrelerini doğrula. 21 Aralık 2026 · [İnceleme sonuçları](CHANGELOG.md). Şube değişiminde açık kalan öğrenci formu 033 kapsamında.
- [x] **014** · Kaynak, kitap, sayfa ve test takibi. Kısmi ilerleme, mükerrer kayıt engeli ve öğrenci bazlı renkler tutarlı olmalı.
  - 21 Aralık 2026 · [Test incelemesi](CHANGELOG.md) yapıldı. Sayaçlar 034 ile eşitlendi. 035 ile renkler eklendi. [Son kabul](CHANGELOG.md) geçti. SQL senaryosu 030 ile doğrulandı.
- [x] **015** · Bireysel ve toplu ödev oluşturma, teslim, öğretmen onayı ve sayaçlar aynı durumu göstermeli. 21 Aralık 2026 · [İki kademede kabul geçti](CHANGELOG.md).
- [x] **016** · Haftalık plan, günlük dağılım ve kontrol günü iki panelde doğrulandı. 21 Aralık 2026 · [036 ve 037 sonrası son kabul](CHANGELOG.md).
- [x] **017** · LGS ders, oturum ve toplam netleri üç panelde doğrulandı. 21 Aralık 2026 · [038–040 sonrası son kabul](CHANGELOG.md).
- [x] **018** · TYT, AYT ve YDT sınavlarında bölümler, soru sınırları ve puan hesapları tutarlı olmalı.
  - 21 Aralık 2026 · f04e918 üzerinde dokuz bölüm, netler ve beş belge puanı son kabulü geçti. [Kanıt](CHANGELOG.md)
- [x] **019** · Toplu Excel yükleme. Kademe bazlı öğrenci ve ders eşleştirmesi ile mükerrer yükleme korumasını kontrol et.
  - 21 Aralık 2026 · [Son kabul](CHANGELOG.md) 7a05f81 üzerinde geçti. Öğrenci, ders ve tekrar yükleme kontrolleri doğrulandı.
- [x] **020** · Sınıf ve kurum sıralamalarını eşit puanlar dahil doğrula. Örnek sıra `1, 2, 2, 4`.
  - 21 Aralık 2026 · [Son kabul](CHANGELOG.md) 5d62cc6 üzerinde geçti. Sınıf ve kurumda eşit puan ve eşit net ayrı ayrı 1, 2, 2, 4 sonucunu verdi.
- [x] **021** · Gelişim grafikleri ve raporlar. Önceki geçerli sınav karşılaştırması ve sınıf analizi aynı kayıtları kullanmalı.
  - 21 Aralık 2026 · [Son kabul](CHANGELOG.md) 30c3ef7 üzerinde geçti. Grafik, önceki geçerli sınav farkı ve sınıf analizi aynı filtreli kayıtlarla doğrulandı.
- [x] **022** · Bildirim ve duyurular yalnızca yetkili hedef kitlede görünmeli.
  - 21 Aralık 2026 · [Rol, kademe, hedef kitle ve okundu kontrolleri](CHANGELOG.md) c658184 üzerinde geçti.

### Önceki aşama 4 – Teknik düzen

- [x] **023** · Eski dalları ve kullanılmayan kod adaylarını listele. Bağımlılıkları ve silme riskini bildir.
  - 21 Aralık 2026 · [73 dalın envanteri, kod ve paket riskleri](docs/teknik-inceleme-023.md) kaydedildi. Silme yapılmadı.
- [x] **024** · Sabit test adresini `staging` dalına bağla. 20 Aralık 2026 tarihinde `ca40f59` → `904f003` otomatik geçişi doğrulandı. Kullanıcı kapsamı test ortamıyla sınırladı. Canlı eşleşmesi sonraki onaylı yayında [yayın prosedürü](DEPLOYMENT.md) kapsamında kontrol edilecek.
- [x] **025** · 21 Aralık 2026 · [Üç panelin başlangıç ölçümleri](docs/performans-025.md) kaydedildi. Sonraki ölçüm 046 kapsamında.
- [x] **026** · 21 Aralık 2026 · Üç panelde telefon ve tablet boyutlarında giriş, menü, tablo, grafik ve form kontrolleri geçti. [Sentetik kabul ve kapsam](CHANGELOG.md)
- [x] **027** · 21 Aralık 2026 · [README](README.md) güncellendi. On tarihsel belgenin içeriği korundu ve güncel kayıtlara bağlandı. [Karşılaştırma](CHANGELOG.md)

- [x] **028** · Öğretmen panelinde sınıfa konu ödevi. Sınıf ve kitap seçildikten sonra kitaptaki konular görünsün. Önceden verilen konular seçilemesin ve yeni konunun yayımlanmış testleri birlikte atanabilsin.
  - 20 Aralık 2026 · Sentetik tarayıcı kontrolü ve yalıtılmış SQL provası geçti. Test veritabanı geçişi ve önizleme sağlık kontrolleri doğrulandı. İlgili görev: 015.

- [x] **029** · 21 Aralık 2026 · 19 hata 040 ile giderildi. İlgili kaynaklar ve test verileri değişmediği için [51 testin sonuçları](CHANGELOG.md) geçerli.

- [x] **030** · 21 Aralık 2026 · İki kademede sayfa çakışması, istek tekrarı, paket onayı ve tekil gecikme bildirimi [yalıtılmış SQL testlerinde](CHANGELOG.md) doğrulandı.
- [x] **031** · 21 Aralık 2026 · Staging önizleme ayarı düzeltildi. Kullanıcı yönetici, öğretmen ve öğrenci panellerinin test ortamında çalıştığını doğruladı. [Sonuç](CHANGELOG.md)
- [x] **032** · 22 Aralık 2026 · Yetki reddi, servis hatası ve boş sonuç ayrıldı. Rapor başlıkları ve öğretmen sayaçları [tarayıcıda doğrulandı](CHANGELOG.md).
- [x] **033** · 21 Aralık 2026 · Şube ve arama filtresi dışında kalan öğrenci formu kapanıyor. Kaydedilmemiş değişikliklerde geçiş için onay isteniyor. [Test sonuçları](CHANGELOG.md)
- [x] **034** · 21 Aralık 2026 · Öğretmen ve öğrenci kitap ilerlemesi eşitlendi. 34 ortak kayıtta fark yok. [Doğrulama](CHANGELOG.md)
- [x] **035** · 21 Aralık 2026 · Öğretmen kaynaklarında öğrenciye ve kitaba özel beş renkli sayfa takibi etkinleştirildi. [Sonuçlar](CHANGELOG.md)
- [x] **036** · 21 Aralık 2026 · Günlük sayfa dağılımı, hafta geçişi ve kontrol günü iki panelde düzeltildi. [Sonuçlar](CHANGELOG.md)
- [x] **037** · 21 Aralık 2026 · Haftalık karma hedefler ve durumlar iki panelde eşitlendi. [Sonuçlar](CHANGELOG.md)

- [x] **038** · LGS soru sınırları ve geçersiz sonuçların gösterimi düzeltildi. [Kontroller](CHANGELOG.md)
- [x] **039** · Sözel, sayısal ve toplam netler üç panelde ortak hesapla gösteriliyor. [Sonuçlar](CHANGELOG.md)
- [x] **040** · Sınav deposunun yapılandırma, eşzamanlı kayıt ve inceleme kuyruğu testleri düzeltildi. [Sonuçlar](CHANGELOG.md)

- [x] **041** · Canlı uygulama verileri ve tek PDF şifreli yedeklendi. Yerel geri yükleme, beş geçiş ve işlem geri alma provası geçti. [Kanıt](DATABASE_CHANGES.md).

- [x] **042** · YKS raporunda beş belge puanı doğrulandı. Geçerli puanlar ve netler korundu. [Kontroller](CHANGELOG.md)

- [x] **043** · Eski ortak sınav ve yeniden adlandırılmış YKS yüklemeleri testte engellendi. [Geçiş ve doğrulama](DATABASE_CHANGES.md)

- [x] **044** · Filtreli sınıf ve kurum raporlarında net ve belge puanı sıralamaları ayrıldı. [Eşitlik ve eksik puan testleri](CHANGELOG.md) geçti.

- [x] **045** · LGS karnesi önceki geçerli sınavı grafikle aynı filtreli listeden seçiyor. [Doğrulama](CHANGELOG.md)

- [x] **046** · 21 Aralık 2026 · Logo ve ilk paket küçültüldü. Duyuru alıcıları istek üzerine doğrulanıyor. [025 ile karşılaştırma ve yetki testleri](docs/performans-046.md).

- [x] **047** · 22 Aralık 2026 · [Yayın öncesi inceleme](docs/yayin-oncesi-047.md) tamamlandı. Sonraki uyum ve yayın kayıtları 063 ve 057’de.

- [x] **048** · 22 Aralık 2026 · 043 için [salt okunur şema kontrolü ve sonuç kılavuzu](docs/sema-kontrolu-048.md) hazırlandı. Yerel testler geçti. Canlı uyumu henüz doğrulanmadı.

- [x] **049** · 22 Aralık 2026 · [Altı SQL değişikliğinin birlikte uygulanması ve işlem sonrası geri dönüş](docs/gecis-provasi-049.md) sentetik kopyada geçti. Sonraki uyum için 063 ve 064’e bak.

- [x] **050** · 22 Aralık 2026 · [Yerel izin incelemesi](docs/yetki-incelemesi-050.md) tamamlandı. Kurulum paketindeki izin eksikliği 053 ile giderildi. Canlıya erişilmedi.

- [x] **051** · 22 Aralık 2026 · [Yedek kanıtları ve YKS kurtarma provası](docs/kurtarma-051.md) incelendi. İki yeni özet geri yüklendi, iki eski boş değer korundu.

- [x] **052** · 22 Aralık 2026 · [Yayın öncesi veritabanı ve izin değerlendirmesi](docs/yayin-karari-052.md) tamamlandı. Sonraki yayın 057’de, yeni kurtarma çalışması 114–115’te.

- [x] **053** · 22 Aralık 2026 · [Üç ödev işlevinin sunucu izinleri](CHANGELOG.md) kurulum üreticisinde düzeltildi. Test projesindeki altı imza salt okunur doğrulandı. 053 tamamlandığında 051 ve 052 bekliyordu.

### Önceki aşama 5 – Son kabul, canlı yayın ve temizlik

[052 yayın kararını](docs/yayin-karari-052.md) dikkate al. Her görev için ayrı rapor ver. Planın kaydedilmesi canlı erişim, yayın veya silme onayı vermez.

- [x] **054** · 22 Aralık 2026 · [73 çalışma dalı ve beş açık PR](docs/dal-incelemesi-054.md) incelendi. Silme yapılmadı. Yönlendirme testi 059 kapsamında.
- [x] **055** · Test ortamında tüm otomatik testleri, derlemeyi ve üç panelin iki kademedeki temel işlevlerini, erişim sınırlarını ve mobil görünümünü doğrula. Yayına engel bulguları ve sınanan sürümü kaydet.
  - 22 Aralık 2026 · [8c9e084 sonuçları](docs/son-kabul-055.md) · İlk turdaki bulgular 060–062 ile kapandı.
  - 22 Aralık 2026 · [8caf7bc](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/8caf7bc87951516dccd1ea1a166f904204d4687f) · [Son kabul](docs/son-kabul-055.md) geçti. 1.865 Vitest, 22 farklı Playwright senaryosu, 12 panel kontrolü, 7 PGlite betiği, TypeScript ve iki derleme başarılı.
- [x] **056** · 051’deki kurtarma kanıtlarını değerlendir. Kullanıcının canlı yedekleme onayıyla veritabanı ve yüklenen dosyaların güncel yedeğini al. Geri yüklemeyi ve bekleyen geçişleri yalıtılmış ortamda prova et. Kayıt sayılarını, YKS özetlerini, dosya bütünlüğünü ve geri dönüş planını doğrula. Canlıda değişiklik yapma.
  - 22 Aralık 2026 · [056 raporu](docs/yedek-056.md) · Şifreli yedek ve dört geçişin ters provası geçti. [063 provası](docs/tekrar-korumasi-063.md) geçti. [064 izin provası](docs/izin-provasi-064.md) geçti. 065 geçti. Son kabul geçti. Kullanıcı harici kopya almadan devamı onayladı.
- [x] **057** · 043 hedef uyumunu, izinleri ve geri dönüş hazırlığını doğrula. Açık yayın onayından sonra [yayın prosedürünü](DEPLOYMENT.md) izle. Onaylı staging sürümünü main’e aktar, gerekli veritabanı geçişlerini uygula. Vercel sürümünü, dal içeriklerini, üç paneli ve kayıt bütünlüğünü doğrula. Kalan farkları raporla.
  - 22 Aralık 2026 · [057 canlı yayın raporu](docs/yayin-057.md) · Kayıtlar korundu. Üç panelde 12 otomatik senaryo geçti.
- [x] **058** · 25 Aralık 2026 · [Canlı yayın ve üç rol kontrolü](CHANGELOG.md) tamamlandı (main cb6ead3). Önceki adımlar · [Devir planı](docs/oturum-devri-058.md). 26 dal silindi, beş PR kapatıldı. [Yönetici sıfırlaması](docs/parola-teslimi-058.md) ve [079](docs/eski-parola-079.md) testte doğrulandı. [080 sonrası #73 kapatıldı](docs/pr-73-kapanis-058.md). [Altı dalın son kontrolü](docs/alti-dal-son-kontrol-058.md) tamamlandı. [Kod ve paket taraması](docs/kod-taramasi-058.md) tamamlandı. [083](docs/ogrenci-kartlari-083.md) görsel kontrolü geçti. [084](docs/arsiv-excel-084.md) ile iki dalın kararları kaydedildi. [085](docs/temizlik-085.md) test ortamında tamamlandı. [086](docs/son-kabul-086.md) incelemesi tamamlandı. [087](docs/parola-testleri-087.md) ile üç tarayıcı testi geçti. [088](docs/gecis-uyumu-088.md) ile 074 yerel şema farkı giderildi. [089](docs/rls-089.md) ile üç özel tablo korundu. [090](docs/yayin-kabul-090.md) ile inceleme tamamlandı. [091](docs/kurtarma-hazirligi-091.md) ile yedek hazırlığı incelendi. [095](docs/yayin-karari-095.md) kararıyla bekletilen yayın, yedek doğrulaması ve kullanıcı onayı sonrası yapıldı.

- [x] **059** · 22 Aralık 2026 · Öğrenci paneli yönlendirme testi bileşenin yüklenmesini bekliyor. [054 kapsamındaki 107 test geçti](CHANGELOG.md).

- [x] **060** · 22 Aralık 2026 · İki Supabase taklidi tamamlandı. 17 hata giderildi. [Yerel staging doğrulaması](CHANGELOG.md) 18/18 hedef test, genişletilmiş grupta 113/113.
- [x] **061** · 22 Aralık 2026 · Haftalık plan, gün dağılımı, hedefler ve öğretmen rapor başlığı doğrulandı. [70 Vitest ve 7 tarayıcı senaryosu](CHANGELOG.md) geçti.
- [x] **062** · 22 Aralık 2026 · T14 sayfa kilitleri, geciken yanıt, sınıf değişimi ve önbellek üç boyutta doğrulandı. [Yerel sonuçlar](CHANGELOG.md).

- [x] **063** · 22 Aralık 2026 · 056 şemasında ortak sınav koruması korunarak YKS tekrar kontrolü ve geri dönüş sınandı. [063 provası](docs/tekrar-korumasi-063.md) geçti.

- [x] **064** · 22 Aralık 2026 · [064 izin provası](docs/izin-provasi-064.md) yalıtılmış kopyada geçti. 6 öğretmen imzası, 152 istemci izni, RLS ve geri alma doğrulandı.

- [x] **065** · 22 Aralık 2026 · [Taşınabilir kurtarma](docs/kurtarma-065.md) ayrı anahtarla, eski profile erişmeden iki Node sürümünde geçti.

- [x] **066** · 22 Aralık 2026 · Sınıf ödevinde test seçimi, soru toplamı ve öğrenci bazlı tekrar kontrolü [canlıya alındı](docs/yayin-066-067.md).

- [x] **067** · 22 Aralık 2026 · Sınıf ve bireysel öğrenci için kitap, konu, test ve tarih seçimi birleştirildi. İki kademede doğrulandı ve [canlıya alındı](docs/yayin-066-067.md).

- [x] **068** · 23 Aralık 2026 · [Altı eski dal incelendi](docs/dal-incelemesi-068.md). 126 hedefli test geçti. Kararlar 081–084, temizlik 085 ve 058’de.

- [x] **069** · 23 Aralık 2026 · [Beş açık PR incelendi](docs/pr-incelemesi-069.md). 129 test geçti. Beş PR’ın kapanışı 058’de.

- [x] **070** · 23 Aralık 2026 · [Yalıtılmış parola ve oturum incelemesi](docs/parola-oturum-070.md). 126 test ve hedefli SQL geçti. Düzeltmeler 073 kapsamında doğrulandı.

- [x] **073** · 23 Aralık 2026 · [Parola güvenliği düzeltmesi ve staging kabulü](docs/parola-duzeltme-073.md). e87baf8, 139 test ve üç rolün sentetik tarayıcı kontrolü geçti. Canlıya alınmadı.

- [x] **071** · 23 Aralık 2026 · [Öğretmen onayı ve geçmiş çalışma incelemesi](docs/ogretmen-onayi-071.md). Teslimli ödevde geri alma geçti. İki geliştirme 074 kapsamında doğrulandı.

- [x] **074** · 23 Aralık 2026 · [Doğrudan onay ve geçmiş çalışma](docs/ogretmen-onayi-074.md) staging ortamında doğrulandı. Canlıya alınmadı.

- [x] **072** · 23 Aralık 2026 · [Excel ve PDF son kabulü](docs/sinav-yukleme-072.md) 075 sonrasında geçti. 122 hedefli test, dokuz ek senaryo ve Chrome kontrolü başarılı.
- [x] **075** · 23 Aralık 2026 · [PDF ad ve tarih düzeltmesi](docs/pdf-kayit-075.md) staging ortamında doğrulandı. 122 test geçti. Canlı değişmedi.
- [x] **076** · 23 Aralık 2026 · [Eski hesapların oluşturulması](docs/hesap-olusturma-076.md) için dört giriş noktasında sabit parola kaldırıldı. Staging d096677 doğrulandı. Mevcut hesaplara işlem yapılmadı.
- [x] **077** · 23 Aralık 2026 · [Dizin ve kurtarma incelemesi](docs/hesap-guvenligi-077.md) tamamlandı. Dört kurtarma senaryosu geçti. Dizin sorunu 078 ile staging’de giderildi.
- [x] **078** · 23 Aralık 2026 · [Oturumsuz dizin kapatıldı](docs/hesap-dizini-078.md). Staging 8653541, 315 test, iki derleme ve üç rolde Chrome kontrolü geçti.
- [x] **079** · 24 Aralık 2026 · [Ortak parola engeli, yönetici sayacı ve hesap kurtarma](docs/eski-parola-079.md) staging 0452284 üzerinde doğrulandı.

- [x] **080** · 24 Aralık 2026 · [Oturum yenileme ve Beni hatırla](docs/oturum-yenileme-080.md) üç rolde doğrulandı. Staging c2e663d.

- [x] **081** · [Kitap ve yayınevi araması, ders filtresi](docs/ogrenci-kaynak-arama-081.md). 24 Aralık 2026 · Staging 229868a, iki kademe doğrulandı.

- [x] **082** · [Haftalık ve genel ilerleme](docs/ogrenci-ilerleme-082.md). 24 Aralık 2026 · Staging c104d80, iki kademe doğrulandı.
- [x] **083** · [Öğrenci kartlarının görsel kontrolü](docs/ogrenci-kartlari-083.md). 24 Aralık 2026 · Dokuz görünüm incelendi. 26 Aralık 2026 · Sabit test adresi 42b48fc ve Cline üç boyutta karşılaştırıldı. Yedi önizleme doğrulandı. Uygulama değişmedi.
- [x] **084** · 24 Aralık 2026 · [Önizleme arşivi ve Excel kararı](docs/arsiv-excel-084.md). Yedi dosya doğrulandı. Sabit test girdileri korundu.
- [x] **085** · 24 Aralık 2026 · [Kod ve paket temizliği](docs/temizlik-085.md). adf25d0 testte doğrulandı. İki sunucu dosyası korundu.
- [x] **086** · 24 Aralık 2026 · [Kabul incelemesi](docs/son-kabul-086.md) tamamlandı. 058 yayın kabulü 25 Aralık’ta tamamlandı.
- [x] **087** · 24 Aralık 2026 · [Parola testleri](docs/parola-testleri-087.md) güncellendi. Üç hedefli senaryo geçti.
- [x] **088** · 24 Aralık 2026 · [074 şema uyumu](docs/gecis-uyumu-088.md) iki düzende ileri ve geri dönüşle doğrulandı. Uzak işlem yok.

- [x] **089** · 24 Aralık 2026 · [Özel tablo RLS geçişi](docs/rls-089.md) staging’de uygulandı ve doğrulandı.

- [x] **090** · 24 Aralık 2026 · [Yayın öncesi değerlendirme](docs/yayin-kabul-090.md) tamamlandı. 058 yayın kabulü 25 Aralık’ta tamamlandı.

- [x] **091** · 24 Aralık 2026 · [Kurtarma hazırlığı](docs/kurtarma-hazirligi-091.md) değerlendirildi. Yeni geri yükleme yapılmadı.

- [x] **093** · 24 Aralık 2026 · [Beş SQL geçişi](docs/sql-gecis-plani-093.md) için uygulama ve geri dönüş sırası hazırlandı. İlk planda hedef doğrulaması bekleniyordu. Sonraki 058 yayın kaydı için DEPLOYMENT.md dosyasına bak.

- [x] **094** · 24 Aralık 2026 · [Yönetici erişimi ve parola teslim planı](docs/yonetici-erisim-094.md) hazırlandı. Gerçek hesaplara işlem yapılmadı.

- [x] **095** · 24 Aralık 2026 · [Nihai yayın karar listesi](docs/yayin-karari-095.md) hazırlandı. 058 yayını 25 Aralık’ta tamamlandı. 092 ertelendi.

- [x] **096** · 24 Aralık 2026 · Salt okunur inceleme sohbet içinde raporlandı. [097 bağlamı](docs/cift-sema-097.md) · 074 çift şema, 080–082 eksik, 089 mevcut.

- [x] **097** · 24 Aralık 2026 · [074 çift şema desteği](docs/cift-sema-097.md) dört düzende yalıtılmış ileri ve geri geçişle doğrulandı.

- [x] **098** · 24 Aralık 2026 · [Birleşik SQL provası](docs/birlikte-gecis-098.md) tamamlandı. Eski onay iptali için 099 koruması eklendi.

- [x] **099** · 24 Aralık 2026 · [074 dönüş koruması](docs/geri-donus-korumasi-099.md) eklendi. İşaretli kararlarla ret ve korunan karar yokken güvenli dönüş geçti.

- [x] **100** · 24 Aralık 2026 · [Eşzamanlı kilit provası](docs/kilit-provasi-100.md) tamamlandı. Bekleyen onaylar için 101 ve 102 kontrolleri geçti.

- [x] **101** · 24 Aralık 2026 · [Bekleyen işlemlerin korunması](docs/bekleyen-islemler-101.md) yalıtılmış ortamda doğrulandı. Staging kurulumu için 102’ye bak.

- [x] **102** · 24 Aralık 2026 · [102](docs/staging-koruma-102.md) staging’de 101 etkinleştirildi. Veri ve yetki karşılaştırmaları geçti.

- [x] **103** · 24 Aralık 2026 · [103](docs/yayin-karari-103.md) ile 097–102 yayın planına işlendi. Yayın 25 Aralık’ta tamamlandı.

- [x] **104** · 24 Aralık 2026 · [104](docs/kurtarma-kapsami-104.md) kurtarma kapsamı çevrimdışı incelendi. 105 sentetik doğrulaması geçti. Gerçek envanter 114–115 kapsamında.

- [x] **105** · 24 Aralık 2026 · [105](docs/kurtarma-dogrulama-105.md) mevcut kurtarma aracında çoklu PDF, envanter ve aktarım bağlantıları. 18 test geçti.

- [x] **106** · 24 Aralık 2026 · [106](docs/aktarim-kaynagi-106.md) geçmiş aktarım kaynakları incelendi. Altı kayda otomatik tür atanmadı.

- [x] **107** · 24 Aralık 2026 · [107](docs/aktarim-turu-107.md) yeni yüklemelerde kaynak türü ve PDF özeti. Eski kayıtlar korunarak staging SQL uygulandı.

- [x] **110** · **Tamamlandı** · 25 Aralık 2026 · [Grup doğrulama ve yeniden atama](docs/odev-kapsami-109.md). [PR #106](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/106) ve aada6b0 yayın kaydı AGENTS.md içinde. Bireysel ve toplu yeniden atama staging’de doğrulandı.

- [x] **111** · **Tamamlandı** · 25 Aralık 2026 · [Kısmi toplu silme ve özel öğrenci kilidi](docs/odev-kapsami-109.md). [PR #107](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/107) ve e2d01d1 yayın kaydı mevcut. Son bireysel kilit denemeleri staging’de geçti.

Yeni bağımsız görevleri en yüksek ayrılmış numaradan sonra aç. 108 boşluğunu veya mevcut numaraları yeniden kullanma.
