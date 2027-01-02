# 225–232 · Kapanış kontrolleri

2 Ocak 2027 · [Görev listesi](../TASKS.md#plan-212) · [Kontrol edilen sürüm](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/23bf25a02bc9c43f4ed8e9a770876d40e8e3a3db)

| Görev | Kabul ölçütü ve sonuç |
| --- | --- |
| [225 · Ödevler](odev-durumlari-225.md) | 10 satırda 5 teslimin 2’si onaylı, 3’ü kontrol bekliyor. Diğer 5 satırın 3’ü aktif, 2’si gecikmiş. Reddedilenler ikinci kez sayılmıyor. Karma pakette filtreyle eşleşen parçalar gösteriliyor. |
| [226 · Kitap arama](kaynak-arama-226.md) | Türkçe harfler, benzer adlar ve yayınevi sınandı. Yalnız izinli kitaplar aranıyor. Arama temizlenince sınıf ve ders korunuyor. Veri sözleşmesinde ayrı yazar alanı yok. |
| [227 · Adaşlar](adas-ogrenci-227.md) | Sınıf ve şube, gerektiğinde maskeli numara kullanılıyor. Ayrıştırılamayan adaylar otomatik kayda gitmiyor. |
| [228 · Büyük sınav](buyuk-sinav-inceleme-228.md) | 500 satır ve 1.000 adayla kapalı seçicide 0, açık seçicide en fazla 25 seçenek doğrulandı. Filtre ve sayfa değişiminde eşleştirme korundu. |
| [229 · LGS aktarımı](lgs-aktarim-229.md) | Sentetik PDF ve XLSX dosyalarının düzeltilmiş sonuçları sırasıyla 6/1 ve 31/6 doğru/yanlış olarak okundu. Tekrar aktarımda dosya başına tek sonuç kaldı. SQLite test deposu kullanıldı. |
| [230 · Raporlar](yonetici-raporlari-230.md) | Eksik dizin, boş sınıf ve kayıtlı sıfır ayrıldı. İzinli satırların bağımsız hesabı ortaokulda %100, lisede %0, birlikte %50 verdi. |
| [231 · Kurtarma](kurtarma-231.md) | On eski aktarımın ortak kanıt açığı ve karar yolu belgelendi. Kaynak eksikken tam başarı engellendi. Sentetik provada 5/5 test geçti. |
| [232 · Klavye](klavye-232.md) | Üç rolde altı pencere, 320 ve 768 px, %200 kök yazı boyutunda 12 senaryo. Tab, Shift+Tab, Escape, odağın dönüşü ve işlem düğmelerinin erişilebilirliği sınandı. |

## Sınırlar

225’te eski haftalık sorgu ham tamamlanma işaretini kullanıyor. Çelişkili tarihsel kayıtlarda durum temelli gecikme sayısıyla farklılaşabilir. 231’in kapanışı yalnızca kurtarma sınırının doğrulanmasını kapsıyor. On aktarımın kaynak türü bilinmiyor ve LIMITED (2) geçerli. 151 harici yedek, 210 fiziksel cihaz, kullanıcı kabulü ve 211 yayın kararı ayrı izleniyor. Gerçek hesap, canlı sistem ve uzak veritabanı kullanılmadı.

## Test kanıtı

Node 24 ile 8 Vitest dosyasında 24/24, kapsam geçişlerindeki iki hedefli Chrome testinde 2/2 ve kurtarma testinde 5/5 geçti. Toplam 31 kontrol. Kapsam geçişlerinin diğer 63 testi bu yerel filtreye dahil değildi. [Ortak CI turu](https://github.com/nurikara077/LGS-Ogrenci-takip-/actions/runs/53269888352) 224 dosyada 2.130 test, tip denetimi ve derlemeyi geçti. Bu sonuç 226–232 raporlarındaki önceki test ve derleme bekleme kayıtlarını günceller.
