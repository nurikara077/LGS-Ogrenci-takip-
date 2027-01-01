# 220 · Uzun ödev geçmişinde hata kurtarma

1 Ocak 2027 · [Görev planı](../TASKS.md#plan-212)

[Öğrenci portalı](../src/components/student/StudentSchoolPortal.tsx) ve [haftalık sayfalama](../src/utils/weekPages.ts) mevcut haliyle kabul ölçütlerini karşıladı. Uygulama kodu korunarak [Chromium testlerine](../src/tests/scope-transitions-133.browser.test.ts) ortaokul ve lise için birer senaryo eklendi.

## Doğrulama

Sentetik okul tarihi 27 Aralık 2026 idi. Güncel hafta boştu. Öğrenci Önceki ile 14–20 Aralık haftasına geçti. Bu haftada 501 farklı ödev vardı.

| Deneme | Gözlenen sonuç |
| --- | --- |
| Gerçekten boş hafta | Yedi günün her biri için boş gün mesajı göründü. |
| İlk 500 kayıt geldi, ikinci sayfa bekliyor | Yükleme mesajı göründü. Boş gün, kısmi liste veya toplam gösterilmedi. |
| İkinci sayfa HTTP 503 döndürdü | Hata ve Tekrar dene düğmesi göründü. Seçili hafta korunarak eksik liste gizlendi. |
| İlk tekrarda sayfalar arasında aynı ödev kimliği geldi | Hatalı sonuç reddedildi. Yeniden deneme seçeneği korundu. |
| İkinci tekrarda geçerli yanıt geldi | 14–20 Aralık haftasında toplam 501 oldu. 501 ayrı başlık beklenen listeyle sırayla eşleşti ve hata mesajı kalktı. |

İki kademede de her deneme 0 ve 500 başlangıç konumlarını sırayla istedi. Önceki denemenin satırları yeni sonuca eklenmedi. Tarayıcı hatası veya yazma isteği oluşmadı.

Yerelde iki Chromium senaryosu ve dört dosyada 36 ilgili test geçti. SQL çalıştırılmadı. Gerçek öğrenci verisi kullanılmadı. Sırada 221 var.
