# 160 · Tamamlanan görevler

29 Aralık 2026 · Yerel staging · 4b7f2bc üzerinde çalışma ağacı

## Kapsam

Öğrenci ana sayfasında Tamamlanan görevler kartı Ödevler → Öğretmen onaylı listesini açar. Eski LGS kuralı ve Tarhan360 genel ilerleme hesabı korunur.

| Kayıt | Kart | Onay bekleyen sayı |
|---|---|---|
| Öğretmen onaylı (VERIFIED) | Dahil | Hariç |
| Teslim edilmiş veya geç tamamlanmış, henüz onaysız | Hariç | Dahil |
| Reddedilmiş, geleceğe atanmış veya teslim edilmemiş açık görev | Hariç | Hariç |

Bugüne kadar atanan paket parçaları tek tek değerlendirilir. Var olan Tamamlanan filtresi tamamlanmış işaretli ödev ve paketleri gruplar. Bu filtre onay bekleyen teslimleri de gösterebilir. Bu nedenle satır sayısı karttan farklı olabilir.

StudentSchoolPortal.tsx içindeki kart, progress.overall.approved ve review değerlerini kullanır. Özet yoksa yalnızca tüm ayrıntılar eldeyken aynı kuralla sayım yapılır. Eksik veride toplam yerine çizgi gösterilir. Açılan listede en son 500 ödevden gösterilebilen onaylı satır sayısı toplamdan farklıysa açıklama yer alır.

## Doğrulama

- scope-transitions-133.browser.test.ts içine eklenen senaryoda bir onay, iki bekleyen teslim, reddedilmiş teslim, açık görev, gelecekteki onay ve boş liste denendi. 501 kayıtlı örnekte toplam 2, görünür onaylı satır 1 olarak doğrulandı.
- İlk testte kartın erişilebilir adı eşleşmedi. Açık etiket eklendi. Son turda 9 dosyada 61 ilgili test geçti. TypeScript ve Vite ön yüz derlemesi geçti. Tam regresyon paketi çalıştırılmadı.
- Chromium 156 ile ortaokul ve lise için 320, 390, 768 ve 1440 px denendi. Sekiz görünümde kart 1, listede 1 satır. Tümünü gör çalıştı. Ana sayfada yatay taşma, konsol veya sayfa hatası görülmedi.
- Yalnız yerel sentetik veriler kullanıldı. Kalıcı veri, yayın veya canlı sistem değişikliği yok. Sıradaki görev 161.
