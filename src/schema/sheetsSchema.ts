/**
 * Google Sheets Database Schema Specification
 * 
 * Defines the relational schema, sheet names, columns, data types,
 * primary keys, foreign keys, and migration dependency sequence for
 * the Google Drive based "Ogrenci_Takip_Database" workbook.
 */

export interface SheetColumnDefinition {
  name: string;
  type: 'string' | 'number' | 'boolean' | 'date' | 'json';
  required: boolean;
  description: string;
  isPrimaryKey?: boolean;
  foreignKey?: {
    targetSheet: string;
    targetColumn: string;
  };
}

export interface SheetDefinition {
  sheetName: string;
  description: string;
  primaryKey: string;
  columns: SheetColumnDefinition[];
}

/**
 * All 19 Required Sheets for the Single-Institution Database
 */
export const SHEETS_SCHEMA: Record<string, SheetDefinition> = {
  Organization: {
    sheetName: 'Organization',
    description: 'Kurum genel bilgileri (Tek kurum)',
    primaryKey: 'id',
    columns: [
      { name: 'id', type: 'string', required: true, isPrimaryKey: true, description: 'Benzersiz kurum ID (örn: org-1)' },
      { name: 'name', type: 'string', required: true, description: 'Kurum resmi adı' },
      { name: 'code', type: 'string', required: true, description: 'Kurum kısa kodu' },
      { name: 'logoUrl', type: 'string', required: false, description: 'Kurum logo görseli URL' },
      { name: 'createdAt', type: 'date', required: true, description: 'Oluşturulma ISO tarihi' },
    ],
  },

  Users: {
    sheetName: 'Users',
    description: 'Sistem kullanıcıları (Koordinatör, Öğretmen, Öğrenci)',
    primaryKey: 'id',
    columns: [
      { name: 'id', type: 'string', required: true, isPrimaryKey: true, description: 'Benzersiz kullanıcı ID (örn: user-xxx)' },
      { name: 'username', type: 'string', required: true, description: 'Normalize edilmiş kullanıcı adı (ad.soyad)' },
      { name: 'passwordHash', type: 'string', required: true, description: 'PBKDF2/Salted güvenli şifre hash özeti' },
      { name: 'fullName', type: 'string', required: true, description: 'Kullanıcı Adı ve Soyadı' },
      { name: 'email', type: 'string', required: true, description: 'E-posta adresi' },
      { name: 'phone', type: 'string', required: false, description: 'Telefon numarası' },
      { name: 'role', type: 'string', required: true, description: 'Kullanıcı rolü (COORDINATOR | TEACHER | STUDENT)' },
      { name: 'isActive', type: 'boolean', required: true, description: 'Hesap aktiflik durumu' },
      { name: 'mustChangePassword', type: 'boolean', required: true, description: 'İlk girişte şifre değiştirme zorunluluğu' },
      { name: 'avatarUrl', type: 'string', required: false, description: 'Profil fotoğrafı URL' },
      { name: 'organizationId', type: 'string', required: false, foreignKey: { targetSheet: 'Organization', targetColumn: 'id' }, description: 'Kurum referansı' },
      { name: 'createdAt', type: 'date', required: true, description: 'Kayıt tarihi' },
      { name: 'updatedAt', type: 'date', required: false, description: 'Son güncelleme tarihi' },
    ],
  },

  TeacherProfiles: {
    sheetName: 'TeacherProfiles',
    description: 'Öğretmen profili ve branş bilgileri',
    primaryKey: 'id',
    columns: [
      { name: 'id', type: 'string', required: true, isPrimaryKey: true, description: 'Öğretmen profil ID (örn: tp-xxx)' },
      { name: 'userId', type: 'string', required: true, foreignKey: { targetSheet: 'Users', targetColumn: 'id' }, description: 'Kullanıcı referansı' },
      { name: 'branchSubjectId', type: 'string', required: true, foreignKey: { targetSheet: 'Subjects', targetColumn: 'id' }, description: 'Ana branş ders ID' },
      { name: 'branch', type: 'string', required: false, description: 'Branş adı (örn: Matematik)' },
      { name: 'title', type: 'string', required: false, description: 'Ünvan' },
      { name: 'isIndependent', type: 'boolean', required: true, description: 'Bağımsız/özel ders veren eğitmen bayrağı' },
      { name: 'bio', type: 'string', required: false, description: 'Biyografi veya açıklama' },
      { name: 'organizationId', type: 'string', required: false, foreignKey: { targetSheet: 'Organization', targetColumn: 'id' }, description: 'Kurum referansı' },
      { name: 'createdAt', type: 'date', required: true, description: 'Kayıt tarihi' },
      { name: 'updatedAt', type: 'date', required: false, description: 'Güncelleme tarihi' },
    ],
  },

  StudentProfiles: {
    sheetName: 'StudentProfiles',
    description: 'Öğrenci profili, sınıf ve veli bilgileri',
    primaryKey: 'id',
    columns: [
      { name: 'id', type: 'string', required: true, isPrimaryKey: true, description: 'Öğrenci profil ID (örn: sp-xxx)' },
      { name: 'userId', type: 'string', required: true, foreignKey: { targetSheet: 'Users', targetColumn: 'id' }, description: 'Kullanıcı referansı' },
      { name: 'classId', type: 'string', required: false, foreignKey: { targetSheet: 'Classes', targetColumn: 'id' }, description: 'Sınıf referansı' },
      { name: 'studentNumber', type: 'string', required: false, description: 'Öğrenci okul numarası' },
      { name: 'parentPhone', type: 'string', required: false, description: 'Veli iletişim telefonu' },
      { name: 'notes', type: 'string', required: false, description: 'Öğrenci özel notları' },
      { name: 'organizationId', type: 'string', required: false, foreignKey: { targetSheet: 'Organization', targetColumn: 'id' }, description: 'Kurum referansı' },
      { name: 'createdAt', type: 'date', required: true, description: 'Kayıt tarihi' },
      { name: 'updatedAt', type: 'date', required: false, description: 'Güncelleme tarihi' },
    ],
  },

  TeacherStudentRelations: {
    sheetName: 'TeacherStudentRelations',
    description: 'Öğretmen - Öğrenci birebir ve kurumsal mentorluk eşleşmeleri',
    primaryKey: 'id',
    columns: [
      { name: 'id', type: 'string', required: true, isPrimaryKey: true, description: 'Eşleşme ID (örn: tsr-xxx)' },
      { name: 'teacherId', type: 'string', required: true, foreignKey: { targetSheet: 'TeacherProfiles', targetColumn: 'id' }, description: 'Öğretmen profil ID' },
      { name: 'studentId', type: 'string', required: true, foreignKey: { targetSheet: 'StudentProfiles', targetColumn: 'id' }, description: 'Öğrenci profil ID' },
      { name: 'relationType', type: 'string', required: true, description: 'Eşleşme tipi (INSTITUTIONAL | PRIVATE_TUTOR)' },
      { name: 'organizationId', type: 'string', required: false, foreignKey: { targetSheet: 'Organization', targetColumn: 'id' }, description: 'Kurum referansı' },
      { name: 'isActive', type: 'boolean', required: true, description: 'Aktiflik durumu' },
      { name: 'createdAt', type: 'date', required: true, description: 'Oluşturulma tarihi' },
    ],
  },

  TeacherClassRelations: {
    sheetName: 'TeacherClassRelations',
    description: 'Öğretmenin hangi sınıfta hangi derse girdiği ilişkisi',
    primaryKey: 'id',
    columns: [
      { name: 'id', type: 'string', required: true, isPrimaryKey: true, description: 'İlişki ID (örn: tcr-xxx)' },
      { name: 'teacherId', type: 'string', required: true, foreignKey: { targetSheet: 'TeacherProfiles', targetColumn: 'id' }, description: 'Öğretmen profil ID' },
      { name: 'classId', type: 'string', required: true, foreignKey: { targetSheet: 'Classes', targetColumn: 'id' }, description: 'Sınıf ID' },
      { name: 'subjectId', type: 'string', required: true, foreignKey: { targetSheet: 'Subjects', targetColumn: 'id' }, description: 'Ders ID' },
      { name: 'createdAt', type: 'date', required: true, description: 'Oluşturulma tarihi' },
    ],
  },

  Classes: {
    sheetName: 'Classes',
    description: 'Kurum sınıfları ve şubeleri',
    primaryKey: 'id',
    columns: [
      { name: 'id', type: 'string', required: true, isPrimaryKey: true, description: 'Sınıf ID (örn: class-xxx)' },
      { name: 'organizationId', type: 'string', required: true, foreignKey: { targetSheet: 'Organization', targetColumn: 'id' }, description: 'Kurum referansı' },
      { name: 'name', type: 'string', required: true, description: 'Sınıf/Şube adı (örn: 8-A, 12-SAY)' },
      { name: 'gradeLevel', type: 'number', required: true, description: 'Kademe (8, 12 vb.)' },
      { name: 'academicYear', type: 'string', required: true, description: 'Akademik yıl (örn: 2024-2025)' },
      { name: 'createdAt', type: 'date', required: true, description: 'Kayıt tarihi' },
    ],
  },

  Subjects: {
    sheetName: 'Subjects',
    description: 'Müfredat dersleri ve renk tanımları',
    primaryKey: 'id',
    columns: [
      { name: 'id', type: 'string', required: true, isPrimaryKey: true, description: 'Ders ID (örn: sub-mat-8)' },
      { name: 'name', type: 'string', required: true, description: 'Ders adı (örn: Matematik)' },
      { name: 'code', type: 'string', required: true, description: 'Ders kodu (örn: MAT)' },
      { name: 'colorHex', type: 'string', required: true, description: 'Arayüz rozet rengi (#3B82F6)' },
      { name: 'isCustom', type: 'boolean', required: true, description: 'Özel kurum dersi mi' },
      { name: 'createdAt', type: 'date', required: true, description: 'Kayıt tarihi' },
    ],
  },

  Resources: {
    sheetName: 'Resources',
    description: 'Kaynak kitaplar, soru bankaları ve denemeler',
    primaryKey: 'id',
    columns: [
      { name: 'id', type: 'string', required: true, isPrimaryKey: true, description: 'Kaynak ID (örn: res-mat-8)' },
      { name: 'title', type: 'string', required: true, description: 'Kitap tam adı' },
      { name: 'publisher', type: 'string', required: true, description: 'Yayınevi adı' },
      { name: 'subjectId', type: 'string', required: true, foreignKey: { targetSheet: 'Subjects', targetColumn: 'id' }, description: 'İlişkili ders' },
      { name: 'gradeLevel', type: 'number', required: true, description: 'Sınıf kademesi' },
      { name: 'totalPages', type: 'number', required: true, description: 'Kitabın toplam sayfa sayısı (İlerleme paydası)' },
      { name: 'startPage', type: 'number', required: false, description: 'Başlangıç sayfa no (varsayılan 1)' },
      { name: 'endPage', type: 'number', required: false, description: 'Bitiş sayfa no' },
      { name: 'description', type: 'string', required: false, description: 'Kitap açıklaması veya basım detayı' },
      { name: 'status', type: 'string', required: true, description: 'Durum (ACTIVE | ARCHIVED)' },
      { name: 'createdByTeacherId', type: 'string', required: false, foreignKey: { targetSheet: 'TeacherProfiles', targetColumn: 'id' }, description: 'Ekleyen öğretmen veya koordinatör' },
      { name: 'organizationId', type: 'string', required: false, foreignKey: { targetSheet: 'Organization', targetColumn: 'id' }, description: 'Kurum referansı' },
      { name: 'isDeleted', type: 'boolean', required: false, description: 'Silindi bayrağı' },
      { name: 'deletedAt', type: 'date', required: false, description: 'Silinme tarihi' },
      { name: 'createdAt', type: 'date', required: true, description: 'Oluşturulma tarihi' },
      { name: 'updatedAt', type: 'date', required: false, description: 'Güncelleme tarihi' },
    ],
  },

  ResourceTopics: {
    sheetName: 'ResourceTopics',
    description: 'Kitapların konu fihristi ve sayfa aralıkları',
    primaryKey: 'id',
    columns: [
      { name: 'id', type: 'string', required: true, isPrimaryKey: true, description: 'Konu ID (örn: top-mat-8-1)' },
      { name: 'resourceId', type: 'string', required: true, foreignKey: { targetSheet: 'Resources', targetColumn: 'id' }, description: 'Ait olduğu kitap' },
      { name: 'title', type: 'string', required: true, description: 'Konu başlığı (örn: Çarpanlar ve Katlar)' },
      { name: 'startPage', type: 'number', required: true, description: 'Konunun başladığı sayfa' },
      { name: 'endPage', type: 'number', required: true, description: 'Konunun bittiği sayfa' },
      { name: 'orderIndex', type: 'number', required: true, description: 'Kitap içindeki konu sırası' },
      { name: 'createdAt', type: 'date', required: true, description: 'Kayıt tarihi' },
    ],
  },

  TeacherResources: {
    sheetName: 'TeacherResources',
    description: 'Öğretmene atanmış ve öğretmen tarafından kullanılabilir kitaplar',
    primaryKey: 'id',
    columns: [
      { name: 'id', type: 'string', required: true, isPrimaryKey: true, description: 'Atama ID (örn: tr-xxx)' },
      { name: 'teacherId', type: 'string', required: true, foreignKey: { targetSheet: 'TeacherProfiles', targetColumn: 'id' }, description: 'Öğretmen ID' },
      { name: 'resourceId', type: 'string', required: true, foreignKey: { targetSheet: 'Resources', targetColumn: 'id' }, description: 'Kaynak kitap ID' },
      { name: 'assignedBy', type: 'string', required: true, foreignKey: { targetSheet: 'Users', targetColumn: 'id' }, description: 'Atamayı yapan kullanıcı ID' },
      { name: 'assignedAt', type: 'date', required: true, description: 'Atanma tarihi' },
      { name: 'isActive', type: 'boolean', required: true, description: 'Aktiflik durumu' },
      { name: 'organizationId', type: 'string', required: false, foreignKey: { targetSheet: 'Organization', targetColumn: 'id' }, description: 'Kurum referansı' },
      { name: 'createdAt', type: 'date', required: true, description: 'Kayıt tarihi' },
      { name: 'updatedAt', type: 'date', required: false, description: 'Güncelleme tarihi' },
    ],
  },

  StudentResources: {
    sheetName: 'StudentResources',
    description: 'Öğrenciye hedeflenen kitap, sayfa aralığı ve soru hedefi',
    primaryKey: 'id',
    columns: [
      { name: 'id', type: 'string', required: true, isPrimaryKey: true, description: 'Öğrenci kaynak atama ID (örn: sr-xxx)' },
      { name: 'studentId', type: 'string', required: true, foreignKey: { targetSheet: 'StudentProfiles', targetColumn: 'id' }, description: 'Öğrenci profil ID' },
      { name: 'resourceId', type: 'string', required: true, foreignKey: { targetSheet: 'Resources', targetColumn: 'id' }, description: 'Kaynak kitap ID' },
      { name: 'assignedByTeacherId', type: 'string', required: true, foreignKey: { targetSheet: 'TeacherProfiles', targetColumn: 'id' }, description: 'Atayan öğretmen ID' },
      { name: 'assignedStartPage', type: 'number', required: true, description: 'Atanan başlangıç sayfası' },
      { name: 'assignedEndPage', type: 'number', required: true, description: 'Atanan bitiş sayfası' },
      { name: 'targetDate', type: 'date', required: false, description: 'Hedef bitiş tarihi' },
      { name: 'dailyQuestionTarget', type: 'number', required: false, description: 'Günlük soru hedefi' },
      { name: 'description', type: 'string', required: false, description: 'Özel açıklama/not' },
      { name: 'status', type: 'string', required: true, description: 'Durum (ACTIVE | COMPLETED | PAUSED)' },
      { name: 'assignedAt', type: 'date', required: true, description: 'Atanma tarihi' },
    ],
  },

  StudentCompletedPages: {
    sheetName: 'StudentCompletedPages',
    description: 'Öğrencinin bitirdiği tekil sayfalar (Kitap İlerleme hesaplamasının temel kaydı)',
    primaryKey: 'id',
    columns: [
      { name: 'id', type: 'string', required: true, isPrimaryKey: true, description: 'Tamamlanan sayfa kayıt ID' },
      { name: 'studentResourceId', type: 'string', required: true, foreignKey: { targetSheet: 'StudentResources', targetColumn: 'id' }, description: 'İlgili öğrenci-kaynak ataması' },
      { name: 'studentId', type: 'string', required: true, foreignKey: { targetSheet: 'StudentProfiles', targetColumn: 'id' }, description: 'Öğrenci ID' },
      { name: 'pageNumber', type: 'number', required: true, description: 'Tamamlanan sayfa numarası' },
      { name: 'studyRecordId', type: 'string', required: false, foreignKey: { targetSheet: 'StudyRecords', targetColumn: 'id' }, description: 'Kaynak çalışma kaydı ID' },
      { name: 'completedAt', type: 'date', required: true, description: 'Tamamlanma tarihi' },
    ],
  },

  WeeklyPlans: {
    sheetName: 'WeeklyPlans',
    description: 'Öğrencinin haftalık çalışma takvimi konteyneri',
    primaryKey: 'id',
    columns: [
      { name: 'id', type: 'string', required: true, isPrimaryKey: true, description: 'Haftalık plan ID (örn: wp-xxx)' },
      { name: 'studentId', type: 'string', required: true, foreignKey: { targetSheet: 'StudentProfiles', targetColumn: 'id' }, description: 'Öğrenci ID' },
      { name: 'weekStartDate', type: 'date', required: true, description: 'Hafta başlangıç Pazartesi ISO tarihi (YYYY-MM-DD)' },
      { name: 'weekEndDate', type: 'date', required: true, description: 'Hafta bitiş Pazar ISO tarihi (YYYY-MM-DD)' },
      { name: 'title', type: 'string', required: false, description: 'Plan başlığı veya haftası' },
      { name: 'createdAt', type: 'date', required: true, description: 'Oluşturulma tarihi' },
    ],
  },

  DailyTasks: {
    sheetName: 'DailyTasks',
    description: 'Öğrenciye atanan günlük ödevler ve görevler',
    primaryKey: 'id',
    columns: [
      { name: 'id', type: 'string', required: true, isPrimaryKey: true, description: 'Görev ID (örn: task-xxx)' },
      { name: 'weeklyPlanId', type: 'string', required: true, foreignKey: { targetSheet: 'WeeklyPlans', targetColumn: 'id' }, description: 'Haftalık plan referansı' },
      { name: 'studentId', type: 'string', required: true, foreignKey: { targetSheet: 'StudentProfiles', targetColumn: 'id' }, description: 'Öğrenci profil ID' },
      { name: 'teacherId', type: 'string', required: true, foreignKey: { targetSheet: 'TeacherProfiles', targetColumn: 'id' }, description: 'Görevi veren öğretmen ID' },
      { name: 'subjectId', type: 'string', required: true, foreignKey: { targetSheet: 'Subjects', targetColumn: 'id' }, description: 'Ders referansı' },
      { name: 'resourceId', type: 'string', required: false, foreignKey: { targetSheet: 'Resources', targetColumn: 'id' }, description: 'Kaynak kitap referansı' },
      { name: 'resourceTopicId', type: 'string', required: false, foreignKey: { targetSheet: 'ResourceTopics', targetColumn: 'id' }, description: 'Konu referansı' },
      { name: 'taskDate', type: 'date', required: true, description: 'Görevin yapılacağı gün (YYYY-MM-DD)' },
      { name: 'startDate', type: 'date', required: false, description: 'Başlangıç tarihi' },
      { name: 'dueDate', type: 'date', required: false, description: 'Bitiş / son teslim tarihi' },
      { name: 'dayOfWeek', type: 'string', required: false, description: 'Günün adı (Pazartesi vb.)' },
      { name: 'taskType', type: 'string', required: true, description: 'Görev türü (QUESTION_TARGET | TOPIC_STUDY | PRACTICE_EXAM | BOOK_READING)' },
      { name: 'targetQuestionCount', type: 'number', required: false, description: 'Hedef soru sayısı' },
      { name: 'targetDurationMinutes', type: 'number', required: false, description: 'Hedef çalışma süresi (dakika)' },
      { name: 'startPage', type: 'number', required: false, description: 'Ödev başlangıç sayfası' },
      { name: 'endPage', type: 'number', required: false, description: 'Ödev bitiş sayfası' },
      { name: 'description', type: 'string', required: false, description: 'Görev talimatı' },
      { name: 'status', type: 'string', required: true, description: 'Durum (PENDING | COMPLETED | OVERDUE)' },
      { name: 'verificationStatus', type: 'string', required: true, description: 'Öğretmen onay durumu (UNVERIFIED | VERIFIED | REJECTED)' },
      { name: 'verifiedBy', type: 'string', required: false, foreignKey: { targetSheet: 'Users', targetColumn: 'id' }, description: 'Onaylayan kullanıcı' },
      { name: 'verifiedAt', type: 'date', required: false, description: 'Onay tarihi' },
      { name: 'verificationNote', type: 'string', required: false, description: 'Onay/ret notu' },
      { name: 'originalTaskDate', type: 'date', required: false, description: 'Erteleme öncesi asıl tarih' },
      { name: 'completionDate', type: 'date', required: false, description: 'Öğrencinin tamamladığı tarih' },
      { name: 'copiedFromTaskId', type: 'string', required: false, description: 'Kopyalanan görev referansı' },
      { name: 'revisionCount', type: 'number', required: false, description: 'Revizyon sayısı' },
      { name: 'isCompleted', type: 'boolean', required: true, description: 'Tamamlandı mı bayrağı' },
      { name: 'isDeleted', type: 'boolean', required: false, description: 'Silindi bayrağı' },
      { name: 'deletedAt', type: 'date', required: false, description: 'Silinme tarihi' },
      { name: 'createdAt', type: 'date', required: true, description: 'Kayıt tarihi' },
    ],
  },

  StudyRecords: {
    sheetName: 'StudyRecords',
    description: 'Öğrencinin yaptığı fiili çalışma kayıtları',
    primaryKey: 'id',
    columns: [
      { name: 'id', type: 'string', required: true, isPrimaryKey: true, description: 'Çalışma kaydı ID (örn: sr-xxx)' },
      { name: 'dailyTaskId', type: 'string', required: true, foreignKey: { targetSheet: 'DailyTasks', targetColumn: 'id' }, description: 'Bağlı görev ID' },
      { name: 'studentId', type: 'string', required: true, foreignKey: { targetSheet: 'StudentProfiles', targetColumn: 'id' }, description: 'Öğrenci ID' },
      { name: 'subjectId', type: 'string', required: true, foreignKey: { targetSheet: 'Subjects', targetColumn: 'id' }, description: 'Ders ID' },
      { name: 'resourceId', type: 'string', required: false, foreignKey: { targetSheet: 'Resources', targetColumn: 'id' }, description: 'Kaynak kitap ID' },
      { name: 'recordDate', type: 'date', required: true, description: 'Çalışma yapılan tarih' },
      { name: 'actualQuestionCount', type: 'number', required: true, description: 'Çözülen gerçek soru sayısı' },
      { name: 'actualDurationMinutes', type: 'number', required: true, description: 'Gerçekleşen çalışma süresi (dk)' },
      { name: 'completedStartPage', type: 'number', required: false, description: 'Bitirilen ilk sayfa' },
      { name: 'completedEndPage', type: 'number', required: false, description: 'Bitirilen son sayfa' },
      { name: 'studentNotes', type: 'string', required: false, description: 'Öğrenci çalışma notu' },
      { name: 'isDeleted', type: 'boolean', required: false, description: 'Silindi bayrağı' },
      { name: 'deletedAt', type: 'date', required: false, description: 'Silinme tarihi' },
      { name: 'createdAt', type: 'date', required: true, description: 'Kayıt tarihi' },
    ],
  },

  Notifications: {
    sheetName: 'Notifications',
    description: 'Kullanıcı sistem bildirimleri',
    primaryKey: 'id',
    columns: [
      { name: 'id', type: 'string', required: true, isPrimaryKey: true, description: 'Bildirim ID (örn: notif-xxx)' },
      { name: 'userId', type: 'string', required: true, foreignKey: { targetSheet: 'Users', targetColumn: 'id' }, description: 'Hedef kullanıcı ID' },
      { name: 'title', type: 'string', required: true, description: 'Bildirim başlığı' },
      { name: 'message', type: 'string', required: true, description: 'Bildirim mesaj metni' },
      { name: 'type', type: 'string', required: true, description: 'Tür (TASK_ASSIGNED | TASK_VERIFIED | TASK_OVERDUE | SYSTEM)' },
      { name: 'isRead', type: 'boolean', required: true, description: 'Okundu durumu' },
      { name: 'relatedTaskId', type: 'string', required: false, foreignKey: { targetSheet: 'DailyTasks', targetColumn: 'id' }, description: 'İlgili görev ID' },
      { name: 'relatedStudentId', type: 'string', required: false, foreignKey: { targetSheet: 'StudentProfiles', targetColumn: 'id' }, description: 'İlgili öğrenci ID' },
      { name: 'createdAt', type: 'date', required: true, description: 'Gönderim tarihi' },
    ],
  },

  AuditLogs: {
    sheetName: 'AuditLogs',
    description: 'Koordinatör ve sistem güvenlik denetim kayıtları',
    primaryKey: 'id',
    columns: [
      { name: 'id', type: 'string', required: true, isPrimaryKey: true, description: 'Denetim kayıt ID' },
      { name: 'actorId', type: 'string', required: true, foreignKey: { targetSheet: 'Users', targetColumn: 'id' }, description: 'İşlemi yapan kullanıcı ID' },
      { name: 'actorName', type: 'string', required: true, description: 'İşlemi yapan kullanıcı adı' },
      { name: 'actorRole', type: 'string', required: true, description: 'İşlemi yapan kullanıcı rolü' },
      { name: 'action', type: 'string', required: true, description: 'Eylem (CREATE_USER, RESET_PASSWORD, ASSIGN_RESOURCE vb.)' },
      { name: 'targetType', type: 'string', required: true, description: 'Hedef nesne tipi (USER, TASK, RESOURCE vb.)' },
      { name: 'targetId', type: 'string', required: true, description: 'Hedef nesne ID' },
      { name: 'timestamp', type: 'date', required: true, description: 'İşlem zamanı' },
      { name: 'previousValueJson', type: 'json', required: false, description: 'Eski değer (JSON formatında)' },
      { name: 'newValueJson', type: 'json', required: false, description: 'Yeni değer (JSON formatında)' },
      { name: 'note', type: 'string', required: false, description: 'Ek açıklama' },
    ],
  },

  AppSettings: {
    sheetName: 'AppSettings',
    description: 'Uygulama genel yapılandırma ve parametre ayarları',
    primaryKey: 'key',
    columns: [
      { name: 'key', type: 'string', required: true, isPrimaryKey: true, description: 'Ayar anahtarı (örn: SCHEMA_VERSION)' },
      { name: 'value', type: 'string', required: true, description: 'Ayar değeri' },
      { name: 'description', type: 'string', required: false, description: 'Ayar açıklaması' },
      { name: 'updatedAt', type: 'date', required: true, description: 'Son güncelleme tarihi' },
    ],
  },
};

