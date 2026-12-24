# 084 · Öğrenci önizlemeleri ve Excel test girdisi

24 Aralık 2026 · Staging aef3595. [083](ogrenci-kartlari-083.md) sonrasında mevcut öğrenci düzeni korunuyor. İki kaynak dalın GitHub uçları kontrol edildi. Dal silinmedi.

## Önizleme arşivi

[Kaynak dizin](https://github.com/nurikara077/LGS-Ogrenci-takip-/tree/392f20d269acb5898024e3875bcf277c7914550c/preview) için Git ağaç kimliği `1b781e6dfb3c4ac27c81e1007a81ae3d34c19974`. Dört PNG, iki HTML ve bir TSX toplam 2.700.943 bayt. Yerel Git dizininde `archives/preview-084-392f20d2.zip` oluşturuldu. ZIP bütünlüğü, yedi dosyanın Git ile birebir eşleşmesi ve ayrı dizine çıkarılan kopyaların [SHA-256 değerleri](onizleme-084.sha256) doğrulandı.

Önizlemelerde ad bilgisi bulunduğundan içerik staging'e kopyalanmadı. Kaynak dalı koru. Yerel ZIP başka çalışma alanlarına taşınmaz. Sağlama listesi tek başına yedek değildir. Dal silme gündeme gelirse önce erişimi kısıtlı bağımsız yedek ve ayrıca onay gerekir.

Arşivi yeniden oluşturmak ve çalıştırmadan doğrulamak için depo kökünde Bash ile aşağıdaki adımları kullanın.

```bash
set -eu
src=392f20d269acb5898024e3875bcf277c7914550c
git cat-file -e "$src^{commit}" 2>/dev/null || git fetch origin cline/bpqb5dvf
test "$(git rev-parse "$src:preview")" = 1b781e6dfb3c4ac27c81e1007a81ae3d34c19974
dest=$(mktemp -d)
manifest="$PWD/docs/onizleme-084.sha256"
git archive --format=zip -o "$dest/preview.zip" "$src" preview
unzip -q "$dest/preview.zip" -d "$dest/check"
(cd "$dest/check" && sha256sum -c "$manifest")
echo "$dest/preview.zip"
```

## Excel kararı

[Eski değişiklik](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/574b217dd8977c679164dee8edb39091c5c11c6d) yalnızca PR96_TEST_XLSX_PATH ile dosya yolunu seçiyor. Güncel [içe aktarma testi](../e2e/admin-exam-results-import.pw.ts) dosyanın adını, 7.609 bayt boyutunu, türünü, sekiz satırı ve beklenen adları denetliyor. Dosya boyutu doğrulandı. Farklı bir çalışma kitabı geçerli olsa bile bu beklentileri karşılamayabilir. Depoda bu değişkene bağlı otomasyon bulunmadı.

Sabit sentetik girdi, XML ön ekli türevi ve ayrı 18 satırlık senaryo korunuyor. Yol değişkeni eklenmedi. Yeni bir biçim gerektiğinde kendi beklenen sonuçlarıyla ayrı anonim örnek kullanın. Bu karar test kodu ve dosya incelemesine dayanıyor. Tarayıcı yüklemesi ve tam testler tekrarlanmadı. Canlıya veya veritabanlarına erişilmedi.
