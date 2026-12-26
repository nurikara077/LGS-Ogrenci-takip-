# 083 · Öğrenci kartlarının görsel kontrolü

## 26 Aralık 2026 · Sabit test adresi ve Cline karşılaştırması

**Öneri** — Mevcut öğrenci portalını koru. Haftalık ve genel onay oranları ile bekleyen ve geciken ödevler birlikte görülebiliyor. Cline daha kısa bir özet ve açıklamalı kısayollar sunuyor. Özellikle küçük telefonlarda kısayollara daha erken ulaşılabiliyor. Tasarım değiştirilmedi.

[Staging 42b48fc](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/42b48fcf21a569f0101c3148b404affb02901e50) için GitHub dağıtım kimliği ile [sabit test adresinde](https://lgs-ogrenci-takip-staging.vercel.app) hazır olan Vercel dağıtımı eşleşti. Chrome’da yayımlanmış arayüz yüklendi. API yanıtları sentetik olarak sağlandı. Ortaokul örneğinde haftalık ve genel ilerleme doluydu. Lise örneğinde hafta boştu. Fark, içerik yüksekliğinden kaynaklanıyor. Gerçek öğrenci hesabı, veritabanı ve canlı kullanılmadı.

Ödevlerim kartı ve altındaki üç kısayol ölçüldü. Üst gezinme sekmesi sayılmadı. Hücrelerde ilk ekranda bütünüyle görünen kart sayısı ve son kartın sayfa başından itibaren alt kenarı yer alıyor.

| Chrome görünümü | Ortaokul · dolu hafta | Lise · boş hafta | Cline · örnek veri |
| --- | --- | --- | --- |
| 375 × 812 | 2/4 · 949 px | 3/4 · 873 px | 3/4 · 827 px |
| 768 × 1024 | 4/4 · 565 px | 4/4 · 565 px | 4/4 · 573 px |
| 1440 × 900 | 4/4 · 565 px | 4/4 · 565 px | 4/4 · 695 px |

- Telefonda her iki düzen de tek sütun. Son kartı tam görmek için sırasıyla 137, 61 ve 15 piksel aşağı kaydırmak gerekiyor. Kartlarda kırpılma veya çakışma, sayfada yatay taşma görülmedi.
- Tablet ve masaüstünde ödev kartı tam genişlikte, altındaki üç kısayol yan yana. Masaüstünde Cline özeti 334, staging özeti 203 pikselden başlıyor. Staging altta sınav sayacı ve yaklaşan ödevlere de yer veriyor.
- Kart içerikleri farklı. Cline örneği Performansım, güncel portal Çalışmalarım kısayolunu içeriyor. Ayrı bir deneyde Cline verisini staging ortak HomeTileGrid bileşenine vermek telefonda iki sütun oluşturdu. Öğrenci portalı bu bileşeni kullanmadığından bu deney tabloya alınmadı.

### Yedi önizleme

[Cline 392f20d](https://github.com/nurikara077/LGS-Ogrenci-takip-/tree/392f20d269acb5898024e3875bcf277c7914550c/preview) içindeki dosyaların tamamı [084 sağlama listesi](onizleme-084.sha256) ile eşleşti. index.html giriş noktası, home.tsx sabit örnek ve ana-sayfa.html bağımsız HTML arşivi olarak incelendi. Arşiv ve Cline bileşeni üç genişlikte aynı kart konumlarını verdi. Dört PNG görsel olarak incelendi. ana-sayfa 1585 × 1000, mobil-375 375 × 952, tablet-768 753 × 1024, masaustu-1440 1425 × 900 piksel. Karşılaştırmada yeniden ölçülen CSS boyutları kullanıldı.

Ad içeren görseller yerelde tutuldu. [084 arşiv kararı](arsiv-excel-084.md) korundu. Bu adımda uygulama kodu değişmedi. Tam test paketi, fiziksel cihaz ve gerçek oturum testi yapılmadı.

## 24 Aralık 2026 · Önceki inceleme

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

Uygulama değişmedi. Arşiv ve Excel girdisi kararı daha sonra [084](arsiv-excel-084.md) ile kaydedildi. Bu inceleme silme veya yayın onayı vermez.
