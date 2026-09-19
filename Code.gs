const ALLOWED_ENTITIES = [
  "Kurumlar",
  "Kullanicilar",
  "Ogrenciler",
  "Ogretmenler",
  "Siniflar",
  "Dersler",
  "OgretmenOgrenciIliskileri",
  "OgretmenSinifIliskileri",
  "Kaynaklar",
  "KaynakKonulari",
  "OgretmenKaynakAtamalari",
  "OgrenciKaynakAtamalari",
  "TamamlananSayfalar",
  "HaftalikPlanlar",
  "Gorevler",
  "CalismaKayitlari",
  "Bildirimler",
  "IslemKayitlari",
  "UygulamaAyarlari"
 ];

var SNAPSHOT_ENTITIES = {
  organizations: "Kurumlar",
  users: "Kullanicilar",
  studentProfiles: "Ogrenciler",
  teacherProfiles: "Ogretmenler",
  teacherClassRelations: "OgretmenSinifIliskileri",
  classes: "Siniflar",
  subjects: "Dersler",
  resources: "Kaynaklar",
  resourceTopics: "KaynakKonulari",
  studentResources: "OgrenciKaynakAtamalari"
};

var SNAPSHOT_SENSITIVE_KEYS = {
  passwordHash: true,
  password: true,
  accessToken: true,
  refreshToken: true,
  apiToken: true,
  token: true,
  secret: true
};

/*
 * Role-Scoped Bootstrap V3
 * ------------------------
 * Kullanıcının rolüne göre yalnızca kendi kapsamındaki kayıtlar döner.
 * Sütun düzeni değişmez; filtreleme sayfa başlık adlarıyla yapılır.
 */
var SCOPED_SNAPSHOT_ENTITIES = {
  teacherStudentRelations: "OgretmenOgrenciIliskileri",
  teacherResources: "OgretmenKaynakAtamalari",
  studentCompletedPages: "TamamlananSayfalar",
  weeklyPlans: "HaftalikPlanlar",
  dailyTasks: "Gorevler",
  studyRecords: "CalismaKayitlari",
  notifications: "Bildirimler",
  auditLogs: "IslemKayitlari",
  appSettings: "UygulamaAyarlari"
};

var SCOPE_STUDENT_FIELDS = ["studentId", "ogrenciId"];
var SCOPE_TEACHER_FIELDS = ["teacherId", "ogretmenId"];
var SCOPE_USER_FIELDS = ["userId", "kullaniciId"];
var SCOPE_ACTOR_FIELDS = ["actorId", "userId", "kullaniciId"];
var SCOPE_ASSIGNER_FIELDS = ["assignedBy", "atananId"];

var SCOPED_SNAPSHOT_CACHE_PREFIX = "scopedSnapshot:v3:";
var SCOPED_SNAPSHOT_CACHE_TTL_SECONDS = 60;

/*
 * Scoped snapshot cache sürümü: her başarılı create/update/delete işleminde
 * artırılır. CacheService anahtarlarını enumerate etmek mümkün olmadığı için
 * sürüm değişince eski anahtarlar okunamaz hale gelir ve TTL ile düşer.
 * Böylece mutation sonrası 60 saniyeye kadar bayat scoped özet dönmez.
 */
var SCOPED_SNAPSHOT_VERSION_PROPERTY = "scopedSnapshotCacheVersion";

function getScopedSnapshotCacheVersion() {
  try {
    const raw = PropertiesService
      .getScriptProperties()
      .getProperty(SCOPED_SNAPSHOT_VERSION_PROPERTY);

    const parsed = parseInt(raw || "0", 10);

    if (Number.isFinite(parsed) && parsed >= 0) {
      return String(parsed);
    }
  } catch (e) {
    // Properties okunamazsa sürümsüz anahtar kullanılır.
  }

  return "0";
}

function invalidateScopedSnapshotCaches() {
  try {
    const props = PropertiesService.getScriptProperties();
    const current = parseInt(
      props.getProperty(SCOPED_SNAPSHOT_VERSION_PROPERTY) || "0",
      10
    );

    props.setProperty(
      SCOPED_SNAPSHOT_VERSION_PROPERTY,
      String(Number.isFinite(current) ? current + 1 : 1)
    );

    try {
      CacheService.getScriptCache().remove(INITIAL_SNAPSHOT_CACHE_KEY);
    } catch (e) {
      // Paylaşılan özet cache'i 60 s TTL ile zaten düşer.
    }
  } catch (e) {
    // Sürüm artırılamazsa mevcut TTL davranışı korunur.
  }
}

const PROTECTED_ADMIN_USER_IDS = [
  "admin-nuri-kara",
  "user-admin-kurum"
];

const JSON_FIELDS = {
  Gorevler: ["revisionHistory"],
  IslemKayitlari: ["previousValue", "newValue"]
};

const BOOLEAN_FIELDS = {
  Kullanicilar: ["mustChangePassword", "isActive"],
  OgretmenOgrenciIliskileri: ["isActive"],
  Dersler: ["isCustom"],
  Kaynaklar: ["isArchived", "isDeleted"],
  OgretmenKaynakAtamalari: ["isActive"],
  Gorevler: ["isCompleted", "isDeleted"],
  CalismaKayitlari: ["isDeleted"],
  Bildirimler: ["isRead"]
};


/* ===============================
   WEB ENDPOINTS
================================ */

function doGet() {
  return jsonResponse({
    success: true,
    service: "LGS Ogrenci Takip API",
    status: "online"
  });
}


function doPost(e) {
  try {
    const body = JSON.parse(
      e && e.postData && e.postData.contents
        ? e.postData.contents
        : "{}"
    );

    validateToken(body.token);

    if (body.action === "snapshot") {
      return jsonResponse({
        success: true,
        data: getInitialSnapshotWithCache()
      });
    }

    if (body.action === "scopedSnapshot") {
      return jsonResponse({
        success: true,
        data: getScopedSnapshotWithCache(body.scope || {})
      });
    }

    const action = body.action;
    const entity = body.entity;

    validateEntity(entity);

    validateProtectedAdminOperation(
      action,
      entity,
      body.id,
      body.data
    );

    switch (action) {

      case "find-user-by-email":
        if (entity !== "Kullanicilar") {
          throw new Error(
            "find-user-by-email yalnızca Kullanicilar için desteklenir."
          );
        }

        return jsonResponse({
          success: true,
          data: findUserByEmail(
            body.email,
            body.role,
            body.organizationId,
            body.isActive,
            body.id
          )
        });

      case "resource-delete-preview":
        if (entity !== "Kaynaklar") {
          throw new Error("Kaynak silme önizlemesi yalnızca Kaynaklar için desteklenir.");
        }
        return jsonResponse({
          success: true,
          data: buildResourceDeletionPreview(
            body.id,
            body.data && body.data.actorUserId
          )
        });

      case "resource-delete":
        if (entity !== "Kaynaklar") {
          throw new Error("Kaynak silme yalnızca Kaynaklar için desteklenir.");
        }
        const deletedResource = deleteResourceSafely(
          body.id,
          body.data && body.data.actorUserId
        );
        invalidateScopedSnapshotCaches();
        return jsonResponse({
          success: true,
          data: deletedResource
        });

      case "list":
        return jsonResponse({
          success: true,
          data: listRecords(entity)
        });

      case "get":
        return jsonResponse({
          success: true,
          data: getRecord(entity, body.id)
        });

      case "create":
        {
          const created = entity === "OgretmenSinifIliskileri"
            ? createTeacherClassRelationRecord(body.data || {})
            : createRecord(entity, body.data || {});

          invalidateScopedSnapshotCaches();

          return jsonResponse({
            success: true,
            data: created
          });
        }

      case "update":
        {
          const updated = updateRecord(
            entity,
            body.id,
            body.data || {}
          );

          invalidateScopedSnapshotCaches();

          return jsonResponse({
            success: true,
            data: updated
          });
        }

      case "delete":
        {
          const deleted = deleteRecord(
            entity,
            body.id
          );

          invalidateScopedSnapshotCaches();

          return jsonResponse({
            success: true,
            data: deleted
          });
        }

      default:
        throw new Error(
          "Geçersiz action. list, get, create, update veya delete kullanın."
        );
    }

  } catch (error) {

    return jsonResponse({
      success: false,
      error:
        error && error.message
          ? error.message
          : "Beklenmeyen sunucu hatası."
    });

  }
}


/* ===============================
   SECURITY
================================ */

function validateToken(token) {

  const expectedToken =
    PropertiesService
      .getScriptProperties()
      .getProperty("API_TOKEN");

  if (!expectedToken) {
    throw new Error(
      "API_TOKEN Script Properties içinde tanımlı değil."
    );
  }

  if (!token || token !== expectedToken) {
    throw new Error(
      "Yetkisiz istek."
    );
  }
}


function isProtectedAdminId(id) {

  if (!id) {
    return false;
  }

  return PROTECTED_ADMIN_USER_IDS.includes(
    String(id)
  );
}


function validateProtectedAdminOperation(
  action,
  entity,
  id,
  data
) {

  if (entity !== "Kullanicilar") {
    return;
  }

  /*
   * Ana admin doğrudan silinemez.
   */
  if (
    action === "delete" &&
    isProtectedAdminId(id)
  ) {
    throw new Error(
      "Ana kurum yöneticisi hesabı silinemez."
    );
  }

  /*
   * Ana admin update ile pasif hale getirilemez.
   */
  if (
    action === "update" &&
    isProtectedAdminId(id) &&
    data &&
    data.isActive === false
  ) {
    throw new Error(
      "Ana kurum yöneticisi hesabı pasif hale getirilemez."
    );
  }

  /*
   * Ana adminin rolü değiştirilemez.
   */
  if (
    action === "update" &&
    isProtectedAdminId(id) &&
    data &&
    data.role &&
    data.role !== "INSTITUTE_ADMIN"
  ) {
    throw new Error(
      "Ana kurum yöneticisinin rolü değiştirilemez."
    );
  }
}


