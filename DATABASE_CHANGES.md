# Tarhan360 – Veritabanı değişiklikleri

> [1 Ocak 2027 · 210 ve 211 güncellemesi](docs/devir-211.md) · 4f50508 yayımlandı. Geri ve İleri ayrı ayrı 18/18 geçti. Staging SQL geçmişi 19/19. Sırada mobil yerleşim kayması, harici yedek ve kalan kabul kontrolleri var. Önceki yayın bekleme notları tarihseldir.

> [210 · Yönetici kademe geçişi](docs/yonetici-kademe-210.md) · 3b336ea · Geçici staging yöneticisi kapatıldı. Şema değişmedi.

> [210 · Yayın hazırlığı](docs/yayin-hazirligi-210.md) · 1 Ocak 2027 · Staging geçiş geçmişinde 19 sürümden 0 eşleşme. Şemayla uzlaştırmadan yeniden uygulamayın. Salt okunur kontrol yapıldı.

> [210 · Eksik TYT tekrar testi](docs/gercek-oturum-210.md) · Şema değişmedi. Üç geçici sınav temizlendi, geçici öğrenci kapatıldı.

> [210 · Gerçek oturumlar](docs/gercek-oturum-210.md) · 1 Ocak 2027 · Dört geçici hesap kapatıldı. Örnek sınavlar ve puanlar temizlendi. Pasif kayıtlar ve denetim geçmişi korundu. Şema değişmedi.

## 1 Ocak 2027 · Görev 210 · Staging aktarımı

[210 · K3 tekrar testi](docs/k3-staging-210.md) · 502fdf9 için yalnızca salt okunur kontroller yapıldı. Şema ve veri değişmedi.

[210 · Staging testleri](docs/staging-test-210.md) · Yalnız lgs-takip-staging üzerinde 19 SQL dosyası tek işlemle uygulandı. Beş tablo sayısı korundu. Supabase geçiş geçmişi ayrıca yazılmadı. Yeniden çalıştırmadan önce uzlaştırın.

## 31 Aralık 2026 · Görev 210

[210 · Staging kabul raporu](docs/staging-kabul-210.md) · Kabul raporu hazırlığı sırasında veri veya şema değişmedi. Gerçek test veritabanı izinleri yeniden sınanmadı.

## 31 Aralık 2026 · Görev 209

[209 · Yalıtılmış karşılaştırma](docs/yalitilmis-kontrol-209.md) · Geçici PGlite ile 46 sentetik kurtarma testi geçti. Eksik kanıtta 706 satır kontrolü LIMITED sonucunu değiştirmedi. Kalıcı şema ve kayıtlar değişmedi.

## 31 Aralık 2026 · Görev 208

[208 · İşlevsel ve görsel regresyon](docs/regresyon-208.md) · Yerel sentetik rol ve kademe yanıtları kullanıldı. Şema ve gerçek kayıtlar değişmedi.

## 31 Aralık 2026 · Görev 207

[207 · Görsel karşılaştırma ve gezinme](docs/gorsel-gezinme-207.md) · Yerel sentetik oturumlarla ölçüm yapıldı. Veri ve şema değişmedi.

## 31 Aralık 2026 · Görev 206

[206 · Mobil kullanım kontrolü](docs/mobil-kontrol-206.md) · Form yerel olarak dolduruldu. Kayıt gönderilmedi. Şema değişmedi.

## 31 Aralık 2026 · Görev 205

[205 · Görsel karşılaştırma](docs/gorsel-karsilastirma-205.md) · Görsel inceleme yapıldı. Şema ve veri değişmedi.

## 31 Aralık 2026 · Görev 204

[204 · Yönetici raporları ve kademe yetkileri](docs/yonetici-raporlari-204.md) · Mevcut kademe dizinleri ve görev kimlikleri kullanıldı. SQL ve şema değişmedi.

## 31 Aralık 2026 · Görev 203

[203 · Güvenli parola sıfırlama](docs/parola-sifirlama-203.md) · Mevcut hesap işlemleri kullanıldı. SQL, şema ve gerçek hesap değişikliği yok.

## 31 Aralık 2026 · Görev 202

[202 · Şube detayı ve geçişler](docs/sube-detayi-202.md) · 20261231140000_admin_class_detail.sql salt okunur education_admin_school_class_detail işlevini ekler. Mevcut yönetici kapsamını kullanır. Yalnızca bellek içi PGlite üzerinde sınandı.

## 31 Aralık 2026 · Görev 201

[201 · Yönetim kısayolları ve geri dönüş](docs/yonetim-kisayollari-201.md) · 201 için veritabanı değişikliği yok. Yönetici ekranları yerel sentetik yanıtlarla sınandı.

## 31 Aralık 2026 · Görev 200

[200 · PDF ve Excel sınav aktarımı](docs/sinav-aktarimi-200.md) · Mevcut YKS kayıt işlevi, mükerrer aktarım tetikleyicisi ve 107. görevin YKS kaynak alanları bellek içi PGlite üzerinde sınandı. Yeni SQL veya kalıcı veri değişikliği yok.

## 31 Aralık 2026 · Görev 199

[199 · Sınav netleri ve belge puanları](docs/sinav-hesaplari-199.md) · Sınav sonuçları mevcut alanlardan hesaplanır. Veritabanı, şema veya kayıt değişikliği yapılmadı.

## 31 Aralık 2026 · Görev 198

[198 · Sınav sıralamaları ve ortalamalar](docs/sinav-siralamalari-198.md) · 20261231130000_exam_grade_scope.sql mevcut yetkili sınıf listesine gradeLevel ekler. Yalnızca bellek içi PostgreSQL üzerinde sınandı.

## 31 Aralık 2026 · Görev 197

[197 · Net gelişimi ve ders grafikleri](docs/net-gelisimi-197.md) · Ortak sınav grafiği mevcut sonuçlar üzerinden hesaplanır. Şema, sorgu veya kayıt değişmedi.

## 31 Aralık 2026 · Görev 196

[196 · Sınav sonuçlarını eşleştirme](docs/sinav-eslestirme-196.md) · Şema ve veri değişikliği yok. Öğretmen sınav önizleme sorgusu PGlite üzerinde sentetik kayıtlarla sınandı.

## 31 Aralık 2026 · Görev 195

[195 · Toplu ödev işlemleri](docs/toplu-odev-islemleri-195.md) · 20261231110000_class_decision_locks.sql iki eski sınıf işleminin kilidini güçlendirir ve değişen ret kararlarını education_private.task_rejection_archive içinde saklar. Yalnızca bellek içi test yapıldı.

## 31 Aralık 2026 · Görev 194

[194 · Teslim ve kontrol günleri](docs/haftalik-hatirlatmalar-194.md) · 20261231102000_week_delivery_days.sql üç haftalık okuma işlevinin tarih koşulunu genişletir. Tablolar değişmedi. Yalnızca bellek içi testte uygulandı.

## 31 Aralık 2026 · Görev 193

[193 · Haftalık planda günlük hedefler](docs/haftalik-gunluk-hedef-193.md) · 20261231095000_teacher_week_actuals.sql yetkili haftalık ilk yanıta yedi günlük çalışma toplamları ekler. Sadece bellek içi testte çalıştırıldı.

## 30 Aralık 2026 · Görev 191

[191 · Ödev alıcıları](docs/odev-alicilari-191.md) · 20261230235950_teacher_assignment_recipients.sql ortak alıcı işlevini günceller. Tablo ve izin değişikliği yoktur. Yalnızca bellek içi PGlite ile denendi.

## 30 Aralık 2026 · Görev 188

[188 · Test sonuçları](docs/test-sonuclari-188.md) · 20261230235930_teacher_test_results.sql kişisel katalog özetini her test için tek geçerli sonuçla üretir. Tablo ve yazma akışı değişmedi. Yalnızca bellek içi testte çalıştırıldı.

## 30 Aralık 2026 · Görev 187

[187 · Katalog ilerlemesi](docs/katalog-ilerlemesi-187.md) · 20261230235900_teacher_catalogue_progress.sql yetkili kişisel kartlara konu bazında test sayıları ekler. Yalnızca bellek içi testte çalıştırıldı.

## 30 Aralık 2026 · Görev 186

[186 · Sayfa durumları](docs/sayfa-durumlari-186.md) · 20261230235500_teacher_page_states.sql kişisel kartlara çakışmasız pageStates aralıkları ekler. Tablo ve izinler değişmedi. Sadece bellek içi testte uygulandı.

## 30 Aralık 2026 · Görev 185

[185 · Sayfa matrisi](docs/sayfa-matrisi-185.md) · 20261230234500_teacher_book_bounds.sql kart yanıtına bookStartPage ve bookEndPage ekler. Atama sınırları, tablolar ve izinler değişmedi. Sadece bellek içi testte uygulandı.

## 30 Aralık 2026 · Görev 184

[184 · Kaynak bazlı ödev grafikleri](docs/kaynak-odev-grafikleri-184.md) · 20261230233000_teacher_book_homework.sql, 183 kartlarına yalnızca öğrenci detayında ödev sayılarını ekler. Tablo değişmedi. Bellek içi test dışında uygulanmadı.

## 30 Aralık 2026 · Görev 183

[183 · Kitap kartları](docs/kitap-kartlari-183.md) · 20261230230000_teacher_book_cards.sql yetki kapsamındaki sayfaları birleştirir. Yalnızca bellek içi testte çalıştırıldı.

## 30 Aralık 2026 · Görev 182

[182 · İşlem geçmişi ve denetim izleri](docs/islem-gecmisi-182.md) · 20261230223000_teacher_task_history.sql mevcut yetkili görevler ile denetim kayıtlarını eşleştirir. Salt okunur işlevler geçici PGlite ortamında sınandı.

## 30 Aralık 2026 · Görev 181

[181 · Ders ve branş dağılımı](docs/ders-brans-181.md) · 20261230220000_teacher_subject_distribution.sql mevcut ders ve öğrenci yetkilerine bağlı salt okunur haftalık toplamlara hizmet eder. Geçici PGlite ortamında sınandı.

## 30 Aralık 2026 · Görev 180

[180 · Günlük görevler ve çalışma kayıtları](docs/gunluk-kayitlar-180.md) · 20261230140000_teacher_day_study.sql yetkili tek öğrenci ve gün için salt okunur çalışma sorgusu ekler. Mevcut öğretmen raporu ve görev görünürlüğü kullanılır. Geçici PGlite ortamında sınandı.

## 30 Aralık 2026 · Görev 179

[179 · Görev tamamlama ve doğrulama](docs/gorev-dogrulama-179.md) · 20261230130000_teacher_completion_counts.sql öğretmenin tek öğrenci için haftalık raporuna completionToDate alanını ekler. Mevcut toplamlar ve süre alanları korunur. Yalnızca geçici PGlite ortamında denendi.

## 30 Aralık 2026 · Görev 178

