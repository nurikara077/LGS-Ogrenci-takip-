# 165 · Performansım kartı

29 Aralık 2026 · Yerel staging · 4b7f2bc üzerindeki çalışma ağacı

## Kapsam

StudentSchoolPortal.tsx içinde Performansım kartı, mevcut Çalışmalarım kartı ve Sınavlar menü bağlantısı ile birlikte kullanılabilir. Performansım, Çalışmalarım ekranının başındaki özeti açar. Bağımsız performans ekranı 166 görevidir.

- Rozette bugüne kadar öğretmenin onayladığı görev sayısı gösterilir. 160 görevinin hesabı kullanılır. Onay bekleyen teslimler dahil edilmez. Toplam alınamazsa çizgi görünür.
- Günlük satırda seçili öğrenci profili için okul tarihine eşit çalışma kayıtlarının sayısı, toplam dakikası ve toplam soru sayısı yer alır. Ödev hedefleri ve sınav sonuçları eklenmez.
- Kayıt yoksa günlük sayılar sıfırdır. Geçmiş en yeni 300 kayıtla sınırlıdır. Günün kayıtları bu sınırda kesilebiliyorsa “Son 300 kayıtta bugün” ifadesi kullanılır.

## Yerel doğrulama

- scope-transitions-133.browser.test.ts içinde onaylı ve onay bekleyen görevler, iki günlük çalışma verisi, boş gün ve 301 kayıt kontrol edildi. 11 dosyada 72 ilgili test geçti. TypeScript ve Vite ön yüz derlemesi geçti. Tam regresyon paketi çalıştırılmadı.
- Chromium 156 ile 320, 390, 768 ve 1440 px genişliklerde ortaokul ve lise profilleri için boş ve dolu toplam 16 görünüm sınandı. Performansım, Çalışmalarım ve Sınavlar erişimi doğrulandı. Yatay taşma, konsol veya sayfa hatası görülmedi.
- Dolu örnekte 1 onaylı görev, 2 çalışma, 25 dakika ve 32 soru görüntülendi. Bir önceki günün 30 dakika ve 45 sorusu geçmişte kaldı.
- Yalnızca yerel sentetik veriler kullanıldı. Kalıcı veritabanına veya canlı sisteme bağlanılmadı. Sırada 166 var.
