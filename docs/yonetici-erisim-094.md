# 094 · Yönetici erişimi ve güvenli parola teslim planı

24 Aralık 2026 · Staging bc81d8a · **Plan hazır. Gerçek hesap ve yayın kabulü açık.**

[079](eski-parola-079.md) eski ortak parolayı tüm rollerde girişte, mevcut parola olarak ve yeni parola seçiminde reddeder. Kişisel parolaları koru. Toplu sıfırlama, ortak parola istisnası ve otomatik hesap etkinleştirme yapma. Sayaç isim vermediğinden tüm etkilenenleri önceden belirlemek mümkün değil. Erişim kesintisini azaltmak için kullanıcı desteğini geçişten önce hazırla.

## 1. Yayın öncesinde

| Sorumlu | Yapılacak iş ve durma koşulu |
| --- | --- |
| Kurum sorumlusu | Yetkili yöneticiyi, ulaşılabilir destek saatini, önceden doğrulanmış özel başvuru kanalını ve erişim sağlanamazsa başvurulacak kurum yetkilisini belirler. Yedek görevli varsa mevcut yetkisi doğrulanır. Hesap paylaşılmaz ve kendiliğinden yeni yetki verilmez. |
| Yetkili yönetici | Ayrı hedef erişim onayından sonra mevcut oturumu kapatmadan özel bir pencerede kişisel parolasıyla yeni giriş yapar. Kimlik bilgilerini kendisi girer. Zorunlu değişiklik varsa tamamlar. Doğru kurumda ortaokul ve lise yönetimi ile öğrenci ve öğretmen hesap işlemlerine erişimini doğrular. Deneme amacıyla gerçek hesap sıfırlamaz. |
| Yayın sorumlusu | Aday sürümde [093](sql-gecis-plani-093.md) kapsamındaki 080 oturum yenilemesini, yetkili sıfırlama ve ilk giriş yolunu doğrular. Aday sürümün sayacı eski sürümde beklenmez. Yönetici erişimi, kurtarma yolu veya teslim kanalı yoksa yayını bekletir. Geçişten hemen sonra yeni oturumla erişimi tekrar kontrol eder. |

**Yönetici kilitlenmesi.** [Giriş kodu](../api/auth.ts) alternatif yönetici doğrulamasında da etkin kullanıcı, kurum ve kimlik kaydı arar. Parola değiştirme yalnız kayıtlı mevcut parolayı kabul eder. Alternatif doğrulama tek başına zorunlu değişikliği aşmaz. Öğrenci ve öğretmen işlemleri yönetici hesabını sıfırlamaz. İki kademeye erişebilen yönetici yoksa kurumun yetkili hesap kurtarma sürecine başvur. Ayrı onay almadan hesap, ortam ayarı veya veritabanı değiştirme.

**Önceden iletilebilecek duyuru taslağı** · Gönderilmedi.

> Yeni sürümde eski ortak şifreyle giriş kapanacak. Kendi şifrenizi kullanıyorsanız değiştirmeniz gerekmiyor. Hâlâ ortak şifreyi kullanıyorsanız geçişten önce hesabınıza özel bir şifre belirleyin. Bu işlemi yapamıyorsanız [destek saatinde] [kurumun özel destek kanalına] başvurun. Şifrenizi veya ekran görüntüsünü göndermeyin. Geçici şifre alırsanız ilk girişte kendinize özel bir şifre belirleyin.

Köşeli alanları kurum doldurur. Önceki sürümde parola değişikliği mümkün değilse destek randevusu planla. Yeni sürümde eski ortak parolayla kişinin kendi şifresini değiştirmesini bekleme.

## 2. Etkilenen hesapları izleme

Yeni sürümde iki kademeye yetkili yönetici **Öğrenciler** veya **Öğretmenler** bölümünde **Sayıyı göster** seçeneğini kullanır. [Sunucu](../api/_lib/adminSchoolPreview.ts) iki kademe yetkisini denetler. [Sayaç](../api/_lib/retiredPasswordCount.ts) kurum genelinde yalnız eski ortak parolayla eşleşen etkin öğrenci ve öğretmen hesaplarını sayar.

- İki ekrandaki toplam aynıdır. Toplama veya kimlik çıkarmaya çalışma. İsim listesi oluşturma. Yardım talep edenleri bireysel olarak doğrula.
- Yönetici, pasif hesap ve parola kaydı olmayan kullanıcı sayılmaz. Sıfır sonucu herkesin giriş yapabildiğini kanıtlamaz. Hata durumunda sayıyı bilinmiyor olarak kaydet.
- Giriş hatası tek başına eski parola kullanımını kanıtlamaz. Kurum, rol, kademe ve hesap durumunu kontrol et. Kişisel parolasıyla giriş yapabilen kullanıcıya işlem yapma.

