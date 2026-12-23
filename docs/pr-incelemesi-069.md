# 069 · Açık GitHub PR’larının staging karşılaştırması

23 Aralık 2026 · İnceleme tamamlandı. 058 kapsamında temizlik kararı bekleniyor.

GitHub’daki beş açık PR’ın uç kimlikleri uzak Git referanslarıyla eşleşti. Her PR’ın kendi hedefiyle ortak atasından itibaren değişen dosyalar, staging `81041ae` ile karşılaştırıldı. Beşinde de satır içi inceleme başlığı bulunmadı. PR’ların hiçbiri doğrudan staging’i hedeflemiyor.

| PR | Uç | Hedef | Dosya | Staging geçmişi dışında kalan commit | Sonuç |
| --- | --- | --- | ---: | ---: | --- |
| [#73](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/73) · taslak | 89f05b615b | main | 31 | 6 | Parola akışları kısmen karşılanıyor |
| [#88](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/88) | dabb7ab96f | main | 2 | 1 | Yanlış dosya türü tanınıyor |
| [#90](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/90) | d75a17f157 | main | 2 | 1 | PDF ayrıştırma ve sınır kontrolü mevcut |
| [#91](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/91) | b3a8c78d19 | main | 1 | 1 | Kayıt koruması mevcut, ekran testi eksik |
| [#103](https://github.com/nurikara077/LGS-Ogrenci-takip-/pull/103) · taslak | 80ea740369 | feat/tarhan360-school-level-foundation | 18 | 0 | Eski ekran ve okul portalı farklı |

## Öncelikli iki açık konu

**#73 · Parola işlemleri.** AdminSchoolWorkspace ve AdminLifecyclePanel geçici parola alıyor. Yönetici öğrenci ve öğretmen parolasını sıfırlayabiliyor. Buna karşılık [eski öğretmen](../api/_lib/supabaseTeacherPasswordReset.ts) ve [öğrenci](../api/_lib/supabaseStudentAccountManagement.ts) yordamlarında sabit başlangıç parolası üretiliyor. api/data.ts bu yordamları çağırıyor. Çalışan ortamlarda erişilebilirlik sınanmadı. [İlk giriş ekranı](../src/components/auth/ForcePasswordChangeView.tsx) yeni parolayı ve tekrarını alıyor, geçici parolayı yeniden doğrulatmıyor.

31 dosyadan 28’i farklı. PR’daki oturum geçersizleştirme ve kimlik bilgisi benzersizliği test dosyaları ile ilgili SQL geçişi aynı yollarda yok. [Staging şema arşivinde](schema-recovery/staging/constraints.sql) auth_credentials.user_id zaten birincil anahtar. Eski geçişi otomatik uygulamayın. Önce yalıtılmış testte eski yolların erişimini, yetki kapsamını, eksik kimlik kaydını, tek seferlik rastgele parola teslimini ve sıfırlama sonrası eski oturumun reddini doğrulayın.

**#103 · Öğretmen onayı.** Uç commit staging geçmişinde. 18 dosyadan sekizi aynı, onu değişmiş. Eski StudentDetail içindeki [PriorWorkForm](../src/components/teacher/PriorWorkForm.tsx) geçmiş çalışma girişini koruyor. [Okul portalında](../src/components/teacher/TeacherSchoolHomeworkPreview.tsx) tekil onay ve geri alma var. [İstemci](../src/utils/teacherSchoolHomework.ts) ve [SQL](staging-migrations/teacher_portal_homework_preview.sql) tamamlanmamış ödevi onaya açmıyor. Bu ekranda geçmiş çalışmayı tek adımda onaylı oluşturma formu bulunamadı. Öğrenci bildiriminden önce onay ve geçmiş çalışma girişi isteniyorsa ayrı kabul senaryoları tanımlayın. Geri almada öğrenci beyanı korunmalı, olmayan teslim zamanı veya soru sayısı üretilmemeli.

## Sınav yükleme

- **#88** · [Excel okuyucu](../src/utils/okulistikExcelParser.ts) dosya imzasıyla yanlış uzantılı PDF’yi tanıyor ve PDF akışına yönlendiriyor. İki dosya değişmiş, ilgili otomatik test geçti.
- **#90** · [PDF bütünleşme testi](../api/_lib/examResultsPdf.integration.test.ts) PR ile aynı. Ayrıştırıcı değişmiş. Puan Ana Ders Listesi için bölünmüş başlık ve öğrenci satırı ile ders sınırını aşan doğru/yanlış çiftinin reddi sentetik PDF’lerde geçti.
- **#91** · [Yönetici ekranında](../src/components/admin/AdminExamResultsView.tsx) iki biçimde de eksik ad veya tarih için alan uyarısı, pasif kayıt düğmesi ve kayıt işlevinde kontrol var. Excel üst bilgisi değişirse kayıttan önce yeniden doğrulanıyor. PDF değişikliklerinde pdfDirty kontrolü var. İki biçimde de eksik alanı düzeltme ve eski önizlemeyle kaydı engelleme senaryolarını tarayıcıda ayrıca sınayın.

## Doğrulama ve karar

Yerel Vitest çalışmasında 12 dosyada 129 test geçti, 0 hata. Kapsam Excel ve PDF okuyucuları, kimlik deposu, öğretmen parola sıfırlama, ilk giriş, görev oluşturma, öğretmen onayı ve okul ödev yönetimiydi. Testler mevcut davranışı ölçüyor. PR’ların tamamına kabul vermiyor. Tam paket, derleme, tarayıcı, uzak veritabanı ve yayın kontrolü yapılmadı.

#73 ve #103 için karar verilene kadar çalışmaları koruyun. #88 ve #90 için yeniden kod aktarımı gereği görülmedi. #91 için ekran testi bekleniyor. Hiçbir PR kapatılmadı veya birleştirilmedi. Dal ve dosya silinmedi. Yalnızca staging belgeleri güncellendi.