/**
 * Migration Dependency Sequence (Foreign Key Topological Order)
 * 
 * When migrating data to Google Sheets, sheets MUST be populated
 * in this exact order to guarantee referential integrity and avoid
 * foreign key constraint violations.
 */
export const MIGRATION_DEPENDENCY_SEQUENCE: string[] = [
  'Organization',            // 1. Root entity: Single institution
  'AppSettings',             // 2. Global configurations & metadata
  'Subjects',                // 3. Independent curricular reference
  'Classes',                 // 4. Depends on Organization
  'Users',                   // 5. Depends on Organization
  'TeacherProfiles',         // 6. Depends on Users, Subjects, Organization
  'StudentProfiles',         // 7. Depends on Users, Classes, Organization
  'TeacherStudentRelations', // 8. Depends on TeacherProfiles, StudentProfiles
  'TeacherClassRelations',   // 9. Depends on TeacherProfiles, Classes, Subjects
  'Resources',               // 10. Depends on Subjects, TeacherProfiles
  'ResourceTopics',          // 11. Depends on Resources
  'TeacherResources',        // 12. Depends on TeacherProfiles, Resources
  'StudentResources',        // 13. Depends on StudentProfiles, Resources, TeacherProfiles
  'WeeklyPlans',             // 14. Depends on StudentProfiles
  'DailyTasks',              // 15. Depends on WeeklyPlans, StudentProfiles, TeacherProfiles, Resources
  'StudyRecords',            // 16. Depends on DailyTasks, StudentProfiles
  'StudentCompletedPages',   // 17. Depends on StudentResources, StudentProfiles, StudyRecords
  'Notifications',           // 18. Depends on Users, DailyTasks, StudentProfiles
  'AuditLogs',               // 19. Depends on Users
];
