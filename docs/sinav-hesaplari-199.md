# 199 · Netler ve belge puanları

## Yerel doğrulama

Tarhan360 hesaplarını dört sentetik örnekte ayrı ayrı karşılaştırdım. LGS için doğru sayısından yanlışların üçte biri, TYT, AYT ve YDT için dörtte biri çıkarıldı. Boş sayısı yalnızca kaydedilen testlerin soru sayısı üzerinden hesaplandı.

| Sınav | Kapsam | Doğru | Yanlış | Boş | Net |
|---|---|---:|---:|---:|---:|
| LGS | Türkçe ve Matematik | 27 | 8 | 5 | 24,33 |
| TYT | Dört test | 91 | 20 | 9 | 86 |
| AYT | Matematik ve Fen | 54 | 10 | 16 | 51,50 |
| YDT | Yabancı Dil | 58 | 15 | 7 | 54,25 |

LGS oturum netleri ekranda 13,67 ve 10,67 göründü. Toplam, ayrı ayrı yuvarlanmış sayılar toplanmadan hesaplandığı için 24,33 oldu. Kısmi AYT sonucunda kaydedilmeyen iki test boş sayılmadı. Geçerli negatif net korundu.

## Belge puanı ve hatalı kayıtlar

- Belge puanı dışarıdan kaydedilmiş ayrı bir alandır. Netten resmi sınav puanı üretilmez. Mevcut uygulama 0–500 aralığında en fazla beş ondalık basamak kabul eder. LGS, TYT, AYT için SAY, EA ve SÖZ, YDT için DİL alanları kendi kapsamlarında kalır.
- 0 ve 412,34567 puanları korundu. 501 puan gizlendi ve puan sıralamasına alınmadı. Geçerli net değişmedi.
- Boş kayıt, tanımsız veya tekrarlı test, negatif veya kesirli doğru/yanlış sayısı, eksik TYT testi ve soru sınırı aşımı sınandı. Geçersiz sonuçların neti hesaplanmadı. Bu kayıtlar karşılaştırma, grafik ve sıralamadan çıkarıldı.
- Bireysel API kapsam ve biçim kontrolleri korunur. Yapısal olarak bozuk bir yanıt tümüyle reddedilebilir. Okul analizinde geçersiz sonuç satırları ayrı değerlendirilir.

## Kanıt

- src/utils/teacherSchoolExams.ts ve src/utils/schoolExamAnalytics.ts ortak denetimi kullanır. src/components/common/ExamScoreTable.tsx hatalı sınav türünü ve belge puanının kaynağını gösterir.
- src/tests/exam-calculations-199.test.tsx dahil 22 dosyada 199 test geçti. TypeScript ve Vite üretim derlemesi başarılı.
- Chromium üzerinde ortak sonuç tablosu derlenmiş CSS ile 390 ve 1280 pikselde kontrol edildi. Tam kullanıcı oturumu açılmadı. Gerçek öğrenci kaydı, canlı sistem ve veritabanı kullanılmadı.