[178 · Çalışma süresi](docs/calisma-suresi-178.md) · 20261230124500_duration_presence.sql öğrenci özetini ve öğretmen raporunu günceller. Eksik süre işaretleri, eksik kayıt sayısı ve bugüne kadar haftalık süreler eklenir. Yalnızca geçici PGlite ortamında sınandı.

## 30 Aralık 2026 · Görev 177

[177 · Haftalık soru hedefi](docs/haftalik-soru-177.md) · Mevcut öğrenci özeti ve öğretmenin tek öğrencilik WEEKLY raporu kullanıldı. Yazma, yeni SQL veya şema değişikliği yok.

## 30 Aralık 2026 · Görev 176

[176 · Haftalık Programını Aç](docs/haftalik-plan-176.md) · Mevcut öğretmen öğrenci listesi ve teacher-school-weekly-preview sorguları kullanıldı. Yazma, yeni SQL veya şema değişikliği yok.

## 30 Aralık 2026 · Görev 175

[175 · Kaynak Ata](docs/kaynak-ata-175.md) · Mevcut yönetici ASSIGN_RESOURCE ve öğretmen kaynaklı ödev işlemleri kullanıldı. Yeni SQL, yetki veya şema değişikliği yok.

## 30 Aralık 2026 · Görev 174

[174 · Öğrenci bilgileri](docs/ogrenci-bilgileri-174.md) · 20261230113000_teacher_student_detail.sql özel izin tablosu ve yalnızca hizmet rolünün çağırabildiği detay sorgusunu ekler. Mevcut atama ve kademe denetimi korunur.

## 30 Aralık 2026 · Görev 173

[173 · Öğrenci detayı](docs/ogrenci-detayi-173.md) · Mevcut teacher-school-portal-preview sorgusu yeniden kullanıldı. Şema veya veri değişmedi.

## 30 Aralık 2026 · Görev 172

[172 · Ödev durumları](docs/odev-durumlari-172.md) · 20261230094500_student_rejection_reason.sql öğrenci özeti ve haftalık plan işlevlerine rejectionReason alanını ekler. Yalnızca geçici PGlite ortamında sınandı.

## 30 Aralık 2026 · Görev 171

[171 · Çalışma filtreleri](docs/calisma-filtreleri-171.md) · Seçili öğrenciye ait mevcut çalışma kayıtları tarayıcıda süzülür. Yeni sorgu, şema veya kayıt değişikliği yok.

## 30 Aralık 2026 · Görev 170

[170 · Ödev grafikleri](docs/odev-grafikleri-170.md) · Mevcut öğrenci ödev ve paket verileri kullanıldı. Sorgu, şema ve kayıt değişmedi.

## 29 Aralık 2026 · Görev 169

[169 · Ders dağılımı](docs/ders-dagilimi-169.md) · Mevcut öğrenci çalışma geçmişi ve sonuç metinleri kullanıldı. Yeni sorgu, şema veya kayıt değişikliği yok.

## 29 Aralık 2026 · Görev 168

[168 · Çalışma süresi](docs/sure-hedefi-168.md) · Mevcut ödev hedefleri ve çalışma dakikaları kullanıldı. Yeni sorgu, şema veya kayıt değişikliği yok.

## 29 Aralık 2026 · Görev 167

[167 · Soru toplamları](docs/soru-toplamlari-167.md) · Mevcut çalışma kayıtları ve okul tarihinden hesaplandı. Ek sorgu, şema veya veri değişikliği yok.

## 29 Aralık 2026 · Görev 166

[166 · Performansım ekranı](docs/performans-166.md) · Mevcut öğrenci profili, ödev, çalışma ve sınav verileri kullanıldı. Yeni sorgu, şema veya kayıt değişikliği yok.

## 29 Aralık 2026 · Görev 165

[165 · Performansım](docs/performans-karti-165.md) · Mevcut öğrenci özetindeki okul tarihi, görev onayları ve çalışma kayıtları kullanıldı. Yeni sorgu, şema veya kayıt değişikliği yok.

## 29 Aralık 2026 · Görev 164

[164 · Kaynaklarım](docs/kaynaklar-164.md) · Mevcut öğrenci özeti ve kitap arama uçları kullanıldı. 300 kitap üzerinde eksik sayfalar okunur. Yeni SQL, şema veya kayıt değişikliği yok.

## 29 Aralık 2026 · Görev 163

[163 · Haftalık Programım](docs/haftalik-program-163.md) · Haftalık planın mevcut verileri kullanıldı. Ek sorgu, şema veya kayıt değişikliği yok.

## 29 Aralık 2026 · Görev 162

[162 · Öğrenci ilerleme kartları](docs/ilerleme-162.md) · Mevcut haftalık ve genel özet kullanıldı. Sorgu, şema, veri ve onay kuralları değişmedi.

## 29 Aralık 2026 · Görev 161

[161 · Geciken ödevler](docs/geciken-odevler-161.md) · Mevcut okul tarihi, öğrenci ödevleri ve genel ilerleme özeti kullanıldı. Yeni sorgu, şema veya kayıt değişikliği yok.

## 29 Aralık 2026 · Görev 160

[160 · Tamamlanan görevler](docs/tamamlanan-gorevler-160.md) · Mevcut genel ilerleme özeti kullanıldı. Şema, sorgu, izin ve kayıt değişikliği yok.

## 29 Aralık 2026 · Görev 159

[159 · Bugünkü görevler](docs/bugunku-gorevler-159.md) · Mevcut öğrenci haftası sorgusu kullanıldı. Şema, izin ve yazma işlemleri değişmedi. Yalnız sentetik veriler sınandı.

## 29 Aralık 2026 · Görev 158

[158 · Öğrenci ana sayfası](docs/ogrenci-kartlari-158.md) · Yalnız öğrenci arayüzü değişti. Veri modeli, izinler ve sorgular aynı kaldı. Sentetik yanıtlarla çalışıldı.

## 29 Aralık 2026 · Görev 157

[157 · Yerel başlangıç ölçümleri](docs/baslangic-157.md) · 46 sentetik kurtarma testi geçti. Kalıcı veri veya şema değişmedi. Uzak veritabanına bağlanılmadı.

## 29 Aralık 2026 · Görev 156

[156 · Yerel yedek ve geri dönüş kontrolü](docs/kurtarma-156.md) · Yalnızca geçici PGlite belleğinde kurtarma yapıldı. 111 ilişki, 3.625 etkin izin ve 11 sütun izni denetlendi. Kalan izin farkı 0. Kalıcı veritabanı veya şema değişikliği yok.

## 29 Aralık 2026 · Görev 155

[155 · Ekran referansları](docs/ekranlar-155.md) · İstekler yerel örnek verilerle karşılandı. Gerçek veritabanı bağlantısı, SQL veya kayıt değişikliği yok.

## 29 Aralık 2026 · Görev 154

[154 · LGS ve Tarhan360 eşleştirmesi](docs/eslestirme-154.md) · Kaynak ve arayüz karşılaştırması yapıldı. Canlı veya test veritabanına bağlanılmadı. SQL, şema ve veri işlemi yok.

## 29 Aralık 2026 · Görev 153

[153 · Eski LGS envanteri](docs/envanter-153.md) · Kaynak üzerinden envanter çıkarıldı. SQL, veri aktarımı, yedek geri yükleme ve veritabanı bağlantısı yapılmadı.

## 29 Aralık 2026 · Görev 152

[152 · Sürüm doğrulaması](docs/referans-152.md) yalnızca Git ve belge çalışmasıdır. Veritabanı bağlantısı, SQL, geçiş veya kayıt işlemi yapılmadı. 156 için mevcut kurtarma kanıtları ayrıca incelenecek.

## 29 Aralık 2026 · Görev 151

[151 · Harici yedek kontrolü ve dal eşitleme](docs/harici-151.md) · Veritabanı bağlantısı, SQL işlemi veya kayıt değişikliği yapılmadı.

## 29 Aralık 2026 · Görev 150

[150 · Güncel uygulama yedeği](docs/yedek-150.md) · 29 Aralık 2026 · 12.41.34 TSİ · 51 tablo, 6.390 satır ve tek PDF yalıtılmış ortamda geri yüklendi. 115 kapsamındaki aynı 10 eski aktarım için LIMITED sürüyor. Harici kopyalar teyit edilmedi.

Uzak SQL yalnız salt okunur çalıştı. Yalıtılmış PGlite üzerinde 111 ilişki, 217 işlev, 24 görünüm, 48 politika, 25 tetikleyici, 3.625 etkin izin ve 11 sütun izni kontrol edildi. Yerel 16 izin uyarlaması canlıda uygulanmadı.

## 29 Aralık 2026 · Görev 092

[092 · Çevrimdışı kurtarma](docs/cevrimdisi-kontrol-092.md) · 29 Aralık 2026 · Tamamlandı. Ayrı özet eşleşti. Temel yedek ve şifreli fark doğrulandı. 51 tablo, 5.650 satır, 193 işlev ve bir PDF geçti. Yol haritası 40/40. Yeni iş için kullanıcı kararı bekleniyor.

İki ayrı bellek içi veritabanı kullanıldı. 057 adımı ve iki ek satır yalnız yalıtılmış kopyada uygulandı. Kalıcı SQL veya kayıt değişikliği yok.

## 29 Aralık 2026 · Görev 149

[149 · Genel kapanış](docs/kapanis-149.md) · 29 Aralık 2026 · 149 kapanışı sırasında 39/40 tamamlanmıştı. 092 daha sonra tamamlandı. Açık veya planlanmış görev yok. Kapanış öncesi iki dal ve iki dağıtım 456a445, son uygulama değişikliği 2b9d850. Yeni iş için kullanıcı kararı bekleniyor.

Salt okunur geçmiş sayımı canlıda 25, testte 85, ortak 9 sürüm gösterdi. 111 geçmiş satırı iki ortamda da yok. Şemaya veya geçiş geçmişine yazılmadı.

## 29 Aralık 2026 · Görev 148

[148 · Canlı kabul tamamlandı](docs/kabul-148.md) · 2b9d850 yönetici ekranında doğrulandı. 393 görünür ödevin 20 satırında ad ve pasif etiketi var. Eksik ad mesajı kalmadı. 436 ödev korundu. SQL geçişi yok. Sırada 149 var.

## 28 Aralık 2026 · Görev 147

[147 · Yayın tamamlandı](docs/yayin-147.md) · Altı geçiş uygulandı. Canlıda üç oturum kontrol edildi. Öğrenci ekranında 9 bekleyen, 8 tamamlanan ödev ve %47 ilerleme tutarlı. Oturum ve geçiş geçmişi dışında 49 tablo yedekle aynı. Yönetici ödevlerinde eksik ad gösterimi ve dolu öğrenci sınav ayrıntısı 148 kapsamında izlenecek.

Test ve canlı Supabase projelerini ayrı izle. Her kayıt için tarih, ortam, geçiş adı, ilgili dosya, uygulama sonucu, veri kontrolü ve geri dönüş koşullarını yaz. Hazırlanmış SQL ile uygulanmış işlemi ayır. Gizli değerleri ve satır içeriklerini kaydetme.

