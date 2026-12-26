# 116 · Kurum, kademe, sınıf ve atama kapsamı

26 Aralık 2026 · [8a4f191](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/8a4f1910e99e894a472960d41cf501d071d99e5d) · **Yerel sentetik kabul tamamlandı.** Üç Vitest çalışmasında 17 dosyada 148 test geçti. Başarısız veya atlanan test yok. Sayı, ilgili dosyalardaki yardımcı doğrulamaları da içerir.

| Rol | Ne doğrulandı? |
| --- | --- |
| Yönetici | İstekler oturum kurumunu ve izinli kademeyi kullanıyor. Atanmamış kademede görev sorgusu başlamıyor. Chrome’da ortaokul ve lise ile şube ve sınıfsız öğrenci seçimleri sınandı. Şube değişiminde eski öğrenci formu temizleniyor. |
| Öğretmen | İki kurum, iki kademe, 8. ve 11. sınıf örneklerinde farklı kurum, başka öğretmen ve etkin olmayan atama hedeflere eklenmiyor. Bireysel atama tüm sınıfı açmıyor. Sınıfsız öğrenci ve boş sınıf destekleniyor. Atama kaldırıldığında kapsam yeniden hesaplanıyor. Raporlardaki görevler ve çalışmalar aynı sınıf filtresini kullanıyor. |
| Öğrenci | İlerleme ve kitap sorguları oturumun kurum ve hesap bilgilerini kullanıyor. Farklı hesap ve kademe verileri kabul edilmiyor. Profil eksikse başka öğrencinin görevleri gösterilmiyor. Eşleşen sınıfın etkin kitapları listeleniyor. Başka öğrenciye ait kitaplar dışarıda kalıyor. |

## Doğrulama sınırı

Yerel staging kopyasında sentetik hesaplar ve sınıflar kullanıldı. Supabase çağrıları test verileriyle karşılandı. Chrome testi yönetici bileşenini yerel sayfada taklit yanıtlarla çalıştırdı. Öğretmen ve öğrenci kontrolleri API, bileşen ve kapsam testleridir. Gerçek oturum açılmadı. Uzak staging, canlı, yedekler ve kalıcı kayıtlar kullanılmadı. Sonuç uzak SQL işlevlerinin, RLS politikalarının veya dağıtılmış üç panelin uçtan uca kabulünü kapsamaz.

## Tekrar çalıştırma

Yerel test ortamında her grubun bağlantılarındaki depo yollarını Vitest run komutuna ver. Çalışmada Node.js 22.22.0 ile --maxWorkers=2 ve --no-cache kullanıldı. Yönetici tarayıcı testi için Chrome bulunmalı. Atlanan test sayısını ayrıca kontrol et.

### API ve kapsam · 95/95

- [adminSchoolPreview.test.ts](../api/_lib/adminSchoolPreview.test.ts)
- [studentSchoolPreview.test.ts](../api/_lib/studentSchoolPreview.test.ts)
- [teacherPortalPreview.test.ts](../api/_lib/teacherPortalPreview.test.ts)
- [teacherSchoolAccess.test.ts](../api/_lib/teacherSchoolAccess.test.ts)
- [school-level-scope.test.ts](../src/tests/school-level-scope.test.ts)
- [admin-school-management.test.ts](../src/tests/admin-school-management.test.ts)
- [student-school-portal.test.ts](../src/tests/student-school-portal.test.ts)
- [teacher-school-assignment-preview.test.ts](../src/tests/teacher-school-assignment-preview.test.ts)

### Öğrenci ve öğretmen görünümleri · 49/49

- [student-tasks-view.test.tsx](../src/tests/student-tasks-view.test.tsx)
- [active-student-books.test.ts](../src/tests/active-student-books.test.ts)
- [teacher-school-portal-preview.test.tsx](../src/tests/teacher-school-portal-preview.test.tsx)
- [teacher-school-resource-preview.test.ts](../src/tests/teacher-school-resource-preview.test.ts)
- [teacher-school-learning-preview.test.ts](../src/tests/teacher-school-learning-preview.test.ts)
- [teacher-school-exams.test.ts](../src/tests/teacher-school-exams.test.ts)
- [teacher-reports-filtering.test.ts](../src/tests/teacher-reports-filtering.test.ts)

### Yönetici istekleri ve Chrome · 4/4

- [AdminSchoolWorkspace.browser.test.ts](../src/components/admin/AdminSchoolWorkspace.browser.test.ts)
- [adminSchoolRequests.test.ts](../src/components/admin/adminSchoolRequests.test.ts)
