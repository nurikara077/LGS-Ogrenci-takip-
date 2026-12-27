# 142 · Staging Supabase yapılandırması ve izinler

27 Aralık 2026 · [feae201](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/feae201af63a403218faa272a825950be01935ed) · Yalnızca inceleme

**Öncelik yeni tabloların izinlerini güvenceye almak.** Mevcut 50 tablonun tamamında satır güvenliği (RLS) açık. Güvenlik danışmanında 0 ERROR, 0 WARN, 19 INFO var. Mevcut erişimi genişletecek bir değişiklik önerilmiyor.

## Kapsam ve kanıt

- lgs-takip-staging proje kimliği [staging ön kontrolü](../scripts/staging-supabase-preflight.ts) ile eşleşti. ACTIVE_HEALTHY, eu-central-1, PostgreSQL 17.11. [Sunucu yapılandırması](../api/_lib/supabase.ts) ve hedef doğrulaması için yerel supabase.fail-closed ve staging-supabase-preflight testleri 41/41 geçti. Gizli değerler okunmadı.
- Supabase Security Advisor, [050 katalog sorgusu](../database/reconcile/permissions-050.sql), ek rol, şema, varsayılan izin, tetikleyici ve depolama üst verileri incelendi. Uygulama satırı okunmadı. SQL yalnız SELECT. Canlıya erişim, geçiş, yetki değişikliği ve veri yazımı yok.
- Kapsam veritabanı izinleri ve depodaki bağlantı kontrolleridir. Data API'nin yayımladığı şemalar, paneldeki Auth ve ağ ayarları bağımsız doğrulanmadı. Gerçek hesapla rol testi yapılmadı. Veritabanı rolleri uygulamadaki öğretmen, öğrenci ve yönetici rollerinden ayrıdır.

## Mevcut erişim

| Kontrol | Staging sonucu |
| --- | --- |
| RLS | public 40/40, education_private 10/10. Toplam 73 politika. [089](rls-089.md) kapsamındaki üç tabloda koruma sürüyor. |
| anon ve authenticated | RLS atlama, sahiplik, doğrudan tablo veya sütun izni ve MAINTAIN yok. İki görünümde tablo düzeyinde SELECT yok. Özel şemada USAGE ve her iki şemada CREATE yok. |
| Portal | 169 işlev, 55 genel portal API işlevi. İstemci çalıştırma izni ve sabit arama yolu eksiği bulunmadı. service_role için 55/55 API ve öğretmen ödev önizleme, oluşturma, onay imzaları 6/6 uygun. |
| Hizmet rolü | public tablolarında 39/40 SELECT, özel tablolarda 0/10. [Onarım kilidinde](../supabase/migrations/202611030002_general_class_task_repair.sql) doğrudan erişim bilinçli kaldırılmış. Bu izni açma. |
| Depolama | Herkese açık kova sayısı 0. Nesne bazlı erişim sınanmadı. |

[19 bilgi notu](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy) tek türden. public içinde 9, education_private içinde 10 tabloda RLS açık ve politika yok. Kimlik bilgileri, oturumlar, bildirimler, denetim ve özel portal kayıtları dahil. Bu roller için varsayılan davranış erişimi reddetmektir. Notları temizlemek amacıyla genel izin veya politika eklemek veri erişimini genişletebilir. Mevcut sunucu akışını koru.

## Düzeltme önerileri ve etkileri

1. **Önce yeni nesneler.** postgres tarafından public içinde oluşturulacak tablolar, diziler ve işlevler için istemcileri kapsayan geniş varsayılan izinler var. public.rls_auto_enable bulunmadı, etkin DDL sonu tetikleyicilerinde ensure_rls yok. Yeni bir tabloda RLS ve izinler unutulursa doğrudan erişim riski doğar. [Varsayılan izinleri](https://supabase.com/docs/guides/api/securing-your-api) nesne türü ve oluşturucu rol bazında daraltmayı yalıtılmış ortamda dene. Yeni geçişlerde açık izin listesi ve RLS kontrolü zorunlu olsun. İşlevlerde PUBLIC üzerinden gelen yetkiyi de kontrol et. Varsayılan değişikliği mevcut kayıtları etkilemez. Yeni RPC ve içe aktarma işlemleri eksik hizmet izniyle durabilir. Önce sentetik rol testleri ve 050 tekrarını çalıştır.
2. **İki tetikleyici işlevi.** reject_class_task_assignment_batch_mutation ve guard_lgs_page_submission için iki istemci rolünde EXECUTE var. İkisi de tetikleyici döndürüyor ve çağıranın yetkisiyle çalışıyor. Bu bulgu doğrudan portal çağrısı veya veri okuma kanıtı değildir. Gereksiz izinleri kaldırmadan önce doğrudan ve devralınan izinleri ayır. Ödev paketi koruması, öğrenci sayfa teslimi ve tetikleyici yeniden kurulumunu sınayarak ilerle.
3. **Hizmet rolü.** 30 genel tabloda ve iki görünümde MAINTAIN var. Sunucu bakım gereksinimini doğrula. Kullanılmıyorsa yalnız bu yetkiyi daraltmak ayrıcalığı azaltır. Toplu izin iptali bakım ve sunucu işlemlerini bozabilir.

[064 provası](izin-provasi-064.md) farklı bir başlangıç durumuna ait. Toplu olarak uygulanmamalı. Bu incelemede herhangi bir düzeltme uygulanmadığından veritabanı geri dönüşü gerekmiyor.
