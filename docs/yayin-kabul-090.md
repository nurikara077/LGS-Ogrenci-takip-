# 090 · Yayın öncesi durum değerlendirmesi

24 Aralık 2026 · **086’daki üç bulgu staging kapsamında kapandı. 058 yayın kabulü açık.**

GitHub [staging c648385](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/c648385e92da1b906a1eba6b478fae0961b86511) ile sabit test adresindeki READY dağıtımı dpl_A5M2Uaa6kH7K9FfF7jqSLEjA9vA8 aynı sürümdü. [086](son-kabul-086.md) tabanı 50851ab ile bu sürüm arasında yalnızca belgeler, iki tarayıcı test dosyası, veritabanı araçları ve 089 SQL’i değişti. Uygulama ve paketler 085 sonrası aynı kaldı. Bu incelemede test paketi, sağlık istekleri ve SQL tekrarlanmadı. Canlı ortam ve main sorgulanmadı.

## Kabul kanıtları

| Bulgu | Sonuç ve sınır |
| --- | --- |
| [087 · Parola](parola-testleri-087.md) | 086’da geçen 19 senaryoya düzeltilen üç test eklendi. 22 farklı senaryonun tamamı için başarılı sonuç var. İki ayrı koşu. 086’daki 1.897 Vitest ve 12 panel kontrolü korundu. |
| [088 · Öğretmen onayı](gecis-uyumu-088.md) | 074 ileri ve geri dönüşü iki şemada geçti. Gerçek hedefin güncel kopyasıyla prova bekliyor. |
| [089 · Özel tablolar](rls-089.md) | Staging’de taranan 50 tabloda RLS etkin. 43 yanıt eşleşti. Üç tablo boştu. Dolu tablo ve erişim reddi yalıtılmış ortamda sınandı. |

## Yayına geçmeden önce

1. **Kurtarma kanıtı eksik.** [065](kurtarma-065.md) ve [066–067](yayin-066-067.md) önceki kurtarma provalarıdır. Sonuncusu 51 tablo, 5.650 satır ve bir PDF doğruladı. O kopya 066–067 öncesine ait. Güncel veritabanı ve Storage dosyaları, bağımsız şifreli kopya ve ayrı anahtarın erişilebilirliği bu sürüm için doğrulanmadı. Önceki istisna geçerli sayılmaz. Yalıtılmış geri yüklemede güncel tablo özetleri, işlevler, izinler ve dosya bağlantıları eşleşmeli. Eski sayıları hedef değer olarak kullanma.
2. **Hedef farkı ve geri dönüş provası açık.** Ayrı erişim izni sonrasında hedefi, sürümü, geçiş geçmişini ve işlev tanımlarını karşılaştır. Yalnızca eksik değişiklikleri geri yüklenen kopyada sırayla dene. Yazma trafiğini, önceki dağıtımı ve geri dönüşü planla. Kayıt özetleri, yetkiler veya geri dönüş uyuşmazsa dur.
3. **Yayın onayı yok.** [Yayın prosedürü](../DEPLOYMENT.md) uyarınca kesin sürüm ve kapsam için açık onay bekle. main otomatik dağıtım başlatabilir. Gerekli SQL ve hizmet yetkileri doğrulanmadan yeni uygulamayı devreye alma. Yayın sonrası sürüm, sağlık, üç rol, iki kademe, oturum ve kayıt karşılaştırmasını ayrıca raporla.

## SQL kapsamı

[Son yayın kaydındaki](yayin-066-067.md) b2dd083 ile c648385 arasındaki yerel Git farkında beş yeni geçiş var. Bu liste hedefte eksik SQL listesi değildir. [057](yayin-057.md) ve 066–067 birleşik sürümlerle kaydedildi. Eski geçişleri yeniden çalıştırma.

| Aday | Hedefte aranacak koşul |
| --- | --- |
| 074 | Mevcut onay işlevlerini incele. Gerekiyorsa 088 üreticisiyle tek geçerli şemayı seç. İmza belirsizse dur. Geri dönüşte yeni doğrudan onayları koru. |
| [080](oturum-yenileme-080.md) | [Oturum yenileme çağrısı](../api/_lib/portalSession.ts) için işlev imzası ve hizmet izni. Parola değişiminden sonra eski oturum reddedilmeli. |
| [081](ogrenci-kaynak-arama-081.md) ve [082](ogrenci-ilerleme-082.md) | [Öğrenci API’si](../api/_lib/studentSchoolPreview.ts) kitap araması ve ilerleme özeti işlevlerini çağırıyor. İkisi de uygulamadan önce hazır olmalı. Mevcut işlevleri tekrar oluşturma. |
| 089 | 057 raporu [064](izin-provasi-064.md) ayarlarının uygulandığını bildiriyor. Üç tabloda RLS, sahiplik, politikalar ve izinler zaten uygunsa 089’u atla. Mevcut korumayı geri dönüşte kapatma. |

Geri dönüşte [veritabanı kaydındaki](../DATABASE_CHANGES.md) bağımlılık sırasını izle. Yeni kullanıcı verilerini silme. Eski uygulamanın parola ve oturum davranışını ayrıca değerlendir.

## Kullanıcı etkisi ve takip

[079](eski-parola-079.md) sonrasında eski ortak parola ile giriş reddedilecek. Gerçek hesap sayısı bilinmiyor. Yayın öncesinde yetkili yönetici erişimini ve [tek gösterimli parola teslimini](parola-teslimi-058.md) planla. Gerçek hesaplarla uçtan uca giriş bu incelemede yapılmadı. [085](temizlik-085.md) ek TypeScript taramasındaki 94 tanı ve paket boyutu uyarısı sürüyor. Standart kontrol ve derleme geçmişti. Bunlar ayrı bakım konuları.

**091 önerisi** · Canlıya bağlanmadan mevcut yedek ve ayrı anahtarın saklama durumunu eldeki kanıtlarla incele, eksik kurtarma adımlarını belirle. Yeni canlı yedek, hedef sorgusu veya yayın için bu rapor yetki vermez.
