# 086 · Yayın öncesi kabul

24 Aralık 2026 · **İnceleme tamamlandı. Yayın kabulü açık.** [Staging 50851ab](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/50851ab68f3e61951727b475d1e1e61bdb991fd2) ile [085](temizlik-085.md) uygulama sürümü adf25d0 arasında yalnızca altı belge değişti. Sabit test adresindeki dağıtım dpl_5svd8nKpB8LTiR76DKGabLY6Xvv2, staging dalında 50851ab için READY. Ana sayfa, /api/health ve /api/db-health HTTP 200 döndü.

## Sonuçlar

| Kontrol | Kanıt |
| --- | --- |
| Vitest | 193 dosyada 1.897 geçti. Hata ve atlama yok. |
| Playwright | 22 farklı senaryodan 19 geçti. Yerel depolama 17/19, yalnızca Supabase sağlayıcısına özel sentetik senaryolar 2/3. |
| Panel kontrolü | 3 rol × 2 kademe × 2 genişlik, 12/12 geçti. |
| Kurulum ve derleme | 085 temiz kurulum, standart TypeScript, varsayılan Supabase istemci ve sunucu derlemesi aynı koddan kullanıldı. Ayrıca LOCAL_STORAGE ile istemci ve sunucu derlendi. Paket boyutu uyarısı sürüyor. |
| Veritabanı | Staging üzerinde yalnızca salt okunur katalog ve toplu tutarlılık sorguları. Yerel SQL denemelerinde bellek içi PGlite kullanıldı. |

Git arşivinin geçici kopyasında sistem Chrome yolu yerine Chromium çalıştırılabilir dosyası seçildi. Vitest için 20, Playwright için 45 saniye sınırı tanındı. Depodaki beklentiler değiştirilmedi. [Panel testinden](../src/tests/panel-feedback.browser.test.ts) türetilen geçici bileşen kontrolünde 390 × 844 ve 768 × 1024 boyutlarında yönetici sınıftan öğrenci seçip bilgilerini açtı, öğretmen öğrenci aradı, öğrenci çalışmaları açtı. Sayfa genişliği taşmadı. Sentetik kullanıcı ve yanıtlar kullanıldı. Fiziksel cihaz ve gerçek hesapla giriş kapsam dışındaydı.

## Kabulü açık tutan bulgular

1. [Yönetici parola isteği](../e2e/admin-account-reset-request.pw.ts) ve [hesap ekranının](../e2e/admin-student-account-management.pw.ts) 1440 ve 390 px senaryoları kaldırılan sabit parola düğmesini bekliyor. [Veri Yönetimi](../src/components/admin/DataManagementView.tsx) kullanıcıyı kademe yönetimine yönlendiriyor. [Güncel akış](parola-teslimi-058.md) sunucuda geçici parola üretir. Eski düğmeyi geri getirmeyin. İki test dosyasında eski yolun kapalı olduğunu, doğru hedefi, ilk yanıtta tek gösterimi ve tekrarda gizlemeyi doğrulayın. Önce yalnızca etkilenen senaryoları çalıştırın.
2. [074 geçişi](../supabase/migrations/20261223081055_teacher_direct_prior_work.sql) public.test_homework_teacher_scope bekliyor. Bu işlev staging’de mevcut. [Kurulum üreticisi](../database/release/portal.py) aynı kapsam işlevini education_private altında oluşturuyor. Yerel kurulumda özgün geçiş bu yüzden durdu. Yalnızca bellek içi provada iki çağrı özel şemaya yönlendirilince dört geçiş kuruldu. Bu, hedefte değiştirilmemiş geçişin geçeceğini kanıtlamaz. Yayından önce hedefle eşdeğer yalıtılmış kopyada şema uyumunu ve geri dönüşü doğrulayın.
3. Staging’de education_private altında catalogue_attempts, reported_exam_points ve resource_editions tablolarında RLS kapalı. anon ve authenticated için özel şema kullanımı ve taranan doğrudan tablo izinleri yok. Açık istemci erişimi saptanmadı. [064 provası](izin-provasi-064.md) ile farkı değerlendirin. rls_auto_enable ve etkin ensure_rls bulunmadı. Uzak izin veya politika değiştirilmedi.

## Kayıt ve izin denetimi

- 11 öğrenci, 3 öğretmen, 47 ödev ve 26 çalışma bulundu. Öğrenci ve öğretmen kullanıcıları, sınıf bağlantıları, ödevlerin öğrenci ve öğretmen bağlantıları, çalışmaların öğrenci ve varsa ödev bağlantıları incelendi. Kontrol edilen ilişkilerde eksik kayıt, kurum veya kademe uyuşmazlığı bulunmadı.
- [050 katalog sorgusu](../database/reconcile/permissions-050.sql) 50 tablo, 164 portal işlevi ve 53 genel portal API işlevi kapsadı. Ödevler için altı hizmet imzası geçti. Eksik hizmet API izni, istemci çalıştırma izni veya MAINTAIN yetkisi görülmedi. RLS açık 16 tabloda politika bulunmadı. 074, 080, 081 ve 082 geçişleri staging geçmişinde var.
- Altı bağımsız yerel denetim başarı çıktısı verdi. Bunlar reconcile/check, check-048, check-049 --verify-051, check-050, release/check ve portal-check betikleridir. 051 kontrolü 50 tabloyu doğruladı. 063 ve 064 dışarıdan geri yüklenmiş kopya gerektiren modüllerdir. Modül yüklenmesi test başarısı olarak sayılmadı.
- 080 parola ve oturum yenilemesi ile 082 ilerleme kontrolü geçti. Staging etkinlik ve silme varsayılanları örnek şemaya eklenince 081 kaynak arama ve sayfalama geçti. [070](parola-oturum-070.md) aktarım hatası genel örnekte yeniden görüldü. Staging’de etkin olan students_track_class_membership tetikleyicisi, işlevi ve öğretmen kaynak atamasının etkinlik varsayılanı yerel örneğe eklenince [yaşam döngüsü](../tests/sql/teacher-school-access/admin-lifecycle.sql) sınıf aktarımı ve öğretmen etkinleştirme dahil geçti. Uzak tablolara yazılmadı. Yerel örnek uyarlamaları depoya aktarılmadı.

## Karar

058 açık kalıyor. Önce üç eski senaryo güncellenmeli, geçiş uyumu ve RLS farkı ele alınmalı. [Devir notundaki](oturum-devri-058.md) güncel yedek, bağımsız kopya ve geri yükleme koşulları ayrıca doğrulanmalı. Bu görevde canlıya bağlanılmadı ve yayın yapılmadı. Canlıya geçiş ayrıca açık onay gerektirir.
