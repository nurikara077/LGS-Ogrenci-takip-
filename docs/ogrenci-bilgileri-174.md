# 174 · Öğrenci bilgileri ve iletişim izinleri

30 Aralık 2026 · Yerel doğrulama

Öğrencilerim → Öğrenci detayı ekranında okul için kayıtlı kurum adı, sınıf ve öğrenci numarası gösterilir. Öğrenci numarası metin olarak kalır. Örneğin 0017 değeri 17 biçimine dönüşmez. Eksik alanlar “Belirtilmemiş” olarak gösterilir.

## Erişim kuralları

- Sunucu öğretmen ve kurum kimliğini oturumdan alır. Detay isteğinde seçili öğrenci, kademenin güncel yetkili listesinde bulunmalıdır. Mevcut 500 kişilik liste sınırı geçerlidir.
- Öğrenci ataması iletişim paylaşım izni vermez. Yeni özel tabloda kurum, öğretmen kullanıcı kimliği, öğrenci ve kademe aynı olmalıdır. allow_phone yalnızca öğrenci telefonuna, allow_parent_phone yalnızca veli telefonuna izin verir.
- İzin yoksa ilgili numara SQL yanıtına eklenmez. İzinli fakat boş alanlar gösterilmez. E-posta ve yönetici notları aktarılmaz. Normal liste sorgusu iletişim bilgisi içermez.
- Listeye dönüşte, rapor ve sınav geçişlerinde detay temizlenir. Yeni seçim yüklenirken önceki kayıt gösterilmez. Yenileme, geçerli seçimin yetkisini yeniden doğrular.

## Doğrulama

- Yerel tarayıcıda 390 piksel genişlikte ikinci öğrencinin yanıtı bekletildi. İlk öğrencinin kurum, numara ve telefon bilgileri bekleme sırasında ve ikinci yanıttan sonra görünmedi. İkinci öğrencide yalnızca izinli veli telefonu gösterildi.
- Geçici PGlite veritabanında gerçek liste ve detay SQL işlevleri, sentetik tablolar ve örnek kademe erişimi ile sınandı. İzinsiz kayıt, başka öğretmen veya kademe izni, yalnızca öğrenci telefonu, yalnızca veli telefonu ve kaldırılmış atama kontrolleri geçti.
- Beş dosyada 60 hedefli test, yerel derleme ve tip kontrolü geçti. Tüm proje testleri çalıştırılmadı.

## Uygulama durumu

[SQL değişikliği](../supabase/migrations/20261230113000_teacher_student_detail.sql) yalnızca geçici veritabanında denendi. Hedef veritabanına uygulanmadı. Yeni sorgu kurulu değilse PGRST202 yanıtında mevcut temel detay görünümü korunur. İzin tablosu boş başlar. Bu görevde izin yönetim ekranı eklenmedi ve gerçek izin verilmedi. Canlı erişim ve yayın yapılmadı.

Sıradaki 175. görev Kaynak Ata kısayoludur.