/* ===============================
   SHEET REPOSITORY
================================ */

function getSpreadsheet() {

  const spreadsheet =
    SpreadsheetApp.getActiveSpreadsheet();

  if (!spreadsheet) {
    throw new Error(
      "Google Sheets dosyasına erişilemedi."
    );
  }

  return spreadsheet;
}


function getSheet(entity) {

  const sheet =
    getSpreadsheet()
      .getSheetByName(entity);

  if (!sheet) {
    throw new Error(
      entity + " sayfası bulunamadı."
    );
  }

  return sheet;
}


function getHeaders(sheet) {

  const lastColumn =
    sheet.getLastColumn();

  if (lastColumn < 1) {
    throw new Error(
      sheet.getName() +
      " sayfasında başlık bulunamadı."
    );
  }

  return sheet
    .getRange(
      1,
      1,
      1,
      lastColumn
    )
    .getValues()[0]
    .map(value =>
      String(value).trim()
    );
}


function listRecords(entity) {

  const sheet =
    getSheet(entity);

  const headers =
    getHeaders(sheet);

  const lastRow =
    sheet.getLastRow();

  if (lastRow <= 1) {
    return [];
  }

  const values =
    sheet
      .getRange(
        2,
        1,
        lastRow - 1,
        headers.length
      )
      .getValues();

  return values
    .filter(row =>
      row.some(
        value => value !== ""
      )
    )
    .map(row =>
      rowToObject(
        entity,
        headers,
        row
      )
    );
}


function findUserByEmail(
  email,
  role,
  organizationId,
  isActive,
  requestedId
) {

  const sheet =
    getSheet("Kullanicilar");

  const headers =
    getHeaders(sheet);

  const emailHeader =
    headers.includes("email")
      ? "email"
      : headers.includes("eposta")
      ? "eposta"
      : null;

  if (!emailHeader) {
    throw new Error(
      "Kullanicilar sayfasında email/eposta alanı bulunamadı."
    );
  }

  const idHeader =
    headers.includes("id")
      ? "id"
      : headers.includes("key")
      ? "key"
      : null;

  const roleHeader =
    headers.includes("role")
      ? "role"
      : headers.includes("rol")
      ? "rol"
      : null;

  const organizationHeader =
    headers.includes("organizationId")
      ? "organizationId"
      : headers.includes("kurumId")
      ? "kurumId"
      : null;

  const activeHeader =
    headers.includes("isActive")
      ? "isActive"
      : null;

  const requiredHeaders =
    [emailHeader, idHeader, roleHeader, organizationHeader, activeHeader]
      .filter(Boolean);

  const requiredIndexes =
    requiredHeaders.map(header => headers.indexOf(header));

  const firstColumn =
    Math.min.apply(null, requiredIndexes);

  const lastColumn =
    Math.max.apply(null, requiredIndexes);

  const lastRow =
    sheet.getLastRow();

  const result = {
    duplicateEmail: false,
    duplicateId: false,
    existingUser: null
  };

  if (lastRow <= 1) {
    return result;
  }

  const values =
    sheet
      .getRange(
        2,
        firstColumn + 1,
        lastRow - 1,
        lastColumn - firstColumn + 1
      )
      .getValues();

  values.forEach(row => {
    const valueAt = header =>
      row[headers.indexOf(header) - firstColumn];

    const rowEmail =
      normalizeLookupEmail(
        valueAt(emailHeader)
      );

    const rowRole =
      roleHeader
        ? String(valueAt(roleHeader) || "")
        : "";

    const rowOrganizationId =
      organizationHeader
        ? String(valueAt(organizationHeader) || "")
        : "";

    const rowIsActive =
      activeHeader
        ? parseLookupBoolean(valueAt(activeHeader), true)
        : true;

    const rowId =
      idHeader
        ? String(valueAt(idHeader) || "")
        : "";

    if (
      rowEmail === normalizeLookupEmail(email) &&
      (!role || rowRole === String(role)) &&
      (!organizationId || rowOrganizationId === String(organizationId)) &&
      (!isActive || rowIsActive === parseLookupBoolean(isActive, true))
    ) {
      result.duplicateEmail = true;
      result.existingUser = {
        id: rowId,
        email: valueAt(emailHeader),
        fullName: valueAt(headers.includes("fullName") ? "fullName" : headers.includes("adSoyad") ? "adSoyad" : emailHeader),
        role: rowRole,
        organizationId: rowOrganizationId,
        isActive: rowIsActive
      };
    }

    if (
      requestedId &&
      rowId === String(requestedId)
    ) {
      result.duplicateId = true;
    }
  });

  return result;
}


function getRecord(entity, id) {

  if (!id) {
    throw new Error(
      "id zorunludur."
    );
  }

  const sheet =
    getSheet(entity);

  const headers =
    getHeaders(sheet);

  const idHeader =
    headers.includes("id")
      ? "id"
      : headers.includes("key")
      ? "key"
      : null;

  if (!idHeader) {
    throw new Error(
      entity +
      " sayfasında id/key alanı bulunamadı."
    );
  }

  const idColumn =
    headers.indexOf(idHeader) + 1;

  const lastRow =
    sheet.getLastRow();

  if (lastRow <= 1) {
    throw new Error(
      "Kayıt bulunamadı: " + id
    );
  }

  const ids =
    sheet
      .getRange(
        2,
        idColumn,
        lastRow - 1,
        1
      )
      .getValues();

  const index =
    ids.findIndex(
      row =>
        String(row[0]) ===
        String(id)
    );

  if (index === -1) {
    throw new Error(
      "Kayıt bulunamadı: " + id
    );
  }

  const row =
    sheet
      .getRange(
        index + 2,
        1,
        1,
        headers.length
      )
      .getValues()[0];

  return rowToObject(
    entity,
    headers,
    row
  );
}


function createRecord(entity, data) {

  const sheet =
    getSheet(entity);

  const headers =
    getHeaders(sheet);

  const record =
    Object.assign({}, data);

  if (
    headers.includes("id") &&
    !record.id
  ) {
    record.id =
      Utilities.getUuid();
  }

  if (
    headers.includes("createdAt") &&
    !record.createdAt
  ) {
    record.createdAt =
      new Date().toISOString();
  }

  if (
    headers.includes("updatedAt") &&
    !record.updatedAt
  ) {
    record.updatedAt =
      new Date().toISOString();
  }

  if (
    entity === "Kullanicilar" &&
    record.id &&
    isProtectedAdminId(record.id)
  ) {

    record.role =
      "INSTITUTE_ADMIN";

    record.isActive =
      true;
  }

  const row =
    headers.map(
      header =>
        prepareForSheet(
          entity,
          header,
          record[header]
        )
    );

  sheet.appendRow(row);

  return rowToObject(
    entity,
    headers,
    row
  );
}


function createTeacherClassRelationRecord(data) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const relationSheet = getSheet("OgretmenSinifIliskileri");
    const relationHeaders = getHeaders(relationSheet);
    const teacherId = String(data.teacherId || data.ogretmenId || "");
    const classId = String(data.classId || data.sinifId || "");
    const subjectId = String(data.subjectId || data.dersId || "");
    const organizationId = String(data.organizationId || data.kurumId || "kurum-1");

    if (!teacherId || !classId || !subjectId) {
      throw new Error("teacherId, classId ve subjectId zorunludur.");
    }

    const teacherRecords = listRecords("Ogretmenler");
    const teacher = teacherRecords.find(function(record) {
      return String(record.id || record.key || "") === teacherId;
    });
    if (!teacher) {
      throw new Error("Öğretmen profili bulunamadı.");
    }

    const teacherBranchSubjectId = String(
      teacher.branchSubjectId || teacher.bransDersId || ""
    );
    if (!teacherBranchSubjectId || teacherBranchSubjectId !== subjectId) {
      throw new Error("Öğretmen yalnızca kendi profilindeki branşa atanabilir.");
    }

    const relationRecords = listRecords("OgretmenSinifIliskileri");
    const duplicate = relationRecords.some(function(relation) {
      return relation.isActive !== false
        && String(relation.teacherId || relation.ogretmenId || "") === teacherId
        && String(relation.classId || relation.sinifId || "") === classId
        && String(relation.organizationId || relation.kurumId || "kurum-1") === organizationId;
    });
    if (duplicate) {
      throw new Error("Bu öğretmen bu şubeye zaten atanmış.");
    }

    const record = Object.assign({}, data, {
      teacherId: teacherId,
      classId: classId,
      subjectId: subjectId,
      organizationId: organizationId,
      isActive: data.isActive !== false,
      createdAt: data.createdAt || new Date().toISOString()
    });
    if (relationHeaders.includes("id") && !record.id) {
      record.id = Utilities.getUuid();
    }
    const row = relationHeaders.map(function(header) {
      return prepareForSheet("OgretmenSinifIliskileri", header, record[header]);
    });
    relationSheet.appendRow(row);
    return rowToObject("OgretmenSinifIliskileri", relationHeaders, row);
  } finally {
    lock.releaseLock();
  }
}