## 28 Aralık 2026 · [146 · Kapanış ve harici kopya teyidi](docs/son-yedek-146.md)

146 tamamlandı. Kullanıcı 22.59.17 TSİ yedeğinin ve ayrı kurtarma anahtarının harici kopyalarını doğruladığını bildirdi. Yerel dosya özetleri 4/4 eşleşti ve anahtarla bütünlük denetimi geçti. Staging 56f0366 READY. Yalnız belgeler değişti. Canlıya erişilmedi. 147 planlandı, başlatılmadı. Yayın onayı verilmedi. Bakım aralığında yazmaları durdurup bekleyen işlemleri, hedefi, yürütücü yetkilerini, 074 korumasını ve kesim anı güncelliğini doğrula. Fark varsa yeni yedek ve prova olmadan ilerleme. Tam geri dönüşte 42501 sürer. [Beşinci düzeltmeyi koruyan paket](docs/geri-donus-paketi-146.md) için koşulları kontrol et.

## 28 Aralık 2026 · [146 · Güncel yedek ve prova](docs/son-yedek-146.md)

22.59.17 TSİ canlı yedeği salt okunur alındı. 51 tablo, 5.678 satır ve bir PDF doğrulandı. Altı geçiş ve beşinci düzeltmeyi koruyan geri dönüş yalıtılmış kopyada geçti. Tam geri dönüşte 42501 sürüyor. Canlıda değişiklik yapılmadı. 146 açık. Yeni harici kopyalar, bakım aralığı, kesim anı ve yayın onayı bekliyor. 147 başlamadı.

## 28 Aralık 2026 · [146 · Kalıcı geri dönüş paketi](docs/geri-donus-paketi-146.md)

Yalıtılmış kopyada 6 → 4 → 3 → 2 → 1 geri alındı. 20261228223000 korundu. Eski API iki kademede 12/12 geçti. Korunan öğretmen kararlarında paket durdu. 51 tablo ve 5.677 satır korundu. Uzak ortamlara uygulanmadı. 146 açık. Kesim yedeği, hedef yetkileri, yeni prova ve yayın onayı bekliyor. 147 başlamadı.

## 28 Aralık 2026 · [146 · Önceki sürüm uyumu](docs/onceki-surum-146.md)

e2d01d1 API koduyla iki kademede yeni şemada ve yalnız beşinci geçiş korununca 12/12 test ödevi işlemi geçti. Tam geri dönüşte 12/12 işlem 42501 ve API 403 verdi. Etkilenen yazmaları açma. Yalnız bellek kopyası ve sentetik aktörler kullanıldı. Canlıya erişilmedi. 146 açık. Sırada geri dönüş paketinin yalıtılmış doğrulaması ve kesim hazırlığı var. 147 bekliyor.

## 28 Aralık 2026 · [146 · Sahiplik devri olmadan beşinci geçiş](docs/devirsiz-gecis-146.md)

20261228223000 yalnız 146 bellek kopyasında sınandı. Yetki artırmadan altı ileri ve ters adım, iki kesinti ve iki kademede 8/8 senaryo geçti. 51 tablo, 5.677 satır, 2.780 etkin izin ve 11 sütun izni korundu. Önceki beşinci geçişle birlikte çalıştırma. Uzak veritabanlarına uygulanmadı. 146 açık. Sırada önceki uygulamanın şema ve geri dönüş uyumu var. 147 bekliyor.

## 28 Aralık 2026 · [146 · Canlı hedef ve geri dönüş](docs/hedef-kontrol-146.md)

Staging b1e684d ve main e2d01d1 READY. Canlı salt okunur incelendi. 49/51 tablo aynı. Oturum ve bildirim farkları nedeniyle yeni kesim yedeği gerekli. PDF, 202 işlev ve 2.780 etkin izin eşleşti. Bellekte altı geçiş ve geri dönüş geçti. Beşinci adımın sahiplik devri mevcut normal rollerle yapılamıyor. 115 kapalı, 146 açık, 147 bekliyor. Sırada yetki artırmadan yalıtılmış çözüm ve geri dönüş uyumu var. Uzak SQL yazması veya yayın yapılmadı.

## 28 Aralık 2026 · [146 · Birleşik prova](docs/birlesik-gecis-146.md)

146 arşivinde altı geçiş, ters sıra ve iki kesinti kontrolü geçti. 51 tablo, 5.677 satır, 2.780 etkin izin ve 11 sütun izni eşleşti. Yalnız yalıtılmış kopya doğrulandı. 115 ve 146 açık. 147 bekliyor. Uygulama, uzak veritabanları ve canlı değişmedi.

## 28 Aralık 2026 · [146 · Katalog geçişi](docs/katalog-gecis-146.md)

146 kopyasına özel 20261228163900 iki turda ileri ve geri geçti. 51 tablo, 5.677 satır ve izinler korundu. 20261228153300 ile birlikte çalıştırma. Uzak uygulama yok. Tam sıra provası ve 115 kaynak kanıtı açık. 147 bekliyor.

## 28 Aralık 2026 · [146 · Yayın değerlendirmesi](docs/yayin-hazirligi-146.md)

114 ve 146 paketlerinde 10/10 kimlik ve üç sınav tablosu eşleşti. Kaynak türleri hâlâ belirsiz, sonuç LIMITED. 20261228153300 önkoşulu 146 yedeğinde sağlanmıyor. 115 ve 146 açık. 147 başlatılmayacak. Sadece yerel kanıt ve staging incelendi. SQL uygulanmadı.

## 28 Aralık 2026 · [146 · Basınç Test 37](docs/fen-brans-146.md)

Ana branş kontrolü korundu. Ödev ve paket ekranları uyumsuz test seçimini önceden engelliyor. Atamalar ve veritabanı değişmedi. 146 açık, 147 bekliyor.

## 28 Aralık 2026 · [146 · Mevcut Test 1 ödevleri](docs/tarayici-durum-146.md)

İki kademede teslim, öğretmen onayı ve geri alma 6/6 geçti. Prova geri alındı. İki ödev ilk durumunda, dokuz tablo özeti aynı. Sabit test adresi ebf85d8 READY. Bu turda uygulama, şema ve izin değişikliği yok. 146 açık, 147 bekliyor.

## 28 Aralık 2026 · [146 · Bireysel atama ve kitap seçimi](docs/kitap-secimi-146.md)

20261228153300 yalnız seçenek okuma işlevini değiştirir. Geri dönüş dosyası ve altı SQL senaryosu yalıtılmış modelde doğrulandı. 20261228153300 yalnız lgs-takip-staging üzerinde uygulandı. İki kademede hedef, yayınevi ve ödev geçmişi eşleşti. Dokuz tablonun kayıt özetleri korundu.

## 28 Aralık 2026 · [146 · Staging ödev testi](docs/staging-odev-146.md)

20261228123845 yalnız staging’e uygulandı. İki kademede tarayıcı 6/6, SQL 8/8 geçti. Geçici veriler temizlendi. Önceki kayıtlar, altı yeni denetim olayı ve kapatılmış test oturumu korundu. Supabase 20261228103926. Geçiş öncesi ve sonrası 50 tablo ve 2.013 satır eşleşti. Geri dönüş dosyası ve temizlik ayrıntıları raporda.

## 28 Aralık 2026 · [146 · Test şemasına özel geçiş](docs/test-gecis-146.md)

[İleri](database/reconcile/20261228123845_staging_homework.sql) ve [geri SQL](database/reconcile/rollback-20261228123845_staging_homework.sql) yalnız test şemasının boş bellek modelinde çalıştı. Dört çağrı mevcut public girişine yönlendirildi. Genel yordam ve yetkiler korundu. 20261228114602 ayrı yedek modeli içindir.

## 28 Aralık 2026 · [146 · Test uyumluluğu](docs/test-uyumu-146.md)

Yalnız lgs-takip-staging katalog ve geçiş geçmişi okundu. Testte dört ön geçiş mevcut. Beş gövdenin ikisi birebir eşleşti. Genel EXECUTE ve sahiplik devri koşulları sağlanmıyor. 20261228114602 uygulanmadı. Rol, SQL ve kayıt değişikliği yok.

## 28 Aralık 2026 · [146 · Sürümlü ödev geçişi](docs/odev-gecis-146.md)

[İleri SQL](database/reconcile/20261228114602_homework_dispatch.sql) ve [geri dönüş](database/reconcile/rollback-20261228114602_homework_dispatch.sql) yalnız yerel PGlite kopyasında doğrulandı. Dört sabit çağrı, genel izin yok. Geri dönüş eski 42501 davranışını geri getirir. Kayıtlar korundu.

## 28 Aralık 2026 · [146 · Ödev yönetimi](docs/odev-yonetimi-146.md)

[Prova](database/release/check-146.mjs) onay ve yönetim için iki ek sabit işlemle genişletildi. Genel izin verilmedi. Tüm geçici SQL geri alındı. 5.677 satır ve 2.780 izin aynı. Uzak SQL değişmedi.

## 28 Aralık 2026 · [146 · Ödev yetkisi](docs/odev-izin-146.md)

[check-146.mjs](database/release/check-146.mjs) içinde oluşturma ve teslim iki sabit işlemle sınandı. Tüm SQL geri alındı. Uzak SQL değişmedi.

## 28 Aralık 2026 · [146 · İzin ve geri dönüş provası](docs/izin-provasi-146.md)

Uzak SQL değişmedi. PGlite rol ve tetikleyici uyarlamasıyla 17 etkin fark kapandı. Ham katalogda 80 eksik ve 20 ek izin kaydı var. Deneme EXECUTE izni geri alındı.

## 28 Aralık 2026 · [146 · Yeni yedek ve kurtarma](docs/yedek-146.md)

Canlı uygulama yedeği salt okunur işlemle alındı. Yerel bellek kopyasında 51 tablo ve 5.677 satır eşleşti. Beş rol için 17 etkin izin farkı belgelendi. Uzak SQL yazması ve Storage değişikliği yapılmadı.

## 28 Aralık 2026 · [146 · 114 kopyasında geçiş ve geri dönüş](docs/yayin-hazirligi-146.md)

Yalnız bellekte 122, 125, 126 ve 134-A uygulandı. 51 tablonun kayıtları ve mevcut izinler korundu. İşlev sayısı 202 → 206 → 202 oldu. Tekrar ve son dönüş geçti. Uzak SQL ve kalıcı değişiklik yok.

## 28 Aralık 2026 · [146 · Yalıtılmış geçmiş sınav kurtarması](docs/yayin-hazirligi-146.md)

114 paketi geçici bellek veritabanında doğrulandı. 51 tablo ve 5.675 satır eşleşti. Paket özetleri korunuyor. Uzak veritabanı veya kalıcı veri değişmedi.

## 28 Aralık 2026 · [146 · Yerel 114 kontrolü](docs/yayin-hazirligi-146.md)

