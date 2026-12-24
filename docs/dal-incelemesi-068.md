# 068 · Altı eski dalda kalan işler

23 Aralık 2026 · [İncelenen staging sürümü](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/6ba0bcc7e62ca93f8a0b895dcd06c237a74189ce) · [054 envanteri](dal-incelemesi-054.md)

Altı dalı koru. Kullanıcı yalnızca inceleme istedi. Silme, birleştirme, PR kapatma, canlı erişim ve veritabanı işlemi yapılmadı.

## Karar gerektiren farklar

1. **Kaynakları bulma.** Eski [filtre](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/f749afa923301240fb319830bf7deff2ae4f8252/src/utils/studentResourceFilters.ts) ders ile yayınevi ve başlık aramasını birlikte uyguluyor. [Eski öğrenci ekranında](../src/components/student/StudentResourcesView.tsx) ders filtresi var. [Okul portalında](../src/components/student/StudentSchoolPortal.tsx) Kaynaklar paneli gelen listeyi doğrudan gösteriyor. Ayrı ders filtresi ve metin araması yok. [Yayınevi gösterimi](../src/utils/resourceDisplay.ts) ve [sayfa matrisi](../src/utils/studentMatrixSummary.ts) için güncel karşılıklar var. Arama istenirse yeni ekranın veri alanlarını ve liste sınırını doğrula. Türkçe karakter, dersle birlikte arama, filtre temizleme ve kademe değişimini sına. Önceki arama kaldırma kararı nedeniyle bunu ürün kararı olarak izle.
2. **Öğrenci ilerlemesi.** Arena dalı haftalık kayıt varsa haftalık ilerlemeyi, yoksa genel özeti gösteriyor. [Güncel eski panel](../src/components/student/StudentDashboard.tsx) doğrulanmış görevleri sayıyor ve haftalık ödev adedini ayrı hesaplıyor. Okul portalının ana kartı gelen görevlerde tamamlanan, bekleyen ve geciken sayısını gösteriyor. Haftalık gösterim aynen aktarılmamış. Gerekirse haftalık ve genel toplamı ayrı etiketle. Onay bekleyen çalışmaları tamamlanmış sayma. Dalın geliştirme ortamına özel giriş değişikliklerini taşıma.
3. **Kartlar ve önizlemeler.** Cline dalında telefon için tek sütun ve masaüstünde dikey ortalama var. [Güncel ortak stillerde](../src/index.css) kartlar iki ve üç sütun kullanıyor. [Uyumluluk testi](../src/tests/home-tile-grid-compat.test.tsx) hem eski hem gelişmiş sunumu kapsıyor. Yedi önizleme dosyası ve özgün kart testi aynı yolda yok. Tasarım seçilirse 375, 768 ve 1440 pikselde karşılaştır. Görsel arşiv kararına kadar dalı koru.
4. **Excel test girdisi.** Copilot dalının tek farkı PR96_TEST_XLSX_PATH ile alternatif dosya seçimi. [Mevcut senaryo](../e2e/admin-exam-results-import.pw.ts) sabit sentetik XLSX ile değiştirilmiş içeriği kullanıyor. Ürün tarafında yeni eşleştirme kodu yok. Harici test dosyasına ihtiyaç varsa seçenek ayrıca değerlendirilebilir.

## Korunacak güncel davranışlar

- **Oturum kapatma.** [Oturum deposu](../api/_lib/supabaseAuthSessionsRepository.ts) ve [geçiş](../supabase/migrations/202612010001_auth_sessions.sql) eski dalla aynı. [Oturum](../api/_lib/session.ts) iptali ve etkinlik sorgusu ile [portal iptali](../api/_lib/portalSession.ts) mevcut. Farklılaşan altı dosyayı eski sürüme döndürme. İncelenen senaryolarda eksik iptal davranışı bulunmadı.
- **Test yapılandırması.** [TypeScript ön kontrolü](../scripts/staging-supabase-preflight.ts) eski mjs betiğinin, [güncel testler](../api/_lib/supabase.fail-closed.test.ts) eski test dosyasının işlevini karşılıyor. Yanlış proje, hedef, eksik ayar ve uygunsuz bağlantı reddi kapsanıyor. Eski iki dosyayı geri getirme. Öğrenci önizlemesini koru.

## Kanıt ve sınırlar

GitHub uçları kontrol edildi. Her dalın kendi ortak atasından itibaren değişen yollar alındı ve staging dosya kimlikleriyle karşılaştırıldı. Aynı yolun bulunmaması tek başına işlev kaybı kanıtı değildir. Git cherry karşılaştırmasında 16 commitin yalnızca birinin eşdeğer yaması bulundu. Sonradan farklı kodla karşılanan işler ayrıca incelendi.

13 yerel Vitest dosyasında 126 test geçti. Kapsam öğrenci kartları ve yönlendirme, matris, ödev oluşturma, ilk giriş, oturumlar, önizleme derleme betiği ve Supabase ön kontrolüdür. Tam test paketi, fiziksel XLSX tarayıcı senaryosu, görsel eşdeğerlik ve gerçek hesaplarla giriş çalıştırılmadı.

## Dal kanıtları

| Dal ve incelenen uç | Ortak ata | Dalda kalan commit | Değişen yol | Aynı | Farklı | Aynı yolda yok |
| --- | --- | ---: | ---: | ---: | ---: | ---: |
| [arena/21fb5122-lgs-ogrenci-takip · 6674bb05](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/6674bb050ef44d3aa945aa6f9cd359852c83266c) | 085180fc2 | 1 | 5 | 0 | 5 | 0 |
| [cline/bpqb5dvf · 392f20d2](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/392f20d269acb5898024e3875bcf277c7914550c) | 17612d548 | 6 | 13 | 0 | 5 | 8 |
| [codex/startup-data-loading · f749afa9](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/f749afa923301240fb319830bf7deff2ae4f8252) | b0dda83a7 | 3 | 23 | 0 | 19 | 4 |
| [copilot/exam-import-auto-mapping · 574b217d](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/574b217dd8977c679164dee8edb39091c5c11c6d) | 7e13945bd | 1 | 1 | 0 | 1 | 0 |
| [fix/login-logout-session-security · e7a550c5](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/e7a550c566f22acd4d689c9f7adec0abce90a469) | d69f0cf98 | 2 | 20 | 14 | 6 | 0 |
| [security/staging-supabase-failclosed-20261108 · f3b33577](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/f3b3357705d395772176de40da1f62571c077d40) | 738735cdf | 3 | 13 | 5 | 6 | 2 |