function updateRecord(
  entity,
  id,
  data
) {

  if (!id) {
    throw new Error(
      "id zorunludur."
    );
  }

  const sheet =
    getSheet(entity);

  const headers =
    getHeaders(sheet);

  const idHeader =
    headers.includes("id")
      ? "id"
      : headers.includes("key")
      ? "key"
      : null;

  if (!idHeader) {
    throw new Error(
      entity +
      " sayfasında id/key alanı bulunamadı."
    );
  }

  const idColumn =
    headers.indexOf(
      idHeader
    ) + 1;

  const lastRow =
    sheet.getLastRow();

  if (lastRow <= 1) {
    throw new Error(
      "Güncellenecek kayıt bulunamadı."
    );
  }

  const ids =
    sheet
      .getRange(
        2,
        idColumn,
        lastRow - 1,
        1
      )
      .getValues();

  const index =
    ids.findIndex(
      row =>
        String(row[0]) ===
        String(id)
    );

  if (index === -1) {
    throw new Error(
      "Kayıt bulunamadı: " + id
    );
  }

  const rowNumber =
    index + 2;

  const currentValues =
    sheet
      .getRange(
        rowNumber,
        1,
        1,
        headers.length
      )
      .getValues()[0];

  const current =
    rowToObject(
      entity,
      headers,
      currentValues
    );

  const updated =
    Object.assign(
      {},
      current,
      data
    );

  /*
   * Ana admin güvenliği.
   */
  if (
    entity === "Kullanicilar" &&
    isProtectedAdminId(id)
  ) {

    updated.id =
      id;

    updated.role =
      "INSTITUTE_ADMIN";

    updated.isActive =
      true;
  }

  if (
    headers.includes("updatedAt")
  ) {
    updated.updatedAt =
      new Date().toISOString();
  }

  const row =
    headers.map(
      header =>
        prepareForSheet(
          entity,
          header,
          updated[header]
        )
    );

  sheet
    .getRange(
      rowNumber,
      1,
      1,
      headers.length
    )
    .setValues([row]);

  return getRecord(
    entity,
    id
  );
}


function deleteRecord(entity, id) {

  if (!id) {
    throw new Error(
      "id zorunludur."
    );
  }


  function assertResourceDeleteAdmin(resource, actorUserId) {
    if (!actorUserId) {
      throw new Error("Kaynak silme için yönetici hesabı doğrulaması zorunludur.");
    }

    const actor = listRecords("Kullanicilar").find(function(user) {
      return String(user.id || "") === String(actorUserId);
    });
    if (!actor || actor.role !== "INSTITUTE_ADMIN" || actor.isActive === false) {
      throw new Error("Kaynak silme yetkisi yalnızca aktif kurum yöneticilerine aittir.");
    }

    const resourceOrganizationId = String(
      resource.organizationId || resource.institutionId || "kurum-1"
    ) || "kurum-1";
    const actorOrganizationId = String(actor.organizationId || "kurum-1") || "kurum-1";
    if (resourceOrganizationId !== actorOrganizationId) {
      throw new Error("Bu kaynağı silmek için kurum yetkiniz bulunmamaktadır.");
    }
  }


  function buildResourceDeletionPreview(resourceId, actorUserId) {
    if (!resourceId) {
      throw new Error("resourceId zorunludur.");
    }

    const resource = getRecord("Kaynaklar", resourceId);
    if (!resource || resource.isDeleted === true) {
      throw new Error("Kaynak bulunamadı.");
    }
    assertResourceDeleteAdmin(resource, actorUserId);

    const topicRows = listRecords("KaynakKonulari");
    const teacherAssignmentRows = listRecords("OgretmenKaynakAtamalari");
    const studentAssignmentRows = listRecords("OgrenciKaynakAtamalari");
    const completedPageRows = listRecords("TamamlananSayfalar");
    const taskRows = listRecords("Gorevler");
    const studyRecordRows = listRecords("CalismaKayitlari");
    const resourceIdText = String(resourceId);
    const topicIds = topicRows
      .filter(function(row) {
        return String(row.resourceId || row.kaynakId || "") === resourceIdText;
      })
      .map(function(row) {
        return String(row.id || row.ID || "");
      })
      .filter(function(id) { return id !== ""; });
    const topicIdSet = new Set(topicIds);
    const studentResourceIds = new Set(
      studentAssignmentRows
        .filter(function(row) {
          return String(row.resourceId || row.kaynakId || "") === resourceIdText;
        })
        .map(function(row) {
          return String(row.id || row.ID || "");
        })
        .filter(function(id) { return id !== ""; })
    );
    const taskCount = taskRows.filter(function(row) {
      return String(row.resourceId || row.kaynakId || "") === resourceIdText
        || topicIdSet.has(String(row.resourceTopicId || row.kaynakKonuId || ""));
    }).length;
    const completedPageCount = completedPageRows.filter(function(row) {
      return studentResourceIds.has(
        String(row.studentResourceId || row.ogrenciKaynakId || "")
      );
    }).length;
    const preview = {
      resourceId: resourceIdText,
      resourceTitle: String(resource.title || resource.ad || ""),
      topicCount: topicIds.length,
      teacherAssignmentCount: teacherAssignmentRows.filter(function(row) {
        return String(row.resourceId || row.kaynakId || "") === resourceIdText;
      }).length,
      studentAssignmentCount: studentAssignmentRows.filter(function(row) {
        return String(row.resourceId || row.kaynakId || "") === resourceIdText;
      }).length,
      taskCount: taskCount,
      completedPageCount: completedPageCount,
      studyRecordCount: studyRecordRows.filter(function(row) {
        return String(row.resourceId || row.kaynakId || "") === resourceIdText;
      }).length,
      action: "DELETE"
    };
    preview.action =
      preview.teacherAssignmentCount > 0
        || preview.studentAssignmentCount > 0
        || preview.taskCount > 0
        || preview.completedPageCount > 0
        || preview.studyRecordCount > 0
        ? "ARCHIVE"
        : "DELETE";
    return preview;
  }


  function deleteResourceSafely(resourceId, actorUserId) {
    const lock = LockService.getScriptLock();
    lock.waitLock(30000);
    try {
      const preview = buildResourceDeletionPreview(resourceId, actorUserId);
      if (preview.action === "ARCHIVE") {
        updateRecord("Kaynaklar", resourceId, {
          isArchived: true,
          status: "ARCHIVED",
          updatedAt: new Date().toISOString()
        });
        return Object.assign({}, preview, {
          deleted: false,
          archived: true
        });
      }

      const latestPreview = buildResourceDeletionPreview(resourceId, actorUserId);
      if (latestPreview.action !== "DELETE") {
        updateRecord("Kaynaklar", resourceId, {
          isArchived: true,
          status: "ARCHIVED",
          updatedAt: new Date().toISOString()
        });
        return Object.assign({}, latestPreview, {
          deleted: false,
          archived: true
        });
      }

      const topicRows = listRecords("KaynakKonulari");
      const topicIds = topicRows
        .filter(function(row) {
          return String(row.resourceId || row.kaynakId || "") === String(resourceId);
        })
        .map(function(row) { return String(row.id || row.ID || ""); })
        .filter(function(id) { return id !== ""; });
      deleteResourceCleanupRows("KaynakKonulari", topicIds);
      deleteResourceCleanupRows("Kaynaklar", [String(resourceId)]);

      return Object.assign({}, latestPreview, {
        deleted: true,
        archived: false
      });
    } finally {
      lock.releaseLock();
    }
  }

  /*
   * İkinci savunma katmanı.
   */
  if (
    entity === "Kullanicilar" &&
    isProtectedAdminId(id)
  ) {
    throw new Error(
      "Ana kurum yöneticisi hesabı silinemez."
    );
  }

  const sheet =
    getSheet(entity);

  const headers =
    getHeaders(sheet);

  const supportsSoftDelete =
    headers.includes(
      "isDeleted"
    );

  if (supportsSoftDelete) {

    return updateRecord(
      entity,
      id,
      {
        isDeleted: true,
        deletedAt:
          new Date().toISOString()
      }
    );
  }

  throw new Error(
    entity +
    " için fiziksel silme kapalı. Bu model soft-delete desteklemiyor."
  );
}


/*
 * One-time maintenance cleanup for the current resource dataset.
 *
 * This function is intentionally not reachable through doPost. It defaults to
 * dry-run and physically removes only the IDs calculated from Kaynaklar and
 * their resource relationships. Run manually from Apps Script with
 * cleanupAllTestResourceData() for a report, then explicitly call
 * cleanupAllTestResourceData({dryRun: false}) only after reviewing it.
 */
function cleanupAllTestResourceData(options) {
  const dryRun = !options || options.dryRun !== false;
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);

  try {
    const plan = buildResourceCleanupPlan();
    if (dryRun) {
      Logger.log(JSON.stringify(plan, null, 2));
      return plan;
    }

    /*
     * Recompute while holding the script lock so a second maintenance run
     * cannot mutate a stale target set.
     */
    const confirmedPlan = buildResourceCleanupPlan();
    const deletionOrder = [
      "TamamlananSayfalar",
      "Gorevler",
      "CalismaKayitlari",
      "OgretmenKaynakAtamalari",
      "OgrenciKaynakAtamalari",
      "KaynakKonulari",
      "Kaynaklar"
    ];

    deletionOrder.forEach(function(entity) {
      deleteResourceCleanupRows(
        entity,
        confirmedPlan.targets[entity] || []
      );
    });

    const residualPlan = buildResourceCleanupPlan(
      confirmedPlan.targets.Kaynaklar
    );
    const residuals = {};
    deletionOrder.forEach(function(entity) {
      const remaining = residualPlan.targets[entity] || [];
      if (remaining.length > 0) {
        residuals[entity] = remaining;
      }
    });

    if (Object.keys(residuals).length > 0 || residualPlan.totalResources !== 0) {
      throw new Error(
        "Kaynak cleanup residual doğrulaması başarısız: " +
        JSON.stringify({
          totalResources: residualPlan.totalResources,
          residuals: residuals
        })
      );
    }

    const result = {
      dryRun: false,
      before: confirmedPlan.counts,
      deleted: confirmedPlan.targets,
      after: residualPlan.counts,
      residuals: {}
    };
    Logger.log(JSON.stringify(result, null, 2));
    return result;
  } finally {
    lock.releaseLock();
  }
}


