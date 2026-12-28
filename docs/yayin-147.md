# 147 · Yayın denetimi

28 Aralık 2026 · Koşullu yayın ve kısa kesinti onaylandı. Kullanıcı yayın, yedek ve özel destek sorumluluğunu ve yönetici erişimini teyit etti. Teknik geçiş ve geri dönüş Codex tarafından yürütülüyor.

## İlk karşılaştırma

GitHub main ve Vercel canlı e2d01d1, staging ve test adresi fc02668 READY. Dal geçmişi 4 ve 105 ayrı commit içeriyordu. Yerel birleşim 6d3c481 ile test edilen dosya ağacı aynı. Zorlamasız çift dal gönderim provası geçti.

[Son yedek](son-yedek-146.md) için 4/4 özet ve anahtarla bütünlük doğrulandı. 51 tablonun 5.678 satırı ve 91.316 baytlık tek PDF eşleşti. 202 işlevin tanımı ve sahibi, 526 sütunun tipi ve zorunluluğu, 2.780 etkin ve 11 sütun izni eşleşti. postgres yürütücüsü süper kullanıcı değil. İki şemada oluşturma yetkisi var. Rol devri gerekmiyor. 074 işareti yok, iki koruma mevcut. 115 kabulü aynı on geçmiş aktarımla sınırlı.

[Beşinci düzeltmeyi koruyan geri dönüş](geri-donus-paketi-146.md) kullanılmalı. Tam dönüşte 42501 riski sürüyor. Yeni karar işareti veya izin sapmasında geri dönüş durmalı. Eski yedekle yeni kayıtları ezme.

## Bakım

Vercel bağlantısı projeyi bulamadı. Doğrulanan tarhan2 hesabında CLI etkileşimli proje adı istiyor. Duraklatma doğrulanmadan canlı SQL veya dal gönderimi yapılmadı.
