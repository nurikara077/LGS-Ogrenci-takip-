# 234 · Yalıtılmış tarayıcı ve SQL kontrolleri

2 Ocak 2027 · [İş akışı](../.github/workflows/isolated-234.yml) staging dalına gönderimlerde ve çekme isteklerinde iki bağımsız iş çalıştırır. Her iş Node 24 ve npm ci kullanır. Uzak veritabanı, gerçek hesap veya servis anahtarı gerekmez.

| Kontrol | Geçti | Atlandı | Başarısız |
| --- | ---: | ---: | ---: |
| Tarayıcı | 19 | 5 | 0 |
| SQL | 7 | 0 | 0 |

Yerel sonuçlar ve [GitHub Actions](https://github.com/nurikara077/LGS-Ogrenci-takip-/actions/runs/53271794071) sonuçları eşleşti. [Genel CI](https://github.com/nurikara077/LGS-Ogrenci-takip-/actions/runs/53271793922) ayrıca birim testlerini, tip kontrolünü ve derlemeyi çalıştırır.

## Tekrar çalıştırma

- Tarayıcı için Chromium kurulu ortamda `npm run test:e2e` çalıştır. CI, Chrome ile 127.0.0.1 üzerinde LOCAL_STORAGE derlemesini açar. [Raporlayıcı](../scripts/report-e2e-234.mjs) sonuç JSON dosyasını okuyup adım özetine yazar. Beş test Supabase sağlayıcılı ayrı derleme gerektiriyor. Bunlar hesap sıfırlama, iki ilk giriş ve çıkış seçeneği ile öğrenci geçmişi okunamadığında kilitleme ve yeniden deneme senaryolarıdır.
- SQL için `npm run test:sql` çalıştır. [Çalıştırıcı](../scripts/run-sql-234.mjs) yalnızca 195, 196, 198, 200, 202, 214 ve 215 senaryolarını ayrı süreçlerde PGlite üzerinde çalıştırır. Süre sınırı senaryo başına 120 saniyedir. Çıkış kodu 77 atlama sayılır. Bu testler uzak şemayı doğrulamaz.

Her iki işte de hata veya hiç geçen test olmaması işi başarısız kılar. Geçici örneklerle yedi raporlama kontrolü geçti. Her iki işte karma hata, tümünün atlanması ve kısmi atlama denendi. Tarayıcı raporunun eksik olması da hata verdi.