function executeCleanupAllTestResourceData() {
  return cleanupAllTestResourceData({ dryRun: false });
}


function importFen8Resources(options) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var result = importFen8ResourcesLocked_(options);
    Logger.log(JSON.stringify(result, null, 2));
    return result;
  } finally {
    lock.releaseLock();
  }
}


function importFen8ResourcesLocked_(options) {
  var dryRun = !options || options.dryRun !== false;
  var specs = getFen8ImportSpecs_();
  validateFen8ImportSpecs_(specs);
  var subjects = listRecords("Dersler");
  var subjectMatches = subjects.filter(function(subject) {
    return normalizeFenImportText_(subject.name || subject.ad || "") === "fen bilimleri";
  });
  if (subjectMatches.length !== 1) {
    throw new Error(
      "Dersler içinde Fen Bilimleri için benzersiz subject ID bulunamadı (" +
      subjectMatches.length + " eşleşme)."
    );
  }

  var subjectId = String(subjectMatches[0].id || subjectMatches[0].ID || "");
  var existingResources = listRecords("Kaynaklar");
  var existingTopics = listRecords("KaynakKonulari");
  var result = {
    dryRun: dryRun,
    subjectId: subjectId,
    resources: [],
    totalTopics: 65,
    summary: {
      createdResources: 0,
      plannedResources: 0,
      skippedResources: 0,
      createdTopics: 0,
      plannedTopics: 0,
      skippedTopics: 0,
      duplicateCount: 0
    }
  };

  specs.forEach(function(spec) {
    var expectedId = "res-import-" + spec.key;
    var byId = existingResources.find(function(resource) {
      return String(resource.id || resource.ID || "") === expectedId;
    });
    var byFingerprint = existingResources.find(function(resource) {
      return normalizeFenImportText_(resource.title || resource.ad || "") === normalizeFenImportText_(spec.title)
        && normalizeFenImportText_(resource.publisher || resource.yayinevi || "") === normalizeFenImportText_(spec.publisher)
        && Number(resource.gradeLevel || resource.sinif || 0) === 8
        && String(resource.subjectId || resource.dersId || "") === subjectId;
    });
    if (byId && !isFenImportResourceMatch_(byId, spec, subjectId)) {
      throw new Error("Deterministik kaynak ID'si başka bir kayıt tarafından kullanılıyor: " + expectedId);
    }
    if (byFingerprint && String(byFingerprint.id || byFingerprint.ID || "") !== expectedId) {
      throw new Error("Aynı kaynak farklı bir ID ile zaten mevcut: " + (byFingerprint.id || byFingerprint.ID));
    }

    var resource = byId || byFingerprint;
    var resourceWasExisting = Boolean(resource);
    var topicsForResource = existingTopics.filter(function(topic) {
      return String(topic.resourceId || topic.kaynakId || "") === String(resource ? (resource.id || resource.ID) : expectedId);
    });
    if (!resource && !dryRun) {
      resource = createRecord("Kaynaklar", {
        id: expectedId,
        title: spec.title,
        publisher: spec.publisher,
        subjectId: subjectId,
        gradeLevel: 8,
        totalPages: spec.endPage,
        startPage: spec.startPage,
        endPage: spec.endPage,
        status: "ACTIVE",
        isArchived: false,
        isDeleted: false,
        createdAt: new Date().toISOString()
      });
      result.summary.createdResources++;
    } else if (resourceWasExisting) {
      result.summary.skippedResources++;
    } else {
      result.summary.plannedResources++;
    }
    var topicsCreated = 0;
    var topicsPlanned = 0;
    spec.topics.forEach(function(topicSpec, index) {
      var topicId = expectedId + "-topic-" + ("0" + (index + 1)).slice(-2);
      var existingTopic = topicsForResource.find(function(topic) {
        return String(topic.id || topic.ID || "") === topicId;
      });
      if (existingTopic && !isFenImportTopicMatch_(existingTopic, topicSpec)) {
        throw new Error("Deterministik konu ID'si başka bir kayıt tarafından kullanılıyor: " + topicId);
      }
      if (!existingTopic) {
        var topicFingerprint = topicsForResource.find(function(topic) {
          return String(topic.title || topic.baslik || "") === topicSpec.title
            && Number(topic.startPage || topic.baslangicSayfasi || 0) === topicSpec.startPage
            && Number(topic.endPage || topic.bitisSayfasi || 0) === topicSpec.endPage;
        });
        if (topicFingerprint && String(topicFingerprint.id || topicFingerprint.ID || "") !== topicId) {
          throw new Error("Aynı konu farklı bir ID ile zaten mevcut: " + topicFingerprint.id);
        }
        if (topicFingerprint) {
          existingTopic = topicFingerprint;
        }
      }
      if (!existingTopic) {
        topicsCreated++;
        topicsPlanned++;
        if (dryRun) {
          result.summary.plannedTopics++;
        } else {
          result.summary.createdTopics++;
        }
        if (!dryRun) {
          createRecord("KaynakKonulari", {
            id: topicId,
            resourceId: resource ? (resource.id || resource.ID) : expectedId,
            title: topicSpec.title,
            startPage: topicSpec.startPage,
            endPage: topicSpec.endPage,
            orderIndex: index + 1,
            createdAt: new Date().toISOString()
          });
        }
      } else {
        result.summary.skippedTopics++;
      }
    });

    result.resources.push({
      id: expectedId,
      title: spec.title,
      status: resourceWasExisting ? "existing" : (dryRun ? "planned" : "created"),
      topicCount: spec.topics.length,
      topicsCreated: topicsCreated,
      topicsPlanned: topicsPlanned,
      topics: spec.topics.map(function(topicSpec, index) {
        return {
          id: expectedId + "-topic-" + ("0" + (index + 1)).slice(-2),
          title: topicSpec.title,
          startPage: topicSpec.startPage,
          endPage: topicSpec.endPage
        };
      })
    });
  });

  if (!dryRun) {
    result = verifyFen8ImportReadBack_(result, subjectId);
  } else {
    result.validation = {
      expectedResourceCount: 2,
      expectedTopicCount: 65,
      resourceCount: result.resources.length,
      topicCount: result.resources.reduce(function(total, resource) {
        return total + resource.topicCount;
      }, 0),
      valid: result.resources.length === 2
        && result.resources.reduce(function(total, resource) {
          return total + resource.topicCount;
        }, 0) === 65
    };
  }
  return result;
}


function executeImportFen8Resources() {
  return importFen8Resources({ dryRun: false });
}


function normalizeFenImportText_(value) {
  return String(value || "").trim().toLocaleLowerCase("tr-TR");
}


function isFenImportResourceMatch_(resource, spec, subjectId) {
  return normalizeFenImportText_(resource.title || resource.ad || "") === normalizeFenImportText_(spec.title)
    && normalizeFenImportText_(resource.publisher || resource.yayinevi || "") === normalizeFenImportText_(spec.publisher)
    && Number(resource.gradeLevel || resource.sinif || 0) === 8
    && String(resource.subjectId || resource.dersId || "") === subjectId;
}


function isFenImportTopicMatch_(topic, spec) {
  return String(topic.title || topic.baslik || "") === spec.title
    && Number(topic.startPage || topic.baslangicSayfasi || 0) === spec.startPage
    && Number(topic.endPage || topic.bitisSayfasi || 0) === spec.endPage;
}


function verifyFen8ImportReadBack_(result, subjectId) {
  var resources = listRecords("Kaynaklar").filter(function(resource) {
    return resource.id === "res-import-yargi-8-fen-15-deneme"
      || resource.id === "res-import-fenomen-okul-8b-fen-soru-bankasi";
  });
  var topics = listRecords("KaynakKonulari").filter(function(topic) {
    return topic.resourceId === "res-import-yargi-8-fen-15-deneme"
      || topic.resourceId === "res-import-fenomen-okul-8b-fen-soru-bankasi";
  });
  if (resources.length !== 2 || topics.length !== 65) {
    throw new Error(
      "Fen import read-back doğrulaması başarısız: " +
      resources.length + " kaynak, " + topics.length + " konu/test bulundu."
    );
  }
  if (resources.some(function(resource) { return String(resource.subjectId) !== subjectId; })) {
    throw new Error("Fen import read-back subjectId doğrulaması başarısız.");
  }
  result.validation = {
    expectedResourceCount: 2,
    expectedTopicCount: 65,
    resourceCount: resources.length,
    topicCount: topics.length,
    valid: resources.length === 2 && topics.length === 65
  };
  result.readBack = { resourceCount: resources.length, topicCount: topics.length };
  return result;
}


