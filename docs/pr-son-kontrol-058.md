# 058 · Beş PR’ın son incelemesi

23 Aralık 2026 · [İncelenen staging sürümü](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/549e2bc7e7c453c5dd781d93ba65cd7d38b9bae3) · [Önceki inceleme](pr-incelemesi-069.md)

Kullanıcının onayıyla staging’de işlevleri tam karşılanan dört PR birleştirmeden kapatıldı. GitHub’da beş kaynağın uçları önceki envanterle eşleşti. İşlemden sonra dört PR için kapalı durum, birleşme yapılmadığı, kaynak kimlikleri ve hedefler doğrulandı. #73 tek açık PR olarak korundu. Kapatma sırasında 49 dalın hiçbirinin ucu değişmedi. Sonrasında staging’e yalnızca proje hafızası gönderildi.

| PR ve kaynak ucu | Karar | Staging kanıtı |
| --- | --- | --- |
| [#88](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/88) · dabb7ab96f | Kapandı | [Excel okuyucu](../src/utils/okulistikExcelParser.ts) ve testine eklenen satırlar mevcut. Excel uzantılı PDF dosya imzasından tanınıyor ve kullanıcı PDF yüklemeye yönlendiriliyor. |
| [#90](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/90) · d75a17f157 | Kapandı | [PDF ayrıştırıcısındaki](../api/_lib/examResultsPdf.ts) eklemeler mevcut. Bütünleşme testi aynı. Puan Ana Ders yerleşimi, son altı dersin doğru ve yanlış çiftleri ve soru sınırları kapsanıyor. |
| [#91](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/91) · b3a8c78d19 | Kapandı | [Yönetici ekranında](../src/components/admin/AdminExamResultsView.tsx) farklı uygulamayla aynı kapsam sağlanıyor. İki biçimde eksik ad ve tarih uyarısı, kayıt engeli ve değişiklik sonrası yeniden doğrulama var. [072 son kabulü](sinav-yukleme-072.md) sonrasında ekran ve kayıt deposu değişmedi. PR açıklamasında ileri aşamaya bırakılan işler kapsam dışı. |
| [#103](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/103) · 80ea740369 | Kapandı | Kaynak ucu doğrudan staging geçmişinde. Öğrenci ayrıntısında geçmiş çalışma formu ve öğretmen onay mantığı korunuyor. [074](ogretmen-onayi-074.md) okul portalında da doğrudan onay, öğrenci bildirimini koruyan geri alma, bildirimsiz kitaplı veya açıklamalı geçmiş çalışma ve sunucuda onay kaydını doğruladı. Hedef geliştirme dalına birleşme yapılmadı. |
| [#73](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/73) · 89f05b615b | Açık kaldı | [073](parola-duzeltme-073.md) ve [076](hesap-olusturma-076.md) ilk giriş doğrulamasını ve yeni hesap parolalarını kapsıyor. PR giriş öncesi hesap dizinini kapatıyor. Staging’de quick-menu-directory etkin. Eski sıfırlama yolları 403 döndürüyor. PR’daki eksik kimlik kaydını oluşturma ve sıfırlamada sunucunun ürettiği parolayı tek sefer gösterme akışlarıyla tam eşdeğerlik doğrulanmadı. |

## Kanıt ve sınırlar

- Güncel yalıtılmış Vitest çalışmasında 30 dosyada 544 test geçti, hata yok. Excel, PDF, öğretmen onayı, ödevler, hesap oluşturma, parola ve oturum kontrolleri çalıştırıldı. Önceki tarayıcı ve SQL kabul sonuçları ilgili raporlardan alındı.
- Tam test paketi, derleme, yeni tarayıcı veya SQL provası yapılmadı. Uygulama, veritabanı ve canlı ortam değişmedi. Dal silinmedi.
- 058 devam ediyor. #73 için giriş öncesi dizin ve eski hesap kurtarma yaklaşımı karara bağlanmalı. Kalan kod ve bağımlılık adayları ayrıca onay bekliyor.
