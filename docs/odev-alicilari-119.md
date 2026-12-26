# 119 · Ödev alıcıları ve seçim değişimi

26 Aralık 2026 · [Staging 82d6422](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/82d6422bbaff8296bcd0918637bd27bc54fe9d70) · **Tamamlandı.** Ortaokul 8. ve lise 10. sınıf için aynı sonuçlar alındı. SQL ve Chrome ayrı sınandı.

## SQL · 16 başarılı senaryo

Test projesinden salt okunur katalog sorgusuyla şema alındı. PGlite belleğinde 50 boş tablo, 212 işlev ve 73 politika kuruldu. [Sınıf örneği](../tests/sql/teacher-school-access/partial-class-homework-delete.sql) kullanılarak dört sınıf öğrencisi ve aynı öğretmene bireysel atanmış, kitabı tanımlı sınıfsız beşinci öğrenci oluşturuldu. İki yayımlanmış test kullanıldı. Aşağıdaki her satır iki kademede de ayrı işlemde çalıştı.

| Seçim | Beklenen ve gerçekleşen alıcılar |
| --- | --- |
| Tüm sınıf | 1, 2, 3, 4. Sınıfsız öğrenci dahil olmadı. |
| Seçili öğrenciler | Yalnız 2 ve 4 |
| Sınıftan bireysel | Yalnız 3 |
| Sınıfsız bireysel | Yalnız 5 |
| Önce 2 ve 4, sonra tüm sınıf | İkinci kayıtta yalnız 1 ve 3 |
| Önce 2 ve 4, sonra 1 ve 2 | İkinci kayıtta yalnız 1 |
| 4 sınıftan ayrıldıktan sonra eski tüm sınıf listesi | Eski liste reddedildi. Güncel listeyle 1, 2, 3 aldı. |
| 4 ayrıldıktan sonra eski 2 ve 4 seçimi | İstek bütün olarak reddedildi. Güncel seçimle yalnız 2 aldı. |

Seçenek listesi, oluşturma yanıtı, etkin ödev satırları ve alıcı başına iki test bağlantısı karşılaştırıldı. Aynı istek kimliği tekrarında yeni kayıt oluşmadı. Aynı içeriğin yeni kimlikle tekrarı PT409 aldı. Eski sınıf listeleri 42501 ile reddedildi ve kısmi kayıt oluşmadı. İşlemler geri alındı. Kurum, ödev, görev testi, çalışma ve ilerleme tabloları boş kaldı.

## Chrome · 12 başarılı senaryo

[Öğretmen formu](../src/components/teacher/TeacherSchoolAssignmentForm.tsx) 390 × 844 görünümde yerel ve sentetik API yanıtlarıyla çalıştırıldı. Her kademede altı akışta son hedef, gönderilen öğrenci kimlikleri, seçim modu ve iki testin varlığı kontrol edildi.

- Seçili öğrencilerden biri çıkarıldığında konu seçimi temizlendi. Yeniden seçimden sonra yalnız son iki alıcı gönderildi.
- Seçili gruptan tüm sınıfa geçişte önceki kutular temizlendi ve dört öğrenci gönderildi.
- A sınıfından B sınıfına geçildiğinde kitap sıfırlandı. Kapsam B sınıfının tamamına döndü.
- Sınıftan bireysele geçildiğinde eski hedef ve öğrenci kutuları temizlendi.
- Bireysel hedeften sınıfsız öğrenciye geçildiğinde kitap yeniden seçildi ve yalnız son alıcı gönderildi.
- A sınıfının yanıtı geciktirildi. B sınıfında seçim yapıldıktan sonra bırakılan eski yanıt B seçimini değiştirmedi.

Başarıdan sonra hedef ve kitap temizlendi. Test sırasında uzak uygulamada oturum açılmadı. Canlıya ve mevcut kayıtlara dokunulmadı. Senaryolar geçici test düzeninde çalıştı. Uygulama ve kalıcı test kodu değişmedi. [118](odev-kapsam-118.md) kapsamındaki sayfa ve test çakışması ayrı izleniyor.