function getFen8ImportSpecs_() {
  var yargiPages = [
    [5, 12], [13, 20], [21, 28], [29, 36], [37, 44],
    [45, 52], [53, 60], [61, 68], [69, 76], [77, 85],
    [86, 92], [93, 100], [101, 108], [109, 116], [117, 124]
  ];
  var fenomenRows = [
    ["Mevsimlerin Oluşumu – Test 1", 5, 10],
    ["Mevsimlerin Oluşumu – Test 2", 11, 17],
    ["Mevsimlerin Oluşumu – Test 3", 18, 23],
    ["İklim ve Hava Hareketleri – Test 4", 24, 28],
    ["İklim ve Hava Hareketleri – Test 5", 29, 34],
    ["DNA ve Genetik Kod – Test 1", 35, 42],
    ["DNA ve Genetik Kod – Test 2", 43, 51],
    ["Kalıtım – Test 3", 52, 57],
    ["Kalıtım – Test 4", 58, 63],
    ["Mutasyon-Modifikasyon – Test 5", 64, 68],
    ["Mutasyon-Modifikasyon – Test 6", 69, 72],
    ["Adaptasyon – Test 7", 73, 79],
    ["Adaptasyon – Test 8", 80, 87],
    ["Biyoteknoloji – Test 9", 88, 98],
    ["Katı Basıncı – Test 1", 99, 107],
    ["Katı Basıncı – Test 2", 108, 114],
    ["Sıvı Basıncı – Test 3", 115, 121],
    ["Sıvı Basıncı – Test 4", 122, 128],
    ["Gaz Basıncı – Test 5", 129, 135],
    ["Basıncın Günlük Yaşamdaki Uygulamaları – Test 6", 136, 142],
    ["Periyodik Sistem – Test 1", 143, 146],
    ["Periyodik Sistem – Test 2", 147, 150],
    ["Fiziksel ve Kimyasal Değişimler – Test 3", 151, 156],
    ["Kimyasal Tepkimeler – Test 4", 157, 160],
    ["Kimyasal Tepkimeler – Test 5", 161, 165],
    ["Asitler ve Bazlar – Test 6", 166, 169],
    ["Asitler ve Bazlar – Test 7", 170, 174],
    ["Maddenin Isı ile Etkileşimi – Test 8", 175, 178],
    ["Maddenin Isı ile Etkileşimi – Test 9", 179, 182],
    ["Maddenin Isı ile Etkileşimi – Test 10", 183, 186],
    ["Türkiye'de Kimya Endüstrisi – Test 11", 187, 192],
    ["Makaralar – Test 1", 193, 196],
    ["Makaralar – Test 2", 197, 201],
    ["Kaldıraçlar – Test 3", 202, 206],
    ["Kaldıraçlar – Test 4", 207, 210],
    ["Eğik Düzlem – Test 5", 211, 214],
    ["Çıkrık-Vida-Dişli-Kasnak – Test 6", 215, 222],
    ["Bileşik Makine – Test 7", 223, 228],
    ["Besin Zinciri ve Enerji Akışı – Test 1", 229, 235],
    ["Fotosentez – Test 2", 236, 241],
    ["Solunum – Test 3", 242, 246],
    ["Fotosentez-Solunum – Test 4", 247, 251],
    ["Madde Döngüleri ve Çevre Sorunları – Test 5", 252, 256],
    ["Madde Döngüleri ve Çevre Sorunları – Test 6", 257, 260],
    ["Sürdürülebilir Kalkınma – Test 7", 261, 264],
    ["Elektrik Yükleri ve Elektriklenme – Test 1", 265, 268],
    ["Elektrik Yükleri ve Elektriklenme – Test 2", 269, 273],
    ["Elektrik Yüklü Cisimler – Test 3", 274, 277],
    ["Elektrik Yüklü Cisimler – Test 4", 278, 281],
    ["Elektrik Enerjisi Dönüşümü – Test 5", 282, 286]
  ];
  return [
    {
      key: "yargi-8-fen-15-deneme",
      title: "8. Sınıf Fen Bilimleri 15 Branş Denemeleri",
      publisher: "Yargı Yayınları / Yargı Ders Arkadaşım",
      startPage: 5,
      endPage: 124,
      topics: yargiPages.map(function(range, index) {
        return { title: (index + 1) + ". Deneme", startPage: range[0], endPage: range[1] };
      })
    },
    {
      key: "fenomen-okul-8b-fen-soru-bankasi",
      title: "8B Fenomen Fen Bilimleri Soru Bankası",
      publisher: "Fenomen Okul",
      startPage: 5,
      endPage: 286,
      topics: fenomenRows.map(function(row) {
        return { title: row[0], startPage: row[1], endPage: row[2] };
      })
    }
  ];
}


function validateFen8ImportSpecs_(specs) {
  if (specs.length !== 2 || specs[0].topics.length !== 15 || specs[1].topics.length !== 50) {
    throw new Error("Fen import tanımı tam olarak 2 kaynak ve 15 + 50 konu/test içermelidir.");
  }
  specs.forEach(function(spec) {
    spec.topics.forEach(function(topic, index) {
      if (!Number.isInteger(topic.startPage)
        || !Number.isInteger(topic.endPage)
        || topic.startPage < 1
        || topic.endPage < topic.startPage) {
        throw new Error(spec.title + " konu/test " + (index + 1) + " için geçersiz sayfa aralığı.");
      }
    });
  });
}


function buildResourceCleanupPlan(resourceIdsOverride) {
  const allResourceRows = listRecords("Kaynaklar");
  const topicRows = listRecords("KaynakKonulari");
  const teacherResourceRows = listRecords("OgretmenKaynakAtamalari");
  const studentResourceRows = listRecords("OgrenciKaynakAtamalari");
  const completedPageRows = listRecords("TamamlananSayfalar");
  const taskRows = listRecords("Gorevler");
  const studyRecordRows = listRecords("CalismaKayitlari");

  const allResourceIds = allResourceRows
    .map(function(row) { return String(row.id || row.ID || ""); })
    .filter(function(id) { return id !== ""; });
  const resourceIds = resourceIdsOverride
    ? resourceIdsOverride.map(function(id) { return String(id); })
    : allResourceIds;
  const resourceIdSet = new Set(resourceIds);
  const topicIds = topicRows
    .filter(function(row) {
      return resourceIdSet.has(String(row.resourceId || row.kaynakId || ""));
    })
    .map(function(row) { return String(row.id || row.ID || ""); })
    .filter(function(id) { return id !== ""; });
  const topicIdSet = new Set(topicIds);
  const teacherResourceIds = teacherResourceRows
    .filter(function(row) {
      return resourceIdSet.has(String(row.resourceId || row.kaynakId || ""));
    })
    .map(function(row) { return String(row.id || row.ID || ""); })
    .filter(function(id) { return id !== ""; });
  const studentResourceIds = studentResourceRows
    .filter(function(row) {
      return resourceIdSet.has(String(row.resourceId || row.kaynakId || ""));
    })
    .map(function(row) { return String(row.id || row.ID || ""); })
    .filter(function(id) { return id !== ""; });
  const studentResourceIdSet = new Set(studentResourceIds);
  const completedPageIds = completedPageRows
    .filter(function(row) {
      return studentResourceIdSet.has(String(row.studentResourceId || row.ogrenciKaynakId || ""));
    })
    .map(function(row) { return String(row.id || row.ID || ""); })
    .filter(function(id) { return id !== ""; });
  const taskIds = taskRows
    .filter(function(row) {
      return resourceIdSet.has(String(row.resourceId || row.kaynakId || ""))
        || topicIdSet.has(String(row.resourceTopicId || row.kaynakKonuId || ""));
    })
    .map(function(row) { return String(row.id || row.ID || ""); })
    .filter(function(id) { return id !== ""; });
  const studyRecordIds = studyRecordRows
    .filter(function(row) {
      return resourceIdSet.has(String(row.resourceId || row.kaynakId || ""));
    })
    .map(function(row) { return String(row.id || row.ID || ""); })
    .filter(function(id) { return id !== ""; });

  return {
    dryRun: true,
    totalResources: allResourceIds.filter(function(id) {
      return resourceIdSet.has(id);
    }).length,
    counts: {
      Kaynaklar: allResourceRows.length,
      KaynakKonulari: topicRows.length,
      OgretmenKaynakAtamalari: teacherResourceRows.length,
      OgrenciKaynakAtamalari: studentResourceRows.length,
      TamamlananSayfalar: completedPageRows.length,
      Gorevler: taskRows.length,
      CalismaKayitlari: studyRecordRows.length
    },
    targets: {
      Kaynaklar: resourceIds,
      KaynakKonulari: topicIds,
      OgretmenKaynakAtamalari: teacherResourceIds,
      OgrenciKaynakAtamalari: studentResourceIds,
      TamamlananSayfalar: completedPageIds,
      Gorevler: taskIds,
      CalismaKayitlari: studyRecordIds
    }
  };
}


function deleteResourceCleanupRows(entity, ids) {
  if (!ids || ids.length === 0) {
    return;
  }

  const targetIds = new Set(ids.map(function(id) { return String(id); }));
  const sheet = getSheet(entity);
  const headers = getHeaders(sheet);
  const idHeader = headers.includes("id")
    ? "id"
    : headers.includes("ID")
    ? "ID"
    : null;

  if (!idHeader) {
    throw new Error(entity + " sayfasında cleanup için id alanı bulunamadı.");
  }

  const idColumn = headers.indexOf(idHeader) + 1;
  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) {
    return;
  }

  const values = sheet.getRange(2, idColumn, lastRow - 1, 1).getValues();
  const rowsToDelete = [];
  values.forEach(function(row, index) {
    if (targetIds.has(String(row[0]))) {
      rowsToDelete.push(index + 2);
    }
  });

  rowsToDelete.reverse().forEach(function(rowNumber) {
    sheet.deleteRow(rowNumber);
  });
}