Yerel 114 dosyaları bellekte doğrulandı. Özgün envanterle UNKNOWN_KIND yeniden görüldü. SQL ve geri yükleme çalıştırılmadı. Veri ve yedekler değişmedi.

## 27 Aralık 2026 · [146 · Yayın hazırlığı](docs/yayin-hazirligi-146.md) · Üçüncü kontrol

Yalnız yalıtılmış deneme ortamlarında altı tablo ve 15 satır geri yüklendi, ayrı bir kopyada dört geçiş geri alındı. Uzak SQL ve gerçek veri değişikliği yok. 10 aktarım sınıflandırılmadı.

## 27 Aralık 2026 · [146 · Yayın hazırlığı](docs/yayin-hazirligi-146.md) · İkinci kontrol

Yalnız yalıtılmış PostgreSQL ve PGlite ile sentetik denemeler yapıldı. Uzak SQL, geri yükleme veya veri değişikliği yok. Gerçek hedef kopyası bekleniyor.

## 27 Aralık 2026 · [146 · Yayın hazırlığı](docs/yayin-hazirligi-146.md)

114 arşivi ve envanterinin disk özetleri eşleşti. 145 atlandı. Geçiş, geri yükleme ve uzak veritabanı erişimi yapılmadı.

## 27 Aralık 2026 · [145 · Geçiş ve geri dönüş](docs/gecis-145.md)

Yalnız PGlite üzerinde 122, 125, 126 ve 134-A denendi. 13 sentetik kayıt ve mevcut izinler korundu. Uzak SQL yok. Gerçek hedef kopyasında tekrar gerekli.

## 27 Aralık 2026 · [144 · İki kademede panel kabulü](docs/paneller-144.md)

Yerel PGlite belleğinde 102 ve 111 kontrolleri, altı işlev ve 31 portal testi geçti. Python çıktısı geçici çalıştırıcıda LF biçimine çevrildi. Uzak SQL uygulanmadı. Kayıtlar korundu.

## 27 Aralık 2026 · [143-A · SQL testleri ve geçişler](docs/sql-143-a.md)

Staging salt okunur denetlendi. 102 kayıtlı, 111 geçmiş satırı yok. Altı işlevin normalleştirilmiş gövdesi eşleşti. Depodaki 111 kontrolü LF ve CRLF kabul ediyor. SQL yalnız yerel provada uygulandı. Uzak geçiş, kayıt veya geri alma yok.

## 27 Aralık 2026 · [143 · Otomatik test ve derlemeler](docs/testler-143.md)

Yalnızca geçici PGlite ve PostgreSQL 17.12 üzerinde sentetik SQL denemeleri yapıldı. Altı portal testi ile onarım karşılaştırması başarısız. İki geçiş tanım farkında durdu. Uzak SQL veya kayıt değişikliği yok.

## 27 Aralık 2026 · [141 · Temizlik adaylarının tekrar kontrolü](docs/temizlik-141.md)

01_sessions.sql ve 202612010001_auth_sessions.sql aynı Git içeriğine sahip. İki yol da korundu. SQL çalıştırılmadı, veritabanlarına erişilmedi.

## 27 Aralık 2026 · [142 · Staging Supabase izinleri](docs/supabase-142.md)

Staging üst verileri salt okunur incelendi. 169 portal işlevi ve 55 genel portal API imzası kontrol edildi. SQL geçişi, izin veya veri değişikliği yok. Geri alma gerekmiyor.

## 27 Aralık 2026 · [141 · Kullanılmayan kod ve bağımlılıklar](docs/temizlik-141.md)

Veritabanlarına erişilmedi. SQL, kayıt değişikliği ve geri alma yok.

## 27 Aralık 2026 · [140 · Eski dallar](docs/eski-dallar-140.md)

Veritabanına erişim, SQL veya kayıt değişikliği yok. Geri alma uygulanmaz.

## 27 Aralık 2026 · [139-A · Sekiz ekranın geç yüklenmesi](docs/paketler-139-a.md)

Yalnızca istemci yükleme düzeni değişti. Sentetik API kullanıldı. Veritabanına erişim, kayıt işlemi veya geçiş yok.

## 27 Aralık 2026 · [139 · Paket boyutları ve derleme uyarıları](docs/paketler-139.md)

Yerel sentetik API yanıtları kullanıldı. Veritabanı erişimi, şema ve kayıt değişikliği yok. Geri dönüş uygulanmaz.

## 27 Aralık 2026 · [133 · Kademe ve şube geçişleri](docs/kademe-gecisleri-133.md) · Tekrar kontrolü

133 tekrarında tarayıcı yanıtları sentetikti. Beş geçiş senaryosunda yazma isteği olmadı. Uzak veritabanı sorgulanmadı ve SQL değişmedi.

## 27 Aralık 2026 · [138 · Panel açılışları ve sorgular](docs/performans-138.md)

Sekiz staging sorgusu salt okunur işlemde ölçüldü ve ROLLBACK ile kapatıldı. Kimlik ve içerik çıkarılmadı. Şema ve kayıt değişikliği yok.

## 27 Aralık 2026 · [137 · Üç panelin ekran kontrolleri](docs/paneller-137.md)

Sentetik oturum ve veri yanıtları kullanıldı. Uzak kayıt okunmadı veya değiştirilmedi. Geçiş ve geri dönüş uygulanmaz.

## 27 Aralık 2026 · [136 · Parola ve oturum akışları](docs/parola-oturum-136.md)

Staging geçici hesaplarında üç SQL testi çalıştırıldı ve geri alındı. İşlem öncesi ve sonrası sekiz sayım eşleşti. Test kurumu kalmadı. Şema geçişi yok. Canlıya erişilmedi.

## 27 Aralık 2026 · [135 · Bildirim ve duyuru kontrolleri](docs/bildirimler-135.md)

Staging üzerinde onaylı sentetik bildirim testi geri alındı. Altı sayım korundu. Geçici kurum kalmadı. Şema geçişi ve kalıcı yazma yok. Canlıya erişilmedi.

## 27 Aralık 2026 · [134-A · Test sayaçları](docs/test-sayaclari-134-a.md)

Onaylı staging geçişi [20261227103317](supabase/migrations/20261227103317_teacher_catalogue_test_count.sql) uygulandı. Yalnızca öğretmen okuyucusu değişti. Beş tablo sayımı ve yetkiler korundu. Geri dönüş raporda ve yerelde sınandı. Canlıya erişilmedi.

## 27 Aralık 2026 · [134 · Kaynak ve öğrenci ilerlemesi](docs/kaynak-takibi-134.md)

Yalnızca bellek içi PGlite ile sentetik kontrol yapıldı. Geri alma sonrası deneme ve çalışma kayıtları sıfır. Uzak test ve canlı veritabanına erişilmedi. Yeni geçiş veya geri dönüş gerekmiyor.

## 27 Aralık 2026 · [133 · Kademe ve şube geçişleri](docs/kademe-gecisleri-133.md)

Yalnızca istemci durumu ve tarayıcı regresyon testi değişti. Supabase bağlantısı, SQL geçişi, uzak sorgu veya yazma yapılmadı. Sentetik tarayıcı istekleri yalıtıldı; mevcut kayıtlar üzerinde işlem yapılmadı.

## 27 Aralık 2026 · [132 · Öğrenci paneli](docs/ogrenci-132.md)

Test şeması salt okunur alındı. Öğrenci işlemleri ve sınav karşılaştırmaları boş kopyada sınandı. Sentetik işlemler geri alındı. Uzak yazma veya geçiş yok.

## 27 Aralık 2026 · [131 · Öğretmen paneli](docs/ogretmen-131.md) · Son kabul

Test şeması salt okunur alındı. Atama, ödev ve rapor işlemleri boş kopyada sınandı. İşlemler geri alındı. Uzak yazma ve geçiş yok.

## 27 Aralık 2026 · [130 · Yönetici kabulü](docs/yonetici-130.md) · Son kabul

130 son kabulünde veritabanı geçişi ve uzak yazma yok. Tarayıcıdaki kayıt doğrulaması ve liste istekleri sentetik yanıtlarla sınandı.

## 27 Aralık 2026 · [130 · Yönetici kabulü](docs/yonetici-130.md)

Salt okunur test şemasının boş kopyasında yedi yönetici senaryosu ve sınav analizi geçti. Ek öğretmen testi eski onay beklentisinde durdu. İşlemler geri alındı. Uzak yazma ve geçiş yok.

## 27 Aralık 2026 · [129 · Üç panelde sınav sonuçları](docs/roller-129.md)

Salt okunur test şemasının boş kopyasında iki kademede görünürlük ve aynı kayıtların değerleri doğrulandı. Sentetik işlemler geri alındı. Uzak yazma ve geçiş yok.

## 27 Aralık 2026 · [128 · Gelişim grafikleri](docs/gelisim-128.md)

Test şeması salt okunur incelendi. Boş kopyada iki tarih aralığı, dört sınav türü ve dört kapsam doğrulandı. Sentetik işlemler geri alındı. Uzak yazma veya geçiş yok.

## 27 Aralık 2026 · [127 · Sınıf ve kurum sıralamaları](docs/siralama-127.md)

Salt okunur test şemasının boş kopyasında sınıf, kurum ve öğretmen kapsamları doğrulandı. Sentetik işlemler geri alındı. Geçiş ve uzak yazma yok.

## 27 Aralık 2026 · [126 · YKS kabulü](docs/yks-kabul-126.md) · Son kabul

20261227100500_yks_individual_points yalnız onaylı test projesine uygulandı. İki okuma işlevi değişti. Sahipler ve izinler korundu. Yedi tablonun satır sayıları ve içerik özetleri eşleşti.

## 27 Aralık 2026 · [126 · YKS kabulü](docs/yks-kabul-126.md)

Test şeması salt okunur alındı. Boş kopyada öğretmen önizlemesi ve öğrenci ilerleme yanıtlarında YKS puanları eksik. İşlemler geri alındı. Uzak yazma ve geçiş yok.

## 27 Aralık 2026 · [125 · LGS kabulü](docs/lgs-kabul-125.md) · Son kabul

[20261227094000_lgs_individual_points](supabase/migrations/20261227094000_lgs_individual_points.sql) yalnız lgs-takip-staging üzerinde onayla uygulandı. İlk işlemin geçmiş kaydındaki ayırıcı çakışması nedeniyle uygulanmadığı doğrulandı. İkinci işlemde geçiş ve geçmiş kaydı birlikte tamamlandı. İki özel okuma işlevinin kimlikleri, sahipleri ve yetkileri korundu. Yedi tablo sayım ve içerik özetleri eşleşti. Geri dönüş gerekirse önce uygulamayı önceki sürüme al. İki işlevde yalnız lgsPoint ekini geçişteki anchor ile değiştirerek önceki tanımları geri getir. Sonraki değişiklikleri ve puan tablosunu koru.

## 27 Aralık 2026 · [125 · LGS kabulü](docs/lgs-kabul-125.md)

Salt okunur test şemasının boş kopyasında puan kaydı sınandı. Sentetik işlemler geri alındı. Kalıcı SQL geçişi veya uzak yazma yok.

