# Ortak veritabanı geçiş provası

> **Tarihsel kayıt · 21 Aralık 2026 güncellemesi** — Bu prova yalnızca yalıtılmış kopya içindir. 20 Aralık geçişinin uygulama kaydı aşağıdaki veritabanı günlüğündedir. [Proje durumu](../../PROJECT_STATUS.md) · [Veritabanı kaydı](../../DATABASE_CHANGES.md) · [Yayın prosedürü](../../DEPLOYMENT.md)


Hedef, kademe ve okul portalı bulunan test şemasının yalıtılmış kopyasıdır. Başlangıç noktası b4b34f6 arşividir. Uygulama, Vercel ayarları ve otomatik Supabase geçiş dizini değişmez. Bu paket canlıda veya test sunucusunda çalıştırılmamalıdır.

## Kararlar

| Alan | Hedef ve aktarım kuralı |
| --- | --- |
| Haftalık plan | API için created_by_teacher_id, start_date, end_date ve title korunur. Eski teacher_id, week_start_date, week_end_date sırasıyla bu ilk üç alana aktarılır. status ayrı saklanır. Başlık için boş metin kullanılır. Eski kimlik ve zamanlar korunur. Öğretmeni veya bitişi boş kayıtlar inceleme gerektirir. |
| Ödev | task_date planlanan gün olarak kalır. assigned_date ve control_date ayrı tarih alanlarıdır. Eski test kayıtlarında bilinmeyen tarihler boş kalır. Yeni kayıtta atama günü varsayılan olarak işlem günüdür. Plan bağlantısı kurum, kademe ve öğrenciyle birlikte doğrulanır. |
| Ödev işlevleri | Beş limit_8a_homework işlevi canlı arşivinden özgün adları ve 8-A kısıtlarıyla alınır. test_homework çağrıları ayrıca korunur. API'nin kademe seçim bayrağına bağlı yönlendirmesi değiştirilmez. |
| Sınav | Canlıdaki normalizasyon ve SHA-256 hesabı kullanılır. Benzersizlik kurum ve kademe kapsamındadır. Mevcut satırlar sıra numarasına göre okunur. Yeni aktarım başlığı ve sonuç satırları aynı işlemde yazılmalıdır. Ertelenen tetikleyici kayıt sonunda özeti hesaplar. Boş veya yinelenen aktarım işlemi durdurur. |
| Oturum | Standart oturumlar mevcut auth_sessions tablosunu, okul portalı kendi dört RPC işlevini kullanır. Aktif oturumlar taşınmaz. Eksik tablo, kapalı RLS veya uygunsuz API izinleri provayı durdurur. |
| Kademe | Mevcut education_level türü ve user_education_level_access korunur. Eski planlarda doğrulanmış kademe açıkça verilmelidir. Öğretmen ve öğrencinin kurum ve kademesi eşleşmelidir. Yeni erişim yetkisi verilmez. |

## Tekrarlanabilir yerel test

Bu dizinde Python 3 ve Node.js ile çalıştırın. Deneme yalnızca bellekte PostgreSQL kullanır. Uzak bağlantı bilgisi gerektirmez.

```sh
tmpdir=$(mktemp -d)
npm install --prefix "$tmpdir" --no-audit --no-fund @electric-sql/pglite@0.6.3
cp check.mjs "$tmpdir/"
node "$tmpdir/check.mjs"
```

`python3 build.py` tek işlem içinde çalışacak SQL metnini standart çıktıya yazar. Metin ROLLBACK ile biter. Tekrar üretirken arşivdeki altı işlevi ismen seçer. common.sql tek başına çalıştırılmaz. Eski plan dönüşümünü denemek için aynı işlemde ROLLBACK öncesi pg_temp.import_plan kullanılabilir. Geçici işlev kaynak veritabanına bağlanmaz.

## Yayına geçmeden önce

- Ön kontrol on RPC imzasını ve rollerini doğrular. Bellekte bu on bağımlılık sahte işlevlerdir. Gerçek portal oturumları ve iki ödev yolunun yazma, teslim, onay ve geri alma akışları ayrıca sınanmalıdır.
- Kaynakta ve hedefte aynı kimlikle bulunan kayıtları karşılaştırın. Tarih, durum, kurum veya kademe uyuşmazlıklarını otomatik düzeltmeyin. Arşivde olmayan rol, eklenti, tetikleyici ve mevcut eşdeğer indeksleri tam şema kopyasında inceleyin.
- Düzeltilmiş sınav satırlarından tekrar üretilen özet ilk yüklemeyle farklı olabilir. Özgün özetlerle karşılaştırmadan veri taşımayın. Mükerrer yükleme hatasının API'ye dönüşünü, erişim politikalarını ve tetikleyici sahibinin yetkilerini doğrulayın.
- Toplu veri aktarımı, otomatik kurulum ve kalıcı değişiklik bu paketin kapsamı dışındadır. Kopyada hem kısıtların hem de uygulama akışlarının doğrulanması gerekir.