/* ===============================
   DATA CONVERSION
================================ */

function rowToObject(
  entity,
  headers,
  row
) {

  const object = {};

  headers.forEach(
    (header, index) => {

      object[header] =
        parseFromSheet(
          entity,
          header,
          row[index]
        );

    }
  );

  return object;
}


function parseFromSheet(
  entity,
  field,
  value
) {

  if (
    value instanceof Date
  ) {
    return value.toISOString();
  }

  if (
    JSON_FIELDS[entity] &&
    JSON_FIELDS[entity]
      .includes(field)
  ) {

    if (
      value === "" ||
      value === null
    ) {
      return null;
    }

    try {
      return JSON.parse(value);
    } catch (e) {
      return value;
    }
  }

  if (
    BOOLEAN_FIELDS[entity] &&
    BOOLEAN_FIELDS[entity]
      .includes(field)
  ) {

    if (value === true) {
      return true;
    }

    if (value === false) {
      return false;
    }

    return (
      String(value)
        .toUpperCase() ===
      "TRUE"
    );
  }

  return value;
}


function prepareForSheet(
  entity,
  field,
  value
) {

  if (
    value === undefined ||
    value === null
  ) {
    return "";
  }

  if (
    JSON_FIELDS[entity] &&
    JSON_FIELDS[entity]
      .includes(field)
  ) {

    return typeof value === "string"
      ? value
      : JSON.stringify(value);
  }

  if (
    BOOLEAN_FIELDS[entity] &&
    BOOLEAN_FIELDS[entity]
      .includes(field)
  ) {
    return Boolean(value);
  }

  return value;



}

function repairLimitFenResource() {
  const RESOURCE_ID = "res-1789237539064";
  const ENTITY = "KaynakKonulari";

  const topics = [
    [1,   8,  15, "1. \u00D6N\u0130TE".replace("\u00D6", "\u00DC") + ": MEVS\u0130MLER VE \u0130KL\u0130M \u2014 Mevsimlerin Olu\u015Fumu"],
    [2,  16,  27, "1. \u00DCN\u0130TE: MEVS\u0130MLER VE \u0130KL\u0130M \u2014 \u0130klim ve Hava Hareketleri"],
    [3,  28,  29, "1. \u00DCN\u0130TE: MEVS\u0130MLER VE \u0130KL\u0130M \u2014 \u00DCnite De\u011Ferlendirme Testi"],

    [4,  32,  47, "2. \u00DCN\u0130TE: DNA VE GENET\u0130K KOD \u2014 DNA ve Genetik Kod"],
    [5,  48,  53, "2. \u00DCN\u0130TE: DNA VE GENET\u0130K KOD \u2014 Kal\u0131t\u0131m"],
    [6,  54,  59, "2. \u00DCN\u0130TE: DNA VE GENET\u0130K KOD \u2014 Mutasyon - Modifikasyon"],
    [7,  60,  63, "2. \u00DCN\u0130TE: DNA VE GENET\u0130K KOD \u2014 Adaptasyon"],
    [8,  64,  69, "2. \u00DCN\u0130TE: DNA VE GENET\u0130K KOD \u2014 Biyoteknoloji"],
    [9,  70,  71, "2. \u00DCN\u0130TE: DNA VE GENET\u0130K KOD \u2014 \u00DCnite De\u011Ferlendirme Testi"],

    [10, 74,  77, "3. \u00DCN\u0130TE: BASIN\u00C7 \u2014 Kat\u0131 Bas\u0131nc\u0131"],
    [11, 78,  81, "3. \u00DCN\u0130TE: BASIN\u00C7 \u2014 S\u0131v\u0131 Bas\u0131nc\u0131"],
    [12, 82,  85, "3. \u00DCN\u0130TE: BASIN\u00C7 \u2014 S\u0131v\u0131 ve Gaz Bas\u0131nc\u0131"],
    [13, 86,  87, "3. \u00DCN\u0130TE: BASIN\u00C7 \u2014 \u00DCnite De\u011Ferlendirme Testi"],

    [14, 90, 103, "4. \u00DCN\u0130TE: MADDE VE END\u00DCSTR\u0130 \u2014 Periyodik Sistem"],
    [15,104,109, "4. \u00DCN\u0130TE: MADDE VE END\u00DCSTR\u0130 \u2014 Fiziksel ve Kimyasal De\u011Fi\u015Fimler"],
    [16,110,117, "4. \u00DCN\u0130TE: MADDE VE END\u00DCSTR\u0130 \u2014 Kimyasal Tepkimeler"],
    [17,118,131, "4. \u00DCN\u0130TE: MADDE VE END\u00DCSTR\u0130 \u2014 Asitler ve Bazlar"],
    [18,132,151, "4. \u00DCN\u0130TE: MADDE VE END\u00DCSTR\u0130 \u2014 Maddenin Is\u0131 ile Etkile\u015Fimi"],
    [19,152,157, "4. \u00DCN\u0130TE: MADDE VE END\u00DCSTR\u0130 \u2014 T\u00FCrkiye'de Kimya End\u00FCstrisi"],
    [20,158,159, "4. \u00DCN\u0130TE: MADDE VE END\u00DCSTR\u0130 \u2014 \u00DCnite De\u011Ferlendirme Testi"],

    [21,162,171, "5. \u00DCN\u0130TE: BAS\u0130T MAK\u0130NELER \u2014 Sabit Makara - Hareketli Makara"],
    [22,172,175, "5. \u00DCN\u0130TE: BAS\u0130T MAK\u0130NELER \u2014 Palangalar"],
    [23,176,187, "5. \u00DCN\u0130TE: BAS\u0130T MAK\u0130NELER \u2014 Kald\u0131ra\u00E7lar"],
    [24,188,195, "5. \u00DCN\u0130TE: BAS\u0130T MAK\u0130NELER \u2014 E\u011Fik D\u00FCzlem"],
    [25,196,199, "5. \u00DCN\u0130TE: BAS\u0130T MAK\u0130NELER \u2014 \u00C7\u0131kr\u0131k"],
    [26,200,201, "5. \u00DCN\u0130TE: BAS\u0130T MAK\u0130NELER \u2014 Di\u015Fli \u00C7arklar ve Kasnaklar"],
    [27,202,205, "5. \u00DCN\u0130TE: BAS\u0130T MAK\u0130NELER \u2014 G\u00FCnl\u00FCk Hayattan \u00D6rnekler"],
    [28,206,207, "5. \u00DCN\u0130TE: BAS\u0130T MAK\u0130NELER \u2014 \u00DCnite De\u011Ferlendirme Testi - I"],
    [29,208,209, "5. \u00DCN\u0130TE: BAS\u0130T MAK\u0130NELER \u2014 \u00DCnite De\u011Ferlendirme Testi - II"],

    [30,212,223, "6. \u00DCN\u0130TE: ENERJ\u0130 D\u00D6N\u00DC\u015E\u00DCMLER\u0130 VE \u00C7EVRE B\u0130L\u0130M\u0130 \u2014 Besin Zinciri"],
    [31,224,231, "6. \u00DCN\u0130TE: ENERJ\u0130 D\u00D6N\u00DC\u015E\u00DCMLER\u0130 VE \u00C7EVRE B\u0130L\u0130M\u0130 \u2014 Enerji D\u00F6n\u00FC\u015F\u00FCmleri"],
    [32,232,241, "6. \u00DCN\u0130TE: ENERJ\u0130 D\u00D6N\u00DC\u015E\u00DCMLER\u0130 VE \u00C7EVRE B\u0130L\u0130M\u0130 \u2014 Madde D\u00F6ng\u00FCleri"],
    [33,242,245, "6. \u00DCN\u0130TE: ENERJ\u0130 D\u00D6N\u00DC\u015E\u00DCMLER\u0130 VE \u00C7EVRE B\u0130L\u0130M\u0130 \u2014 S\u00FCrd\u00FCr\u00FClebilir Kalk\u0131nma"],
    [34,246,247, "6. \u00DCN\u0130TE: ENERJ\u0130 D\u00D6N\u00DC\u015E\u00DCMLER\u0130 VE \u00C7EVRE B\u0130L\u0130M\u0130 \u2014 \u00DCnite De\u011Ferlendirme Testi"],

    [35,250,263, "7. \u00DCN\u0130TE: ELEKTR\u0130K Y\u00DCKLER\u0130 VE ELEKTR\u0130K ENERJ\u0130S\u0130 \u2014 Elektrik Y\u00FCkleri ve Elektriklenme"],
    [36,264,275, "7. \u00DCN\u0130TE: ELEKTR\u0130K Y\u00DCKLER\u0130 VE ELEKTR\u0130K ENERJ\u0130S\u0130 \u2014 Elektrik Y\u00FCkl\u00FC Cisimler"],
    [37,276,279, "7. \u00DCN\u0130TE: ELEKTR\u0130K Y\u00DCKLER\u0130 VE ELEKTR\u0130K ENERJ\u0130S\u0130 \u2014 Elektrik Enerjisinin D\u00F6n\u00FC\u015F\u00FCm\u00FC"],
    [38,280,281, "7. \u00DCN\u0130TE: ELEKTR\u0130K Y\u00DCKLER\u0130 VE ELEKTR\u0130K ENERJ\u0130S\u0130 \u2014 \u00DCnite De\u011Ferlendirme Testi"]
  ];

  const sheet = getSheet(ENTITY);
  const headers = getHeaders(sheet);

  const idCol = headers.indexOf("id");
  const resourceCol = headers.indexOf("resourceId");
  const titleCol = headers.indexOf("title");
  const startCol = headers.indexOf("startPage");
  const endCol = headers.indexOf("endPage");
  const orderCol = headers.indexOf("orderIndex");

  if (
    idCol === -1 ||
    resourceCol === -1 ||
    titleCol === -1 ||
    startCol === -1 ||
    endCol === -1 ||
    orderCol === -1
  ) {
    throw new Error("KaynakKonulari kolonlar\u0131 eksik.");
  }

  const lastRow = sheet.getLastRow();

  const values =
    lastRow > 1
      ? sheet.getRange(2, 1, lastRow - 1, headers.length).getValues()
      : [];

  const rowsByRange = {};

  values.forEach(function(row, index) {
    if (String(row[resourceCol]) !== RESOURCE_ID) {
      return;
    }

    const key =
      String(row[startCol]) + "-" + String(row[endCol]);

    if (!rowsByRange[key]) {
      rowsByRange[key] = [];
    }

    rowsByRange[key].push({
      sheetRow: index + 2,
      row: row
    });
  });

  // Güvenlik: tekrar duplicate varsa hiçbir şey yapma.
  Object.keys(rowsByRange).forEach(function(key) {
    if (rowsByRange[key].length > 1) {
      throw new Error(
        "Duplicate bulundu: " + key +
        ". Hi\u00E7bir de\u011Fi\u015Fiklik yap\u0131lmad\u0131."
      );
    }
  });

  let updatedCount = 0;
  let createdCount = 0;

  topics.forEach(function(topic) {
    const orderIndex = topic[0];
    const startPage = topic[1];
    const endPage = topic[2];
    const title = topic[3];

    const key = startPage + "-" + endPage;
    const existing = rowsByRange[key];

    if (existing && existing.length === 1) {
      const rowNumber = existing[0].sheetRow;

      sheet.getRange(rowNumber, titleCol + 1).setValue(title);
      sheet.getRange(rowNumber, startCol + 1).setValue(startPage);
      sheet.getRange(rowNumber, endCol + 1).setValue(endPage);
      sheet.getRange(rowNumber, orderCol + 1).setValue(orderIndex);

      updatedCount++;
      return;
    }

    const record = {};

    headers.forEach(function(header) {
      record[header] = "";
    });

    record.id = Utilities.getUuid();
    record.resourceId = RESOURCE_ID;
    record.title = title;
    record.startPage = startPage;
    record.endPage = endPage;
    record.orderIndex = orderIndex;

    if (headers.includes("createdAt")) {
      record.createdAt = new Date().toISOString();
    }

    if (headers.includes("updatedAt")) {
      record.updatedAt = new Date().toISOString();
    }

    const newRow = headers.map(function(header) {
      return prepareForSheet(
        ENTITY,
        header,
        record[header]
      );
    });

    sheet.appendRow(newRow);
    createdCount++;
  });

  SpreadsheetApp.flush();

  // Son kontrol
  const finalLastRow = sheet.getLastRow();

  const finalValues =
    sheet
      .getRange(
        2,
        1,
        finalLastRow - 1,
        headers.length
      )
      .getValues();

  const finalRows = finalValues.filter(function(row) {
    return String(row[resourceCol]) === RESOURCE_ID;
  });

  const uniqueRanges = new Set();

  finalRows.forEach(function(row) {
    uniqueRanges.add(
      String(row[startCol]) + "-" + String(row[endCol])
    );
  });

  Logger.log("G\u00FCncellenen: " + updatedCount);
  Logger.log("Eklenen: " + createdCount);
  Logger.log("Toplam: " + finalRows.length);
  Logger.log("Benzersiz: " + uniqueRanges.size);

  if (finalRows.length !== 38 || uniqueRanges.size !== 38) {
    throw new Error(
      "Son do\u011Frulama ba\u015Far\u0131s\u0131z. Toplam=" +
      finalRows.length +
      ", benzersiz=" +
      uniqueRanges.size
    );
  }

  Logger.log(
    "BA\u015EARILI: Limit Fen kayna\u011F\u0131 38/38 tamamland\u0131."
  );
}


