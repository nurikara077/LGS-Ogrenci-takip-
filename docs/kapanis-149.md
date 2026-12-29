# Tarhan360 · Görev 149 · Genel kapanış

29 Aralık 2026 | [Görev planı](../TASKS.md#plan-112) | [Canlı kabul](kabul-148.md)

**Yayın ve kabul tamamlandı.** 40 görevden 39'u tamamlandı. 092 kullanıcı kararıyla ertelendi. Başlatılmış ve yarım kalmış bir plan görevi yok. Bu sonuç aşağıdaki teknik risklerin giderildiği anlamına gelmez.

## Sürüm ve doğrulama kapsamı

| Alan | Kapanış öncesi doğrulanan durum |
| --- | --- |
| GitHub | main ve staging [456a445](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/456a445b5be33e81cf33d44d502e5ab7a42af112). Son uygulama değişikliği [2b9d850](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/2b9d8509774cbfd6bdc553090afea6d3dee30c1a). 149 yalnız belge değiştirir. |
| [Canlı](https://lgs-ogrenci-takip.vercel.app/) | main, Vercel READY, HTTP 200. |
| [Test](https://lgs-ogrenci-takip-staging.vercel.app/) | staging, Vercel READY. Oturumsuz istek Vercel girişine yönleniyor. Koruma ayarına dokunulmadı. |
| Supabase | Salt okunur sayımda canlı 25 kayıt, en yüksek sürüm 20261228223000. Test 85 kayıt, en yüksek sürüm 20261228103926. Ortak 9, yalnız canlı 16, yalnız test 76. Bu bir şema karşılaştırması değildir. |

## Teslim edilen işler

- [147](yayin-147.md) kapsamında altı geçiş ve beşinci düzeltmeyi koruyan geri dönüş denendi. Canlıda 217 işlev ve 48 uygulama politikası görüldü. Yönetici iki kademede, öğretmen ve öğrenci ortaokulda oturumla kontrol edildi. İki kademenin test kanıtları [144](paneller-144.md) içinde.
- [148](kabul-148.md) kapsamında 111 ilişki, tek PDF ve üç panel incelendi. Öğrenci ekranında 12 LGS sınavı, 72 ders neti ve 24 oturum neti doğrulandı. 90 soruluk 11 sınavın grafiği eşleşti. 45 soruluk sınav ayrı kaldı. Belge puanı bulunan bir canlı örnek yoktu.
- Pasif öğrenci düzeltmesi için 47 test ve TypeScript denetimi geçti. Canlı yönetici ekranında 393 görünür ödevin 20 satırında ad ve etiket birlikte göründü. 436 ödev korundu. 51 tablonun 49'u aynı kaldı. Oturum ve bildirim değişiklikleri [kabul raporunda](kabul-148.md) açıklandı.
- Bu sayılar önceki kabul anlarına aittir. 149 sırasında uygulama, SQL, ayar veya kayıt değiştirilmedi. Tam test paketi, oturumlu kontroller, yedekleme ve kurtarma provası tekrarlanmadı.

## Öncelik sırasıyla kalan kararlar

1. **Bir sonraki veri değişikliğinden önce güncel yedek al.** [146 arşivi](son-yedek-146.md) 28 Aralık 22.59.17 TSİ anına ait. 51 tablo, 5.678 satır ve 91.316 baytlık PDF doğrulandı. Harici kopyalar kullanıcı teyitli. Sonraki geçişleri ve yeni ödevleri içermez. Yeni şifreli paket, ayrı anahtar, harici teyit ve yalıtılmış geri yükleme gerekli. [115](sinirli-kurtarma-115.md) için kabul edilen sınırlı risk yalnız aynı on belirsiz aktarımı kapsar. Kaynak tahmini yapma.
2. **Geçiş farklarını dosya ve işlev bazında değerlendir.** 111 için 20261225160000 iki geçmişte de yok. [143-A](sql-143-a.md) testte eşdeğer davranışı incelemişti. Salt geçmiş farkından geçişleri yeniden uygulama. İki ortamda test_homework_study_subject_fk hâlâ NOT VALID. 148 canlı taramasında eşleşmeyen satır bulunmadı. Kısıt doğrulamasını önce testte planla. [Geri dönüş paketinde](geri-donus-paketi-146.md) beşinci düzeltmeyi koru. Tam dönüş 42501 hatasını geri getirir. 074 kararları, izinler ve yazma trafiği yeniden kontrol edilmeden geri dönüş başlatma.
3. **Yetki ve erişim takibi.** [142](supabase-142.md) testte 19 bilgi notu kaydetti. Yeni nesnelerin varsayılan izinlerini, iki tetikleyici işlevini ve hizmet rolünün MAINTAIN gereksinimini ayrı incele. Staging erişimini yetkili hesapla kontrol et. Canlıda dolu belge puanı doğrulamasını uygun örnek olduğunda tamamla.
4. **Ürün kararı.** [118](odev-kapsam-118.md) ve [134](kaynak-takibi-134.md) kapsamında eski sayfa ödevi ile test ödevinin kesişebildiği görüldü. Kesin eşleşmede uyarı önerildi. Belirsiz geçmişi otomatik dönüştürme.
5. **Ertelenen 092.** [Eski çevrimdışı paketin](cevrimdisi-kontrol-092.md) temel kopyası, farkı, bağımsız özeti ve anahtarıyla kurtarma henüz doğrulanmadı. Yeni arşiv bu kanıtın yerini tutmaz. Kullanıcı yeniden başlatmadıkça erteleme sürer.
6. **İsteğe bağlı temizlik.** [139](paketler-139.md) paket boyutu uyarılarını, [141](temizlik-141.md) kullanılmayan sembol adaylarını içerir. Bu taramalar silme kararı değildir.

## Eski dallar ve yerel işler

- GitHub'da açık PR ve açık issue sayısı sıfır. [PR #108](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/108) birleştirildi. Görev 108 için doğrulanmış kayıt yok. PR ve görev numaraları ayrı izlenir.
- 49 dalın ikisi main ve staging. Diğer 47 dalın adı ve tam uç kimliği [058 envanteriyle](dal-uclari-058.md) eşleşti. [140](eski-dallar-140.md) sınıflandırmasında 34 inceleme adayı, 13 koruma önerisi var. İki referans dalı, beş kapalı PR kaynağı ve altı özgün dal korunuyor. Tasarım, kaynak arama, ilerleme, Excel, oturum ve derleme farkları bu raporda kayıtlı. Eski dalların işlevleri bu turda yeniden sınanmadı.
- Tek çalışma ağacı temizdi. Saklanan 083 notu yalnız AGENTS.md içinde dört satır ekliyor. [Kart incelemesi](ogrenci-kartlari-083.md) sonuçlanmış. Saklanan kayda, dallara ve dosyalara temizlik uygulanmadı.

## Sonraki oturum

Önce [AGENTS.md](../AGENTS.md), [proje durumu](../PROJECT_STATUS.md) ve [riskleri](../KNOWN_ISSUES.md) oku. 149 kapanışından sonra otomatik sırada görev yok. Kullanıcı yeni iş seçerse yeni bağımsız numara 150. 092 kendi numarasıyla devam eder. Bu rapor yeni yayın veya silme izni vermez.
