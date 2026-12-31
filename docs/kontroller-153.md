# 153 · Ekran ve kontrol dizini

[Güncel karşılıklar](kontrol-esleme-154.md) · [Envantere dön](envanter-153.md) · 30 Kasım 2026 · Her satır bir kaynak tanımıdır. Listeyle çoğalan düğmeler bir kez sayılır. Koşullu ve yalnızca geliştirmede kullanılan tanımlar herkesin ekranında görünmez. Satır bağlantıları sabit Git sürümüne gider. İşlem sütununda olay işleyicisi veya bağlı alan gösterilir. Kısaltılan ifadeler için kaynağa bakın.

## App

[Kaynak](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/App.tsx) · Giriş noktası · main.tsx

| Satır | Öğe | Görünen metin veya alan | İşlem veya veri | Özellik |
|---:|---|---|---|---|
| [151](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/App.tsx#L151) | Başlık | Başakşehir Tarhan Koleji | — | — |

## Navbar

[Kaynak](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/Navbar.tsx) · Çağıran bileşenler · App

| Satır | Öğe | Görünen metin veya alan | İşlem veya veri | Özellik |
|---:|---|---|---|---|
| [56](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/Navbar.tsx#L56) | Düğme | Geri | onBack | — |
| [68](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/Navbar.tsx#L68) | Düğme | Bildirimler | onOpenNotifications | — |
| [87](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/Navbar.tsx#L87) | Düğme | {isLoggingOut ? 'Oturum kapatılıyor' : 'Oturumu Kapat'} | logout | koşullu kilit |

## AdminClassesView

[Kaynak](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminClassesView.tsx) · Çağıran bileşenler · App

| Satır | Öğe | Görünen metin veya alan | İşlem veya veri | Özellik |
|---:|---|---|---|---|
| [89](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminClassesView.tsx#L89) | Başlık | Sınıflar ve Şubeler | — | — |
| [96](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminClassesView.tsx#L96) | Düğme | Yeni Sınıf Ekle | { setFormError(''); setShowAddModal(true); } | — |
| [150](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminClassesView.tsx#L150) | Giriş · text | Sınıf adı ara (Örn: 8-A, 8-C)... | (e) =&gt; setSearchQuery(e.target.value) | — |
| [172](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminClassesView.tsx#L172) | Tıklanabilir div | Şubesi . Sınıf • Kayıtlı Öğrenci Öğrenci Atanan Öğretmen Öğretmen Öğretmen Şube Det… | onSelectClass(c.id) | — |
| [184](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminClassesView.tsx#L184) | Başlık | Şubesi | — | — |
| [243](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminClassesView.tsx#L243) | Başlık | Yeni Sınıf Oluştur | — | — |
| [245](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminClassesView.tsx#L245) | Düğme | — | setShowAddModal(false) | — |
| [259](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminClassesView.tsx#L259) | Form | — | handleAddSubmit | — |
| [262](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminClassesView.tsx#L262) | Giriş · text | Örn: 8-C | (e) =&gt; setClassName(e.target.value) | zorunlu |
| [274](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminClassesView.tsx#L274) | Seçim | 5. Sınıf 6. Sınıf 7. Sınıf 8. Sınıf (LGS) 9. Sınıf 10. Sınıf 11. Sınıf 12. Sınıf (Y… | (e) =&gt; setGradeLevel(Number(e.target.value)) | — |
| [292](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminClassesView.tsx#L292) | Giriş · text | {academicYear} | (e) =&gt; setAcademicYear(e.target.value) | zorunlu |
| [302](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminClassesView.tsx#L302) | Düğme | İptal | setShowAddModal(false) | — |
| [309](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminClassesView.tsx#L309) | Düğme | Sınıfı Oluştur | — | — |

## AdminExamResultsView

[Kaynak](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx) · Çağıran bileşenler · App

| Satır | Öğe | Görünen metin veya alan | İşlem veya veri | Özellik |
|---:|---|---|---|---|
| [985](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L985) | Başlık | Deneme Sonuçları | — | — |
| [990](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L990) | Düğme | exam-results-enter-tab | setActiveTab('enter') | — |
| [1001](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1001) | Düğme | exam-results-edit-tab | setActiveTab('edit') | — |
| [1020](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1020) | Başlık | exam-metadata-heading | — | — |
| [1049](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1049) | Giriş | {'${examImport.title} deneme adı'} | (event) =&gt; setMetadataTitle(event.target.value) | koşullu kilit |
| [1069](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1069) | Giriş · date | {'${examImport.title} sınav tarihi'} | (event) =&gt; setMetadataDate(event.target.value) | koşullu kilit |
| [1097](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1097) | Düğme | Kaydet | void saveMetadataEdit(examImport.importId) | koşullu kilit |
| [1106](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1106) | Düğme | İptal | cancelMetadataEdit | koşullu kilit |
| [1116](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1116) | Düğme | Düzenle | beginMetadataEdit(examImport) | koşullu kilit |
| [1135](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1135) | Form | — | submitImportFile | — |
| [1136](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1136) | Başlık | Toplu deneme sonucu yükle | — | — |
| [1140](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1140) | Giriş · file | exam-results-file | (event) =&gt; { void handleFileChange(event.target.files?.\[0\] &#124;&#124; null); } | zorunlu, koşullu kilit |
| [1150](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1150) | Giriş | PDF/Excel’den algılanabilir veya siz girebilirsiniz | (event) =&gt; { setTitle(event.target.value); setPdfPreview(null); setOrigina… | koşullu kilit |
| [1162](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1162) | Giriş · date | {examDate} | (event) =&gt; { setExamDate(event.target.value); setPdfPreview(null); setOrig… | koşullu kilit |
| [1181](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1181) | Düğme | Sütun eşleştirmesini düzenle | setShowExcelMapping(true) | — |
| [1197](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1197) | Başlık | excel-mapping-heading | — | — |
| [1215](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1215) | Seçim | (manuel eşleştirme gerekebilir) | (event) =&gt; applyExcelSheetSelection(event.target.value) | — |
| [1238](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1238) | Seçim | classNameColumn Sınıf sütunu yok Seçin . | (event) =&gt; { const value = event.target.value ? Number(event.target.value)… | — |
| [1256](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1256) | Başlık | Ders ve doğru/yanlış sütunları | — | — |
| [1276](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1276) | Seçim | Ayrı Doğru / Yanlış sütunları Birleşik D/Y sütunu | (event) =&gt; { const nextMode = event.target.value as 'split' &#124; 'combined'; … | — |
| [1300](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1300) | Seçim | Seçin . | (event) =&gt; { const value = event.target.value ? Number(event.target.value)… | — |
| [1322](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1322) | Seçim | Seçin . | (event) =&gt; { const value = event.target.value ? Number(event.target.value)… | — |
| [1342](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1342) | Seçim | Seçin . | (event) =&gt; { const value = event.target.value ? Number(event.target.value)… | — |
| [1382](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1382) | Düğme | İşleniyor… .xlsx Excel’i yeniden önizle Excel’i önizle PDF’yi önizle | — | koşullu kilit |
| [1393](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1393) | Başlık | excel-preview-heading | — | — |
| [1410](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1410) | Tablo | — | — | — |
| [1452](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1452) | Giriş · number | {'${row.studentNumber} ${subject.label} doğru'} | (e) =&gt; { const value = Math.max(0, Number.parseInt(e.target.value &#124;&#124; '0', … | koşullu kilit |
| [1459](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1459) | Giriş · number | {'${row.studentNumber} ${subject.label} yanlış'} | (e) =&gt; { const value = Math.max(0, Number.parseInt(e.target.value &#124;&#124; '0', … | koşullu kilit |
| [1466](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1466) | Giriş · number | {'${row.studentNumber} ${subject.label} soru sayısı'} | (e) =&gt; { const raw = e.target.value; const value = raw === '' ? undefined … | koşullu kilit |
| [1479](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1479) | Seçim | {'${row.studentNumber} öğrenci eşleştirmesi'} | (e) =&gt; { const studentId = e.target.value &#124;&#124; undefined; const matched = st… | koşullu kilit |
| [1499](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1499) | Giriş · checkbox | checkbox | (e) =&gt; { const excluded = e.target.checked; markExcelRowDirty((rows) =&gt; ro… | koşullu kilit |
| [1512](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1512) | Giriş · text | {'${row.studentNumber} düzeltme nedeni'} | (e) =&gt; markExcelRowDirty((rows) =&gt; rows.map((r, i) =&gt; i !== rowIndex ? r :… | koşullu kilit |
| [1534](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1534) | Düğme | Düzeltmeleri doğrula | void revalidateExcelPreview() | koşullu kilit |
| [1537](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1537) | Düğme | Kaydediliyor… Kontrol et ve kaydet | void saveExcelPreview() | koşullu kilit |
| [1548](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1548) | Başlık | pdf-preview-heading | — | — |
| [1562](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1562) | Tablo | — | — | — |
| [1587](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1587) | Giriş · number | {'${row.studentLabel} ${subject.subjectName} doğru'} | (e) =&gt; { const value = Math.max(0, Number.parseInt(e.target.value &#124;&#124; '0', … | koşullu kilit |
| [1599](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1599) | Giriş · number | {'${row.studentLabel} ${subject.subjectName} yanlış'} | (e) =&gt; { const value = Math.max(0, Number.parseInt(e.target.value &#124;&#124; '0', … | koşullu kilit |
| [1611](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1611) | Giriş · number | {'${row.studentLabel} ${subject.subjectName} soru sayısı'} | (e) =&gt; { const raw = e.target.value; const value = raw === '' ? undefined … | koşullu kilit |
| [1631](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1631) | Seçim | {'${row.studentLabel} öğrenci eşleştirmesi'} | (e) =&gt; { const studentId = e.target.value &#124;&#124; undefined; const matched = st… | koşullu kilit |
| [1651](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1651) | Giriş · checkbox | checkbox | (e) =&gt; { const excluded = e.target.checked; markPdfRowDirty((rows) =&gt; rows… | koşullu kilit |
| [1665](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1665) | Giriş · text | {'${row.studentLabel} düzeltme nedeni'} | (e) =&gt; markPdfRowDirty((rows) =&gt; rows.map((r, i) =&gt; i !== rowIndex ? r : (… | koşullu kilit |
| [1685](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1685) | Düğme | Doğrulanıyor… Düzeltmeleri doğrula | void revalidatePdfPreview() | koşullu kilit |
| [1688](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1688) | Düğme | Kaydediliyor… Kontrol et ve kaydet | void confirmAndSavePdf() | koşullu kilit |
| [1698](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1698) | Başlık | exam-results-review-heading | — | — |
| [1710](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1710) | Başlık | — | — | — |
| [1718](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1718) | Seçim | Öğrenci seçin | (event) =&gt; setSelectedStudents((current) =&gt; ({...current, \[row.id\]: event.… | — |
| [1723](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminExamResultsView.tsx#L1723) | Düğme | Onayla ve kaydet | void approveRow(row) | koşullu kilit |

## AdminStudentMembershipsView

[Kaynak](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminStudentMembershipsView.tsx) · Çağıran bileşenler · App

| Satır | Öğe | Görünen metin veya alan | İşlem veya veri | Özellik |
|---:|---|---|---|---|
| [112](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminStudentMembershipsView.tsx#L112) | Başlık | Öğrenci Sınıf Katılım Tarihleri | — | — |
| [133](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminStudentMembershipsView.tsx#L133) | Başlık | · | — | — |
| [140](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminStudentMembershipsView.tsx#L140) | Giriş · date | {dates\[row.id\] &#124;&#124; ''} | (event) =&gt; setDates((previous) =&gt; ({...previous, \[row.id\]: event.target.va… | — |
| [149](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminStudentMembershipsView.tsx#L149) | Giriş · text | Örn. kayıt formu veya okul kayıt belgesi | (event) =&gt; setEvidence((previous) =&gt; ({...previous, \[row.id\]: event.target… | — |
| [158](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminStudentMembershipsView.tsx#L158) | Düğme | Kaydediliyor... Tarihi doğrula | void verifyMembership(row) | koşullu kilit |

## AdminTasksView

[Kaynak](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTasksView.tsx) · Çağıran bileşenler · App

| Satır | Öğe | Görünen metin veya alan | İşlem veya veri | Özellik |
|---:|---|---|---|---|
| [45](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTasksView.tsx#L45) | Başlık | Tüm Öğretmenlerin Ödevleri | — | — |
| [49](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTasksView.tsx#L49) | Giriş | Ödevlerde ara | e=&gt;setSearch(e.target.value) | — |
| [50](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTasksView.tsx#L50) | Seçim | Öğretmen filtresi | e=&gt;setTeacherFilter(e.target.value) | — |
| [54](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTasksView.tsx#L54) | Seçim | Öğrenci filtresi | e=&gt;setStudentFilter(e.target.value) | — |
| [58](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTasksView.tsx#L58) | Seçim | Onay durumu filtresi | e=&gt;setApprovalFilter(e.target.value) | — |
| [64](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTasksView.tsx#L64) | Tablo | — | — | — |

## AdminTeachersView

[Kaynak](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTeachersView.tsx) · Çağıran bileşenler · App

| Satır | Öğe | Görünen metin veya alan | İşlem veya veri | Özellik |
|---:|---|---|---|---|
| [363](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTeachersView.tsx#L363) | Başlık | Öğretmenler | — | — |
| [370](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTeachersView.tsx#L370) | Düğme | Yeni Öğretmen Ekle | { setFormError(''); setShowAddModal(true); } | — |
| [422](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTeachersView.tsx#L422) | Düğme | Aktif Öğretmenler | setTeacherListMode('active') | — |
| [435](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTeachersView.tsx#L435) | Düğme | Arşivlenen Öğretmenler ( ) | setTeacherListMode('archived') | — |
| [455](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTeachersView.tsx#L455) | Giriş · text | Öğretmen adı, e-posta veya branş ara... | (e) =&gt; setSearchQuery(e.target.value) | — |
| [466](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTeachersView.tsx#L466) | Seçim | Tüm Branşlar | (e) =&gt; setSelectedBranchFilter(e.target.value) | — |
| [552](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTeachersView.tsx#L552) | Düğme | class class Açılıyor... Şube Ata | openAssignmentModal(tp.id, 'class') | koşullu kilit |
| [563](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTeachersView.tsx#L563) | Düğme | student student Açılıyor... Öğrenci Ata | openAssignmentModal(tp.id, 'student') | koşullu kilit |
| [575](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTeachersView.tsx#L575) | Düğme | Sil | void handleArchiveTeacher(tp.id, user.fullName) | — |
| [592](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTeachersView.tsx#L592) | Tablo | — | — | — |
| [663](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTeachersView.tsx#L663) | Düğme | class class Açılıyor... Şube Ata | openAssignmentModal(tp.id, 'class') | koşullu kilit |
| [674](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTeachersView.tsx#L674) | Düğme | student student Açılıyor... Öğrenci Ata | openAssignmentModal(tp.id, 'student') | koşullu kilit |
| [686](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTeachersView.tsx#L686) | Düğme | Sil | void handleArchiveTeacher(tp.id, user.fullName) | — |
| [722](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTeachersView.tsx#L722) | Düğme | Yeniden Aktifleştir | void handleReactivateTeacher(teacher.id) | koşullu kilit |
| [747](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTeachersView.tsx#L747) | Başlık | Yeni Öğretmen Oluştur | — | — |
| [749](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTeachersView.tsx#L749) | Düğme | — | setShowAddModal(false) | koşullu kilit |
| [764](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTeachersView.tsx#L764) | Form | — | handleAddSubmit | — |
| [768](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTeachersView.tsx#L768) | Giriş · text | Örn: Serdar | (e) =&gt; setFirstName(e.target.value) | zorunlu, koşullu kilit |
| [780](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTeachersView.tsx#L780) | Giriş · text | Örn: Yılmaz | (e) =&gt; setLastName(e.target.value) | zorunlu, koşullu kilit |
| [806](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTeachersView.tsx#L806) | Seçim | Matematik Türkçe Fen Bilimleri Sosyal Bilgiler İngilizce Din Kültürü | (e) =&gt; setBranch(e.target.value) | koşullu kilit |
| [827](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTeachersView.tsx#L827) | Giriş · text | 0555 123 4567 | (e) =&gt; setPhone(e.target.value) | koşullu kilit |
| [838](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTeachersView.tsx#L838) | Seçim | Aktif Pasif | (e) =&gt; setStatus(e.target.value as 'ACTIVE' &#124; 'INACTIVE') | koşullu kilit |
| [851](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTeachersView.tsx#L851) | Düğme | İptal | setShowAddModal(false) | koşullu kilit |
| [859](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTeachersView.tsx#L859) | Düğme | — | — | koşullu kilit |
| [877](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTeachersView.tsx#L877) | Başlık | Öğretmeni Şubeye Ata | — | — |
| [878](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTeachersView.tsx#L878) | Düğme | — | setShowAssignModal(false) | — |
| [886](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTeachersView.tsx#L886) | Form | — | handleAssignSubmit | — |
| [895](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTeachersView.tsx#L895) | Seçim | ( ) | (e) =&gt; setAssignClassId(e.target.value) | — |
| [908](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTeachersView.tsx#L908) | Seçim | Branş bulunamadı | assignSubjectId | koşullu kilit |
| [923](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTeachersView.tsx#L923) | Düğme | Vazgeç | setShowAssignModal(false) | — |
| [930](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTeachersView.tsx#L930) | Düğme | Atanıyor... Atamayı Kaydet | — | koşullu kilit |
| [948](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTeachersView.tsx#L948) | Başlık | Bireysel Öğrenciler | — | — |
| [949](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTeachersView.tsx#L949) | Düğme | — | setShowStudentAssignModal(false) | — |
| [955](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTeachersView.tsx#L955) | Form | — | handleStudentAssignSubmit | — |
| [956](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTeachersView.tsx#L956) | Seçim | Bireysel öğrenci seçin | (event) =&gt; setAssignStudentId(event.target.value) | — |
| [969](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTeachersView.tsx#L969) | Düğme | Ata | — | koşullu kilit |
| [982](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTeachersView.tsx#L982) | Düğme | Kaldır | async () =&gt; { try { await unassignTeacherFromStudent(relation.id); } catch… | — |
| [1013](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTeachersView.tsx#L1013) | Başlık | Öğretmen Başarıyla Oluşturuldu | — | — |
| [1025](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTeachersView.tsx#L1025) | Düğme | E-postayı Kopyala | copyToClipboard(createdAccountInfo.email, 'email') | — |
| [1042](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTeachersView.tsx#L1042) | Düğme | Şifreyi Kopyala | copyToClipboard(createdAccountInfo.initialPassword, 'password') | — |
| [1062](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/AdminTeachersView.tsx#L1062) | Düğme | Bilgileri Kaydettim, Kapat | setCreatedAccountInfo(null) | — |

## ClassDetailView

[Kaynak](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/ClassDetailView.tsx) · Çağıran bileşenler · App

| Satır | Öğe | Görünen metin veya alan | İşlem veya veri | Özellik |
|---:|---|---|---|---|
| [160](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/ClassDetailView.tsx#L160) | Düğme | — | setToastMessage('') | — |
| [168](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/ClassDetailView.tsx#L168) | Düğme | Kurum Genel Görünüme Dön | onBack | — |
| [183](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/ClassDetailView.tsx#L183) | Başlık | Şube Paneli | — | — |
| [184](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/ClassDetailView.tsx#L184) | Seçim | Şubesine Geç | (e) =&gt; setSelectedClassId(e.target.value) | — |
| [203](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/ClassDetailView.tsx#L203) | Düğme | Branşa Öğretmen Ata | setShowAssignTeacherModal(true) | — |
| [210](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/ClassDetailView.tsx#L210) | Düğme | Yeni Şube Tanımla | setShowAddClassModal(true) | — |
| [226](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/ClassDetailView.tsx#L226) | Başlık | Sınıfın Branş Öğretmenleri | — | — |
| [255](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/ClassDetailView.tsx#L255) | Düğme | Atamayı Kaldır | handleRemoveTeacher(rel.id) | — |
| [278](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/ClassDetailView.tsx#L278) | Başlık | Sınıfı Öğrenci Listesi | — | — |
| [300](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/ClassDetailView.tsx#L300) | Tıklanabilir div | Öğrenci No: % Tamamlama | onSelectStudent(student.id) | — |
| [337](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/ClassDetailView.tsx#L337) | Başlık | Sınıfına Atanan Kaynaklar | — | — |
| [340](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/ClassDetailView.tsx#L340) | Seçim | Sınıfa atanacak kaynak | (event) =&gt; setResourceId(event.target.value) | koşullu kilit |
| [344](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/ClassDetailView.tsx#L344) | Düğme | Bu Sınıfa Ata | void handleClassResource() | koşullu kilit |
| [351](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/ClassDetailView.tsx#L351) | Düğme | Yalnız Bu Sınıftan Kaldır | void handleClassResource(assignment.id) | koşullu kilit |
| [360](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/ClassDetailView.tsx#L360) | Başlık | Yeni Sınıf / Şube Ekle | — | — |
| [361](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/ClassDetailView.tsx#L361) | Düğme | — | setShowAddClassModal(false) | — |
| [366](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/ClassDetailView.tsx#L366) | Form | — | handleCreateClass | — |
| [369](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/ClassDetailView.tsx#L369) | Giriş · text | Örn: 8-C | (e) =&gt; setNewClassName(e.target.value) | zorunlu |
| [381](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/ClassDetailView.tsx#L381) | Seçim | 5. Sınıf 6. Sınıf 7. Sınıf 8. Sınıf (LGS) 11. Sınıf (YKS Hazırlık) 12. Sınıf (YKS) | (e) =&gt; setNewGradeLevel(Number(e.target.value)) | — |
| [396](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/ClassDetailView.tsx#L396) | Düğme | İptal | setShowAddClassModal(false) | — |
| [403](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/ClassDetailView.tsx#L403) | Düğme | Şubeyi Kaydet | — | — |
| [421](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/ClassDetailView.tsx#L421) | Başlık | Branş Öğretmeni Ata | — | — |
| [424](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/ClassDetailView.tsx#L424) | Düğme | — | setShowAssignTeacherModal(false) | — |
| [429](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/ClassDetailView.tsx#L429) | Form | — | handleAssignTeacher | — |
| [432](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/ClassDetailView.tsx#L432) | Seçim | ( ) | (e) =&gt; { const teacherId = e.target.value; setAssignTeacherId(teacherId); … | koşullu kilit |
| [455](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/ClassDetailView.tsx#L455) | Seçim | Branş bulunamadı | assignSubjectId | koşullu kilit |
| [470](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/ClassDetailView.tsx#L470) | Düğme | İptal | setShowAssignTeacherModal(false) | koşullu kilit |
| [478](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/ClassDetailView.tsx#L478) | Düğme | Atanıyor... Atamayı Kaydet | — | koşullu kilit |

## DataManagementView

[Kaynak](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/DataManagementView.tsx) · Çağıran bileşenler · App

| Satır | Öğe | Görünen metin veya alan | İşlem veya veri | Özellik |
|---:|---|---|---|---|
| [25](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/DataManagementView.tsx#L25) | Başlık | Devre dışı bırakılacak | — | — |
| [33](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/DataManagementView.tsx#L33) | Başlık | Korunacak kayıtlar | — | — |
| [181](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/DataManagementView.tsx#L181) | Başlık | Veri Yönetimi | — | — |
| [187](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/DataManagementView.tsx#L187) | Düğme | — | { setActiveSection(section); setPreview(null); setConfirmation(''); resetF… | — |
| [212](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/DataManagementView.tsx#L212) | Seçim | Öğretmen seçin | (event) =&gt; { setSelectedTeacherId(event.target.value); setSelectedStudentI… | — |
| [234](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/DataManagementView.tsx#L234) | Başlık | — | — | — |
| [242](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/DataManagementView.tsx#L242) | Düğme | Şifreyi \[eski ortak parola\] yap | runPreview('TEACHER_PASSWORD_RESET') | koşullu kilit |
| [243](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/DataManagementView.tsx#L243) | Düğme | Seçili atamaları kaldır | { if (selectedStudentIds.length === 1) { const relation = institutionalRel… | koşullu kilit |
| [258](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/DataManagementView.tsx#L258) | Düğme | Tüm kurumsal atamaları kaldır | runPreview('INSTITUTIONAL_RELATIONS_BY_TEACHER') | koşullu kilit |
| [259](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/DataManagementView.tsx#L259) | Düğme | Öğretmeni arşivle | runPreview('TEACHER_ARCHIVE') | koşullu kilit |
| [272](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/DataManagementView.tsx#L272) | Seçim | Öğrenci seçin · | (event) =&gt; { setSelectedStudentId(event.target.value); setPreview(null); s… | — |
| [297](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/DataManagementView.tsx#L297) | Başlık | — | — | — |
| [306](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/DataManagementView.tsx#L306) | Düğme | Şifreyi \[eski ortak parola\] yap | runPreview('STUDENT_PASSWORD_RESET', {studentId: selectedStudent.id}) | koşullu kilit |
| [315](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/DataManagementView.tsx#L315) | Düğme | Öğrenciyi pasife al | runPreview('STUDENT_DEACTIVATE', {studentId: selectedStudent.id}) | koşullu kilit |
| [345](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/DataManagementView.tsx#L345) | Başlık | İşlem onayı gerekli | — | — |
| [368](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/DataManagementView.tsx#L368) | Giriş | {CONFIRMATIONS\[preview.operation\]} | (event) =&gt; setConfirmation(event.target.value) | — |
| [369](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/DataManagementView.tsx#L369) | Düğme | Onayla ve uygula | execute | koşullu kilit |
| [393](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/DataManagementView.tsx#L393) | Başlık | CheckSquare | — | — |
| [398](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/DataManagementView.tsx#L398) | Giriş · checkbox | checkbox | onToggle(relation.studentId) | — |

## InstituteDashboard

[Kaynak](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/InstituteDashboard.tsx) · Çağıran bileşenler · App

| Satır | Öğe | Görünen metin veya alan | İşlem veya veri | Özellik |
|---:|---|---|---|---|
| [57](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/InstituteDashboard.tsx#L57) | Kartlar | — | — | — |
| [82](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/InstituteDashboard.tsx#L82) | Başlık | Genel Bakış | — | — |
| [91](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/InstituteDashboard.tsx#L91) | Düğme | Sistem durumunu görüntüle | setIsDbModalOpen(true) | — |
| [99](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/InstituteDashboard.tsx#L99) | Düğme | Sınıfları Yönet | onNavigateTab('admin-classes') | — |
| [174](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/InstituteDashboard.tsx#L174) | Başlık | Sınıfların Genel Durumu | — | — |
| [189](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/InstituteDashboard.tsx#L189) | Tıklanabilir div | Sınıfı Öğrenci • ödev % Sınıf Detayı | onSelectClass(cls.id) | — |
| [214](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/InstituteDashboard.tsx#L214) | Düğme | Sınıf Detayı | — | — |
| [223](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/InstituteDashboard.tsx#L223) | Tablo | — | — | — |
| [242](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/InstituteDashboard.tsx#L242) | Tıklanabilir tr | Sınıfı Öğrenci ödev % Sınıf Detayı | onSelectClass(cls.id) | — |
| [269](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/admin/InstituteDashboard.tsx#L269) | Düğme | Sınıf Detayı | — | — |

## ForcePasswordChangeView

[Kaynak](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/auth/ForcePasswordChangeView.tsx) · Çağıran bileşenler · App

| Satır | Öğe | Görünen metin veya alan | İşlem veya veri | Özellik |
|---:|---|---|---|---|
| [67](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/auth/ForcePasswordChangeView.tsx#L67) | Başlık | İlk Giriş: Şifre Değiştirme Zorunludur | — | — |
| [93](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/auth/ForcePasswordChangeView.tsx#L93) | Form | — | handleSubmit | — |
| [97](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/auth/ForcePasswordChangeView.tsx#L97) | Giriş · {showNewPassword ? 'text' : 'password'} | En az 5 karakterli yeni şifreniz | (e) =&gt; setNewPassword(e.target.value) | zorunlu |
| [108](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/auth/ForcePasswordChangeView.tsx#L108) | Düğme | {showNewPassword ? 'Yeni şifreyi gizle' : 'Yeni şifreyi göster'} | setShowNewPassword((visible) =&gt; !visible) | — |
| [123](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/auth/ForcePasswordChangeView.tsx#L123) | Giriş · {showConfirmPassword ? 'text' : 'password'} | Yeni şifrenizi tekrar girin | (e) =&gt; setConfirmPassword(e.target.value) | zorunlu |
| [134](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/auth/ForcePasswordChangeView.tsx#L134) | Düğme | {showConfirmPassword ? 'Tekrar şifreyi gizle' : 'Tekrar şifreyi göster'} | setShowConfirmPassword((visible) =&gt; !visible) | — |
| [145](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/auth/ForcePasswordChangeView.tsx#L145) | Düğme | Şifremi Güncelle ve Panele Geç | — | koşullu kilit |
| [164](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/auth/ForcePasswordChangeView.tsx#L164) | Düğme | Oturum kapatılıyor... Farklı hesapla giriş yap | logout | koşullu kilit |

## LoginView

[Kaynak](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/auth/LoginView.tsx) · Çağıran bileşenler · App

| Satır | Öğe | Görünen metin veya alan | İşlem veya veri | Özellik |
|---:|---|---|---|---|
| [70](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/auth/LoginView.tsx#L70) | Başlık | BAŞAKŞEHİR TARHAN KOLEJİ | — | — |
| [75](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/auth/LoginView.tsx#L75) | Başlık | Giriş Yap | — | — |
| [94](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/auth/LoginView.tsx#L94) | Form | — | handleSubmit | — |
| [99](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/auth/LoginView.tsx#L99) | Giriş · email | ornek@tarhankoleji.k12.tr | (e) =&gt; setEmail(e.target.value) | — |
| [117](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/auth/LoginView.tsx#L117) | Giriş · {showPassword ? 'text' : 'password'} | •••••••• | (e) =&gt; setPassword(e.target.value) | — |
| [126](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/auth/LoginView.tsx#L126) | Düğme | {showPassword ? 'Şifreyi gizle' : 'Şifreyi göster'} | setShowPassword((visible) =&gt; !visible) | — |
| [139](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/auth/LoginView.tsx#L139) | Giriş · checkbox | login-remember-me | (e) =&gt; setRememberMe(e.target.checked) | koşullu kilit |
| [153](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/auth/LoginView.tsx#L153) | Düğme | Giriş Yapılıyor... Oturum Aç | — | koşullu kilit |

## AuditLogModal

[Kaynak](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/AuditLogModal.tsx) · Çağıran bileşenler · StudentDetail

| Satır | Öğe | Görünen metin veya alan | İşlem veya veri | Özellik |
|---:|---|---|---|---|
| [120](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/AuditLogModal.tsx#L120) | Başlık | — | — | — |
| [126](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/AuditLogModal.tsx#L126) | Düğme | — | onClose | — |
| [139](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/AuditLogModal.tsx#L139) | Giriş · text | Not, işlem veya aktör ara... | (e) =&gt; setSearchTerm(e.target.value) | — |
| [150](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/AuditLogModal.tsx#L150) | Seçim | Tüm İşlemler ( ) Doğrulama (VERIFY_TASK) Yapılmadı (REJECT_TASK) Geç Tamamlama (COM… | (e) =&gt; setActionFilter(e.target.value) | — |
| [170](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/AuditLogModal.tsx#L170) | Başlık | Kayıt Bulunamadı | — | — |
| [246](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/AuditLogModal.tsx#L246) | Düğme | Kapat | onClose | — |

## DatabaseStatusModal

[Kaynak](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/DatabaseStatusModal.tsx) · Çağıran bileşenler · InstituteDashboard

| Satır | Öğe | Görünen metin veya alan | İşlem veya veri | Özellik |
|---:|---|---|---|---|
| [52](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/DatabaseStatusModal.tsx#L52) | Başlık | Yetkisiz Erişim Engellendi | — | — |
| [57](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/DatabaseStatusModal.tsx#L57) | Düğme | Anladım, Kapat | onClose | — |
| [120](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/DatabaseStatusModal.tsx#L120) | Başlık | Production Veritabanı & Mimari Paneli | — | — |
| [129](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/DatabaseStatusModal.tsx#L129) | Düğme | — | onClose | — |
| [139](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/DatabaseStatusModal.tsx#L139) | Düğme | Sistem & Tablo Durumu | setActiveTab('status') | — |
| [147](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/DatabaseStatusModal.tsx#L147) | Düğme | LocalStorage Migration | setActiveTab('migration') | — |
| [155](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/DatabaseStatusModal.tsx#L155) | Düğme | Multi-Tenant İzolasyon Testi | setActiveTab('multitenant') | — |
| [163](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/DatabaseStatusModal.tsx#L163) | Düğme | Yedekleme & Geri Dönüş | setActiveTab('backup') | — |
| [220](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/DatabaseStatusModal.tsx#L220) | Başlık | Aktif Güvenlik ve RBAC Kuralları | — | — |
| [239](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/DatabaseStatusModal.tsx#L239) | Başlık | LocalStorage &rarr; Production Veritabanı Aktarımı | — | — |
| [247](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/DatabaseStatusModal.tsx#L247) | Düğme | Veriler Normalize Ediliyor... Migration Çalıştır & Doğrula | handleRunMigration | koşullu kilit |
| [328](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/DatabaseStatusModal.tsx#L328) | Düğme | Çapraz İzolasyon Testini Çalıştır | handleTestTenantIsolation | — |
| [360](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/DatabaseStatusModal.tsx#L360) | Düğme | JSON Snapshot İndir | handleExportBackup | — |
| [367](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/DatabaseStatusModal.tsx#L367) | Düğme | Son Snapshot'a Geri Dön (Rollback) | handleRestoreBackup | — |
| [381](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/DatabaseStatusModal.tsx#L381) | Düğme | Kapat | onClose | — |

## ExamResultsPanel

[Kaynak](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/ExamResultsPanel.tsx) · Çağıran bileşenler · StudentPerformanceView, StudentDetail

| Satır | Öğe | Görünen metin veya alan | İşlem veya veri | Özellik |
|---:|---|---|---|---|
| [186](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/ExamResultsPanel.tsx#L186) | Başlık | exam-results-heading | — | — |
| [196](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/ExamResultsPanel.tsx#L196) | Düğme | exam-results-report-tab | setActiveTab('report-cards') | — |
| [211](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/ExamResultsPanel.tsx#L211) | Düğme | exam-results-analysis-tab | setActiveTab('analysis') | — |
| [234](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/ExamResultsPanel.tsx#L234) | Giriş · search | Sınav adı ara | (event) =&gt; setSearchTerm(event.target.value) | — |
| [245](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/ExamResultsPanel.tsx#L245) | Seçim | Tüm eğitim yılları | (event) =&gt; setAcademicYear(event.target.value) | — |
| [286](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/ExamResultsPanel.tsx#L286) | Başlık | Ortalama net | — | — |
| [312](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/ExamResultsPanel.tsx#L312) | Düğme | Filtreleri temizle | resetFilters | — |
| [323](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/ExamResultsPanel.tsx#L323) | Düğme | Sayısal Net Sözel Net Toplam Net Önceki sınava göre Önceki sınava göre | setSelectedResult(result) | — |
| [395](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/ExamResultsPanel.tsx#L395) | Başlık | Derslere göre ortalama net | — | — |
| [429](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/ExamResultsPanel.tsx#L429) | Düğme | Sınav ayrıntılarını kapat | setSelectedResult(null) | — |
| [435](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/ExamResultsPanel.tsx#L435) | Pencere | net total absent Girmedi / Başarı yüzdesi tr-TR Sınıf sıralaması Kurum sıralaması Y… | — | — |
| [446](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/ExamResultsPanel.tsx#L446) | Başlık | exam-result-detail-title | — | — |
| [449](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/ExamResultsPanel.tsx#L449) | Düğme | Kapat | setSelectedResult(null) | — |
| [504](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/ExamResultsPanel.tsx#L504) | Başlık | Ders sonuçları | — | — |
| [507](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/ExamResultsPanel.tsx#L507) | Tablo | — | — | — |

## HomeTileGrid

[Kaynak](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/HomeTileGrid.tsx) · Çağıran bileşenler · InstituteDashboard

| Satır | Öğe | Görünen metin veya alan | İşlem veya veri | Özellik |
|---:|---|---|---|---|
| [60](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/HomeTileGrid.tsx#L60) | Başlık | Tarhan360 | — | — |
| [67](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/HomeTileGrid.tsx#L67) | Başlık | Tarhan360 | — | — |
| [79](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/HomeTileGrid.tsx#L79) | Düğme | — | onNavigate(tab) | — |
| [94](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/HomeTileGrid.tsx#L94) | Düğme | → % tamamlandı | onNavigate(tab) | — |

## LgsCountdown

[Kaynak](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/LgsCountdown.tsx) · Çağıran bileşenler · StudentDashboard, TeacherDashboard

Doğrudan form veya düğme tanımı bulunmuyor. Görünüm için bileşen kaynağına bakın.

## NotificationsModal

[Kaynak](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/NotificationsModal.tsx) · Çağıran bileşenler · App

| Satır | Öğe | Görünen metin veya alan | İşlem veya veri | Özellik |
|---:|---|---|---|---|
| [28](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/NotificationsModal.tsx#L28) | Başlık | Bildirimler | — | — |
| [32](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/NotificationsModal.tsx#L32) | Düğme | — | onClose | — |
| [44](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/NotificationsModal.tsx#L44) | Tıklanabilir div | tekrar tr-TR 2-digit 2-digit | void markNotificationsAsRead(items .filter((item) =&gt; !item.isRead) .map((i… | — |
| [74](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/NotificationsModal.tsx#L74) | Düğme | Kapat | onClose | — |

## PageMatrixModal

[Kaynak](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/PageMatrixModal.tsx) · Çağıran bileşenler · StudentResourcesView, StudentDetail

| Satır | Öğe | Görünen metin veya alan | İşlem veya veri | Özellik |
|---:|---|---|---|---|
| [145](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/PageMatrixModal.tsx#L145) | Başlık | Sayfa İnceleme & Detay | — | — |
| [153](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/PageMatrixModal.tsx#L153) | Düğme | — | onClose | — |
| [168](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/PageMatrixModal.tsx#L168) | Başlık | — | — | — |
| [189](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/PageMatrixModal.tsx#L189) | Başlık | Bu Sayfayı İçeren Görevler ( ) | — | — |
| [234](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/PageMatrixModal.tsx#L234) | Onay | {t.description &#124;&#124; resource.title &#124;&#124; t.id} | (approved) =&gt; setDailyTaskApproval(t.id, currentUser.id, approved) | — |
| [249](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/PageMatrixModal.tsx#L249) | Başlık | Öğrenci Çalışma Kayıtları ( ) | — | — |
| [284](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/PageMatrixModal.tsx#L284) | Düğme | Kapat | onClose | — |

## QuickSwitchModal

[Kaynak](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/QuickSwitchModal.tsx) · Ana uygulamaya bağlı değil

| Satır | Öğe | Görünen metin veya alan | İşlem veya veri | Özellik |
|---:|---|---|---|---|
| [86](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/QuickSwitchModal.tsx#L86) | Başlık | Hızlı Menü • Kullanıcı Değiştir | — | — |
| [92](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/QuickSwitchModal.tsx#L92) | Düğme | Kapat | onClose | — |
| [105](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/QuickSwitchModal.tsx#L105) | Düğme | Öğrenciler ( ) | setActiveTab('STUDENTS') | — |
| [114](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/QuickSwitchModal.tsx#L114) | Düğme | Yönetici ( ) | setActiveTab('ADMIN') | — |
| [123](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/QuickSwitchModal.tsx#L123) | Düğme | Tümü | setActiveTab('ALL') | — |
| [140](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/QuickSwitchModal.tsx#L140) | Giriş · text | Öğrenci adı veya numarası ile ara... | (e) =&gt; setSearchTerm(e.target.value) | — |
| [161](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/QuickSwitchModal.tsx#L161) | Düğme | Aktif Oturum | handleSelect(acc.user.id) | — |
| [209](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/QuickSwitchModal.tsx#L209) | Form | — | async (event) =&gt; { event.preventDefault(); if (isLoggingIn) return; const … | — |
| [221](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/QuickSwitchModal.tsx#L221) | Giriş · password | Seçilen hesabın şifresi | (event) =&gt; setPassword(event.target.value) | zorunlu |
| [223](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/QuickSwitchModal.tsx#L223) | Düğme | Giriş yapılıyor... Seçilen Hesaba Giriş Yap | — | koşullu kilit |

## TaskApprovalSwitch

[Kaynak](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/TaskApprovalSwitch.tsx) · Çağıran bileşenler · PageMatrixModal, StudentDetail, TeacherTasksView

| Satır | Öğe | Görünen metin veya alan | İşlem veya veri | Özellik |
|---:|---|---|---|---|
| [56](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/TaskApprovalSwitch.tsx#L56) | Düğme | {'Onay Şalteri: ${taskLabel}'} | void handleChange() | koşullu kilit |

## TurkishDatePicker

[Kaynak](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/TurkishDatePicker.tsx) · Çağıran bileşenler · TaskModal

| Satır | Öğe | Görünen metin veya alan | İşlem veya veri | Özellik |
|---:|---|---|---|---|
| [49](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/TurkishDatePicker.tsx#L49) | Düğme | {label} | setOpen((current) =&gt; !current) | — |
| [61](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/TurkishDatePicker.tsx#L61) | Düğme | Önceki ay | setMonth(new Date(month.getFullYear(), month.getMonth() - 1, 1)) | — |
| [65](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/TurkishDatePicker.tsx#L65) | Düğme | Sonraki ay | setMonth(new Date(month.getFullYear(), month.getMonth() + 1, 1)) | — |
| [78](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/TurkishDatePicker.tsx#L78) | Düğme | — | selectDate(day) | koşullu kilit |
| [91](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/TurkishDatePicker.tsx#L91) | Düğme | Temizle | { onChange(''); setOpen(false); } | — |
| [92](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/common/TurkishDatePicker.tsx#L92) | Düğme | Bugün | { onChange(getLocalToday()); setOpen(false); } | — |

## StudentDashboard

[Kaynak](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentDashboard.tsx) · Çağıran bileşenler · App

| Satır | Öğe | Görünen metin veya alan | İşlem veya veri | Özellik |
|---:|---|---|---|---|
| [87](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentDashboard.tsx#L87) | Başlık | Merhaba, | — | — |
| [91](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentDashboard.tsx#L91) | Geri sayım | LgsCountdown | — | — |
| [94](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentDashboard.tsx#L94) | Düğme | {pageCardLabel} | onNavigateTab('student-all-tasks') | — |
| [189](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentDashboard.tsx#L189) | Başlık | arena-student-menu-title | — | — |
| [193](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentDashboard.tsx#L193) | Düğme | ödev Haftalık Programım Bu haftanın programında ödev | onNavigateTab('student-weekly') | — |
| [211](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentDashboard.tsx#L211) | Düğme | kaynak Kaynaklarım atanmış kaynak | onNavigateTab('student-resources') | — |
| [229](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentDashboard.tsx#L229) | Düğme | onaylı görev Performansım tamamlanan görev · bugünkü kayıt | onNavigateTab('student-performance') | — |

## StudentOverdueTasksView

[Kaynak](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentOverdueTasksView.tsx) · Ana uygulamaya bağlı değil

| Satır | Öğe | Görünen metin veya alan | İşlem veya veri | Özellik |
|---:|---|---|---|---|
| [98](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentOverdueTasksView.tsx#L98) | Başlık | Geciken Ödevler | — | — |
| [115](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentOverdueTasksView.tsx#L115) | Giriş · text | Ders veya kaynak ara... | (e) =&gt; setSearchQuery(e.target.value) | — |
| [126](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentOverdueTasksView.tsx#L126) | Seçim | Tüm Dersler | (e) =&gt; setSelectedSubjectFilter(e.target.value) | — |
| [145](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentOverdueTasksView.tsx#L145) | Başlık | Harika! Geciken Ödeviniz Bulunmuyor | — | — |
| [150](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentOverdueTasksView.tsx#L150) | Düğme | Tüm Ödevlerime Dön | onNavigateTab('student-tasks') | — |
| [186](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentOverdueTasksView.tsx#L186) | Başlık | Ödev Görevi | — | — |
| [231](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentOverdueTasksView.tsx#L231) | Düğme | Çalışma Kaydı Gir / Tamamla | handleOpenRecordModal(task) | — |

## StudentPerformanceView

[Kaynak](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentPerformanceView.tsx) · Çağıran bileşenler · App

| Satır | Öğe | Görünen metin veya alan | İşlem veya veri | Özellik |
|---:|---|---|---|---|
| [19](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentPerformanceView.tsx#L19) | Başlık | Haftalık Çözülen Sayfalar | — | — |
| [27](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentPerformanceView.tsx#L27) | Başlık | — | — | — |
| [30](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentPerformanceView.tsx#L30) | Sütun grafik | BarChart | data | — |

## StudentResourcesView

[Kaynak](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentResourcesView.tsx) · Çağıran bileşenler · App

| Satır | Öğe | Görünen metin veya alan | İşlem veya veri | Özellik |
|---:|---|---|---|---|
| [181](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentResourcesView.tsx#L181) | Başlık | Kaynaklar | — | — |
| [186](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentResourcesView.tsx#L186) | Seçim | Derse göre kaynakları filtrele | (event) =&gt; { const nextSubjectFilter = event.target.value; setSelectedSubj… | — |
| [219](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentResourcesView.tsx#L219) | Düğme | Kaynak Ödev yok Tamamlanan / sayfa · % Sayfa ödevi henüz atanmadı. | openMobileResourceDetail(book.id) | — |
| [249](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentResourcesView.tsx#L249) | Başlık | — | — | — |
| [300](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentResourcesView.tsx#L300) | Başlık | Sayfa Matrisi ve Doğrulama Durumu (Tıklanabilir) | — | — |
| [334](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentResourcesView.tsx#L334) | Düğme | {'Sayfa ${pNum}: ${statusText} • Detay görmek için tıkla'} | { setSelectedMatrixPage({ pageNum: pNum, topic: matchingTopic, }); } | — |
| [369](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentResourcesView.tsx#L369) | Başlık | Kitap İçi Konu ve Bölümler | — | — |

## StudentTasksView

[Kaynak](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentTasksView.tsx) · Çağıran bileşenler · App

| Satır | Öğe | Görünen metin veya alan | İşlem veya veri | Özellik |
|---:|---|---|---|---|
| [157](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentTasksView.tsx#L157) | Başlık | Ödevlerim | — | — |
| [173](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentTasksView.tsx#L173) | Başlık | Katılım Öncesi / Muaf | — | — |
| [211](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentTasksView.tsx#L211) | Düğme | — | setActiveFilter(tab.id as any) | — |
| [240](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentTasksView.tsx#L240) | Giriş · text | Ödev açıklaması veya kitap adı ara... | (e) =&gt; setSearchQuery(e.target.value) | — |
| [251](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentTasksView.tsx#L251) | Seçim | Tüm Dersler | (e) =&gt; setSelectedSubjectFilter(e.target.value) | — |
| [426](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentTasksView.tsx#L426) | Düğme | Ödevi Yaptım | handleOpenRecordModal(task) | — |

## StudentTodayTasksView

[Kaynak](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentTodayTasksView.tsx) · Çağıran bileşenler · App

| Satır | Öğe | Görünen metin veya alan | İşlem veya veri | Özellik |
|---:|---|---|---|---|
| [58](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentTodayTasksView.tsx#L58) | Başlık | Bugünkü Görevlerim | — | — |
| [73](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentTodayTasksView.tsx#L73) | Başlık | today-tasks-title | — | — |
| [175](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentTodayTasksView.tsx#L175) | Düğme | Günlük Çalışmayı Kaydet Ödevi Yaptım | setSelectedEntry({task, allocation}) | — |

## StudentWeeklyProgram

[Kaynak](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentWeeklyProgram.tsx) · Çağıran bileşenler · App

| Satır | Öğe | Görünen metin veya alan | İşlem veya veri | Özellik |
|---:|---|---|---|---|
| [53](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentWeeklyProgram.tsx#L53) | Başlık | Haftalık Programım | — | — |
| [62](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentWeeklyProgram.tsx#L62) | Düğme | Önceki Hafta | setSelectedWeek('PREV') | — |
| [70](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentWeeklyProgram.tsx#L70) | Düğme | Bu Hafta | setSelectedWeek('CURRENT') | — |
| [78](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentWeeklyProgram.tsx#L78) | Düğme | Sonraki Hafta | setSelectedWeek('NEXT') | — |
| [86](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentWeeklyProgram.tsx#L86) | Düğme | Bugün | handleJumpToToday | — |
| [104](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentWeeklyProgram.tsx#L104) | Düğme | / Görev | setActiveDay(day) | — |
| [128](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentWeeklyProgram.tsx#L128) | Başlık | ( ) Görevleri | — | — |
| [188](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentWeeklyProgram.tsx#L188) | Başlık | Ödev Görevi | — | — |
| [237](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentWeeklyProgram.tsx#L237) | Düğme | Günlük Çalışmayı Kaydet Ödev Bildirimi | allocation ? setSelectedTaskForRecord({task, allocation}) : onOpenHomework… | — |
| [243](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudentWeeklyProgram.tsx#L243) | Düğme | Ödevlerim ve Onay Bildirimi | onOpenHomework | — |

## StudyRecordModal

[Kaynak](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudyRecordModal.tsx) · Çağıran bileşenler · StudentOverdueTasksView, StudentTasksView, StudentTodayTasksView, StudentWeeklyProgram

| Satır | Öğe | Görünen metin veya alan | İşlem veya veri | Özellik |
|---:|---|---|---|---|
| [135](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudyRecordModal.tsx#L135) | Başlık | Ödev Bildirimi | — | — |
| [140](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudyRecordModal.tsx#L140) | Düğme | — | onClose | — |
| [146](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudyRecordModal.tsx#L146) | Form | — | handleSubmit | — |
| [166](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudyRecordModal.tsx#L166) | Metin | Örn: 8. soruyu yapamadım, derste üzerinden geçebilir miyiz? | (e) =&gt; setNotes(e.target.value) | koşullu kilit |
| [178](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudyRecordModal.tsx#L178) | Düğme | Vazgeç | onClose | — |
| [185](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/student/StudyRecordModal.tsx#L185) | Düğme | Kaydediliyor... Günlük Hedefi Tamamladım Ödevi Yaptım | — | koşullu kilit |

## ClassAnalytics

[Kaynak](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ClassAnalytics.tsx) · Ana uygulamaya bağlı değil

| Satır | Öğe | Görünen metin veya alan | İşlem veya veri | Özellik |
|---:|---|---|---|---|
| [207](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ClassAnalytics.tsx#L207) | Başlık | Sınıf Analitik Raporu & Başarı Grafikleri | — | — |
| [221](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ClassAnalytics.tsx#L221) | Seçim | Tüm Sınıflar | (e) =&gt; setSelectedClassId(e.target.value) | — |
| [238](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ClassAnalytics.tsx#L238) | Seçim | Tüm Dersler | (e) =&gt; setSelectedSubjectId(e.target.value) | — |
| [339](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ClassAnalytics.tsx#L339) | Başlık | Sınıflara Göre Ödev Tamamlama Yüzdeleri (%) | — | — |
| [352](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ClassAnalytics.tsx#L352) | Sütun grafik | — | classCompletionChartData | — |
| [416](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ClassAnalytics.tsx#L416) | Başlık | Ders Bazlı Soru Gerçekleşme Oranı (%) | — | — |
| [429](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ClassAnalytics.tsx#L429) | Sütun grafik | — | subjectRealizationChartData | — |
| [491](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ClassAnalytics.tsx#L491) | Başlık | Öğrenci Bazlı Tamamlama & Gerçekleşme Sıralaması | — | — |
| [501](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ClassAnalytics.tsx#L501) | Tablo | — | — | — |
| [515](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ClassAnalytics.tsx#L515) | Tıklanabilir tr | % ( / ) / Soru %100 Tamamlandı + ekstra Gecikmiş - | onSelectStudent && onSelectStudent(row.studentId) | — |
| [579](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ClassAnalytics.tsx#L579) | Düğme | Öğrenci Profilini Aç | (e) =&gt; { e.stopPropagation(); if (onSelectStudent) onSelectStudent(row.stu… | — |

## ResourcesView

[Kaynak](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx) · Çağıran bileşenler · App

| Satır | Öğe | Görünen metin veya alan | İşlem veya veri | Özellik |
|---:|---|---|---|---|
| [733](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L733) | Düğme | — | setToastMessage('') | — |
| [745](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L745) | Başlık | Kaynaklar | — | — |
| [749](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L749) | Düğme | Yeni Kaynak Kitap Ekle Yeni Kaynak | setShowAddModal(true) | — |
| [761](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L761) | Seçim | Derse göre kaynakları filtrele | (event) =&gt; { const nextSubjectFilter = event.target.value; setSelectedSubj… | — |
| [802](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L802) | Tıklanabilir div | Sayfa CLASS STUDENT · Bireysel / sayfa · % Henüz sayfa ödevi verilmemiş. Konu Detay | setSelectedResource(res.id) | — |
| [826](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L826) | Başlık | — | — | — |
| [898](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L898) | Başlık | — | — | — |
| [913](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L913) | Düğme | Kaynağı Düzenle | handleOpenEditResource(activeRes) | — |
| [921](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L921) | Düğme | Kaynağı Sil | void handleOpenDeleteResource(activeRes.id) | — |
| [932](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L932) | Düğme | Öğrenciye Ata | handleOpenAssignModal() | — |
| [966](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L966) | Düğme | Konu ve Sayfa Aralıkları ( ) | setDetailTab('topics') | — |
| [978](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L978) | Düğme | Atamalar & Öğrenci İlerlemesi ( ) | { setDetailTab('assignments'); } | — |
| [994](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L994) | Başlık | Sınıf Bazında Verilen Ödev | — | — |
| [997](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L997) | Başlık | Öğrenci Bazında Verilen Ödev | — | — |
| [1006](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1006) | Başlık | Tanımlı Konular ve Sayfa Aralıkları | — | — |
| [1012](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1012) | Düğme | Yeni Konu Ekle | handleOpenAddTopic | — |
| [1027](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1027) | Düğme | İlk konuyu şimdi ekleyin | handleOpenAddTopic | — |
| [1059](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1059) | Düğme | Konuyu Düzenle | handleOpenEditTopic(topic) | — |
| [1066](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1066) | Düğme | Konuyu Sil | handleDeleteTopic(topic.id, topic.title) | — |
| [1082](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1082) | Tablo | — | — | — |
| [1110](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1110) | Düğme | Konuyu Düzenle | handleOpenEditTopic(topic) | — |
| [1117](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1117) | Düğme | Konuyu Sil | handleDeleteTopic(topic.id, topic.title) | — |
| [1142](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1142) | Başlık | Sınıf ve Bireysel Kaynak Atamaları | — | — |
| [1176](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1176) | Düğme | Sınıf kaynak atamasını kaldır | (event) =&gt; { event.preventDefault(); void handleRemoveClassAssignment(assi… | — |
| [1224](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1224) | Başlık | Tekil Öğrenci Atamaları | — | — |
| [1253](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1253) | Başlık | Öğrenci Bazlı Kaynak İlerlemesi | — | — |
| [1259](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1259) | Düğme | Yeni Öğrenci Ata | handleOpenAssignModal() | — |
| [1272](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1272) | Düğme | Öğrencilere şimdi atayın | handleOpenAssignModal() | — |
| [1309](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1309) | Başlık | — | — | — |
| [1368](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1368) | Düğme | Sayfa matrisini incele | setExpandedStudentId(isExpanded ? null : sr.studentId) | — |
| [1379](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1379) | Düğme | Kapsamı Düzenle | handleOpenEditSr(sr) | — |
| [1386](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1386) | Düğme | Atamayı Kaldır | handleRemoveStudentResource(sr.id, user?.fullName &#124;&#124; 'Öğrenci') | — |
| [1444](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1444) | Başlık | Kaynak Seçilmedi | — | — |
| [1459](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1459) | Başlık | Yeni Kaynak Kitap Tanımla | — | — |
| [1462](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1462) | Düğme | — | setShowAddModal(false) | — |
| [1467](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1467) | Form | — | handleCreateResource | — |
| [1480](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1480) | Giriş · text | Örn: Fenomen Fasikül 3 | (e) =&gt; setTitle(e.target.value) | zorunlu |
| [1492](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1492) | Seçim | — | (e) =&gt; setSubjectId(e.target.value) | — |
| [1507](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1507) | Giriş · text | Örn: Fenomen Yayınları | (e) =&gt; setPublisher(e.target.value) | — |
| [1518](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1518) | Seçim | 5. Sınıf 6. Sınıf 7. Sınıf 8. Sınıf (LGS) 9. Sınıf 10. Sınıf 11. Sınıf 12. Sınıf (Y… | (e) =&gt; setGradeLevel(Number(e.target.value)) | — |
| [1536](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1536) | Giriş · number | {totalPages} | (e) =&gt; { const val = Number(e.target.value); setTotalPages(val); setEndPag… | — |
| [1551](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1551) | Giriş · number | {startPage} | (e) =&gt; setStartPage(Number(e.target.value)) | — |
| [1562](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1562) | Giriş · number | {endPage} | (e) =&gt; setEndPage(Number(e.target.value)) | — |
| [1573](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1573) | Metin | Örn: 1. Dönem konuları, yeni nesil soru fasikülü... | (e) =&gt; setDescription(e.target.value) | — |
| [1590](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1590) | Düğme | Konu Ekle | handleAddTopicRow | — |
| [1602](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1602) | Giriş · text | Konu Başlığı (örn: Köklü İfadeler) | (e) =&gt; { const updated = \[...topicsInput\]; updated\[i\].title = e.target.val… | — |
| [1613](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1613) | Giriş · number | Başlangıç | (e) =&gt; { const updated = \[...topicsInput\]; updated\[i\].startPage = Number(e… | — |
| [1626](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1626) | Giriş · number | Bitiş | (e) =&gt; { const updated = \[...topicsInput\]; updated\[i\].endPage = Number(e.t… | — |
| [1639](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1639) | Düğme | — | handleRemoveTopicRow(i) | — |
| [1653](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1653) | Düğme | İptal | setShowAddModal(false) | — |
| [1660](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1660) | Düğme | Kaynağı Kütüphaneye Kaydet | — | — |
| [1678](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1678) | Başlık | Kaynak Kitap Bilgilerini Düzenle | — | — |
| [1681](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1681) | Düğme | — | setEditingResource(null) | — |
| [1686](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1686) | Form | — | handleSaveEditResource | — |
| [1696](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1696) | Giriş · text | {editTitle} | (e) =&gt; setEditTitle(e.target.value) | zorunlu |
| [1708](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1708) | Seçim | — | (e) =&gt; setEditSubjectId(e.target.value) | — |
| [1722](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1722) | Giriş · text | {editPublisher} | (e) =&gt; setEditPublisher(e.target.value) | — |
| [1734](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1734) | Giriş · number | {editGradeLevel} | (e) =&gt; setEditGradeLevel(Number(e.target.value)) | — |
| [1743](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1743) | Giriş · number | {editStartPage} | (e) =&gt; setEditStartPage(Number(e.target.value)) | — |
| [1752](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1752) | Giriş · number | {editEndPage} | (e) =&gt; { const v = Number(e.target.value); setEditEndPage(v); setEditTotal… | — |
| [1767](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1767) | Metin | — | (e) =&gt; setEditDescription(e.target.value) | — |
| [1777](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1777) | Düğme | İptal | setEditingResource(null) | — |
| [1784](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1784) | Düğme | Değişiklikleri Kaydet | — | — |
| [1804](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1804) | Başlık | Bu kaynağı silmek istediğinize emin misiniz? | — | — |
| [1835](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1835) | Düğme | Vazgeç | setDeletingResourceId(null) | koşullu kilit |
| [1842](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1842) | Düğme | Siliniyor... Kaynağı Sil | void handleConfirmDeleteResource() | koşullu kilit |
| [1860](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1860) | Başlık | Konuyu Düzenle Yeni Konu / Ünite Ekle | — | — |
| [1865](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1865) | Düğme | — | setShowTopicModal(false) | — |
| [1870](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1870) | Form | — | handleSaveTopic | — |
| [1881](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1881) | Giriş · text | Örn: Çarpanlar ve Katlar | (e) =&gt; setTopicTitle(e.target.value) | zorunlu |
| [1894](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1894) | Giriş · number | {topicStartPage} | (e) =&gt; setTopicStartPage(Number(e.target.value)) | — |
| [1905](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1905) | Giriş · number | {topicEndPage} | (e) =&gt; setTopicEndPage(Number(e.target.value)) | — |
| [1921](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1921) | Düğme | İptal | setShowTopicModal(false) | — |
| [1928](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1928) | Düğme | Güncelle Konuyu Ekle | — | — |
| [1946](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1946) | Başlık | Kaynağı Öğrenciye Ata | — | — |
| [1949](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1949) | Düğme | — | setShowAssignModal(false) | koşullu kilit |
| [1954](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1954) | Form | — | handleAssignSubmit | — |
| [1963](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1963) | Seçim | Sınıfın tamamı Sınıftaki tek öğrenci Özel öğrenci | (e) =&gt; { setAssignmentTarget(e.target.value as typeof assignmentTarget); s… | koşullu kilit |
| [1972](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1972) | Seçim | Sınıf seçin | (e) =&gt; { setSelectedClassFilter(e.target.value); setSelectedStudentIds(\[\])… | koşullu kilit |
| [1980](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L1980) | Seçim | Öğrenci seçin | (e) =&gt; setSelectedStudentIds(e.target.value ? \[e.target.value\] : \[\]) | koşullu kilit |
| [2004](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L2004) | Giriş · number | {activeResourcePageRange?.startPage ?? ''} | activeResourcePageRange?.startPage ?? '' | koşullu kilit, salt okunur |
| [2016](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L2016) | Giriş · number | {activeResourcePageRange?.endPage ?? ''} | activeResourcePageRange?.endPage ?? '' | koşullu kilit, salt okunur |
| [2038](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L2038) | Giriş · date | {assignTargetDate} | (e) =&gt; setAssignTargetDate(e.target.value) | koşullu kilit |
| [2051](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L2051) | Giriş · number | Örn: 20 | (e) =&gt; setAssignDailyTarget(e.target.value === '' ? '' : Number(e.target.v… | koşullu kilit |
| [2067](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L2067) | Metin | Örn: Bu fasikülü dönem sonuna kadar tamamlamanı hedefliyoruz... | (e) =&gt; setAssignDescription(e.target.value) | koşullu kilit |
| [2079](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L2079) | Düğme | İptal | setShowAssignModal(false) | koşullu kilit |
| [2087](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L2087) | Düğme | class Sınıfa atanıyor... Öğrenciler atanıyor... class Atandı Sınıf Seçin | — | koşullu kilit |
| [2118](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L2118) | Başlık | Atanan Kapsamı Düzenle | — | — |
| [2123](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L2123) | Düğme | — | setEditingStudentResource(null) | — |
| [2128](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L2128) | Form | — | handleSaveEditSr | — |
| [2138](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L2138) | Giriş · number | {editSrStartPage} | (e) =&gt; setEditSrStartPage(Number(e.target.value)) | — |
| [2149](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L2149) | Giriş · number | {editSrEndPage} | (e) =&gt; setEditSrEndPage(Number(e.target.value)) | — |
| [2163](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L2163) | Giriş · date | {editSrTargetDate} | (e) =&gt; setEditSrTargetDate(e.target.value) | — |
| [2172](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L2172) | Giriş · number | Örn: 25 | (e) =&gt; setEditSrDailyTarget(e.target.value === '' ? '' : Number(e.target.v… | — |
| [2184](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L2184) | Metin | — | (e) =&gt; setEditSrDescription(e.target.value) | — |
| [2193](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L2193) | Düğme | İptal | setEditingStudentResource(null) | — |
| [2200](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/ResourcesView.tsx#L2200) | Düğme | Kapsamı Güncelle | — | — |

## StudentDetail

[Kaynak](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentDetail.tsx) · Çağıran bileşenler · App

| Satır | Öğe | Görünen metin veya alan | İşlem veya veri | Özellik |
|---:|---|---|---|---|
| [109](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentDetail.tsx#L109) | Düğme | Geri Dön | onBack | — |
| [188](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentDetail.tsx#L188) | Düğme | Öğrenci Listesine Dön | onBack | — |
| [205](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentDetail.tsx#L205) | Başlık | — | — | — |
| [231](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentDetail.tsx#L231) | Düğme | Kaynak Ata | onOpenAssignResource(student.id) | — |
| [238](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentDetail.tsx#L238) | Düğme | Haftalık Programını Aç | onOpenPlanner(student.id) | — |
| [356](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentDetail.tsx#L356) | Düğme | Günlük Görevler & Çalışma Kayıtları | setActiveTab('tasks') | — |
| [366](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentDetail.tsx#L366) | Düğme | Kaynak Ödevleri & Sayfa Matrisi | setActiveTab('resources') | — |
| [376](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentDetail.tsx#L376) | Düğme | Ders & Branş Dağılımı (Çoklu Öğretmen) | setActiveTab('subjects') | — |
| [386](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentDetail.tsx#L386) | Düğme | Deneme Sonuçları | setActiveTab('exam-results') | — |
| [396](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentDetail.tsx#L396) | Düğme | İşlem Geçmişi & Denetim İzleri (Audit) | setActiveTab('audit') | — |
| [415](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentDetail.tsx#L415) | Başlık | Haftalık Görev Listesi ve Öğrencinin Kayıtları | — | — |
| [468](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentDetail.tsx#L468) | Başlık | Ödev Görevi | — | — |
| [535](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentDetail.tsx#L535) | Onay | {task.description &#124;&#124; resource?.title &#124;&#124; task.id} | (approved) =&gt; setDailyTaskApproval(task.id, currentUser.id, approved) | — |
| [556](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentDetail.tsx#L556) | Başlık | Kaynağa Göre Verilen Ödev | — | — |
| [569](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentDetail.tsx#L569) | Başlık | — | — | — |
| [599](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentDetail.tsx#L599) | Düğme | Kaynak Ata | onOpenAssignResource(student.id) | — |
| [628](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentDetail.tsx#L628) | Başlık | Kaynak | — | — |
| [671](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentDetail.tsx#L671) | Düğme | Atanan Kapsamı Düzenle | { setEditingSr(sr); setEditSrStart(sr.assignedStartPage); setEditSrEnd(sr.… | — |
| [686](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentDetail.tsx#L686) | Düğme | Atamayı Kaldır | async () =&gt; { if (window.confirm('Bu kaynak atamasını kaldırmak istediğini… | — |
| [794](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentDetail.tsx#L794) | Düğme | {'Sayfa ${pageNum}: ${statusText} • İncelemek için tıklayın'} | { if (res) { setSelectedMatrixPage({ pageNum, resource: res, topic: matchi… | — |
| [832](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentDetail.tsx#L832) | Başlık | 8-A Sınıfı Branş Dağılımı & Öğretmenler | — | — |
| [896](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentDetail.tsx#L896) | Başlık | İçin İşlem ve Değişiklik Geçmişi | — | — |
| [904](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentDetail.tsx#L904) | Düğme | Tüm Sistem Kayıtlarını Aç | setIsAuditModalOpen(true) | — |
| [917](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentDetail.tsx#L917) | Başlık | Henüz Denetim Kaydı Yok | — | — |
| [996](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentDetail.tsx#L996) | Başlık | Atanan Kapsamı Güncelle | — | — |
| [1004](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentDetail.tsx#L1004) | Düğme | — | setEditingSr(null) | — |
| [1009](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentDetail.tsx#L1009) | Form | — | async (e) =&gt; { e.preventDefault(); setSrError(''); const res = resources.f… | — |
| [1047](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentDetail.tsx#L1047) | Giriş · number | {editSrStart} | (e) =&gt; setEditSrStart(Number(e.target.value)) | — |
| [1056](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentDetail.tsx#L1056) | Giriş · number | {editSrEnd} | (e) =&gt; setEditSrEnd(Number(e.target.value)) | — |
| [1068](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentDetail.tsx#L1068) | Giriş · date | {editSrTargetDate} | (e) =&gt; setEditSrTargetDate(e.target.value) | — |
| [1077](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentDetail.tsx#L1077) | Giriş · number | Örn: 20 | (e) =&gt; setEditSrDailyTarget(e.target.value === '' ? '' : Number(e.target.v… | — |
| [1089](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentDetail.tsx#L1089) | Metin | Kapsam hakkında açıklama... | (e) =&gt; setEditSrDesc(e.target.value) | — |
| [1099](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentDetail.tsx#L1099) | Düğme | İptal | setEditingSr(null) | — |
| [1106](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentDetail.tsx#L1106) | Düğme | Kapsamı Güncelle | — | — |

## StudentList

[Kaynak](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentList.tsx) · Çağıran bileşenler · App

| Satır | Öğe | Görünen metin veya alan | İşlem veya veri | Özellik |
|---:|---|---|---|---|
| [182](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentList.tsx#L182) | Düğme | — | setSuccessToast('') | — |
| [192](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentList.tsx#L192) | Başlık | Öğrenci Yönetimi | — | — |
| [198](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentList.tsx#L198) | Düğme | Yeni Öğrenci Ekle | { // Teachers can only add individual/private students (institution-class … | — |
| [215](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentList.tsx#L215) | Giriş · text | Öğrenci adı, soyadı veya numarası ara... | (e) =&gt; setSearchQuery(e.target.value) | — |
| [226](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentList.tsx#L226) | Seçim | Tüm Sınıflar & Özel Ders Sınıfı Bireysel Özel Ders | (e) =&gt; setSelectedClassFilter(e.target.value) | — |
| [248](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentList.tsx#L248) | Başlık | Öğrenci Bulunamadı | — | — |
| [252](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentList.tsx#L252) | Düğme | Filtreleri Sıfırla | { setSearchQuery(''); setSelectedClassFilter('ALL'); } | — |
| [282](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentList.tsx#L282) | Düğme | — | onSelectStudent(student.id) | — |
| [286](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentList.tsx#L286) | Düğme | {'${user?.fullName &#124;&#124; 'Öğrenci'} okul numarasını düzenle'} | openSchoolNumberEditor(student.id, user?.fullName &#124;&#124; 'Öğrenci', student.st… | — |
| [310](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentList.tsx#L310) | Tıklanabilir div | Detay | (e) =&gt; e.stopPropagation() | — |
| [311](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentList.tsx#L311) | Düğme | Detay | onSelectStudent(student.id) | — |
| [326](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentList.tsx#L326) | Tablo | — | — | — |
| [352](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentList.tsx#L352) | Düğme | — | onSelectStudent(student.id) | — |
| [356](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentList.tsx#L356) | Düğme | {'${user?.fullName &#124;&#124; 'Öğrenci'} okul numarasını düzenle'} | openSchoolNumberEditor(student.id, user?.fullName &#124;&#124; 'Öğrenci', student.st… | — |
| [384](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentList.tsx#L384) | Tıklanabilir td | Detay | (e) =&gt; e.stopPropagation() | — |
| [385](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentList.tsx#L385) | Düğme | Detay | onSelectStudent(student.id) | — |
| [405](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentList.tsx#L405) | Form | — | handleSchoolNumberSave | — |
| [414](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentList.tsx#L414) | Başlık | student-school-number-title | — | — |
| [417](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentList.tsx#L417) | Düğme | Düzenlemeyi kapat | setEditingSchoolNumber(null) | — |
| [435](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentList.tsx#L435) | Giriş · text | {schoolNumberDraft} | (event) =&gt; setSchoolNumberDraft(event.target.value) | — |
| [446](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentList.tsx#L446) | Düğme | İptal | setEditingSchoolNumber(null) | koşullu kilit |
| [454](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentList.tsx#L454) | Düğme | Kaydediliyor... Kaydet | — | koşullu kilit |
| [473](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentList.tsx#L473) | Başlık | Yeni Öğrenci Ekle | — | — |
| [476](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentList.tsx#L476) | Düğme | — | setShowAddModal(false) | — |
| [484](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentList.tsx#L484) | Form | — | handleAddSubmit | — |
| [502](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentList.tsx#L502) | Düğme | Kurum Sınıfı Öğrencisi | setIsIndependent(false) | — |
| [513](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentList.tsx#L513) | Düğme | Bireysel Özel Ders | setIsIndependent(true) | — |
| [533](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentList.tsx#L533) | Giriş · text | Örn: Mehmet Demir | (e) =&gt; setFullName(e.target.value) | zorunlu |
| [548](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentList.tsx#L548) | Seçim | — | (e) =&gt; setClassId(e.target.value) | — |
| [563](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentList.tsx#L563) | Giriş · text | Örn: ÖZEL-02 | (e) =&gt; setStudentNumber(e.target.value) | — |
| [576](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentList.tsx#L576) | Giriş · tel | 05xx xxx xx xx | (e) =&gt; setPhone(e.target.value) | — |
| [588](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentList.tsx#L588) | Giriş · tel | 05xx xxx xx xx | (e) =&gt; setParentPhone(e.target.value) | — |
| [600](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentList.tsx#L600) | Metin | Hedef sınav, eksik konular, çalışma alışkanlıkları vb. | (e) =&gt; setNotes(e.target.value) | — |
| [611](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentList.tsx#L611) | Düğme | İptal | setShowAddModal(false) | — |
| [618](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentList.tsx#L618) | Düğme | Kaydediliyor... Öğrenciyi Kaydet | — | koşullu kilit |
| [640](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentList.tsx#L640) | Başlık | Öğrenci Başarıyla Oluşturuldu | — | — |
| [652](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentList.tsx#L652) | Düğme | E-postayı Kopyala | copyToClipboard(createdAccountInfo.email, 'email') | — |
| [669](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentList.tsx#L669) | Düğme | Şifreyi Kopyala | copyToClipboard(createdAccountInfo.initialPassword, 'password') | — |
| [689](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/StudentList.tsx#L689) | Düğme | Bilgileri Kaydettim, Kapat | setCreatedAccountInfo(null) | — |

## TaskModal

[Kaynak](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TaskModal.tsx) · Çağıran bileşenler · App, TeacherTasksView

| Satır | Öğe | Görünen metin veya alan | İşlem veya veri | Özellik |
|---:|---|---|---|---|
| [980](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TaskModal.tsx#L980) | Başlık | Ödevi Düzenle Yeni Ödev Ver | — | — |
| [1000](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TaskModal.tsx#L1000) | Düğme | ← Geri | onClose | — |
| [1009](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TaskModal.tsx#L1009) | Form | — | handleSubmit | — |
| [1037](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TaskModal.tsx#L1037) | Seçim | Öğrenci seçin... — Sınıfsız / Özel Öğrenci | (event) =&gt; onStudentChange?.(event.target.value) | koşullu kilit |
| [1055](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TaskModal.tsx#L1055) | Başlık | Ödev Hedefi | — | — |
| [1061](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TaskModal.tsx#L1061) | Seçim | Sınıf seçin... Özel Öğrenciler | (event) =&gt; { setSelectedClassId(event.target.value); setIsMakeupAssignment… | koşullu kilit |
| [1086](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TaskModal.tsx#L1086) | Giriş · checkbox | checkbox | (event) =&gt; { setIsMakeupAssignment(event.target.checked); setSelectedClass… | koşullu kilit |
| [1101](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TaskModal.tsx#L1101) | Seçim | Öğrenci seçin... | (event) =&gt; setSelectedStudentIds(event.target.value ? \[event.target.value\]… | koşullu kilit |
| [1132](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TaskModal.tsx#L1132) | Giriş · checkbox | checkbox | (event) =&gt; { const nextStudentIds = new Set(requestedClassStudentIds); if … | koşullu kilit |
| [1158](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TaskModal.tsx#L1158) | Seçim | Özel öğrenci seçin... | (event) =&gt; { setSelectedStudentIds(event.target.value ? \[event.target.valu… | koşullu kilit |
| [1217](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TaskModal.tsx#L1217) | Başlık | Tarih Aralığı | — | — |
| [1219](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TaskModal.tsx#L1219) | Tarih | Başlangıç Tarihi | (value) =&gt; { setTaskDate(value); if (value && (!dueDate &#124;&#124; dueDate &lt; value… | — |
| [1227](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TaskModal.tsx#L1227) | Tarih | Bitiş Tarihi (Son Gün) | (value) =&gt; setDueDate(value) | — |
| [1237](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TaskModal.tsx#L1237) | Başlık | Ödev İçeriği | — | — |
| [1243](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TaskModal.tsx#L1243) | Seçim | — | (e) =&gt; { setSubjectId(e.target.value); const newRes = resourcesAvailableFo… | — |
| [1262](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TaskModal.tsx#L1262) | Seçim | (Serbest Görev / Kaynaksız) ACTIVE ⚠️ (Arşivlenmiş Kaynak) | (e) =&gt; handleResourceChange(e.target.value) | — |
| [1295](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TaskModal.tsx#L1295) | Başlık | Ödev Konusu | — | — |
| [1297](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TaskModal.tsx#L1297) | Seçim | homework-topic | (event) =&gt; handleTopicChange(event.target.value) | zorunlu, koşullu kilit |
| [1336](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TaskModal.tsx#L1336) | Seçim | homework-page-range | (event) =&gt; { const \[start, end\] = event.target.value.split('-').map(Number… | koşullu kilit |
| [1394](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TaskModal.tsx#L1394) | Düğme | Geçmişi yeniden kontrol et | setPageLocksRetryCount((count) =&gt; count + 1) | — |
| [1430](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TaskModal.tsx#L1430) | Seçim | homework-second-topic | (event) =&gt; { const topicId = event.target.value; setSecondResourceTopicId(… | koşullu kilit |
| [1482](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TaskModal.tsx#L1482) | Seçim | İkinci ödev sayfa aralığı | (event) =&gt; { const \[start, end\] = event.target.value.split('-').map(Number… | koşullu kilit |
| [1531](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TaskModal.tsx#L1531) | Metin | Örn: 3. ve 4. sorular yeni nesil sorulardır, video çözümünü izle. | (e) =&gt; setDescription(e.target.value) | — |
| [1545](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TaskModal.tsx#L1545) | Düğme | İptal | onClose | koşullu kilit |
| [1555](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TaskModal.tsx#L1555) | Düğme | Kaydediliyor… Değişiklikleri Kaydet Ödevi Ver | — | koşullu kilit |

## TeacherDashboard

[Kaynak](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TeacherDashboard.tsx) · Çağıran bileşenler · App

| Satır | Öğe | Görünen metin veya alan | İşlem veya veri | Özellik |
|---:|---|---|---|---|
| [60](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TeacherDashboard.tsx#L60) | Başlık | Merhaba, | — | — |
| [65](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TeacherDashboard.tsx#L65) | Geri sayım | LgsCountdown | — | — |
| [72](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TeacherDashboard.tsx#L72) | Düğme | Ödevleri Yönet Düzenle veya sil | onNavigateTab('teacher-given-assignments') | — |
| [81](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TeacherDashboard.tsx#L81) | Düğme | Ödev Ver Yeni ödev oluştur | onNavigateTab('teacher-task-create') | — |
| [96](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TeacherDashboard.tsx#L96) | Düğme | Öğrencilerim Öğrencileri aç | onNavigateTab('teacher-students') | — |
| [109](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TeacherDashboard.tsx#L109) | Düğme | Aktif ödevler Aktif ödevleri görüntüle | onNavigateTab('teacher-tasks', 'IN_PROGRESS') | — |
| [122](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TeacherDashboard.tsx#L122) | Düğme | Kontrol bekleyen Veri doğrulanamadı Kontrole git | onNavigateTab('teacher-tasks', 'PENDING_VERIFICATION') | — |
| [135](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TeacherDashboard.tsx#L135) | Düğme | Geciken ödevler Geciken ödevleri gör | onNavigateTab('teacher-tasks', 'OVERDUE') | — |
| [150](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TeacherDashboard.tsx#L150) | Düğme | Tüm ödevlerim | onNavigateTab('teacher-tasks') | — |
| [157](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TeacherDashboard.tsx#L157) | Başlık | teacher-dashboard-links-title | — | — |
| [160](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TeacherDashboard.tsx#L160) | Düğme | — | onNavigateTab(tab, taskFilter) | — |

## TeacherReports

[Kaynak](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TeacherReports.tsx) · Çağıran bileşenler · App

| Satır | Öğe | Görünen metin veya alan | İşlem veya veri | Özellik |
|---:|---|---|---|---|
| [81](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TeacherReports.tsx#L81) | Başlık | Öğretmen Analiz & Raporlar | — | — |
| [91](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TeacherReports.tsx#L91) | Seçim | Sınıf filtresi | (event) =&gt; setSelectedClass(event.target.value) | — |
| [108](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TeacherReports.tsx#L108) | Düğme | Bugün | setTimeRange('daily') | — |
| [116](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TeacherReports.tsx#L116) | Düğme | Bu Hafta | setTimeRange('weekly') | — |
| [124](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TeacherReports.tsx#L124) | Düğme | Bu Ay | setTimeRange('monthly') | — |
| [228](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TeacherReports.tsx#L228) | Başlık | Öğrenci Bazlı Başarı Sıralaması | — | — |
| [239](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TeacherReports.tsx#L239) | Tıklanabilir div | Henüz hedef tanımlanmamış Henüz çalışma kaydı yok Soru | onSelectStudent(student.id) | — |
| [295](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TeacherReports.tsx#L295) | Başlık | Dikkat Gerektiren Görevler | — | — |

## TeacherTasksView

[Kaynak](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TeacherTasksView.tsx) · Çağıran bileşenler · App

| Satır | Öğe | Görünen metin veya alan | İşlem veya veri | Özellik |
|---:|---|---|---|---|
| [307](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TeacherTasksView.tsx#L307) | Başlık | Ödevlerim / Takip | — | — |
| [322](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TeacherTasksView.tsx#L322) | Başlık | Ödevleri Yönet | — | — |
| [325](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TeacherTasksView.tsx#L325) | Düğme | loading Yükleniyor… Yenile | void loadClassTaskAssignments() | koşullu kilit |
| [343](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TeacherTasksView.tsx#L343) | Tablo | — | — | — |
| [389](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TeacherTasksView.tsx#L389) | Düğme | {editLockReason} | { const editAssignment: ClassTaskAssignment = { ...assignment, parts: assi… | koşullu kilit |
| [412](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TeacherTasksView.tsx#L412) | Düğme | {!canDelete ? 'Yalnızca ilerleme kaydı olmayan, planlanmış ödevler silinebilir.' : … | void handleDeleteGivenClassAssignment(assignment, className) | koşullu kilit |
| [456](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TeacherTasksView.tsx#L456) | Düğme | {editLockReason} | { setEditingTask(task); setEditingClassAssignment(null); setTargetStudentI… | koşullu kilit |
| [470](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TeacherTasksView.tsx#L470) | Düğme | {!canDelete ? 'Yalnızca ilerleme kaydı olmayan, planlanmış ödevler silinebilir.' : … | void handleDeleteGivenTask(task, targetName) | koşullu kilit |
| [509](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TeacherTasksView.tsx#L509) | Düğme | — | setActiveFilter(tab.id as any) | — |
| [540](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TeacherTasksView.tsx#L540) | Giriş · text | Öğrenci adı, kitap adı veya ödev içeriği ara... | (e) =&gt; setSearchQuery(e.target.value) | — |
| [551](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TeacherTasksView.tsx#L551) | Seçim | Öğrenci filtresi | (e) =&gt; setSelectedStudentFilter(e.target.value) | — |
| [568](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TeacherTasksView.tsx#L568) | Seçim | Onay durumu filtresi | e =&gt; setApprovalFilter(e.target.value) | — |
| [610](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TeacherTasksView.tsx#L610) | Düğme | Öğrenci | onSelectStudent && onSelectStudent(task.studentId) | — |
| [675](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TeacherTasksView.tsx#L675) | Onay | {task.description &#124;&#124; resourceDisplayName &#124;&#124; task.id} | (approved) =&gt; setDailyTaskApproval(task.id, currentUser.id, approved) | — |
| [689](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TeacherTasksView.tsx#L689) | Tablo | — | — | — |
| [728](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TeacherTasksView.tsx#L728) | Düğme | Öğrenci | onSelectStudent && onSelectStudent(task.studentId) | — |
| [836](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/TeacherTasksView.tsx#L836) | Onay | {task.description &#124;&#124; resourceDisplayName &#124;&#124; task.id} | (approved) =&gt; setDailyTaskApproval(task.id, currentUser.id, approved) | — |

## WeeklyPlanner

[Kaynak](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/WeeklyPlanner.tsx) · Çağıran bileşenler · App

| Satır | Öğe | Görünen metin veya alan | İşlem veya veri | Özellik |
|---:|---|---|---|---|
| [78](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/WeeklyPlanner.tsx#L78) | Başlık | Haftalık Çalışma Programlayıcı | — | — |
| [91](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/WeeklyPlanner.tsx#L91) | Seçim | ( Özel Ders ) | (event) =&gt; setSelectedStudentId(event.target.value) | — |
| [109](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/WeeklyPlanner.tsx#L109) | Düğme | Önceki Hafta | setCurrentWeekStart((previous) =&gt; shiftDate(previous, -7)) | — |
| [137](https://github.com/nurikara077/LGS-Ogrenci-takip-/blob/d69f0cf98bc955d80ee4cf6918e78fdcaa11eadc/src/components/teacher/WeeklyPlanner.tsx#L137) | Düğme | Sonraki Hafta | setCurrentWeekStart((previous) =&gt; shiftDate(previous, 7)) | — |

[208 · Regresyon sonuçları](regresyon-208.md) · [Kontrol kanıtları](kanit-208.md)