## 27 Aralık 2026 · [124 · Excel ve PDF kabulü](docs/sinav-yukleme-124.md)

Test şeması salt okunur alındı. PGlite denemeleri geri alındı. Beş sınav tablosu boş kaldı. Uzak yazma, geçiş ve geri dönüş ihtiyacı yok.

## 27 Aralık 2026 · [123 · Aktarım kanıtları](docs/aktarim-kaniti-123.md)

Uzak sorgu, SQL geçişi veya veri değişikliği yok. Kaynak türleri yalnız bellekte değerlendirildi. Yedekler değiştirilmedi.

## 27 Aralık 2026 · [122 · Haftalık plan](docs/haftalik-plan-122.md)

[20261226193000_weekly_task_pages](supabase/migrations/20261226193000_weekly_task_pages.sql) kullanıcı onayıyla yalnız lgs-takip-staging üzerinde uygulandı ve geçiş geçmişi doğrulandı. İki özel okuma işlevi ve yalnız sunucudan çağrılan iki RPC eklendi. tasks, task_tests, study_records ve student_test_progress satır sayıları ve içerik özetleri değişmedi. 20261226224500 ayrı bir taslaktır, uygulanmadı. 145 provasında yinelenen taslağı geçiş listesinden ayır. Geri dönüş gerekirse önce uyumlu uygulamaya dön, sonra yalnız 20261226193000 geçişinin iki dış ve ardından iki özel işlevini kaldır.

## 26 Aralık 2026 · [122 · Haftalık plan](docs/haftalik-plan-122.md)

[Haftalık plan geçişi](supabase/migrations/20261226224500_week_pages.sql) iki özel işlev ve iki yalnız sunucuya açık çağrı ekler. Staging SQL provası geri alındı. Bu ilk prova daha sonra 27 Aralık kaydıyla güncellendi. Geri dönüşte önce önceki uygulamayı yükle, ardından public.education_student_week_page, public.education_teacher_week_page ve son olarak education_private.student_week_page, education_private.teacher_week_page işlevlerini kaldır. Tablolar değişmedi.

## 26 Aralık 2026 · [121 · Ödev yönetimi](docs/odev-yonetimi-121.md)

Test şeması salt okunur alındı. Bellekteki işlemler geri alındı. SQL geçişi veya uzak veri değişikliği yok.

## 26 Aralık 2026 · [120 · Kitap, konu ve test sayıları](docs/odev-sayilari-120.md)

Test projesinden şema ve katalog toplamları salt okunur alındı. Sentetik ödevler yalnız PGlite belleğinde oluşturulup geri alındı. Uzak yazma veya dönüşüm yok.

## 26 Aralık 2026 · [119 · Ödev alıcıları](docs/odev-alicilari-119.md)

Test şeması salt okunur alındı. PGlite üzerinde sentetik alıcı listeleri, ödev ve test satırları karşılaştırıldı. İşlemler geri alındı. Uzak SQL değişikliği yok.

## 26 Aralık 2026 · [118 · Ödev türleri ve tekrar engeli](docs/odev-kapsam-118.md)

Testte yalnız şema ve toplu sayılar okundu. İki kademenin sentetik ödevleri bellek kopyasında sınandı ve geri alındı. Uzak SQL geçişi ve geçmiş dönüşümü yok.

## 26 Aralık 2026 · [117 · Silme ve yeniden atama](docs/odev-silme-117.md)

Test projesinin yalnız şeması okundu. 110 ve 111 senaryoları boş PGlite kopyasında çalıştı. İşlemler geri alındı. Eski lise denemesinde 23503 görüldü. Güncel portal yolu geçti. Uzak SQL değişikliği yok.

## 26 Aralık 2026 · [109 · Ödev verme son kabulü](docs/odev-kapsami-109.md)

Testten yalnız şema tanımları okundu. Boş PGlite kopyasında 8. ve 10. sınıf senaryoları geri alındı. Uzak veritabanlarına yazılmadı. Canlı erişimi yok.

## 26 Aralık 2026 · [116 · Sentetik rol kontrolleri](docs/rol-kapsami-116.md)

Yalnız yerel test verileri kullanıldı. Uzak veritabanına bağlanılmadı. SQL değişikliği ve geri alma yok. Veritabanı politikaları bu çalışmada sınanmadı.

## 26 Aralık 2026 · [115 · Yalıtılmış geri yükleme](docs/yedek-115.md)

PGlite belleğinde 114 şeması kuruldu. 277 kısıttan test_homework_study_subject_fk yedekte NOT VALID idi. Yalnız yerel işlemde doğrulama geçti ve geri alındı. Uzak bağlantı veya kalıcı SQL değişikliği yok.

## 26 Aralık 2026 · [114 · Canlı yedeği](docs/yedek-114.md)

18.08.41 UTC · Canlıda yalnız okuma. SQL geçişi uygulanmadı. 51 tablonun sayı ve özetleri karşılaştırıldı. Storage envanteri ile tek PDF eşleşti. Geri alma gerekmedi.

## 26 Aralık 2026 · [113 incelemesi](docs/ortam-karsilastirma-113.md)

Yetkili oturumla salt okunur karşılaştırma tamamlandı. Testte 80, canlıda 19 kayıt var. Beş işlev gövdesi 25 Aralık dosyalarındaki son tanımlarla eşleşti. 44 ortak sütunun tanımı farklı. Geçiş uygulanmadı. Veri kontrolü yapılmadı. Geri alma gerekmiyor.

## 26 Aralık 2026 · 112 · Geçiş kayıtlarının uzlaştırılması

