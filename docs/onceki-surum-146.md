# 146 · Önceki uygulama sürümünün şema uyumu

28 Aralık 2026 · [Staging c824a32](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/c824a32851d5df2f9ccf86a42bed114d54f09f97) · [Son doğrulanan canlı Git sürümü](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/e2d01d166c59bc3440e764c541ddf38d30b49631) · [Önceki hedef ölçümü](hedef-kontrol-146.md)

**Tam SQL geri dönüşü sonrasında test ödevi yazmalarını açma.** Önceki uygulamanın sınanan API işlemleri yeni şemada ve yalnız [beşinci düzeltme](devirsiz-gecis-146.md) korunmuş şemada geçti. Tam geri dönüş, başlangıçtaki erişim hatasını geri getirdi. 146 açık. 147 başlamadı.

## Yöntem

[Uyumluluk testi](../database/release/check-146-previous.mjs) yerel Git nesnesinden e2d01d1 sürümünün öğretmen ödev, kaynak, haftalık plan, öğrenci ve sınav API modüllerini ve giriş/yanıt ayrıştırıcılarını esbuild ile bellekte yükler. Kimlik çözümü sentetik aktörlerle, Supabase taşıması isimli parametreler ve service_role ile bellek içi PostgreSQL çağrılarıyla temsil edilir. İnternet bağlantısı gerekmez. HTTP, tarayıcı, gerçek oturum ve dağıtım sınanmadı. 403, API işleyicisinin ürettiği durum kodudur. Sınav sonuçlarının ayrıştırılması kontrol edildi. Eski arayüzde yeni puan alanlarının gösterildiği sonucuna varılamaz.

[Birleşik prova](../database/release/check-146-combined.mjs) için checkCombined146(db, eff, cols, {scoped:true, previous:true}) çalıştırıldı. Yerel Git nesnesi ve esbuild gerekir. [146 arşivinin](yedek-146.md) 10.41.35 TSİ kopyası kullanıldı. İki kademede ayrı sentetik kurumlar kuruldu. Ödevin farklı aşamalarında aynı kayıtlarla geri dönüş denendi. Her karşılaştırmadan sonra işlem kayıt noktasına döndü. Sonunda tüm sentetik veriler geri alındı.

## Sonuçlar

| e2d01d1 işlemleri | Altı geçiş uygulandı | Altısı geri alındı | Yalnız 20261228223000 kaldı |
| --- | --- | --- | --- |
| Hedefler, kitap seçimi, öğretmen ödev listesi, kaynaklar, haftalık plan ve öğrenci paneli | Geçti | Geçti | Geçti |
| Yönetici sınav analizi, öğretmen bireysel sonucu ve öğrenci paneli, ortaokul LGS ve lise AYT örnekleri | Geçti | Geçti | Geçti |
| Sayfa ödevi oluşturma | Geçti | Geçti | Ayrı sınanmadı |
| Test ödevi oluşturma, düzenleme, silme, teslim, teslim sonrası onay ve geri alma | 12/12 geçti | 12/12 yetki hatası | 12/12 geçti |

Tam geri dönüşte her olumsuz denemede hem SQLSTATE 42501 hem assessment_rpc işlevinde izin reddi hem de API 403 doğrulandı. Bu beklenen retlerin sınanması başarılıdır, uygulamanın tam geri dönüşle uyumlu olduğu anlamına gelmez. Eski dört portal yordamı yeniden education_private.assessment_rpc çağırıyor. [Hedefte ölçülen yetkilerle](hedef-kontrol-146.md) bu çağrıya izin yok. Yetki genişletilmedi.

Dört yerel paket özeti eşleşti. 51 tablo ve 5.677 satırın içerik özetleri korundu. 111 yabancı anahtar, 48 politika, 2.780 etkin izin ve 11 sütun izni kontrolleri geçti. İşlevler tam ters sırada 217’den 202’ye döndü. İki kesinti testi ve ikinci atomik tur geçti. Yerel başlangıç kurulumu için [izin gösterimi farkı](izin-provasi-146.md) sürüyor. [115](sinirli-kurtarma-115.md) kapsamında LIMITED çıkış 2 korundu.

## Geri dönüş kararı

1. Sorun uygulama katmanıyla sınırlıysa yeni şemayı koruyarak önceki uygulamayı değerlendirmek sınanan işlemler için ilk seçenektir. Kesim kopyasında kritik akışları doğrulamadan yazmaları açma.
2. Şema geri dönüşü gerekirse 6 → 4 → 3 → 2 → 1 sırası ile 5'i korumak yalıtılmış denemede çalıştı. İlk dört adımın ters tanımları geçiş sırasında yakalandı. Bu deney bağımsız bir üretim geri dönüş paketi veya otomatik yürütme izni sağlamaz. Beşinci adımın kendisi sorunluysa bu seçeneği kullanma.
3. Tam geri dönüş zorunluysa etkilenen yazmaları kapalı tut. Ödev testi yeniden geçmeden hizmeti tam açma. Yeni verileri eski yedekle ezme. Genel EXECUTE verme.
4. [Yayın koşulları](yayin-hazirligi-146.md) sürüyor. Kesim yedeği ve ayrı anahtar, 115 kapsamı, gerçek yürütücü, 074 koruması, bekleyen işlemler, sorumlular, kapsamlı geri dönüş kanıtı ve sürüme özel onay bekleniyor. Bu turda canlıya ve uzak veritabanlarına erişilmedi.
