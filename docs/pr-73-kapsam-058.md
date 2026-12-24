# 058 · PR #73 son kapsam kontrolü

24 Aralık 2026 · [Taslak #73](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/73) · [İncelenen PR ucu](https://github.com/nurikara077/LGS-Ogrenci-takip-/tree/89f05b615b94aab4d1bd379dae01c3e3df3aa806) · [Staging](https://github.com/nurikara077/LGS-Ogrenci-takip-/tree/4cc4d7baca3846e5d3bcfbf22015dbecf407653c)

**Karar** — Tam karşılık doğrulanamadı. PR açık kaldı. Önceki devir notunda yalnızca geçici parola teslimi kalmış görünüyordu. Altı commit ve 31 dosyalık farkın son sürümündeki [geçiş belgesi](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/89f05b615b94aab4d1bd379dae01c3e3df3aa806/README.md), [kimlik doğrulama kodu](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/89f05b615b94aab4d1bd379dae01c3e3df3aa806/api/auth.ts) ve [kabul testleri](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/89f05b615b94aab4d1bd379dae01c3e3df3aa806/api/auth-session-invalidation.test.ts) ek koşullar içeriyor.

## Kapatmayı engelleyen farklar

1. **Eski ortak parolayla giriş** — PR, geçerli UTC başlangıcından itibaren 60 günlük sınır tanımlıyor. Başlangıç eksik, geçersiz veya ilerideyse ve süre dolduğunda eski parolayı reddediyor. Geçiş sırasında başarılı girişte değişim işaretini gerekirse zorunlu hale getiriyor. [Staging giriş kodu](../api/auth.ts) kayıtlı özeti denetleyip mevcut işareti kullanıyor. Eski değerin yeni parola olarak seçilmesini yasaklıyor. Girişte aynı süre ve zorunlu değişim kuralı yok.
2. **Yöneticiye toplu gösterim** — Taslakta aynı kurumun eski ortak parolayı hâlâ kullanan aktif öğrenci ve öğretmenlerinin yalnızca sayısını döndüren bir işlem ve [yönetici göstergesi](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/89f05b615b94aab4d1bd379dae01c3e3df3aa806/src/components/admin/AdminTeachersView.tsx) var. Staging’de eşdeğer işlem ve ekran bulunmadı. Gerçek hesaplar sorgulanmadı. Etkilenen hesap sayısı bilinmiyor.

## Karşılanan işler ve kanıt sınırı

- [073](parola-duzeltme-073.md) ilk giriş doğrulamasını, [076](hesap-olusturma-076.md) eski hesap oluşturma yollarını, [077](hesap-guvenligi-077.md) eksik parola kaydının kurtarılmasını ve [078](hesap-dizini-078.md) giriş öncesi dizin engelini kapsıyor.
- [058 parola teslimi](parola-teslimi-058.md) sunucu üretimini ve ilk doğrulanmış işlemde tek gösterimi kapsıyor. Portal oturum iptali ve tekrar davranışının önceki yalıtılmış kanıtları geçerli. [Şema arşivinde](schema-recovery/staging/constraints.sql) kullanıcı başına tek kimlik kaydı birincil anahtarla sağlanıyor. Uzak şema bu adımda sorgulanmadı. Eski SQL geçişini doğrudan uygulamayın.
- Staging üzerinde 19 dosyada 334 hedefli Vitest testi yeniden geçti. PR’ın tamamı için kabul verilmedi. Taslağın gün sınırı, yönetici özeti, eski oturumlar ve eşzamanlı parola güncellemesiyle ilgili tüm senaryoları staging’e uyarlanıp çalıştırılmadı. Tam test paketi, derleme, tarayıcı ve yayın kontrolleri yapılmadı.

## Devam sırası

Önce eski ortak parolayı tamamen reddetme veya taslaktaki süreli geçiş kararı verilmeli. Yeni bir geçiş süresi kendiliğinden başlatılmamalı. Yönetici sayacı için kurum, rol ve kademe sınırları korunmalı. Hesap listesi ve parola bilgisi gösterilmemeli. Onaylanan davranışları sentetik verilerle sınayın. Tarih sınırları, eksik ayar, zorunlu değişim, yönetici kurtarması, yetkisiz erişim, sıfır hesap, eski oturum ve eşzamanlı işlemleri içeren bir karşılaştırmadan sonra kapatma kararını yeniden değerlendirin.

PR’da ya da uygulamada değişiklik yapılmadı. Yalnızca staging belgeleri güncellendi. Canlıya bağlanılmadı.
