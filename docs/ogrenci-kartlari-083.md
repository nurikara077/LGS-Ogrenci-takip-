# 083 · Öğrenci kartlarının görsel kontrolü

24 Aralık 2026 · [Staging 43d5cf1](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/43d5cf115dc6e756f5199dc86245d89e27cecc6a) · Dokuz görünüm kontrol edildi. [058 incelemesinde](kod-taramasi-058.md) açık kalan görsel kontrol tamamlandı.

## Sonuç

Mevcut kart düzenini korumayı öneriyorum. Telefonda her öğrenci menüsü tek sütun. Eski ortak kart stilini taşımaya veya sayfanın tamamını dikey ortalamaya ihtiyaç görülmedi. Üstte başlık ve ödev özeti, altında kısayollar yer alıyor.

| Ekran | 375 px | 768 px | 1440 px | En kısa kısayol kartı |
| --- | --- | --- | --- | --- |
| [Ortaokul portalı](../src/components/student/StudentSchoolPortal.tsx) | 1 sütun | 3 sütun | 3 sütun | 58 px |
| Lise portalı | 1 sütun | 3 sütun | 3 sütun | 58 px |
| [Öğrenci menüsü](../src/components/student/StudentDashboard.tsx) | 1 sütun | 2 sütun | 3 sütun | 132,6 px telefonda, diğerlerinde 160 px |

- Üç görünümün her birinde üç kısayol var. Dokuz senaryoda 27 kısayolda taşma veya kartların birbirini örtmesi saptanmadı. Başlıklar, simgeler ve düğmeler okunuyor.
- İki kademede [haftalık ve genel ilerleme](../src/components/student/StudentProgress.tsx) telefonda alt alta, diğer genişliklerde yan yana. Örnek yüzde değerleri ve durum metinleri kart içinde kaldı. Dar ekranda durum satırı bölünüyor. Üst sekme şeridi yatay kaydırılabiliyor.
- Diğer öğrenci menüsünde 768 px genişlikte Performansım ikinci satırda sola hizalı. Telefonda görev özetindeki bazı başlıklar iki satıra geçtiği için sayılar aynı hizada değil. İçerik kaybı yok. Uzun sayfada alt kartlara dikey kaydırmayla ulaşılıyor.

## Kapsam ve yöntem

Chrome içinde 375, 768 ve 1440 CSS pikseli genişliğinde, 1600 piksel yüksekliğinde ayrı çerçeveler kullanıldı. Ekran görüntüleri incelendi. Kısayolların konumu, yüksekliği, kesişimi ve içerik boyutları ölçüldü. Karşılaştırma için geniş çerçeveler yerleşimden sonra ölçeklendi.

Staging bileşenleri ve 058 çalışmasında derlenen stiller yalıtılmış önizlemede kullanıldı. [Örnek kullanıcı](../src/dev/studentDashboardPreviewContext.ts) ve sentetik ortaokul/lise yanıtlarıyla çalışıldı. Bildirim ve sunucu çağrıları devre dışıydı. İlerleme değerleri görsel örnektir. Oturum, gerçek veri, tıklama akışları ve dağıtım tekrar sınanmadı. Canlıya ve veritabanlarına erişilmedi.

Uygulama değişmedi. [058](oturum-devri-058.md) kapsamında eski önizlemelerin arşivlenmesi ve alternatif Excel girdisi kararı bekliyor. Bu inceleme silme veya yayın onayı vermez.