## 3. Tek hesap için teslim

1. Başvuranın kimliğini kurumun mevcut kayıtları üzerinden yüz yüze veya önceden doğrulanmış özel kanalla teyit et. Öğrenci adına veli başvurursa kurum kayıtlarından yetkisini doğrula. Yalnızca ad veya başvuruda verilen yeni iletişim bilgisiyle işlem yapma. Kimlik ya da alıcı belirsizse dur.
2. Alıcı hazırken doğru kademede [hesap panelini](../src/components/admin/AdminLifecyclePanel.tsx) aç. Öğrenci için **Öğrenciler → Hesap, nakil ve kademe düzeltme**, öğretmen için **Öğretmenler → Hesap güvenliği ve yeniden etkinleştirme** yolunu izle. Öğretmen işlemleri iki kademe yetkisi gerektirir. Öğrencide etkin profil, doğru kademe ve erişim kaydı aranır.
3. Etkin hesabı seç. Benzer isimlerde öğrenci numarası ve sınıf veya öğretmenin kayıtlı e-postasıyla ayırt et. **Geçici şifre oluştur → İşlemi kontrol et** adımında hedefi tekrar doğrula. Sıfırlamanın önceki oturumları kapatacağını alıcıya bildir. **Onayla ve kaydet** seçeneğini kullan.
4. Sunucunun [ilk başarılı yanıtta gösterdiği](parola-teslimi-058.md) geçici şifreyi yalnız doğrulanmış alıcıya, tercihen yüz yüze teslim et. Otomatik SMS veya e-posta gitmez. Grup mesajı, ortak belge, ekran görüntüsü ve destek kaydı kullanma. **Şifreyi gizle ve kapat** ile pencereyi kapat.
5. Kullanıcı kendi cihazında geçici şifreyle giriş yapar ve zorunlu değişimi kendisi tamamlar. Yeni şifresini yöneticiye söylemez. Kişisel şifresiyle yeniden giriş yapıp doğru paneli gördüğünü teyit eder. Teslim edildi ve erişim doğrulandı durumlarını ayrı izle.

## 4. İstisnalar

| Durum | Eylem |
| --- | --- |
| Yanıt kayboldu | Aynı isteği tekrar dene. İşlem zaten tamamlandıysa şifre tekrar görünmez. Teslim edilmediyse listeyi yenile, hedefi doğrula ve yeni bir sıfırlama başlat. |
| Pencere kapandı veya teslimden kuşku var | Şifreyi geri okumaya çalışma. Güvenli teslim için yeniden doğrula ve gerekiyorsa yeni geçici şifre üret. Yanlış alıcıya gittiyse teslimi kes, kurumun olay sorumlusuna bildir ve açığa çıkan şifreyi gecikmeden geçersizleştir. |
| Kayıt görünmüyor ya da işlem yok | [Dizin](staging-migrations/admin_school_lifecycle.sql) ilk 1.000 kaydı gösterir. Kapsam, etkinlik, kademe ve liste sınırını incele. Yetkiyi genişletme, yeni hesap açma, nakil veya yeniden etkinleştirme yapma. Yetkili incelemeye aktar. |
| Kişisel şifreyle yeni giriş başarısız | Mükerrer sıfırlamayı durdur. İlgili rol, kademe ve hata türünü incele. Birden fazla kullanıcıda aynı sorun varsa teslimleri durdur ve yayın sorumlusuna aktar. Ortak parolayı geri açma. |

## 5. Kabul ve kayıt

Destek dönemi başında ve sonunda **Sayıyı yenile** ile toplamı kontrol et. Kurum içinde yalnız gerekli toplamları izle. Başvuru, teslim, başarılı yeniden giriş ve bekleyen sorun sayılarını ayır. Sayaç sıfırlama anında düşebilir. Kullanıcının erişim teyidi ayrıca gerekir. Bekleyen vakaları sorumluya devret. Parola, özet, oturum bilgisi ve kişisel verileri proje raporuna ekleme.

[058](parola-teslimi-058.md), [079](eski-parola-079.md), [080](oturum-yenileme-080.md) ve [087](parola-testleri-087.md) kanıtları kullanıldı. 087 sonrası api, src ve e2e dosyalarında fark yok. [Kimlik doğrulama ve destek ilkeleri](https://cheatsheetseries.owasp.org/cheatsheets/Forgot_Password_Cheat_Sheet.html) gözden geçirildi. 094 kapsamında gerçek yönetici girişi, kurum sayımı, sıfırlama, duyuru gönderimi, uzak SQL ve yayın yapılmadı. [090 yayın koşulları](yayin-kabul-090.md) ve ertelenen [092](cevrimdisi-kontrol-092.md) geçerli.
