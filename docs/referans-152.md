# 152 · Karşılaştırma sürümleri ve temiz başlangıç

29 Aralık 2026 · Tamamlandı · [Plan](../TASKS.md#plan-152)

| Referans | Commit | Git ağaç kimliği |
| --- | --- | --- |
| 30 Kasım 2026 · LGS | d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc | af89f0effb0e487e52a25da2f7e3749d6aaa78c5 |
| 29 Aralık 2026 · Tarhan360 | 4b7f2bc5624d0d2244dbe18c43f78d7bfe87e1ab | c5df301fd52c3963facd1e81a7e841a2d08215e2 |

## Doğrulama

- Belge düzenlemesinden önce `git status -sb` yalnızca `## staging...origin/staging` gösterdi. İzlenen değişiklik veya izlenmeyen dosya yoktu.
- HEAD, origin/staging ve `git ls-remote origin refs/heads/staging` aynı 4b7f2bc sürümünü gösterdi. Karşılaştırmada dalın değişen ucu yerine yukarıdaki kimlikleri kullan.
- `git merge-base --is-ancestor d69f0cf 4b7f2bc` çıkış kodu 0. src altında 183 dosyada 11.782 satır eklendi ve 2.085 satır silindi. Bu sayılar işlev kaybı ölçüsü değildir.
- Dal veya etiket oluşturulmadı. Test ve canlı sitelere, veritabanlarına erişilmedi. Uygulama testi ve dağıtım yapılmadı.

## Sonraki adım

153 için rol, kademe, giriş yolu, ekran, işlem, beklenen sonuç ve kanıt sütunlarını kullan. 154’te güncel eski arayüz ile kademe portalını ayrı değerlendir. [151](harici-151.md) harici kopya doğrulaması bekliyor.
