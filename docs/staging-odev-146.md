# 146 · Staging ödev işlemleri

28 Aralık 2026 · [Test sitesi](https://lgs-ogrenci-takip-staging.vercel.app) · Vercel staging [b6579fe](https://github.com/nurikara077/LGS-Ogrenci-takip-/commit/b6579fe08515d2c274004eed24d0722fd7eea320) READY. Canlıya erişilmedi.

## SQL ve veri kontrolü

Kullanıcı onayıyla yalnız lgs-takip-staging üzerinde [20261228123845](../database/reconcile/20261228123845_staging_homework.sql) uygulandı. Supabase geçmişindeki sürüm 20261228103926, ad staging_homework_146_20261228123845. Yazma rolü postgres. Dört özel işlevde oluşturma, teslim, yönetim ve onay çağrıları mevcut public.education_assessment_rpc girişine yönlendirildi. Çağrı hedefi eski haline çevrilerek hesaplanan dört gövde özeti başlangıçla eşleşti. Yeni yetki verilmedi. 20261228114602 uygulanmadı.

Geçişin hemen öncesinde ve sonrasında public ve education_private şemalarındaki 50 tablonun 2.013 satırı için sayılar ve sıralı satır özetleri eşleşti. Bunlar staging ölçümüdür. Yedek sayılarıyla karıştırılmamalı.

## Sonuçlar

| Tarayıcıda test öğretmeni | Ortaokul | Lise |
| --- | --- | --- |
| Teslim edilmiş Test 1 için Onayla | Geçti | Geçti |
| Başlanmamış Test 2 açıklamasını değiştir ve yeniden aç | Geçti | Geçti |
| Yalnızca güncellenen tek ödevi sil | Geçti | Geçti |

Tarayıcıda 6/6 geçti. Her kademede onaylı teslim listede kaldı. Ortaokul işlemleri bitince lise kayıtları başlangıç durumundaydı. Son SQL kontrolünde iki teslim VERIFIED ve silinmemiş, güncellenen diğer ikisi is_deleted=true idi. Test hesabından çıkıldı.

Ayrıca [test düzeni](../database/release/check-146-staging.mjs) izlenerek assignment-selection, management-scope, partial-class-homework-delete ve resource-scope senaryoları her iki kademede staging üzerinde tek geri alınan işlemde geçti. 8/8 başarılı. Uzak geri dönüş SQL'i ve canlı testleri çalıştırılmadı.

## Temizlik ve geri dönüş

Onaylı iki sınıf, iki öğrenci, iki kaynak ve dört ödev ile bağlantılı sentetik veriler temizlendi. İlk denemeler bağlı kayıt sırası, değişmezlik kuralı ve bekleyen tetikleyici olayları nedeniyle geri alındı. Ek onayla tek işlemde bağımlılıklar sıralandı, kısıtlar anında kontrol edildi, atama grubu tablosu kilitlendi ve yalnız class_task_assignment_batches_immutable dört geçici grup için durdurulup yeniden etkinleştirildi. Son kontrolde tetikleyici etkin, geçici ödev sayısı sıfırdı.

48 tablonun tamamı başlangıçla eşleşti. Kalan iki tabloda altı yeni denetim olayı ve kapatılmış tek test oturumu hariç önceki satır özetleri eşleşti. Bu yedi kayıt korundu. Tekrarında değişmezlik kuralı nedeniyle sınıf atamalarının temizliğini önceden planla.

İşlevlerde gerileme görülürse yeni yazmaları durdur, hedef ve gövde özetlerini yeniden doğrula. Ayrı onayla yalnız eşleşen [geri dönüş dosyasını](../database/reconcile/rollback-20261228123845_staging_homework.sql) uygula ve aynı kontrolleri tekrarla. Bu dosya veri geri yüklemez.

Bu alt adım tamamlandı. 115, 10 belirsiz sınav aktarımı, yedek ve ayrı anahtarın harici teyidi ve [yayın koşulları](yayin-hazirligi-146.md) açık. 146 sürüyor, 147 başlatılmadı.
