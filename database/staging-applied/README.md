# Staging üzerinde uygulanan değişiklikler

Bu dosyalar lgs-takip-staging projesinin Supabase geçiş geçmişindeki sürüm numaralarıyla saklanır. Yeniden çalıştırmayın. Otomatik geçiş dizini dışında tutulur.

- Haftalık planın eski adları salt okunur üretilmiş sütunlardır. Tarihçesi bilinmeyen eski ödev ve hesap alanları boş kalır.
- Beş Limit 8-A işlevi service_role üzerinden çağrılır.
- Sınav içerik özeti yalnızca yeni aktarımlarda işlem sonunda hesaplanır. Eski beş aktarıma geriye dönük işlem uygulanmadı.

- 007 · Dört sınav işlevinin arama yolu sabitlendi. [Salt okunur kontrol](../../tests/sql/staging-exam-search-path.sql)

Komşu reconcile klasöründeki yerel prova farklı bir taslaktır. Bu ortamda hangi değişikliklerin uygulandığı için buradaki dosyaları esas alın.
