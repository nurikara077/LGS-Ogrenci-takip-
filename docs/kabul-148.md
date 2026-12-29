# 148 · Yayın sonrası kabul

**29 Aralık 2026 · Tamamlandı.** Önceki açık durumlar tarihseldir. Sonuç belgenin sonundadır.

28 Aralık 2026 · [Yayın raporu](yayin-147.md) · [Yedek kapsamı](son-yedek-146.md)

## Dağıtım ve erişim

Başlangıçta GitHub main ve staging ile iki Vercel adresi f9f22da sürümünde. Canlı trafik açık, ana sayfa HTTP 200. Test adresi oturumsuz istemciyi Vercel girişine yönlendiriyor. Ayarlar değiştirilmedi. Üç rolün korumalı okuma uçları oturumsuz isteğe 401 döndürdü. 68ee0c2–f9f22da farkı yalnız belge. Aynı uygulamanın 147 oturum kanıtları kullanıldı. Bu turda yönetici ve öğretmen hesaplarına yeniden girilmedi.

## Kayıt ve dosya denetimi

- Canlıda salt okunur karşılaştırmada 51 tablonun 49'u yedekle satır sayısı ve içerik özeti bakımından aynı. İlk ölçümde oturumlar 31→34 ve geçiş geçmişi 19→25. Altı geçiş mevcut. 217 işlev, 48 uygulama politikası, önceki 2.780 etkin ve 11 sütun izninde sıfır fark.
- 110 uygulama yabancı anahtarı ve yedek kapsamındaki Storage nesne–depo ilişkisinde eksik bağlantı yok. study_records üzerindeki test_homework_study_subject_fk yedekte de NOT VALID. Mevcut satırlarda ihlal bulunmadı. Kısıt değiştirilmedi. Sınav sonuçlarında aynı kurum ve kademede eksik öğrenci veya aktarım bağlantısı yok.
- Paket anahtarla doğrulandı. Storage'da tek nesne ve birebir PDF bağlantısı var. Yeniden indirilen 91.316 baytlık dosyanın SHA-256 özeti şifreli envanterle eşleşti. Geçici yerel kontrol kopyası kaldırıldı. 115 kapsamındaki belirsiz aktarımlara tür atanmadı.

## Panel değerlendirmesi

- Yönetici · 147 oturumunda iki kademe açıldı. 418 ödevin öğrenci ve kullanıcı ilişkileri sağlam. Silinmemiş 375 ödevin 20'si pasif öğrenci ve hesapla ilişkili. [Dizin](../api/_lib/supabaseDirectoryRepository.ts) yalnız etkin profilleri döndürüyor. [Ödev ekranı](../src/components/admin/AdminTasksView.tsx) silinmemiş ödevi tutuyor ve profili bulamayınca eksik kayıt mesajı gösteriyor. Görünür satırlar filtreye bağlı. Öneri, testte erişim kapsamını genişletmeden pasif öğrenci ile eksik kaydı ayırmak. Hesapları etkinleştirme.
- Öğretmen · 147 oturumunda 18 sınıf ve 2 bireysel öğrenci, 35 test ve 233 soru, haftalık plan, LGS, kaynaklar ve raporlar doğrulandı. Canlı yazma denenmedi.
- Öğrenci · 147 oturumunda 9 bekleyen ve 8 tamamlanan ödev, %47 ilerleme, boş ve dolu hafta, kaynak araması ve sonuçsuz sınav ekranı doğrulandı.

## Sonuç bulunan öğrenci oturumu · 28 Aralık 2026

Kullanıcının açtığı canlı öğrenci oturumunda 12 LGS sonucu incelendi. Doğru eksi yanlışın üçte biri hesabıyla 72/72 ders, 24/24 oturum ve 12/12 toplam net gösterim hassasiyetinde eşleşti. Doğru, yanlış ve boş toplamları 12/12 geçti. Yenileme sonrasında tablolar aynı kaldı. Öğrenci ana sayfasına dönüldü.

