# 146 · Yayın adayının otomatik kontrolleri

28 Aralık 2026 · [Staging 25a523f](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/25a523f6c8020ccfbefdc10c7caba1f2b026808c) · [Test adresi](https://lgs-ogrenci-takip-staging.vercel.app) Vercel üzerinde bu sürümle READY görüldü.

**Yerel otomatik kontroller geçti. Yayın bekliyor.** Uygulama ve SQL geçiş dosyaları değişmedi. Tek teknik değişiklik yalıtılmış SQL test kurulumunda. Canlıya, uzak veritabanlarına ve gerçek kullanıcı oturumlarına erişilmedi.

## Sonuçlar

Git arşivinin geçici kopyasında Node 24.24.0, Chromium 158, PGlite 0.6.4 ve yerel PostgreSQL 17.6 kullanıldı. Projenin mevcut bağımlılıkları kullanıldı. Geçici araçlar proje paketlerine eklenmedi.

| Denetim | Son tur |
| --- | --- |
| Vitest | 200 dosya, 1.943 geçti, 0 başarısız, 0 atlandı |
| Playwright | LOCAL_STORAGE 19 geçti, 5 koşullu atlama. SUPABASE yapılandırmasında 9 geçti. Dört ortak senaryo çıkarıldığında 24 farklı senaryonun tamamı geçti. |
| Kurtarma | check-format ve check-146 toplam 46/46 geçti |
| Portal SQL | İlk koşu 29/31, yerel kurulum düzeltmesinden sonra 31/31 |
| Geçiş ve geri dönüş | check-143 --check-145, 074, 098 ve 099 korumaları geçti. Kesinti, geri dönüş ve yeniden uygulama doğrulandı. |
| PostgreSQL | 100 kilit ve çift onay senaryoları geçti. Sınıf onarımı eski işlev varken ve yokken iki ayrı geçici kurulumda geçti. |
| TypeScript | npm run lint ile tsc --noEmit geçti |
| Derleme | npm run build iki sağlayıcıda geçti. App boyutu sırasıyla LOCAL_STORAGE için 478,08 kB, SUPABASE için 486,76 kB. ExcelJS 940,03 kB ile 500 kB uyarısı sürüyor. npm ayrıca http-proxy ortam ayarını bildirdi. |

Yönetici, öğretmen ve öğrenci paneli senaryoları yerel derlemelerde sentetik hesap ve yanıtlarla çalıştı. Uzak staging üzerinde üç gerçek oturumla uçtan uca kabul yapılmadı. Öğretmen ve öğrenci için masaüstü, tablet ve mobil görünümler kapsandı.

## İlk hatalar ve tekrar

- Sistem Chromium başlatıcısının hedefi yoktu. Vitest ilk koşuda altı hata ve dört atlama verdi. İkinci turda dört test sabit Chrome kanalını aradı. Geçici kopyada yalnız tarayıcı yolu ve başlatma ayarı Chromium 158 için değiştirildi. Beklentiler değiştirilmedi. Tam Vitest paketi yeniden geçti. Playwright'ın sağlayıcıya bağlı beş atlaması diğer derlemede geçti. Son toplamda çalıştırılmamış senaryo kalmadı.
- PostgreSQL ilk başlatmada eksik kütüphane bağlantısı bildirdi. Geçici paketin sağladığı bağlantı kurulumundan sonra yerel sınamalar geçti.
- assignment-scope ve assignment-selection testleri eski hedef listesini gördü. Yalıtılmış kurulumda katalog işlevinin test yanıtında sayfa alanları yoktu. Staging geçişinin önkoşulu bu modelde haklı olarak reddedildi. [Test çalıştırıcısı](../database/release/check-143.mjs) portal testinden önce bu başlangıçla eşleşen [katalog geçişini](../database/reconcile/20261228163900_snapshot_assignment_catalog.sql) yalnız bellekte çalıştırıyor. Eski şemayı kullanan 145 yolu ayrı tutuldu. İki alternatif art arda uygulanmadı. Uzak SQL geri dönüşü gerekmiyor.

## Kalan koşullar

[Kimlik eşleşmesi](kimlik-146.md) önceki kontrolde 10/10. Depo ve erişilebilir kayıtlı dosya adlarında yeni bağımsız yükleme makbuzu bulunamadı. Kurum arşivinin tamamı taranmadı. 14 başlığın kaynak listesini doğrulama ve standart kurtarma açık. Gerçek yedek ve [altı geçişli prova](birlesik-gecis-146.md) bu turda tekrarlanmadı.

[115 ve 146](../TASKS.md#plan-112) açık. [Yayın koşulları](yayin-hazirligi-146.md) kapsamında gerçek panel kabulü, yetkili kesim anındaki veri ve izin kontrolü, geri dönüş hedefi, sorumlular ve sürüme özel onay bekleniyor. 147 başlamadı.
