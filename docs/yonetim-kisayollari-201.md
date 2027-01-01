# 201 · Yönetim kısayolları ve geri dönüş

> [210 · Yönetici kademe geçişi](yonetici-kademe-210.md) · 3b336ea · Eski kademe istekleri giderildi. Staging kontrolü ve iki işçili tam test turu 2064/2064 geçti.

30 Kasım LGS sürümü d69f0cf ile yerel Tarhan360 çalışma ağacı karşılaştırıldı. Eski dokuz kısayol korunuyor. Kademe Yetkileri yeni yönetim yoludur.

| Kısayol | Tarhan360 hedefi | Denetlenen yol |
|---|---|---|
| Sınıflar | AdminSchoolWorkspace / CLASSES | Ortaokul → Lise → Geri |
| Öğrenciler | AdminSchoolWorkspace / STUDENTS | Lise tercihi, yetki daralınca yalnızca ortaokul |
| Öğretmenler | AdminSchoolWorkspace / TEACHERS | Yetkili lise dizini → Geri |
| Kaynaklar | AdminSchoolWorkspace / RESOURCES | Ana menü veya Veri Yönetimi → Kaynaklar → geldiği ekran |
| Ödev Takibi | AdminTasksView / SchoolTasks | Ana menü veya Veri Yönetimi → yetkili ödev listesi → geldiği ekran |
| Deneme Sonuçları | AdminSchoolExamWorkspace | Yetkili lise analizi → Geri. Özellik kapalıysa kısayol gizli |
| Katılım Tarihleri | AdminStudentMembershipsView | Katılım listesi → Geri |
| Raporlar | TeacherReports | Yönetici Raporları → Geri |
| Veri Yönetimi | DataManagementView | Kaynaklar ve Ödevler gidiş dönüşü → Geri |
| Kademe Yetkileri | AdminEducationAccessView | Hesap listesi → Panele dön |

## Korumalar

- Okul yönetimi açıkken altı kademe ekranı erişim listesini tekrar alır. İki kademeden yalnızca ortaokula geçildiğinde eski lise tercihi veri isteğine dönüşmedi. Yetkisiz hesapta sınıf dizini çağrılmadı.
- Kayıtlı yönetici sekmeleri ve geçmiş girişleri öğretmen veya öğrenci rolünde varsayılan ekrana döner. Yönetici görünümü ayrıca rol kontrolüyle sınırlandırıldı. Öğrenci detayından kullanılan ortak kaynak ekranı korundu.
- Geri dönüşte ana menüde başlangıç düğmesi odaklanır. Veri Yönetimi alt bağlantıları önce Veri Yönetimi ekranına döner. Yönetici öğrenci detayında geçmiş yoksa dönüş hedefi Yönetici Raporlarıdır.

## Yerel doğrulama

- src/tests/admin-shortcuts-201.browser.test.ts gerçek uygulama kabuğu, ana menü ve hedef bileşenleri Chromium ile çalıştırır. Oturum, kademe listesi ve ağ yanıtları sentetiktir. Duyuru, bildirim ve pilot katalog bileşenleri testte devre dışıdır.
- 390 ve 1440 pikselde ana menü sayfa genişliğini aşmadı. Kısayollar ve odak dönüşü 390 pikselde denendi. Tarayıcı geri düğmesi ayrıca Öğrenciler ekranında sınandı.
- 14 dosyada 57 test, Vite üretim derlemesi ve TypeScript kontrolü geçti. Canlı sistem veya gerçek kullanıcı verisi kullanılmadı.
- Sunucu yetkilendirmesi, rapor içerikleri ve veri değiştiren işlemler bu gezinme testinin kapsamı dışındadır. Şube detayları 202, hesap yönetimi 203 ve rapor kapsamı 204. görevde ele alınacak.