Bu bölüm önceki adım kayıtlarına dayanır. 112 yalnız belge çalışmasıdır. Herhangi bir veritabanına bağlanılmadı. [113](TASKS.md#plan-112) sırasında izin verilen hedeflerde sürüm ve geçiş geçmişini karşılaştır. Hazırlık notuna dayanarak SQL dosyalarını yeniden uygulama.

| Görev | Kaynak ve kayıtlı sonuç |
| --- | --- |
| 109 | [Seçili alıcılar](supabase/migrations/20261225093000_selected_topic_recipients.sql) ve [kısmi atama kontrolleri](docs/odev-kapsami-109.md). Kuralın çalıştığına dair kanıt mevcut. İki kademe ve hedefteki tam geçiş sürümü ayrıca doğrulanacak. |
| 110 | [Grup doğrulama](supabase/migrations/20261225123000_legacy_group_removal.sql). [AGENTS.md](AGENTS.md) kayıtlarına göre staging testi geri alındı. aada6b0 yayınında 10 grubun kapsamı doğrulandı. |
| 111 | [Kısmi silme](supabase/migrations/20261225160000_partial_class_homework_delete.sql). e2d01d1 yayını için üç işlev ve 10 grubun kapsamı doğrulandı. [Bireysel kilit kontrolü](docs/odev-kapsami-109.md) staging’de geri alındı. |

Yeni geçiş veya geri dönüş gerekiyorsa 145 kapsamında hedef şemayı, kayıtları ve izinleri yalıtılmış kopyada doğrula. 25 Aralık yayın yedeğini 092 tarihsel ZIP doğrulamasından ayrı izle.

## 25 Aralık 2026 · [109](docs/odev-kapsami-109.md) · SQL hazırlandı

[Seçili öğrenciler ve eski konu kapsamı](supabase/migrations/20261225093000_selected_topic_recipients.sql) staging dalına eklendi. İlk hazırlık kaydı sırasında henüz uygulanmamıştı. Sonraki kontroller yukarıdadır. Yeni provada yalıtılmış işlemde [sınıf senaryosunu](tests/sql/teacher-school-access/class-topic-homework.sql) iki kademede çalıştır. Başarısız olursa işlemi geri al. Mevcut sınıf geçmişini silme.

## 25 Aralık 2026 · 058 · Canlı Supabase

[PR #104](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/104) · main [cb6ead3](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/cb6ead377e21db4bdfa0e178ab667a6f9cba3ac7). Yayın öncesi yedek alındı ve doğrulandı. Canlı veritabanı geçişi tamamlandı. [Panel kontrollerinde](CHANGELOG.md) öğretmen ve öğrenci kayıtları görüntülendi. Bu kontrollerde iş verisi değiştirilmedi. Geri yükleme yapılmadı.

## 24 Aralık 2026 – [107](docs/aktarim-turu-107.md) · Yeni aktarım kaynakları

lgs-takip-staging üzerinde [20261224193317](supabase/migrations/20261224193317_record_exam_upload_source.sql) uygulandı. Ortak aktarım ve YKS makbuzuna ayrı tür ve PDF özeti eklendi. İki yazıcının yetkileri ve eski kayıtlar korundu. Geri dönüşte yeni alanları silme.

## 24 Aralık 2026 – [106](docs/aktarim-kaynagi-106.md) · Staging aktarım türleri

Salt okunur şema ve toplam kontrolünde yedi aktarım, bir eşleşen PDF nesnesi ve altı belirsiz kaynak görüldü. Kayıt, şema ve yedek değişikliği yok.

## 24 Aralık 2026 – [105](docs/kurtarma-dogrulama-105.md) · Staging kurtarma aracı

Mevcut restore.cjs ve check-format.cjs güncellendi. Çoklu PDF, Excel kanıtı ve öğrenci sonuç bağlantıları için 18 hedefli test geçti. SQL, gerçek veri, yedek ve paket biçimi değişmedi.

## 24 Aralık 2026 – [104](docs/kurtarma-kapsami-104.md) · Çevrimdışı kurtarma kapsamı

Sekiz sentetik dosya denetimi yapıldı. Çoklu nesne ve ters bağlantı kapsamı eksik. Yeni yedek alınmadı. SQL veya kurtarma kodu değişmedi.

## 24 Aralık 2026 – [103](docs/yayin-karari-103.md) · Yayın değerlendirmesi

Yalnız plan güncellendi. 096 gözlemi sürüyorsa korumalı 074, 080, 081 ve 082 adaydır. 089 eşdeğerse atlanır. 102 staging’e özgüdür. SQL uygulanmadı.

## 24 Aralık 2026 – [102](docs/staging-koruma-102.md) · Staging 101 koruması

lgs-takip-staging üzerinde [20261224191237](supabase/migrations/20261224191237_protect_pending_homework_writers.sql) uygulandı. İki yazıcı güncellendi. Altı tablo ve dört işlevin yetkileri korundu. Geri dönüş koşulları görev raporunda.

## 24 Aralık 2026 – 101 · 074 üreticisi ve geri dönüş kaynağı

[101](docs/bekleyen-islemler-101.md) · Yeni up çıktısı korumalıdır. Eski 074 için protect yalnız iki yazıcıyı günceller. Down artık korumasız tanımı kabul etmez. Bekleyen iki yazma isteği ve eski sürümde geçmiş çalışma tekrarı reddedildi. Yalnız geçici PostgreSQL ve PGlite kullanıldı. Hiçbir uzak geçiş uygulanmadı.

## 24 Aralık 2026 – 100 · Geçici yerel PostgreSQL

[100](docs/kilit-provasi-100.md) · 074 ve 082 ile işlem sıraları sınandı. 55P03 ve P7099 korumaları çalıştı. Dönüş sırasında başlayan öğretmen onayı COMMIT sonrasında yazıldı. Eski iptal denemesi geri alındı ve geçici sunucu kaldırıldı. Uzak SQL ve kalıcı veri değişikliği yok.

## 24 Aralık 2026 – 099 · Yalnızca geri dönüş kaynağı ve yerel prova

[074 ters işlemi](docs/staging-migrations/rollback-074.sql) görev tablosunu kilitler ve DIRECT_074 işareti varsa P7099 ile durur. [099](docs/geri-donus-korumasi-099.md) kapsamında koruma öncesi hiçbir 082, 081 veya 080 işlevi kaldırılmadı. Engellenen işlemlerde kayıtlar değişmedi. Uzak SQL yok.

## 24 Aralık 2026 – 098 · Bellek içinde toplu geri dönüş

[074 → 080 → 081 → 082 provası](docs/birlikte-gecis-098.md) ve ters sıra geçti. Ters SQL yeni kayıtları korudu. Eski işlevle sonraki onay iptalinde önceki durum bilgisi kayboldu. Deneme geri alındı. DIRECT_074 kararları varsa güvenli dönüş doğrulanmadan önceki yazma yoluna geçme. Uzak işlem yok.

## 24 Aralık 2026 – 097 · Yalnızca yalıtılmış 074 provası

[Çift şema desteği](docs/cift-sema-097.md) ile iki yardımcı ve farklı izinleri korundu. Dört düzende üç portal gövdesi geri döndü. Gerçek geri dönüş öncesi doğrudan onayları incele ve aynı şemayı kullan. Uzak işlem ve veri değişikliği yok.

## 24 Aralık 2026 – 093 · Çevrimdışı plan

[074 → 080 → 081 → 082 → koşullu 089](docs/sql-gecis-plani-093.md) sırası ve ters işlem koşulları hazırlandı. Hedef geçmişi ve tanımları onaylı incelemede doğrulanmalı. Staging üzerinde geçişleri tekrarlama. Bu görevde SQL yürütülmedi, kayıt değişmedi.

## 24 Aralık 2026 – 089 · [Özel tablo güvenliği](docs/rls-089.md)

Staging’de [20261224182526_enable_private_portal_rls](supabase/migrations/20261224182526_enable_private_portal_rls.sql) uygulandı. Üç tablo önce ve sonra boştu. Doğrudan izin eklenmedi. Dolu tablo ve geri dönüş kontrolleri yalıtılmış ortamda geçti. Kalıcı geri dönüş koşulları görev raporunda. Canlı işlem yok.

## 24 Aralık 2026 – 088 · Yalnızca yerel prova

[074 ileri ve geri dönüş üreticisi](docs/gecis-uyumu-088.md) public ve education_private düzenlerinde bellek içinde doğrulandı. Uygulanmış geçiş ve geçmiş sürüm numarası korunuyor. Staging’de tekrar uygulanmayacak. Uzak SQL veya kayıt değişikliği yok. Geri dönüşte 074 kararlarını inceleyip aynı şemaya uygun down çıktısını kullanın.

## 24 Aralık 2026 – 082 · lgs-takip-staging

Onaylı [20261224074143](supabase/migrations/20261224074143_student_progress_snapshot.sql) uygulandı. Mevcut işlevleri değiştirmeyen salt okunur özet ve service_role çağrı noktası eklendi. [082](docs/ogrenci-ilerleme-082.md) kontrolünde 11 öğrenci, 47 ödev ve 26 çalışma sayıları korundu. Geri dönüşte önce önceki uygulamaya dön. Bağımlılık kontrolü ve ayrı onayla önce public.education_student_progress_snapshot, ardından education_private.student_progress_snapshot işlevlerini (text,text,public.education_level) imzasıyla kaldır. Diğer ortamlarda uygulama öncesinde bu geçiş gerekir.

## 24 Aralık 2026 – 081 · lgs-takip-staging

Onaylı [20261224073221](supabase/migrations/20261224073221_student_book_search.sql) uygulandı. Özel okuma işlevi ve service_role için çağrı noktası eklendi. Mevcut işlevler ve veriler değişmedi. [081 kontrolleri](docs/ogrenci-kaynak-arama-081.md) geçti. Geri dönüş gerektiğinde önce uygulamayı önceki sürüme al. Bağımlılıkları kontrol et. Ayrı onayla önce public.education_student_book_search, ardından education_private.student_book_search işlevlerini (text,text,public.education_level,text,text,integer) imzasıyla kaldır. Diğer ortamlarda uygulamadan önce geçiş gerekir.

## 24 Aralık 2026 – 080 · lgs-takip-staging

Onaylı [20261224071514](supabase/migrations/20261224071514_portal_rotate_password.sql) uygulandı. Yeni işlev çağıranın izinleriyle çalışır. Kontrol edilen dört rolden yalnız service_role çalıştırabildi. Kimlik kayıtları 13, oturumlar 18 olarak kaldı. [Geri alınan test](tests/sql/teacher-school-access/password-rotation.sql) altı senaryoda geçti. Geri dönüşte önce önceki uygulamaya dön, yeni işleve bağımlılık kalmadığını doğrula, ayrı onayla yalnız public.education_portal_session_rotate_password(text,uuid,text,text,uuid) işlevini kaldır. İptal edilmiş oturumları yeniden açma. Diğer ortamlarda uygulamadan önce geçiş gerekir.

## 23 Aralık 2026 – 074 · Yalnızca lgs-takip-staging

[20261223081055 teacher_direct_prior_work](supabase/migrations/20261223081055_teacher_direct_prior_work.sql) üç özel işlevi güncelledi. CLI taslak dosyası uygulama sonrası uzak geçiş numarasıyla eşlendi. Öğretmen kapsamı mevcut görünürlük ve atama denetimlerinden geçiyor. Doğrudan onayda öğrenci teslim zamanı, soru sayısı ve test ilerlemesi yazılmıyor. Önceki durum verification_note alanındaki DIRECT_074 işaretiyle saklanıyor. Sadece teslimi ve önceki notu olmayan uygun bekleyen ödevler bu yola giriyor. Geçmiş çalışma tek işlemde onaylı oluşturuluyor.

Önce ve sonra 47 ödevin içerik özeti aynı. 26 çalışma, 83 bildirim, 11 öğrenci, 7 ödev-test bağlantısı, 7 test ilerlemesi korundu. Üç işlev için anon ve authenticated doğrudan yürütme izni kapalı. İki kademe için sentetik uygunluk kontrolü geçti. Canlıya işlem yapılmadı.

Geri dönüşte önce yeni işlemleri durdur, 074 ile oluşan onayları incele ve uygulama ile SQL uyumunu doğrula. [Önceki işlevler](docs/staging-migrations/rollback-074.sql) yalıtılmış provada geri yüklendi. Geri dönüş betiği yeni kayıtları silmez. Doğrudan onayların önceki durum bilgisini koruyacak plan olmadan geri dönme.

## 22 Aralık 2026 – 066 ve 067 · Canlı yayın

[Yayın raporu](docs/yayin-066-067.md) · Canlıda 20261222204324_tarhan_topic_assignment_066_067 uygulandı. Geçiş geçmişine bir satır eklendi. 51 tabloda 5.650 eski kayıt korundu. Geri dönüş provası geçti. Ayrı test geçişlerini canlıda tekrarlama.

## 22 Aralık 2026 – 067 · Ortak ödev formu

Yalnız lgs-takip-staging üzerinde [067 geçişi](supabase/migrations/20261222203045_unified_topic_assignment.sql) 20261222203519_unified_topic_assignment olarak uygulandı. Önkoşul 066. İki özel yardımcı ve iki güncellenen işlev katalog ve yazma sırasında öğrenci kapsamını denetler. Kontrol tarihi yalnız yeni konu ödevlerine kaydedilir. [Geri alınan senaryolar](tests/sql/teacher-school-access/class-topic-homework.sql) ortaokul ve lisede geçti. 50 uygulama tablosunun 1.973 satırı ve içerik özetleri korundu. Geri dönüş için önceki uygulama ile 028 seçenek işlevini ve 066 oluşturma işlevini geri yükle. Yeni görevleri ve kontrol tarihlerini koru. Kullanılmayan yardımcıları ancak bağımlılıkları kontrol ettikten sonra kaldır.

## 22 Aralık 2026 – 066 · Öğrenci bazında test seçimi

Test Supabase üzerinde [066 geçişi](supabase/migrations/20261222200215_student_test_coverage.sql) 20261222200609_student_test_coverage olarak uygulandı. Önce 028 gereklidir. İki mevcut işlev ve bir özel yardımcı değişik öğrenci gruplarına yalnızca eksik testleri atar. Silinmiş veya pasif test bağlantıları ve sınıfa katılım öncesi değerlendirmeler kapsam dışıdır. [Senaryo](tests/sql/teacher-school-access/class-topic-homework.sql) yalıtılmış kopyada ve testte geri alınan işlemlerle doğrulandı. İki kademede kısmi seçim, tekrar, farklı öğrenci geçmişleri ve yeni test geçti. 50 tablodaki 1.972 satırın özetleri değişmedi. Canlıya uygulanmadı. Geri dönüşte yeni atamaları koru. Önceki uygulamaya dönüp 028 dosyasındaki katalog ve oluşturma işlevlerini CREATE OR REPLACE ile geri yükle. Yardımcıyı ancak bağımlılık kalmadığında kaldır.

## 22 Aralık 2026 – 057 · Canlı yayın

[057 raporu](docs/yayin-057.md) · Canlı 20261222195038_tarhan_portal_release_057 içinde 028, 034, 035, 036, 063 ve 064 uygulandı. 5.648 eski satır korundu. Test veritabanı değişmedi. Yeni YKS özetleri korunmadan geri alma. Eski dosyaları tekrarlama.

## 22 Aralık 2026 – 056 · Son kabul

[Yalıtılmış prova](docs/yedek-056.md) geçti. Bellekte 028 → 034 → 035 → 036 → 063 → 064 ve geri dönüş geçti. 064 açık işlemde geri alındı. 51 tablonun içerikleri korundu. Yeni YKS özetleri için kayıplı dönüş engellendi. Uzak SQL çalıştırılmadı.

## 22 Aralık 2026 – 065 · Taşınabilir kurtarma

[Yerel prova](docs/kurtarma-065.md) · SQL geçişi yok. Bellekteki iki kurtarmada 51 tablo, 5.648 satır ve PDF doğrulandı. Özgün 056 yedeği korundu. Uzak veritabanlarına bağlanılmadı. Geri alma gerekmiyor.

## 22 Aralık 2026 – 064 · Öğretmen ve veritabanı izinleri

[064 izin provası](docs/izin-provasi-064.md) · bdede81 tabanında yalnızca bellek içi kopyada 3 iç öğretmen imzasına sunucu erişimi verildi. 152 istemci izni kaldırıldı. Üç tabloda RLS, beş işlevde arama yolu ve olay tetikleyicisi sınandı. 51 tablo ve 5.648 satır değişmedi. 194 test geçti. Uzak erişim ve otomatik geçiş yok.

## 22 Aralık 2026 – 063 · Yalıtılmış mükerrer sınav kontrolü

[063 provası](docs/tekrar-korumasi-063.md) · 7d897db tabanında 056 yedeği bellekte geri yüklendi. 028, 034, 035, 036 ve 063 uygulama ve geri dönüşünde 51 tablonun 5.648 satırı eşleşti. Ortak sınav ve üç YKS türünde tekrar koruması doğrulandı. 85 test geçti. Uzak SQL ve otomatik geçiş yok.

## 22 Aralık 2026 – 056 · Canlıdan salt okunur yedek ve yerel prova

[056 raporu](docs/yedek-056.md) · da64e1d üzerinde 51 tablo, 5.648 satır ve aynı sürümden doğrulanan tek PDF yedeklendi. 028, 034, 035 ve 036 yerel ortamda uygulandı ve geri çevrildi. 043 hedef şemasında durduruldu. YKS özetleri ayrı sentetik provada kurtarıldı. İzin ve bağımsız kurtarma konuları açık. Canlıda değişiklik yok.

## 22 Aralık 2026 – 052 · Yalnızca yerel değerlendirme

[Sentetik katalog ve izin sonuçları](docs/yayin-karari-052.md) 053 sonrası üretilen paketi kapsıyor. Geçişler ve ters işlemler yalnızca bellek içi kopyada denendi. Yeni SQL dosyası, uzak işlem ve kalıcı veri değişikliği yok. Hedef uyumu ve izinler açık.

## 22 Aralık 2026 – 051 · Yalnızca yerel PGlite

[043 geri dönüşü ve yeniden uygulama](docs/kurtarma-051.md) sonrasında iki yeni YKS özeti şifreli deneme dosyasından kurtarıldı. 50 tablonun ortak alanları doğrulandı. Prova ortamı kapatıldı. Yeni geçiş, uzak SQL ve kalıcı veri değişikliği yok.

## 22 Aralık 2026 – 053 · Portal kurulum paketi

[050 incelemesinde](docs/yetki-incelemesi-050.md) eksik kalan teacher_homework_preview, teacher_homework_create ve teacher_homework_approval izinleri [üreticide](database/release/portal.py) düzeltildi. Kaynak izin komutunun tek alıcısı service_role. [Kurulum kontrolü](database/release/portal-end.sql) başarısızsa işlem tamamlanmaz. Yerel örnek kayıtlar geri alındı.

lgs-takip-staging kimliği doğrulandı. Katalog sorgusunda üç public ve üç education_private imzasında sunucu rolünün şema ve yürütme izinleri mevcut, anon ve authenticated için yürütme izni yok. Uzaktaki izinlere veya kayıtlara yazılmadı. Geri alınacak uzak değişiklik yok. Bu düzeltme yalnız yeniden üretilen paketi etkiler. Eski kurulum paketini mevcut ortamlarda yeniden çalıştırma. Canlıda eksiklik doğrulanırsa yalnız eksik imzalar için ayrı onaylı geçiş ve geri dönüş planla.

## 22 Aralık 2026 – 050 · Yerel katalog ve izin kontrolü

[Ödev yordamlarının](docs/yetki-incelemesi-050.md) özgün service_role izinleri yalnız bellekte geçici olarak uygulandı. Üç çağrı geçti. Geri alma sonrasında katalog raporu eşleşti. Uzak SQL veya kalıcı yetki değişikliği yapılmadı. Canlıya özgü önceki bulgular açık.

## 22 Aralık 2026 – 049 · Yalnızca bellekte geçiş ve geri dönüş

[Prova raporu](docs/gecis-provasi-049.md) · Altı ayrı işlem ve ters sırada geri dönüş geçti. 50 tablonun ortak alanları, işlev tanımları ve karşılaştırılan izinler eşleşti. 043 ile eklenen batch_digest sütunu geri dönüşte kaldırıldı. Özet bellekte ayrıca doğrulandı. Uzak SQL çalıştırılmadı. 007 ve 043 hedef uyumu açık.

## 22 Aralık 2026 – 048 · Geçiş öncesi katalog denetimi

[Kontrol sorgusu](database/reconcile/preflight-043.sql) geçiş dizini dışında tutuluyor. Ortak sınav özetini, benzersizlik kurallarını, YKS yazımını ve 043 nesne çakışmalarını inceler. [Sonuçlar](docs/sema-kontrolu-048.md) yerel PGlite içindir. Uzak SQL çalıştırılmadı. Geri alınacak kalıcı değişiklik yok.

## 22 Aralık 2026 – 047 · Yalnızca bellekte karşılaştırma

[043 için iki sentetik şema ve geri dönüş](docs/yayin-oncesi-047.md) denendi. 043 kendi başına ortak sınav özetini üretmiyor. Hedefte eşdeğer işleyiş ayrıca doğrulanmalı. Uzak SQL çalıştırılmadı.

## 21 Aralık 2026 – 043 · Yalnızca lgs-takip-staging

- [20261221194014_guard_duplicate_exam_batches](supabase/migrations/20261221194014_guard_duplicate_exam_batches.sql) uygulandı. Ortak aktarımın mevcut özeti, aynı kurum ve kademedeki özetsiz eski aktarımların satırlarından hesaplanan değerle karşılaştırılır. Eski satırlara yazılmaz.
- YKS makbuzunda yeni batch_digest alanı ve kurum bazlı benzersiz indeks var. Tarih, tür, öğrenci ve sıralanmış bölüm sonuçları kullanılır. Eski makbuzlar okuma sırasında karşılaştırılır. Aynı istek kimliğinin güvenli tekrarı korunur. Ortak kayıt yolları dosya biçiminden bağımsız çalışır. Farklı öğrenci alt kümeleri ayrı gruptur.
- [SQL testi](tests/sql/staging-duplicate-exam-batches.sql) geçici kurumla geçti ve geri alındı. Önce ve sonra altı tablonun mevcut alanları SHA-256 ile eşleşti (7 aktarım, 34 satır, 11 öğrenci, 9 ders, 0 YKS sonuç ve 0 makbuz). Yeni üç işlev çağıranın yetkileriyle çalışıyor ve anonim veya oturum açmış rollere doğrudan açık değil.
- Hatalı engelleme halinde hedefi doğrula, yeni makbuz özetlerini korumak için önce yedek al. [Yerel provası geçen geri dönüş](database/reconcile/rollback-043-duplicate-exam-batches.sql) yalnızca onayla uygulanır. Yeni tetikleyicileri, işlevleri, indeksi ve eklenen özet sütununu kaldırır. Eski korumalar devam eder. Test projesinde geri dönüş uygulanmadı.

## 21 Aralık 2026 – 041 · Canlıdan salt okunur yedek ve yerel PGlite provası

- Depo dışında şifreli mantıksal yedek alındı. 39 public, 9 education_private, 1 geçiş geçmişi ve 2 Storage tablosu toplam 5.645 satır içeriyor. 187 işlev, 48 RLS politikası ve 11 sütun izni dahil şema ve yetkiler yerel kopyada kontrol edildi. Bu kopya aynı Windows profiline bağlı. Yönetilen hizmet yapılandırması ve ayrı cihazda kurtarma kapsam dışı.
- Yalnızca bellekte sırasıyla [028](supabase/migrations/20261220202057_teacher_class_topic_homework.sql), [007](database/staging-applied/20261220210650_staging_exam_search_path.sql), [034](supabase/migrations/20261221101935_teacher_book_progress.sql), [035](supabase/migrations/20261221103458_teacher_student_page_colors.sql) ve [036](supabase/migrations/20261221111536_weekly_page_schedule.sql) denendi. Tek işlemde geri alma sonrası işlev tanım ve izin özeti eşleşti. Ardından dosyalar sırayla uygulandı. Geri yükleme, geri alma ve geçiş sonrasında 51 tablonun satır özetleri SHA-256 ile doğrulandı.
- 20 öğrenci, 53 kitap, 112 hafta, 23 konu sorgusu ve 4 sınav yordamı kontrolü geçti. Sentetik ödev testi geri alındı. Canlıya SQL değişikliği uygulanmadı. İşlem onaylandıktan sonra geri dönüş denenmedi.
- Kullanıcının canlı Storage panelinden indirdiği tek PDF (91.316 bayt) yerel olarak şifrelendi. Şifreli dosya bellekte yeniden açıldı. Nesne yolu, sınav kaydı bağlantısı, boyut, PDF başlangıç ve bitiş işaretleri, ETag ile MD5 ve kaynakla SHA-256 eşleşti. Uzak depoya yükleme yapılmadı. Yayın onayı verilmedi.

## 21 Aralık 2026 – 036 · Haftalık plan · Yalnızca lgs-takip-staging

- [weekly_page_schedule](supabase/migrations/20261221111536_weekly_page_schedule.sql) test ortamına 20261221112031 sürümüyle uygulandı. teacher_weekly_preview mevcut yetki sınırlarında önceki haftadan süren sayfa ödevlerini ve kontrol günlerini getiriyor. Bu yordam ve student_portal_snapshot ayrı kontrol tarihini de döndürüyor.
- Yordam izinleri değişmedi. 13 tablo ve 1.589 satırın içerik özetleri korundu. 80 haftalık sorguda 39 ödevin tarih ve sayfa alanlarında fark yok. Canlıya uygulanmadı.
- Geri dönüş için staging üzerinde yeni bir geçişte iki yordamın pg_get_functiondef çıktısını al. Öğretmen yordamındaki yeni SELECT h.* bloğunu geçişteki $old$ sorgusuyla değiştir. Her iki JSON nesnesinden yalnızca eklenen controlDate çiftini kaldır. Gövde özetlerini geçişin başındaki iki MD5 değeriyle karşılaştır, farklıysa dur. Önceki sürümlere CREATE OR REPLACE ile aynı işlemde dön ve yetkileri yeniden denetle. Arayüzü bir önceki staging sürümüne döndür.

## 21 Aralık 2026 – 035 · Sayfa durumları · Yalnızca lgs-takip-staging

- [Geçiş](supabase/migrations/20261221103458_teacher_student_page_colors.sql) test projesine 20261221103824 · teacher_student_page_colors olarak uygulandı. Yalnızca education_private.teacher_resource_preview okuma yordamı değişti. Mevcut yetki kontrolleri, erişim izinleri ve sayaçlar korundu. Yordam her öğrenci için atanan kapsamla sınırlı, çakışmayan renk aralıkları döndürüyor.
- 13 tablodaki 1.589 satırın sıralı içerik özetleri aynı kaldı. 7 kitabın yanıtları yeni pageColors alanı dışında değişmedi. [SQL kabulü](tests/sql/teacher-school-access/resource-scope.sql) 034 ve 035 sonrasında yalıtılmış ortamda çalıştırılır.
- Geri dönüş gerekirse önce test projesini ve yordam gövdesinin md5 değerini (a1885d16176a18ec84a4ad5fb92c2aa5) doğrula. Sonraki değişiklikleri ezme. Yeni bir test geçişinde [034 dosyasındaki](supabase/migrations/20261221101935_teacher_book_progress.sql) yalnızca CREATE OR REPLACE FUNCTION bloğunu uygula. Arayüzü önceki sürüme döndürüp yetki ve sayaçları kontrol et. Veri geri yüklemesi gerekmez.

## 21 Aralık 2026 – 034 · Kitap sayacı · Yalnızca lgs-takip-staging

- [Sürümlü geçiş](supabase/migrations/20261221101935_teacher_book_progress.sql) test projesinde 20261221102207 adıyla kaydedilen teacher_book_progress geçişidir. education_private.teacher_resource_preview mevcut çalışma aralıklarını birleştirir. Silinen çalışmalar sayılmaz. Atanan aralık ve tüm kitap ayrı hesaplanır. Tablo veya kayıt değişikliği yok. İzinler ve boş search_path korundu.
- Önceki ve sonraki okumada 13 tablonun 1.589 satırına ait sıralı içerik özetleri eşleşti. İki kademede 34 ortak öğrenci–kitap eşleşmesinde fark 2 iken 0 oldu. [Yalıtılmış kabul senaryosu](tests/sql/teacher-school-access/resource-scope.sql) yeni geçiş uygulandıktan sonra çalıştırılır.
- Geri dönüş gerekirse test projesini ve yordam gövdesinin md5 değerini (0b60ddf7e91b8c42b5a5fafaade67ac9) doğrula. Sonraki değişiklikleri ezme. [Önceki tanımdan](docs/staging-migrations/teacher_portal_resources.sql) yalnızca education_private.teacher_resource_preview için CREATE OR REPLACE FUNCTION bloğunu yeni bir geri dönüş geçişinde uygula. Öğretmen arayüzündeki ilgili değişiklikleri geri alıp erişim ve sayaçları tekrar denetle. Eski sürüm çalışma kayıtlarını eksik sayar. Veri geri yüklemesi gerekmez.

## 21 Aralık 2026 – 011 · Test verileri için yalıtılmış prova

- 712389c üzerinde test projesi salt okunur işlemlerle incelendi. public (40), education_private (10), supabase_migrations (1) ve storage (buckets, objects) tablolarının satırları tek sorguda JSONB olarak şifrelendi. Şema bilgileri ayrı kopyalandı. Test sunucusunda DDL veya veri değişikliği yapılmadı.
- Depo dışındaki tarhan-restore-011 klasöründe data.pgp64 ve schema.pgp64 şifreli, private.dpapi yerel Windows kullanıcı profiline bağlı. Aynı profil ve yerel bağımlılıklarla verify.ps1 çalıştırıldığında boş bellek içi PGlite açılır, türleriyle tablolar oluşturulur ve veriler yüklenir. 53 tablo ve 534 sütunda 2.038 satır geri alındı. Sıralanmış JSONB içerikleri ve SHA-256 özetleri eşleşti. İkinci kaynak okumasıyla birleşik özet de doğrulandı. 50 birincil anahtar, 51 benzersizlik ve 155 yabancı anahtar kısıtı başarıyla uygulandı.
- Bu prova veri düzeyindedir. Yordamlar, tetikleyiciler, erişim politikaları ve tüm yönetilen hizmetler çalışır durumda geri kurulmadı. Geri yüklenen oturumları yeniden etkinleştirme. Prova sonunda bellekteki hedef kapandı. Kaynakta geri dönüş işlemi gerekmiyor. Kullanıcı profili kaybedilirse anahtar erişimi kaybolabilir.
- Kullanıcı test deposundaki PDF dosyasını source.pdf adıyla kaydetti ve PDF-Dogrula.cmd aracının başarılı sonuç verdiğini bildirdi. Araç dosyayı nesne kaydıyla karşılaştırır, pdf.pgp64 şifreli kopyasını bellekte geri açar ve yol, boyut (91.316 bayt), SHA-256 ve bayt eşitliğini denetler. Kapanış sırasında kaynak ve şifreli PDF çalışma ortamında görünmediğinden bu sonuç bağımsız olarak tekrarlanamadı. Dosya kontrolü kullanıcı kabulüyle kapatıldı.
- Tekrar doğrulamak için aynı Windows profiliyle yerel prova klasöründe kaynak ve yedeği koruyarak PDF-Dogrula.cmd çalıştır. Yedek yoksa araç yeni kopya oluşturur. CLI ile Storage indirmesi başarısız oldu. Uzak ortama geri yazma yapılmadı.

## 21 Aralık 2026 – 007 · Yalnızca test ortamında uygulandı

- [20261220210650 · staging_exam_search_path](database/staging-applied/20261220210650_staging_exam_search_path.sql) ile dört sınav işlevinin search_path ayarı boş değere sabitlendi. Tablo ve iç işlev başvuruları zaten şema adlarını içeriyordu. Gövdeler, sahipler ve izinler değişmedi. Sunucu rolünün EXECUTE yetkisi var, anon ve authenticated rollerinin yok. [Dört imza için doğrulama](tests/sql/staging-exam-search-path.sql) geçti.
- Testte set_updated_at zaten güvenli ayarlıydı. rls_auto_enable yoktu. 40 public tablosunda RLS açık, istemcilere gereksiz tablo yetkileri verilmemiş. Danışman 0 hata, 0 uyarı ve 16 bilgi bildirdi. Politikasız 16 tabloda doğrudan istemci okuma veya yazma izni yok. Genel politika eklenmedi.
- Önce ve sonra sayılar eşleşti. 11 öğrenci, 3 öğretmen, 47 ödev, 26 çalışma, 7 aktarım, 34 aktarım satırı, 20 sınav sonucu, 2 önizleme kullanımı ve 31 denetim kaydı. Yalıtılmış PostgreSQL provasında sentetik aktarım, eşleştirme, başlık güncelleme ve geçersiz aktör reddi geçti. Test projesinde örnek kayıt yazılmadı.
- Geri dönüş gerekirse yalnızca bu dört imzada SET search_path yerine RESET search_path kullan. Önceki ayar tanımsızdı. İzinleri koru ve danışmanı tekrar çalıştır. Bu adım dört uyarıyı geri getirir. Canlı için ayrı değerlendirme gerekir.

## 20 Aralık 2026 – Canlı · Uygulandı

| Alan | Kayıt |
| --- | --- |
| Sürüm | `8fc74e7` |
| Supabase geçişi | `20261220191505` · `lgs_school_portal_cutover_8fc74e7` |
| Kaynak | [Birleşik paket](database/release/PORTAL.md) ve [üretici](database/release/build.py) |
| Kapsam | Oturumlar, haftalık plan uyumluluğu, sınav eşleştirme, sayfa koruması, kademe alanları, erişim, YKS ve portal işlevleri |
| Kayıt koruması | 31 tablonun eski alanları işlem içinde karşılaştırıldı. Geçiş öncesi ve sonrası temel kayıt sayıları eşleşti. |
| Erişim | 39 genel şema tablosunda satır düzeyinde güvenlik açıktı. 43 portal işlevinde doğrudan anonim veya oturum açmış istemciye çalıştırma yetkisi bulunmadı. |
| Kabul | Üç panelin sunucu sorguları salt okunur doğrulamadan geçti. Gerçek hesaplarla tarayıcı kontrolü açık. |

İlk denemede Supabase, fonksiyon tanımındaki özel oturum ayarını reddetti. İşlem geri alındı ve eski şema doğrulandı. [Ödev yordamı](database/release/portal-runtime.sql) ayarları işlem içinde değiştirip önceki kapsamı geri yükleyecek şekilde düzenlendi. Sonraki geçiş başarıyla tamamlandı.

**Yedek durumu** · Bu yayına özel açık risk kabulüyle doğrulanmış yedek olmadan geçildi. Geçişte hedef ve kayıt sayıları ayrıca denetlendi. Standart paketteki geri yükleme denetimi korundu. Bu istisna gelecekteki bir yayın için onay sağlamaz.

## Gelecek değişiklikler

- [Eski LGS paketi](database/release/README.md) ve birleşik paket ilk geçiş içindir. Güncellenmiş veritabanına yeniden uygulama. Güncel şemaya göre yalnızca gereken farkı hazırla.
- [Staging değişiklikleri](database/staging-applied/) ve [geçmiş SQL dosyaları](docs/staging-migrations/) inceleme kaynağıdır. Hedef projenin gerçek geçiş geçmişini doğrula.
- Test ortamında izinleri, veri bütünlüğünü, hata halinde geri almayı ve gerektiğinde çakışma davranışını kontrol et. Canlıya geçmeden [yayın prosedürünü](DEPLOYMENT.md) izle.
- Yedek ve dosya depolamasının geri yüklenebilirliğini ayrı doğrula. SQL işlemi tamamlandıktan sonra uygulama sürümünü geri almak veritabanını eski durumuna döndürmez.

**001** yalnızca belge değişikliğidir. Herhangi bir veritabanı işlemi gerektirmez.

## 20 Aralık 2026 – 028 · Sınıfa konu ödevi · Test ortamında uygulandı

- [Sürümlü geçiş](supabase/migrations/20261220202057_teacher_class_topic_homework.sql) mevcut ödev seçenekleri ve kayıt yordamlarını genişletir. Önceki sınıf ödevlerini, öğrenci listesinin bugünkü durumundan bağımsız olarak sınıf ödevi geçmişinden okur. Geçiş veri satırı eklemez, güncellemez veya silmez.
- Test Supabase geçiş kaydı `20261220203035` · `teacher_class_topic_homework`. Ödev, ödev testi ve sınıf atama sayıları uygulama öncesi ve sonrasında eşleşti. Okuma ve kayıt yordamlarına erişim sunucu rolüyle sınırlandı.
- Test veritabanı okuma kontrolünde örnek bir kitabın altı konusu listelendi. Önceden verilen konu kapalıydı, diğer beş konunun yayımlanmış testleri döndü. Yeni ödev yazma, yeniden gönderim ve geçmiş konu engeli yalıtılmış provada sentetik kayıtlarla doğrulandı. [SQL kabul senaryosu](tests/sql/teacher-school-access/class-topic-homework.sql)
- Geri dönüşte önce önceki uygulama derlemesini geri al. Sonra `education_teacher_assignment_options` yordamını [önceki tanımına](docs/staging-migrations/advanced_school_homework.sql), `education_teacher_assignment_create` yordamını [önceki tanımına](docs/staging-migrations/teacher_portal_assignment_preview.sql) döndür. Yalnızca bu geçişte eklenen dört özel yardımcı yordamı kaldır. Mevcut ödev kayıtlarını koru.
