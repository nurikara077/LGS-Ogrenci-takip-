# 183 · Kitap kartları

30 Aralık 2026 · Yerel geliştirme

Öğrenci Kaynaklarım ekranı, öğretmen Kaynaklarım listesi ve öğretmenin Öğrencilerim → öğrenci detayı → Kitaplar sekmesi aynı kartı kullanır. Üstte yayınevi ve kitap adı, ardından ders, varsa sınıf ve sayfa aralığı yer alır. İlerleme çubuğu, yüzde, tamamlanan/toplam sayfa ve kalan sayfa birlikte gösterilir. Yayınevi eksikse açıklama görünür. Oran aşağı yuvarlanır ve yalnızca tüm sayfalar bittiğinde Tamamlandı yazılır.

- Öğrencinin arama, test kataloğu, sonuç girişi ve çalışma kaydı işlemleri mevcut akışta kaldı.
- Öğretmenin genel listesinde aralık kitabın sınırlarıdır. Payda, erişilebilen öğrencilere atanan sayfaların toplamıdır. İncele düğmesi katalog ve öğrenci ayrıntılarını açar.
- Öğretmen öğrenci seçtiğinde yalnızca o öğrencinin atanan aralığı gösterilir. Yeni istek önceki yanıtı temizler. Kademe ve öğrenci eşleşmezse liste gösterilmez. En fazla 500 kitap döner.
- Sayılamayan kapsamda yüzde gösterilmez. Geçerli atama ve hiç çalışma yoksa ilerleme %0 olur. Sayfa ilerlemesi ödev onayı veya test sayısından bağımsızdır.

## Veri ve geri dönüş

[SQL dosyası](../supabase/migrations/20261230230000_teacher_book_cards.sql) tablo değiştirmez. API oturumdaki kurum ve öğretmeni kullanır. Yeni işlev mevcut kademe, öğrenci ve kaynak izinlerini uygular. Genel listede işlev bulunamazsa (PGRST202) eski listeye dönülür. Kişisel sekme genel listeyi kullanmaz.

Yayın yapılmadı. Gelecekte önce bağımlı izin işlevleri ve SQL, sonra API ve arayüz doğrulanmalı. Geri dönüşte önce önceki arayüz ve API sürümüne dönülür. Ardından gerekirse önce public.education_teacher_book_cards, sonra education_private.teacher_book_cards kaldırılır. İkisinin de imzası (text,text,public.education_level,text).

## Yerel kontroller

- Bellek içi PGlite, sentetik izinler ve kayıtlar. 11–30 aralığında 1–13 ve 12–15 birleşince 5/20, ikinci öğrenci eklenince 10/40 bulundu. Silinmiş satır sayılmadı. Yetkisiz öğretmen için kişisel istek 42501, genel liste boş döndü.
- Yerel seçili test grubu 21 dosyada 165/165 geçti. Oturum, başka öğrenci yanıtının reddi, kitap özeti, kişisel ve toplam ilerleme denetlendi.
- Derlenmiş CSS ile öğretmen öğrenci detayındaki Kitaplar sekmesi 320, 390, 768 ve 1440 pikselde yatay taşma olmadan açıldı (4/4). Vite derlemesi ve TypeScript kontrolü geçti.
- Gerçek veritabanı, uzak ortamlar ve canlı sistem kullanılmadı. Tüm uygulama testleri veya gerçek kurum verileriyle uçtan uca doğrulama yapılmadı.