Grafikte 90 soruluk 11 sınavın netleri tarih sırasıyla 11/11 eşleşti. 45 soruluk sınav ayrıntılarda mevcut. Aynı soru sayısı kuralı nedeniyle bu grafikte yer almıyor. 12 belge puanı alanı boş. Salt okunur toplu sorguda ortaokul sonuçlarının güncel sürümüne bağlı LGS belge puanı yok. Dolu puan gösterimi bu veriyle sınanamadı.

**148 açık.** Öğrenci sınav kontrolü geçti. Yönetici ödevlerinde pasif hesap gösterimi tam kabulü bekletiyor. Öneri, yalnız testte uygun etiketi ve aktif öğrenci davranışını doğrulamak. 149 başlatılmadı. Bu adımda yalnız staging belgeleri güncellendi.

## Pasif öğrenciler · 28 Aralık 2026 · Yalnız test

[Sunucu](../api/_lib/adminSchoolPreview.ts) yönetici ve kademe denetiminden sonra yalnız o kurum ve kademenin silinmemiş ödevlerindeki öğrenci kimliklerini kullanır. Profil veya öğrenci hesabı pasifse ilgili ad ve öğrenci kimliği yöneticiye döner. Genel dizin, izinler ve hesap durumları değişmez. [Ödev satırı ve filtre](../src/components/admin/AdminTasksView.tsx) adı ve “Pasif öğrenci” etiketini gösterir. Eksik bağlantıya pasif etiketi verilmez. Sınıfı bilinmeyen pasif öğrenciye bireysel ders ibaresi eklenmez.

- Test Supabase üzerinde yalnız okuma yapıldı. Ortaokulda silinmemiş 42 ödevin 40'ı aktif, ikisinde profil etkin ve hesap pasif. Lisede bir aktif ödev var. SQL geçişi ve kayıt değişikliği yok.
- [Sunucu testi](../src/components/admin/adminSchoolRequests.test.ts) yetki, kapsam, profil ve hesap durumlarını sınadı. [Sentetik Chrome testi](../src/components/admin/AdminPassiveTasks.browser.test.ts) iki kademede satır, filtre, arama, eksik kayıt, silinmiş ödev ve kurum ayrımını doğruladı. Yedi dosyada 47 test ve TypeScript denetimi geçti. Uzak yönetici hesabıyla tarayıcı kontrolü yapılmadı.
- Bu adımda canlıya erişilmedi. Düzeltme yalnız staging için hazırlandı. Canlı yayın sonrası kabul görevi 148 açık. 149 başlamadı.

## 29 Aralık 2026 · Canlı kabul ve kapanış

Kullanıcı onayıyla test edilen 2b9d850 sürümü main dalına gönderildi. İki GitHub dalı ve iki Vercel adresi aynı sürümde doğrulandı. Canlı dağıtım dpl_275EqduUUhSZDYNMUinNyS3MKqKb READY ve HTTP 200. SQL geçişi, hesap etkinleştirme veya yetki değişikliği yapılmadı.

- Canlı yönetici oturumunda ortaokulda 393 görünür ödevin 20 satırında ad ve “Pasif öğrenci” etiketi birlikte göründü. Eksik ad mesajı sıfır. Tek pasif filtre seçeneği yalnız 20 satır getirdi. Filtre temizlenince 393 satır geri geldi. Lise boştu, önceki ad ve etiket kalmadı. Ortaokula dönüldüğünde sonuç tekrarlandı.
- 146 yedeği anahtarla doğrulandı. Sonrasında yeni kayıtlar oluştuğu için uygulama yayınının hemen öncesinde 51 tablonun ayrı içerik özetleri alındı. Yeni yedek oluşturulmadı. Gece yayın kontrolünde 436 ödev dahil 49 tablonun özeti değişmedi. Eksik öğrenci veya kullanıcı bağlantısı yok.
- 840 eski bildirim birebir korundu, 18 TASK_OVERDUE bildirimi eklendi. Oturum sayısı 40'tan 41'e çıktı. Yalnız okuma sorgusunda son açılan oturum hariç tutulup son iptal zamanı önceki boş değeriyle karşılaştırıldığında 40 eski satırın özeti eşleşti.
- Önceki üç panel, ilişki, PDF ve öğrenci sınav kanıtları ile bu yönetici kontrolü birlikte değerlendirildi. 148 tamamlandı. 092 ertelenmiş durumda. 149 başlatılmadı.
