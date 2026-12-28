# 147 · Yayın denetimi

28 Aralık 2026 · Koşullu yayın ve kısa kesinti onaylandı. Kullanıcı yayın, yedek ve özel destek sorumluluğunu ve yönetici erişimini teyit etti. Teknik geçiş ve geri dönüş Codex tarafından yürütülüyor.

## İlk karşılaştırma

GitHub main ve Vercel canlı e2d01d1, staging ve test adresi fc02668 READY. Dal geçmişi 4 ve 105 ayrı commit içeriyordu. Yerel birleşim 6d3c481 ile test edilen dosya ağacı aynı. Zorlamasız çift dal gönderim provası geçti.

[Son yedek](son-yedek-146.md) için 4/4 özet ve anahtarla bütünlük doğrulandı. 51 tablonun 5.678 satırı ve 91.316 baytlık tek PDF eşleşti. 202 işlevin tanımı ve sahibi, 526 sütunun tipi ve zorunluluğu, 2.780 etkin ve 11 sütun izni eşleşti. postgres yürütücüsü süper kullanıcı değil. İki şemada oluşturma yetkisi var. Rol devri gerekmiyor. 074 işareti yok, iki koruma mevcut. 115 kabulü aynı on geçmiş aktarımla sınırlı.

[Beşinci düzeltmeyi koruyan geri dönüş](geri-donus-paketi-146.md) kullanılmalı. Tam dönüşte 42501 riski sürüyor. Yeni karar işareti veya izin sapmasında geri dönüş durmalı. Eski yedekle yeni kayıtları ezme.

## Bakım

Vercel bağlantısı projeyi bulamadı. Doğrulanan tarhan2 hesabında CLI etkileşimli proje adı istiyor. Duraklatma doğrulanmadan canlı SQL veya dal gönderimi yapılmadı.

## Canlıya geçiş · 28 Aralık 2026

Kullanıcı kesintiyi başlattı. Vercel paused ve API 503 doğrulandı. Şema, işlev ve izin karşılaştırması tekrar geçti. Tek işlemde yürütücü, kilit, diğer etkin istemci işlemleri, 074 ve 51 tablonun içerik özetleri kontrol edildi. Sırasıyla 20261226193000, 20261227094000, 20261227100500, 20261227103317, 20261228223000 ve 20261228163900 uygulandı. İşlev sayısı 202→217. İşlem içi geri dönüş provası beşinci düzeltmeyi koruyarak 213 işlevi doğruladı. Alt işlem geri alındı ve 217 işlev korundu. Geçiş günlüğü eklenmeden önce 51/51 özet eşleşti.

İşlem sonrasında 50 veri ve Storage tablosu aynı. Geçiş geçmişi 19→25. Önceki 2.780 etkin izin ve 11 sütun izni eşleşti. Bakım kaldırıldı. Main ve staging 68ee0c2, iki sabit adres de aynı sürümde READY. Canlı dağıtım dpl_3YbkSvCT27Rg2ckjeApGDLSew5A6. Yönetici, öğretmen ve öğrenci okuma istekleri oturumsuz 401 döndürdü. Kimlik doğrulanmış üç panel kabulü bekleniyor. SQL geçişlerini tekrarlama.

## Yönetici oturumu · 28 Aralık 2026

Canlı ve test adresleri 2cdfc37 READY. Canlıda kurum yöneticisinin dokuz menüsü göründü. Ortaokulda 4 sınıf ve 20 öğrenci, lisede 2 sınıf ve 0 öğrenci listelendi. Ödev Takibi lisede boş, ortaokulda dolu. İlk kademe geri seçildi. Düzenleme yapılmadı.

Bazı ödevlerde “Öğrenci kaydı bulunamadı” görüldü. Salt okunur incelemede 418 ödevin tamamının aynı kurum ve kademede öğrenci ve kullanıcı bağlantısı var. Boş ad yok. 22 ödev tek bir pasif öğrenci veya hesapla ilişkili. Pasif profilin ekrandaki listede yer almaması olası, satır bazında nedeni kesinleştirilmedi. AdminTasksView önceki canlı sürümle aynı. Bu bulguyu ayrıca incele. Öğretmen ve öğrenci oturumları bekleniyor.

## Öğretmen oturumu · 28 Aralık 2026

Canlı ortaokul panelinde 8-A sınıfından 18 ve bireysel atanmış 2 sınıfsız öğrenci göründü. Salt okunur etkin atama sorgusunda 20 öğrenciye erişen tek öğretmen için dağılım aynı. Kişi bazında kimlik karşılaştırılmadı.

8-A Fen Bilimleri önizlemesinde aynı adlı kitaplar yayınevi ile ayrıldı. Önceki ödev işareti ve verilmiş üç konunun kilidi görüldü. Madde ve Endüstri için seçili 35 testin bağımsız toplamı gösterilen 233 soruyla eşleşti. Gönderim yapılmadı.

7–13 Aralık haftasında günlük görevler, 14 Aralık kontrol günü, 21–27 Aralık ve 28 Aralık–3 Ocak boş planları görüldü. Kaynak listesi, LGS net ve puan alanları ile rapor ekranı açıldı. Ana menüye dönüldü. Canlı veri düzenlenmedi. Öğrenci kabulü ve son dal eşitlemesi bekliyor.

## Öğrenci oturumu ve yayın kapanışı · 28 Aralık 2026

**147 tamamlandı.** Canlıda öğrenci ana sayfasında rol ve sınıf göründü. Ödevler filtresinde 9 bekleyen ve 8 tamamlanan kart toplam 17 kartla eşleşti. Genel ilerleme 8/17, yuvarlanmış %47. Çalışmalarım ekranında 8 kart açıldı.

7–13 Aralık planında 101–131 aralığındaki 31 sayfa yedi güne boşluk veya tekrar olmadan dağıtılmıştı. 14 Aralık kontrol günü ve 28 Aralık–3 Ocak boş haftası görüldü. Kaynaklarda 25 kitap, Limit aramasında 3 sonuç görüldü. Filtre temizlendi ve güncel haftaya dönüldü.

Sınavlar ekranında yenilemeden sonra da sonuç yoktu. Salt okunur toplu sorguda bu sınıftaki ödev ve onay sayılarına uyan tek etkin profilde sonuç sayısı sıfırdı. Dolu sınav ayrıntısı bu oturumda doğrulanamadı. Başka bir hesaba erişim denenmedi.

Üç oturumdan sonra 51 tablonun 49'u yedekle birebir eşleşti. Yalnız oturumlar 31→34 ve geçiş geçmişi 19→25 değişti. 2cdfc37 sonrası kabul notları yalnız belgeleri güncelledi. SQL tekrar çalıştırılmamalı. 148 için yönetici ödevlerindeki ad gösterimini ve sonuç bulunan yetkili öğrenci oturumunda sınav ayrıntısını incele. 148 başlatılmadı.
