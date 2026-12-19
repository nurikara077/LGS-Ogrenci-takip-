# Tarhan360 kaynak karşılaştırması

Çalışma dalı `integration/reconcile-tarhan360`. Bu sürüm yayın için hazır değildir.
`main` ve `staging` güncellenmedi. İncelenen iki Vercel yayınının dosya kimlikleri
`scripts/recover-vercel.py` içinde sabitlenmiştir.

## Kapsam

- 66764df, #102 ve #103 üzerine #88, #90 ve #91'in güncel akışa uyarlanmış uyarılarını ekler.
- Oturum dalındaki değişiklikler kademe oturumlarını ayrı tutacak şekilde uyarlandı.
  Normal oturumlar için auth_sessions tablosu gerekir. SQL dosyası çalıştırılmadı.
  Önce ayrı test veritabanında giriş, çıkış, parola değişimi ve eski oturumların geçersizliği sınanmalıdır.
  #73 ilk parola çalışması ayrıca incelenmelidir.
- Canlıdan içerik kimliği doğrulanan altı dosya geri alındı. Öğrenci ve öğretmen listeleri
  göreve test verileri eklendiğinde ilerleme gösterir. Test atama, teslim ve Limit katalog
  sunucu işlemlerinin tamamı kurtarılmadan bu işlevler kullanıma açılmamalıdır.
- src ve api içindeki .ts, .tsx, .js ve .css dosyaları karşılaştırıldı. Adında .test. geçenler
  hariç tutuldu. Dosya farkı tek başına özellik kaybını göstermez. Kalan 21 canlı ve 60 test
  dosyası ayrı karşılaştırılmalıdır. İki liste bazı ortak yollar içerir.

## Eksik kaynakların alınması

Python 3 ile yerel terminalde `python3 scripts/recover-vercel.py --test` çalıştırılır.
Windows'ta `py scripts/recover-vercel.py --test` kullanılabilir.
Yalnızca canlı dosyalar için --test seçeneğini kaldırın. Vercel anahtarını yalnızca
yerel gizli giriş istemine yazın. Anahtarı sohbet, dosya veya Git geçmişine eklemeyin.
Araç Vercel API üzerinden salt okunur isteklerle kaynakları alır, her dosyanın içerik
kimliğini doğrular ve yerel ZIP dosyaları oluşturur. Mevcut dosyaların üzerine yazmaz.
Arşivleri özel tutun, paylaşmadan önce gizli bilgi ve kişisel veri açısından inceleyin.
Dosyaları doğrudan çalışma dizinine açmayın. Önce canlı sürümü main ile, ardından
test sürümünü canlı ve bu dal ile karşılaştırın. Kademe yetkilerini ve yeni oturum
denetimlerini koruyarak dosya bazında birleştirin.
