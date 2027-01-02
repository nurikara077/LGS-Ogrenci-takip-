# 230 · Yönetici raporlarında veri kapsamı

Kademe filtresi yalnızca birden fazla kademeye erişimi olan yöneticiye açılır. Kademe değişimi sınıf seçimini temizler. Kayıtlı sıfır soru ile çalışma kaydı bulunmaması ayrılır. Öğrencisiz sınıfta özet kartları gizlenir. Genel Bakış, sınıf boşsa “Sınıf boş”, öğrencisi olup ödevi yoksa “Ödev yok” gösterir. Eksik dizinde toplamlar gizlenir ve yeniden deneme sunulur.

## Bağımsız kontrol

[Chromium senaryosu](../src/tests/admin-shortcuts-201.browser.test.ts) uygulamanın hesaplama işlevlerini kullanmadan izinli satırları ayrı toplar ve rapor kartlarıyla karşılaştırır. Başka kuruma ait öğrenci ve izin listesi dışındaki görev hesap dışıdır.

| Filtre | Hedef soru | Çözülen | Dakika | Tamamlanan / toplam | Oran |
|---|---:|---:|---:|---:|---:|
| Ortaokul | 20 | 12 | 45 | 1 / 1 | %100 |
| Lise | 40 | 0 | 0 | 0 / 1 | %0 |
| Tüm kademeler | 60 | 12 | 45 | 1 / 2 | %50 |

[İlk CI çalışmasında](https://github.com/nurikara077/LGS-Ogrenci-takip-/actions/runs/53264941039) tablodaki değerler tarayıcıda doğrulandı. 2.129 test geçti. Ardından görülen profil türü hatası için haritanın anahtar ve değer türleri açıkça belirtildi. Tarayıcı kontrolü sentetik veriler ve benzetilmiş API yanıtları kullanır. Boş sınıf, eksik dizin yanıtı ve yeniden deneme de sınanır. Gerçek kurum kayıtları okunmaz.

[2 Ocak 2027 · Kapanış kontrolü](kapanis-225-232.md) · Kabul ölçütleri doğrulandı.
