# Tarhan360 genel incelemesi · 1 Ocak 2027

[212–235 görev listesi](../TASKS.md#plan-212) · İncelenen staging sürümü [2016efc](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/2016efc).

## Öncelik kararı

Önce oturum, panel açılışı ve kayıt güvenilirliği ele alınmalı. Bağlantı sorununda bir öğrencinin çalışmasını tekrar girmesi veya bir sınıfa iki kez ödev verilmesi, görünüm iyileştirmelerinden daha yüksek etkiye sahip. Bu iki sonuç henüz sahada doğrulanmış hata değil. 214–215 önce mevcut korumaları sınayacak.

| Sıra | Kapsam | Gerekçe |
| --- | --- | --- |
| 212–217 | İlk öncelik | Erişim, kayıt bütünlüğü, yetki değişimi ve staging denetimi |
| 218–222 | Öğrenci | Taslak kaybı, takvim tutarlılığı, sonuç takibi ve bildirimler |
| 223–226 | Öğretmen | Doğru hedefe atama, inceleme süresi ve sayım doğruluğu |
| 227–231 | Yönetici | Adaşlar, büyük dosyalar, aktarım ve rapor doğruluğu |
| 232–235 | Ortak kalite | Klavye, ölçümler, otomatik testler ve sürüm kararı |

## Kodda görülenler

- [Oturum](../src/utils/startupSession.ts) isteğinde iptal mekanizması var. İlk yanıtı bekleyen [uygulama bağlamında](../src/context/AppContext.tsx) bu çağrı için açık süre sınırı görülmedi. 212 için testi askıda bırakılan yanıtla başlat.
- [İlk yükleme](../src/main.tsx) hata mesajı ve yeniden deneme sunuyor. [App](../src/App.tsx) altında React.lazy ile açılan paneller için eşdeğer hata sınırı bulunamadı. 213 ilk açılıştan sonra dosya yüklemesini sınamalı.
- [Öğrenci portalı](../src/components/student/StudentSchoolPortal.tsx) gönderim sırasında ikinci isteği engelliyor. Geçmiş ve menü geçişleri form seçimini temizliyor. 214 kayıp yanıtı, 218 kaydedilmemiş girdiyi ele alıyor.
- [Öğretmen formu](../src/components/teacher/TeacherSchoolAssignmentForm.tsx) hedef doğrulaması ve meşgul durumunu kullanıyor. 215 ve 223 bu korumaların üstüne toplu işlemin sonucunu ve alıcı kapsamını doğrulamalı.
- [Sınav incelemesinde](../src/components/admin/AdminExamResultsView.tsx) PDF satırındaki öğrenci seçenekleri yalnız adı gösteriyor ve tüm adaylar döngüyle ekleniyor. 227 kimlik ayrımına, 228 ölçülebilir yük maliyetine odaklanıyor. Henüz büyük veriyle yavaşlama ölçülmedi.
- [CI](../.github/workflows/ci.yml) yalnız pull_request olayında kurulum, Vitest, tip kontrolü ve derleme çalıştırıyor. Ayrı [uçtan uca komut](../scripts/run-e2e.mjs) bu akışta çağrılmıyor. Bazı tarayıcı testleri Vitest içinde zaten var. 217 tetikleyiciyi, 234 ek kapsamı ele alıyor.

## Kanıt sınırları ve bağımlılıklar

Bu inceleme seçili kaynak dosyaları, test düzeni ve proje kayıtlarına dayanıyor. Yeni kullanıcı oturumu, performans ölçümü veya tam test turu yapılmadı. 221, 222, 223 ve 226 kullanım önerileridir. Diğer doğrulama maddelerinde geçerli davranış varsa yeni kod yerine test kanıtı yeterlidir.

- [200](sinav-aktarimi-200.md) LGS sunucu kaydını taklit etti. [204](yonetici-raporlari-204.md) açık ekranda yetki değişimini kapsamıyor. 216 ve 229 bu sınırları hedefliyor.
- 219 tamamlandıktan sonra 220, 227 sonrasında 228, 217 ve 229 sonrasında 234 çalışılmalı. 235 tüm maddelerin durumunu ve kanıt bağlantılarını içermeli.
- [151](harici-151.md) bağımsız harici kopya bekliyor. [210 fiziksel cihaz kontrolü](dosya-yukleme-210.md) ertelendi. [K1–K6](k3-staging-210.md) teknik geçişleri kullanıcı kabulü sayılmaz. 211 ayrı açık yayın onayı gerektiriyor. Bu işler yeni numara almadı.
- Her görev için ilgili test, sonuç ve kalan risk CHANGELOG.md dosyasına işlenir. Test verileri sentetik olmalı. Ekran görüntüsü ve günlüklerde gerçek öğrenci bilgisi tutulmamalı.