/* ===============================
   INITIAL SNAPSHOT
================================ */

function sanitizeSnapshotValue(value) {
  if (Array.isArray(value)) {
    return value.map(sanitizeSnapshotValue);
  }

  if (!value || typeof value !== "object") {
    return value;
  }

  const sanitized = {};

  Object.keys(value).forEach(function(key) {
    if (!SNAPSHOT_SENSITIVE_KEYS[key]) {
      sanitized[key] = sanitizeSnapshotValue(value[key]);
    }
  });

  return sanitized;
}


function sanitizeSnapshotUsers(users) {
  return sanitizeSnapshotValue(users);
}


function readSheetRecordsFast(spreadsheet, entity) {
  const sheet = spreadsheet.getSheetByName(entity);

  if (!sheet) {
    throw new Error(
      entity + " sayfası bulunamadı."
    );
  }

  const values = sheet.getDataRange().getValues();

  if (!values || values.length === 0) {
    throw new Error(
      entity + " sayfasında başlık bulunamadı."
    );
  }

  const headers = values[0].map(function(value) {
    return String(value).trim();
  });

  if (headers.length < 1) {
    throw new Error(
      entity + " sayfasında başlık bulunamadı."
    );
  }

  return values
    .slice(1)
    .filter(function(row) {
      return row.some(function(value) {
        return value !== "";
      });
    })
    .map(function(row) {
      return rowToObject(
        entity,
        headers,
        row
      );
    });
}


const INITIAL_SNAPSHOT_CACHE_KEY = "initialSnapshot:v1";
const INITIAL_SNAPSHOT_CACHE_TTL_SECONDS = 60;


function getInitialSnapshotWithCache() {
  let cache = null;

  try {
    cache = CacheService.getScriptCache();

    const cached =
      cache.get(INITIAL_SNAPSHOT_CACHE_KEY);

    if (cached) {
      try {
        const parsed = JSON.parse(cached);

        if (
          parsed &&
          typeof parsed === "object"
        ) {
          return parsed;
        }
      } catch (e) {
        // Bozuk cache yok sayılır ve snapshot yeniden üretilir.
      }
    }
  } catch (e) {
    // CacheService kullanılamazsa snapshot normal şekilde üretilir.
  }

  const snapshot =
    buildInitialSnapshot();

  if (cache) {
    try {
      cache.put(
        INITIAL_SNAPSHOT_CACHE_KEY,
        JSON.stringify(snapshot),
        INITIAL_SNAPSHOT_CACHE_TTL_SECONDS
      );
    } catch (e) {
      // Cache yazımı başarısız olsa da geçerli snapshot kullanıcıya döner.
    }
  }

  return snapshot;
}


function buildInitialSnapshot() {
  const spreadsheet = getSpreadsheet();

  const users =
    readSheetRecordsFast(
      spreadsheet,
      SNAPSHOT_ENTITIES.users
    );

  return {
    organizations:
      readSheetRecordsFast(
        spreadsheet,
        SNAPSHOT_ENTITIES.organizations
      ),

    users:
      sanitizeSnapshotUsers(users),

    studentProfiles:
      readSheetRecordsFast(
        spreadsheet,
        SNAPSHOT_ENTITIES.studentProfiles
      ),

    teacherProfiles:
      readSheetRecordsFast(
        spreadsheet,
        SNAPSHOT_ENTITIES.teacherProfiles
      ),

    teacherClassRelations:
      readSheetRecordsFast(
        spreadsheet,
        SNAPSHOT_ENTITIES.teacherClassRelations
      ),

    classes:
      readSheetRecordsFast(
        spreadsheet,
        SNAPSHOT_ENTITIES.classes
      ),

    subjects:
      readSheetRecordsFast(
        spreadsheet,
        SNAPSHOT_ENTITIES.subjects
      ),

    resources:
      readSheetRecordsFast(
        spreadsheet,
        SNAPSHOT_ENTITIES.resources
      ),

    resourceTopics:
      readSheetRecordsFast(
        spreadsheet,
        SNAPSHOT_ENTITIES.resourceTopics
      ),

    studentResources:
      readSheetRecordsFast(
        spreadsheet,
        SNAPSHOT_ENTITIES.studentResources
      )
  };
}

/* ===============================
   ROLE-SCOPED SNAPSHOT (BOOTSTRAP V3)
================================ */

function readScopeField(row, fields) {
  for (var i = 0; i < fields.length; i++) {
    var value = row[fields[i]];

    if (value !== undefined && value !== null && String(value) !== "") {
      return String(value);
    }
  }

  return "";
}


function rowMatchesScope(row, fields, values) {
  return values.indexOf(readScopeField(row, fields)) !== -1;
}


function filterRowsForScope(records, fields, values) {
  return records.filter(function(row) {
    return rowMatchesScope(row, fields, values);
  });
}


function uniqueIds(values) {
  return values.filter(function(value, index, self) {
    return String(value) !== "" && self.indexOf(value) === index;
  }).map(function(value) {
    return String(value);
  });
}


function resolveSnapshotScope(scope) {
  var role = scope && scope.role ? String(scope.role) : "";
  var userId = scope && scope.userId ? String(scope.userId) : "";

  if (
    role !== "INSTITUTE_ADMIN" &&
    role !== "TEACHER" &&
    role !== "STUDENT"
  ) {
    throw new Error("Geçersiz rol kapsamı: " + (role || "belirtilmedi"));
  }

  if (!userId) {
    throw new Error("Rol bazlı özet için userId zorunludur.");
  }

  return {
    role: role,
    userId: userId,
    organizationId: scope && scope.organizationId
      ? String(scope.organizationId)
      : "",
    isAdmin: role === "INSTITUTE_ADMIN",
    isTeacher: role === "TEACHER",
    isStudent: role === "STUDENT"
  };
}


