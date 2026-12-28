# 148 · Yayın sonrası kabul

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