/*
 * İstemci kendi kapsamını beyan eder; beyan edilen rol, kullanıcı kaydındaki
 * rolle eşleşmek zorundadır. Böylece öğrenci/öğretmen hesabı yönetici
 * kapsamını isteyemez.
 */
function validateScopeUser(spreadsheet, resolved) {
  var users = readSheetRecordsFast(
    spreadsheet,
    SNAPSHOT_ENTITIES.users
  );

  var user = users.filter(function(item) {
    return String(item.id) === resolved.userId;
  })[0];

  if (!user) {
    throw new Error(
      "Kapsam kullanıcısı bulunamadı: " + resolved.userId
    );
  }

  if (String(user.role) !== resolved.role) {
    throw new Error(
      "Kapsam rolü kullanıcı kaydıyla uyuşmuyor."
    );
  }

  if (user.isActive === false) {
    throw new Error(
      "Pasif kullanıcı için rol bazlı özet üretilemez."
    );
  }

  return user;
}


function buildScopedSnapshot(scope) {
  var resolved = resolveSnapshotScope(scope);
  var spreadsheet = getSpreadsheet();

  validateScopeUser(spreadsheet, resolved);

  var students = readSheetRecordsFast(
    spreadsheet,
    SNAPSHOT_ENTITIES.studentProfiles
  );

  var teachers = readSheetRecordsFast(
    spreadsheet,
    SNAPSHOT_ENTITIES.teacherProfiles
  );

  var relations = readSheetRecordsFast(
    spreadsheet,
    SCOPED_SNAPSHOT_ENTITIES.teacherStudentRelations
  );

  var teacherIds = [];
  var studentIds = [];

  if (resolved.isAdmin) {
    teacherIds = uniqueIds(teachers.map(function(teacher) {
      return teacher.id;
    }));

    studentIds = uniqueIds(students.map(function(student) {
      return student.id;
    }));
  } else if (resolved.isTeacher) {
    teacherIds = uniqueIds(teachers.filter(function(teacher) {
      return String(teacher.userId) === resolved.userId;
    }).map(function(teacher) {
      return teacher.id;
    }));

    studentIds = uniqueIds(relations.filter(function(relation) {
      if (relation.isActive === false) {
        return false;
      }

      return teacherIds.indexOf(String(relation.teacherId)) !== -1;
    }).map(function(relation) {
      return relation.studentId;
    }));
  } else {
    studentIds = uniqueIds(students.filter(function(student) {
      return String(student.userId) === resolved.userId;
    }).map(function(student) {
      return student.id;
    }));
  }

  var teacherResources = readSheetRecordsFast(
    spreadsheet,
    SCOPED_SNAPSHOT_ENTITIES.teacherResources
  );

  var auditLogs = readSheetRecordsFast(
    spreadsheet,
    SCOPED_SNAPSHOT_ENTITIES.auditLogs
  );

  var notifications = readSheetRecordsFast(
    spreadsheet,
    SCOPED_SNAPSHOT_ENTITIES.notifications
  );

  var scopedRelations;
  var scopedTeacherResources;
  var scopedAuditLogs;
  var scopedNotifications;

  if (resolved.isAdmin) {
    scopedRelations = relations;
    scopedTeacherResources = teacherResources;
    scopedAuditLogs = auditLogs;
    scopedNotifications = notifications;
  } else if (resolved.isTeacher) {
    scopedRelations = filterRowsForScope(
      relations,
      SCOPE_TEACHER_FIELDS,
      teacherIds
    );

    scopedTeacherResources = teacherResources.filter(function(row) {
      return (
        teacherIds.indexOf(
          readScopeField(row, SCOPE_TEACHER_FIELDS)
        ) !== -1 ||
        readScopeField(row, SCOPE_ASSIGNER_FIELDS) === resolved.userId
      );
    });

    scopedAuditLogs = filterRowsForScope(
      auditLogs,
      SCOPE_ACTOR_FIELDS,
      [resolved.userId]
    );

    scopedNotifications = filterRowsForScope(
      notifications,
      SCOPE_USER_FIELDS,
      [resolved.userId]
    );
  } else {
    scopedRelations = filterRowsForScope(
      relations,
      SCOPE_STUDENT_FIELDS,
      studentIds
    );

    scopedTeacherResources = [];
    scopedAuditLogs = [];

    scopedNotifications = filterRowsForScope(
      notifications,
      SCOPE_USER_FIELDS,
      [resolved.userId]
    );
  }

  return {
    scope: {
      role: resolved.role,
      userId: resolved.userId
    },

    generatedAt: new Date().toISOString(),

    teacherStudentRelations: scopedRelations.filter(function(relation) {
      return relation.isActive !== false;
    }),

    teacherResources: scopedTeacherResources,

    studentCompletedPages: filterRowsForScope(
      readSheetRecordsFast(
        spreadsheet,
        SCOPED_SNAPSHOT_ENTITIES.studentCompletedPages
      ),
      SCOPE_STUDENT_FIELDS,
      studentIds
    ),

    weeklyPlans: filterRowsForScope(
      readSheetRecordsFast(
        spreadsheet,
        SCOPED_SNAPSHOT_ENTITIES.weeklyPlans
      ),
      SCOPE_STUDENT_FIELDS,
      studentIds
    ),

    dailyTasks: filterRowsForScope(
      readSheetRecordsFast(
        spreadsheet,
        SCOPED_SNAPSHOT_ENTITIES.dailyTasks
      ),
      SCOPE_STUDENT_FIELDS,
      studentIds
    ).filter(function(task) {
      return task.isDeleted !== true;
    }),

    studyRecords: filterRowsForScope(
      readSheetRecordsFast(
        spreadsheet,
        SCOPED_SNAPSHOT_ENTITIES.studyRecords
      ),
      SCOPE_STUDENT_FIELDS,
      studentIds
    ).filter(function(record) {
      return record.isDeleted !== true;
    }),

    notifications: scopedNotifications,

    auditLogs: scopedAuditLogs,

    appSettings: readSheetRecordsFast(
      spreadsheet,
      SCOPED_SNAPSHOT_ENTITIES.appSettings
    )
  };
}


function getScopedSnapshotWithCache(scope) {
  var resolved = resolveSnapshotScope(scope);

  var cacheKey =
    SCOPED_SNAPSHOT_CACHE_PREFIX +
    getScopedSnapshotCacheVersion() +
    ":" +
    resolved.role +
    ":" +
    resolved.userId;

  var cache = null;

  try {
    cache = CacheService.getScriptCache();

    var cached = cache.get(cacheKey);

    if (cached) {
      try {
        var parsed = JSON.parse(cached);

        if (parsed && typeof parsed === "object") {
          return parsed;
        }
      } catch (e) {
        // Bozuk cache yok sayılır ve özet yeniden üretilir.
      }
    }
  } catch (e) {
    // CacheService kullanılamazsa özet normal şekilde üretilir.
  }

  var snapshot = buildScopedSnapshot(resolved);

  if (cache) {
    try {
      cache.put(
        cacheKey,
        JSON.stringify(snapshot),
        SCOPED_SNAPSHOT_CACHE_TTL_SECONDS
      );
    } catch (e) {
      // Cache yazımı başarısız olsa da geçerli özet kullanıcıya döner.
    }
  }

  return snapshot;
}


/* ===============================
   VALIDATION / HELPERS
================================ */

function validateEntity(entity) {

  if (!entity) {
    throw new Error(
      "entity zorunludur."
    );
  }

  if (
    !ALLOWED_ENTITIES
      .includes(entity)
  ) {
    throw new Error(
      "Geçersiz entity: " +
      entity
    );
  }
}


function jsonResponse(data) {

  return ContentService
    .createTextOutput(
      JSON.stringify(data)
    )
    .setMimeType(
      ContentService
        .MimeType
        .JSON
    );
}


function normalizeTurkishText(value) {
  if (typeof value !== "string") {
    return value;
  }

  const replacements = {
    "?N?TE": "ÜNİTE",
    "MEVS?MLER": "MEVSİMLER",
    "?KL?M": "İKLİM",
    "Olu?umu": "Oluşumu",
    "GENET?K": "GENETİK",
    "Kal?t?m": "Kalıtım",
    "BASIN?": "BASINÇ",
    "S?v?": "Sıvı",
    "END?STR?": "ENDÜSTRİ",
    "Is?": "Isı",
    "Etkile?imi": "Etkileşimi",
    "D?n???mleri": "Dönüşümleri"
  };

  let result = value;

  Object.keys(replacements).forEach(function(key) {
    result = result.split(key).join(replacements[key]);
  });

  return result;
}


function normalizeLookupEmail(value) {
  if (value === null || value === undefined) {
    return "";
  }

  const replacements = {
    "ç": "c",
    "ğ": "g",
    "ı": "i",
    "İ": "i",
    "ö": "o",
    "ş": "s",
    "ü": "u",
    "Ç": "c",
    "Ğ": "g",
    "Ö": "o",
    "Ş": "s",
    "Ü": "u"
  };

  return String(value)
    .trim()
    .split("")
    .map(character => replacements[character] || character)
    .join("")
    .toLowerCase();
}


function parseLookupBoolean(value, defaultValue) {
  if (value === null || value === undefined || String(value).trim() === "") {
    return defaultValue;
  }

  if (value === true || value === false) {
    return value;
  }

  return String(value).trim().toUpperCase() === "TRUE"
    || String(value).trim() === "1";
}