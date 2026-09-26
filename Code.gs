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
  initialPassword: true,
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

/*
 * Each doPost execution gets a fresh cache. This cache is deliberately kept
 * out of CacheService so rows can never be shared between users or tenants.
 */
var REQUEST_LOCAL_CACHE = null;

function beginRequestLocalCache() {
  REQUEST_LOCAL_CACHE = {
    sheets: {},
    headers: {},
    rows: {}
  };
}

function endRequestLocalCache() {
  REQUEST_LOCAL_CACHE = null;
}

function requestLocalCache() {
  if (!REQUEST_LOCAL_CACHE) beginRequestLocalCache();
  return REQUEST_LOCAL_CACHE;
}

function invalidateRequestLocalCacheEntity(entity) {
  var cache = requestLocalCache();
  delete cache.rows[entity];
}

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

function createStudentResourceBatch(data, verifiedActorId) {
  const resourceId = String(data.resourceId || "").trim();
  const actorUserId = String(verifiedActorId || "").trim();
  const requestedStudentIds = Array.isArray(data.studentIds)
    ? data.studentIds.map(function(id) { return String(id || "").trim(); }).filter(Boolean)
    : [];
  const studentIds = Array.from(new Set(requestedStudentIds));
  const assignment = data.assignment && typeof data.assignment === "object"
    ? data.assignment
    : {};
  const organizationOf = function(row) {
    return String(
      row.organizationId || row.institutionId || row.kurumId || "kurum-1"
    ) || "kurum-1";
  };

  if (!resourceId || !actorUserId || studentIds.length === 0) {
    throw new Error("resourceId ve en az bir studentId zorunludur.");
  }

  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const resource = getRecord("Kaynaklar", resourceId);
    if (!resource || resource.isDeleted === true) {
      throw new Error("Kaynak bulunamadı.");
    }
    if (resource.isArchived === true || String(resource.status || "") === "ARCHIVED") {
      throw new Error("Arşivlenmiş bir kaynak öğrenciye atanamaz.");
    }

    const users = listRecords("Kullanicilar");
    const actor = users.find(function(user) {
      return String(user.id || "") === actorUserId;
    });
    if (!actor || actor.isActive === false
      || actor.role !== "INSTITUTE_ADMIN") {
      throw new Error("Öğrenci kaynak ataması için aktif öğretmen veya kurum yöneticisi doğrulaması zorunludur.");
    }

    const organizationId = organizationOf(actor);
    const resourceOrganizationId = organizationOf(resource);
    if (organizationId !== resourceOrganizationId) {
      throw new Error("Farklı bir kuruma ait kaynak atanamaz.");
    }

    const studentProfiles = listRecords("Ogrenciler");
    const studentProfileIds = new Set(studentProfiles
      .filter(function(profile) {
        return organizationOf(profile) === organizationId;
      })
      .map(function(profile) {
        return String(profile.id || profile.ID || "");
      }));
    studentIds.forEach(function(studentId) {
      if (!studentProfileIds.has(studentId)) {
        throw new Error("Seçilen öğrencilerden biri bu kurumda bulunamadı: " + studentId);
      }
    });

    // The lock makes this single read plus append atomic across concurrent requests.
    const existingRows = listRecords("OgrenciKaynakAtamalari");
    const existingStudentIds = new Set(existingRows
      .filter(function(row) {
        return String(row.resourceId || row.kaynakId || "") === resourceId
          && organizationOf(row) === organizationId
          && row.status === "ACTIVE";
      })
      .map(function(row) {
        return String(row.studentId || row.ogrenciId || "");
      }));

    const skippedStudentIds = studentIds.filter(function(studentId) {
      return existingStudentIds.has(studentId);
    });
    const createdStudentIds = studentIds.filter(function(studentId) {
      return !existingStudentIds.has(studentId);
    });
    const createdAssignments = [];
    const skippedAssignments = existingRows.filter(function(row) {
      return String(row.resourceId || row.kaynakId || "") === resourceId
        && organizationOf(row) === organizationId
        && row.status === "ACTIVE"
        && studentIds.indexOf(String(row.studentId || row.ogrenciId || "")) !== -1;
    });

    if (createdStudentIds.length > 0) {
      const sheet = getSheet("OgrenciKaynakAtamalari");
      const headers = getHeaders(sheet);
      const now = new Date().toISOString();
      const rows = createdStudentIds.map(function(studentId, index) {
        const record = Object.assign({}, assignment, {
          id: "sr-" + Date.now() + "-" + index + "-" + studentId,
          studentId: studentId,
          resourceId: resourceId,
          organizationId: organizationId,
          assignedBy: actorUserId,
          isActive: true,
          status: "ACTIVE",
          assignedAt: assignment.assignedAt || now,
          createdAt: assignment.createdAt || now,
          updatedAt: assignment.updatedAt || now
        });
        const row = headers.map(function(header) {
          return prepareForSheet("OgrenciKaynakAtamalari", header, record[header]);
        });
        createdAssignments.push(record);
        return row;
      });
      sheet.getRange(sheet.getLastRow() + 1, 1, rows.length, headers.length).setValues(rows);
      invalidateRequestLocalCacheEntity("OgrenciKaynakAtamalari");
    }

    return {
      createdStudentIds: createdStudentIds,
      skippedStudentIds: skippedStudentIds,
      createdCount: createdStudentIds.length,
      skippedCount: skippedStudentIds.length,
      createdAssignments: createdAssignments,
      skippedAssignments: skippedAssignments
    };
  } finally {
    lock.releaseLock();
  }
}


function doPost(e) {
  beginRequestLocalCache();
  try {
    const body = JSON.parse(
      e && e.postData && e.postData.contents
        ? e.postData.contents
        : "{}"
    );

    validateToken(body.token);

    if (body.authService !== true) {
      const verifiedAssertion = validateActorAssertion(
        body.actorAssertion,
        isWriteAuthorizationAction(body.action),
        body.authenticatedUserId
      );
      return jsonResponse({success: true, data: handleAuthorizedRequest(body, verifiedAssertion)});
    }
    // Private auth-service channel. The public proxy never forwards this flag.
    if (body.entity !== "Kullanicilar" || ["list", "get", "find-user-by-email", "create", "update", "delete"].indexOf(body.action) === -1) {
      throw new Error("Ge?ersiz auth servisi i?lemi.");
    }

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

        if (body.authService === true) {
          return jsonResponse({
            success: true,
            data: {
              matches: findAuthUsersByEmail(body.email, body.id, body.isActive)
            }
          });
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

      case "student-resource-batch-create":
        if (entity !== "OgrenciKaynakAtamalari") {
          throw new Error("Toplu öğrenci kaynak ataması yalnızca OgrenciKaynakAtamalari için desteklenir.");
        }
        const batchResult = createStudentResourceBatch(
          body.data || {}
        );
        invalidateScopedSnapshotCaches();
        return jsonResponse({
          success: true,
          data: batchResult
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

  } finally {
    endRequestLocalCache();
  }
}


/* ===============================
   SECURITY
================================ */

function isWriteAuthorizationAction(action) {
  return ["create", "update", "delete", "resource-delete", "student-resource-batch-create",
    "data-management-preview", "data-management-execute"].indexOf(action) !== -1;
}

function assertionBase64UrlDecode(value) {
  var normalized = String(value || "").replace(/-/g, "+").replace(/_/g, "/");
  while (normalized.length % 4) normalized += "=";
  return Utilities.newBlob(Utilities.base64Decode(normalized)).getDataAsString("UTF-8");
}

function assertionBase64UrlEncode(bytes) {
  return Utilities.base64EncodeWebSafe(bytes).replace(/=+$/, "");
}

function constantTimeBytesEqual(left, right) {
  if (!left || !right || left.length !== right.length) return false;
  var difference = 0;
  for (var index = 0; index < left.length; index += 1) {
    difference |= (left[index] ^ right[index]);
  }
  return difference === 0;
}

function actorAssertionRequirement() {
  var configured = String(
    PropertiesService.getScriptProperties().getProperty("ACTOR_ASSERTION_REQUIREMENT") || "required"
  ).toLowerCase();
  return configured === "optional" ? "optional" : "required";
}

function consumeActorAssertionNonce(nonce, exp) {
  var properties = PropertiesService.getScriptProperties();
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var now = Math.floor(Date.now() / 1000);
    var ledger = {};
    var raw = properties.getProperty("ACTOR_ASSERTION_NONCE_LEDGER");
    if (raw) {
      try { ledger = JSON.parse(raw) || {}; } catch (ignored) { ledger = {}; }
    }
    Object.keys(ledger).forEach(function(key) {
      if (!Number.isFinite(Number(ledger[key])) || Number(ledger[key]) <= now) delete ledger[key];
    });
    if (ledger[nonce]) throw new Error("Actor assertion replay edildi.");
    ledger[nonce] = exp;
    properties.setProperty("ACTOR_ASSERTION_NONCE_LEDGER", JSON.stringify(ledger));
  } finally {
    lock.releaseLock();
  }
}

function validateActorAssertion(assertion, consumeNonce, legacyUserId) {
  var requirement = actorAssertionRequirement();
  if (!assertion) {
    if (requirement === "optional" && legacyUserId) {
      return {sub: String(legacyUserId), nonce: ""};
    }
    throw new Error("Actor assertion zorunludur.");
  }

  var parts = String(assertion).split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    throw new Error("Geçersiz actor assertion formatı.");
  }
  var secret = PropertiesService.getScriptProperties().getProperty("ACTOR_ASSERTION_SECRET");
  if (!secret) throw new Error("ACTOR_ASSERTION_SECRET Script Properties içinde tanımlı değil.");
  var expectedAudience = PropertiesService.getScriptProperties().getProperty("ACTOR_ASSERTION_AUDIENCE")
    || "lgs-ogrenci-takip-sheets";
  var receivedSignature;
  var payload;
  try {
    receivedSignature = Utilities.base64DecodeWebSafe(parts[1]);
    payload = JSON.parse(assertionBase64UrlDecode(parts[0]));
  } catch (error) {
    throw new Error("Geçersiz actor assertion.");
  }
  var expectedSignature = Utilities.computeHmacSha256Signature(parts[0], secret);
  if (!constantTimeBytesEqual(receivedSignature, expectedSignature)) {
    throw new Error("Actor assertion imzası geçersiz.");
  }
  if (!payload || typeof payload.sub !== "string" || !payload.sub
    || typeof payload.aud !== "string" || payload.aud !== expectedAudience
    || typeof payload.iat !== "number" || typeof payload.exp !== "number"
    || typeof payload.nonce !== "string" || !payload.nonce) {
    throw new Error("Actor assertion alanları geçersiz.");
  }
  var now = Math.floor(Date.now() / 1000);
  if (!Number.isFinite(payload.iat) || !Number.isFinite(payload.exp)
    || payload.exp <= payload.iat || payload.exp <= now || payload.iat > now + 30
    || payload.iat < now - 300) {
    throw new Error("Actor assertion zaman aralığı geçersiz.");
  }
  if (consumeNonce) consumeActorAssertionNonce(payload.nonce, payload.exp);
  return {sub: payload.sub, nonce: payload.nonce};
}

function createVerifiedAuthorizationContext(assertion, taskAuthorization) {
  if (!assertion || !assertion.sub) throw new Error("Doğrulanmış actor bulunamadı.");
  return createAuthorizationContext(assertion.sub, taskAuthorization);
}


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

  const cache = requestLocalCache();
  if (cache.sheets[entity]) return cache.sheets[entity];

  const sheet =
    getSpreadsheet()
      .getSheetByName(entity);

  if (!sheet) {
    throw new Error(
      entity + " sayfası bulunamadı."
    );
  }

  cache.sheets[entity] = sheet;
  return sheet;
}


function getHeaders(sheet) {

  const cache = requestLocalCache();
  const entity = sheet.getName();
  if (cache.headers[entity]) return cache.headers[entity];

  const lastColumn =
    sheet.getLastColumn();

  if (lastColumn < 1) {
    throw new Error(
      sheet.getName() +
      " sayfasında başlık bulunamadı."
    );
  }

  const headers = sheet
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
  cache.headers[entity] = headers;
  return headers;
}

function listRecords(entity) {

  const cache = requestLocalCache();
  if (cache.rows[entity]) return cache.rows[entity];

  const sheet =
    getSheet(entity);

  const headers =
    getHeaders(sheet);

  const lastRow =
    sheet.getLastRow();

  if (lastRow <= 1) {
    cache.rows[entity] = [];
    return cache.rows[entity];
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

  const records = values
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
  cache.rows[entity] = records;
  return records;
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

  const matchingRows = {};
  const findMatchingRows = (header, value) => {
    if (!header || value == null || String(value) === "") return;
    const column = headers.indexOf(header) + 1;
    const ranges = sheet
      .getRange(2, column, lastRow - 1, 1)
      .createTextFinder(String(value))
      .matchEntireCell(true)
      .matchCase(false)
      .findAll();
    ranges.forEach(range => {
      matchingRows[range.getRow()] = true;
    });
  };

  findMatchingRows(emailHeader, email);
  findMatchingRows(idHeader, requestedId);

  Object.keys(matchingRows).forEach(rowNumber => {
    const row =
      sheet
        .getRange(
          Number(rowNumber),
          1,
          1,
          headers.length
        )
        .getValues()[0];
    const valueAt = header => row[headers.indexOf(header)];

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

function findAuthUsersByEmail(email, requestedId, isActive) {
  const sheet = getSheet("Kullanicilar");
  const headers = getHeaders(sheet);
  const emailHeader = headers.includes("email")
    ? "email"
    : headers.includes("eposta")
    ? "eposta"
    : null;
  const idHeader = headers.includes("id")
    ? "id"
    : headers.includes("key")
    ? "key"
    : null;
  const activeHeader = headers.includes("isActive") ? "isActive" : null;
  if (!emailHeader || !idHeader) {
    throw new Error("Kullanicilar sayfasında email/eposta ve id/key alanları zorunludur.");
  }

  const lastRow = sheet.getLastRow();
  if (lastRow <= 1) return [];

  const matchingRows = {};
  const emailColumn = headers.indexOf(emailHeader) + 1;
  [String(email || ""), normalizeLookupEmail(email)].forEach(function(value) {
    if (!value) return;
    sheet.getRange(2, emailColumn, lastRow - 1, 1)
      .createTextFinder(value)
      .matchEntireCell(true)
      .matchCase(false)
      .findAll()
      .forEach(function(range) { matchingRows[range.getRow()] = true; });
  });

  if (requestedId) {
    const idColumn = headers.indexOf(idHeader) + 1;
    sheet.getRange(2, idColumn, lastRow - 1, 1)
      .createTextFinder(String(requestedId))
      .matchEntireCell(true)
      .matchCase(false)
      .findAll()
      .forEach(function(range) { matchingRows[range.getRow()] = true; });
  }

  return Object.keys(matchingRows).map(function(rowNumber) {
    const row = sheet.getRange(Number(rowNumber), 1, 1, headers.length).getValues()[0];
    const record = rowToObject("Kullanicilar", headers, row);
    const active = activeHeader ? parseLookupBoolean(record[activeHeader], true) : true;
    const matchesEmail = normalizeLookupEmail(record[emailHeader]) === normalizeLookupEmail(email);
    const matchesId = !requestedId || String(record[idHeader] || "") === String(requestedId);
    const matchesActive = isActive === undefined || active === parseLookupBoolean(isActive, true);
    return matchesEmail && matchesId && matchesActive ? record : null;
  }).filter(function(record) { return record !== null; });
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
  invalidateRequestLocalCacheEntity(entity);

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
    invalidateRequestLocalCacheEntity("OgretmenSinifIliskileri");
    return rowToObject("OgretmenSinifIliskileri", relationHeaders, row);
  } finally {
    lock.releaseLock();
  }
}


function updateRecord(
  entity,
  id,
  data,
  options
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
  invalidateRequestLocalCacheEntity(entity);

  if (options && options.skipReadBack === true) {
    return rowToObject(
      entity,
      headers,
      row
    );
  }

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
  invalidateRequestLocalCacheEntity(entity);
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
  var cache = requestLocalCache();
  if (cache.rows[entity]) return cache.rows[entity];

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
  cache.sheets[entity] = sheet;
  cache.headers[entity] = headers;

  if (headers.length < 1) {
    throw new Error(
      entity + " sayfasında başlık bulunamadı."
    );
  }

  const records = values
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
  cache.rows[entity] = records;
  return records;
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

function canonicalOrganizationId(value) {
  const normalized = String(value || "").trim().toLowerCase();
  if (!normalized || normalized === "org-1") return "kurum-1";
  return normalized;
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

var DATA_MANAGEMENT_OPERATIONS = {
  STUDENT_RESOURCE_ASSIGNMENTS: true,
  INSTITUTIONAL_RELATIONS_BY_TEACHER: true,
  INSTITUTIONAL_RELATIONS_ALL: true,
  INSTITUTIONAL_RELATION_BY_ID: true,
  INSTITUTIONAL_RELATIONS_BY_TEACHER_AND_STUDENTS: true,
  TEACHER_ARCHIVE: true
};

var DATA_MANAGEMENT_CONFIRMATIONS = {
  STUDENT_RESOURCE_ASSIGNMENTS: "KAYNAK ATAMALARINI TEMİZLE",
  INSTITUTIONAL_RELATIONS_BY_TEACHER: "ÖĞRENCİ ATAMALARINI TEMİZLE",
  INSTITUTIONAL_RELATIONS_ALL: "TÜM KURUMSAL ATAMALARI TEMİZLE",
  INSTITUTIONAL_RELATION_BY_ID: "TEK KURUMSAL ATAMAYI KALDIR",
  INSTITUTIONAL_RELATIONS_BY_TEACHER_AND_STUDENTS: "SEÇİLİ KURUMSAL ATAMALARI KALDIR",
  TEACHER_ARCHIVE: "ÖĞRETMENİ ARŞİVLE"
};

function dataManagementOrganizationOf(row) {
  return canonicalOrganizationId(String(
    row && (row.organizationId || row.institutionId || row.kurumId || "")
  ).trim());
}

function assertTeacherArchiveSchema() {
  var requiredColumns = [
    ["Kullanicilar", ["isActive"]],
    ["OgretmenOgrenciIliskileri", ["isActive"]],
    ["OgretmenSinifIliskileri", ["isActive"]],
    ["OgretmenKaynakAtamalari", ["isActive"]],
    ["Gorevler", ["isDeleted", "deletedAt"]]
  ];
  requiredColumns.forEach(function(spec) {
    var headers = getHeaders(getSheet(spec[0]));
    var missing = spec[1].filter(function(column) { return headers.indexOf(column) === -1; });
    if (missing.length > 0) {
      throw new Error(spec[0] + " sayfasında TEACHER_ARCHIVE için gerekli alan yok: " + missing.join(", "));
    }
  });
}

function dataManagementPlan(operation, organizationId, teacherId, authContext, relationId, studentIds) {
  if (!DATA_MANAGEMENT_OPERATIONS[operation]) throw new Error("Desteklenmeyen veri yönetimi işlemi.");
  if (operation === "TEACHER_ARCHIVE") assertTeacherArchiveSchema();
  var organization = canonicalOrganizationId(organizationId);
  var belongs = function(entity, row) {
    if (authContext) {
      try { return authContext.tenant(entity, row) === organization; } catch (e) { return false; }
    }
    return dataManagementOrganizationOf(row) === organization;
  };
  var users = listRecords("Kullanicilar");
  var teachers = listRecords("Ogretmenler");
  var teacherIds = {};
  teachers.forEach(function(row) {
    if (belongs("Ogretmenler", row)) {
      var profileId = String(row.id || row.ID || "");
      var userId = String(row.userId || row.kullaniciId || "");
      if (profileId) teacherIds[profileId] = true;
      if (userId) teacherIds[userId] = true;
    }
  });
  var selectedTeacher = String(teacherId || "").trim();
  if (["INSTITUTIONAL_RELATIONS_BY_TEACHER", "INSTITUTIONAL_RELATIONS_BY_TEACHER_AND_STUDENTS", "TEACHER_ARCHIVE"].indexOf(operation) !== -1
    && (!selectedTeacher || !teacherIds[selectedTeacher])) {
    throw new Error("Öğretmen aynı kurumda bulunamadı.");
  }
  var selectedStudents = Array.isArray(studentIds) ? studentIds.map(String) : [];
  var selectedRelation = String(relationId || "").trim();
  var teacherProfile = teachers.filter(function(row) {
    return String(row.id || row.ID || "") === selectedTeacher && belongs("Ogretmenler", row);
  })[0];
  var teacherUserId = teacherProfile ? String(teacherProfile.userId || teacherProfile.kullaniciId || "") : "";
  if (operation === "TEACHER_ARCHIVE" && !teacherUserId) throw new Error("Öğretmen hesabı bulunamadı.");
  if (operation === "INSTITUTIONAL_RELATION_BY_ID" && !selectedRelation) throw new Error("İlişki kaydı belirtilmedi.");
  var targetEntity = operation === "STUDENT_RESOURCE_ASSIGNMENTS"
    ? "OgrenciKaynakAtamalari"
    : operation === "TEACHER_ARCHIVE" ? "Kullanicilar" : "OgretmenOgrenciIliskileri";
  var targets = listRecords(targetEntity).filter(function(row) {
    if (!belongs(targetEntity, row)) return false;
    if (operation === "TEACHER_ARCHIVE") {
      return String(row.id || row.ID || "") === teacherUserId
        && parseLookupBoolean(row.isActive, true);
    }
    if (operation === "STUDENT_RESOURCE_ASSIGNMENTS") return true;
    if (String(row.relationType || row.iliskiTuru || "INSTITUTIONAL").trim().toUpperCase() !== "INSTITUTIONAL") return false;
    if (operation === "INSTITUTIONAL_RELATION_BY_ID") {
      return String(row.id || row.ID || "") === selectedRelation
        && (!selectedTeacher || String(row.teacherId || row.ogretmenId || "") === selectedTeacher);
    }
    if (operation === "INSTITUTIONAL_RELATIONS_BY_TEACHER") {
      return String(row.teacherId || row.ogretmenId || "") === selectedTeacher;
    }
    if (operation === "INSTITUTIONAL_RELATIONS_BY_TEACHER_AND_STUDENTS") {
      return String(row.teacherId || row.ogretmenId || "") === selectedTeacher
        && selectedStudents.indexOf(String(row.studentId || row.ogrenciId || "")) !== -1;
    }
    return true;
  });
  var privateTutorCount = listRecords("OgretmenOgrenciIliskileri").filter(function(row) {
    return belongs("OgretmenOgrenciIliskileri", row)
      && String(row.relationType || row.iliskiTuru || "").trim().toUpperCase() === "PRIVATE_TUTOR"
      && parseLookupBoolean(row.isActive, true);
  }).length;
  var teacherRelationRows = listRecords("OgretmenOgrenciIliskileri").filter(function(row) {
    return belongs("OgretmenOgrenciIliskileri", row)
      && String(row.teacherId || row.ogretmenId || "") === selectedTeacher;
  });
  var activeTeacherRelationRows = teacherRelationRows.filter(function(row) {
    return parseLookupBoolean(row.isActive, true);
  });
  var teacherClassRows = listRecords("OgretmenSinifIliskileri").filter(function(row) {
    return belongs("OgretmenSinifIliskileri", row)
      && String(row.teacherId || row.ogretmenId || "") === selectedTeacher;
  });
  var activeTeacherClassRows = teacherClassRows.filter(function(row) {
    return parseLookupBoolean(row.isActive, true);
  });
  var teacherResourceRows = listRecords("OgretmenKaynakAtamalari").filter(function(row) {
    return belongs("OgretmenKaynakAtamalari", row)
      && String(row.teacherId || row.ogretmenId || "") === selectedTeacher;
  });
  var activeTeacherResourceRows = teacherResourceRows.filter(function(row) {
    return parseLookupBoolean(row.isActive, true);
  });
  var teacherTaskRows = listRecords("Gorevler").filter(function(row) {
    return belongs("Gorevler", row) && String(row.teacherId || row.ogretmenId || "") === selectedTeacher;
  });
  var activeTasksToArchive = teacherTaskRows.filter(function(row) {
    return !parseLookupBoolean(row.isDeleted, false)
      && !parseLookupBoolean(row.isCompleted, false)
      && String(row.verificationStatus || "").trim().toUpperCase() !== "VERIFIED";
  });
  var completedVerifiedTasks = teacherTaskRows.filter(function(row) {
    return parseLookupBoolean(row.isCompleted, false)
      || String(row.verificationStatus || "").trim().toUpperCase() === "VERIFIED";
  });
  var teacherTaskIds = {};
  teacherTaskRows.forEach(function(task) {
    teacherTaskIds[String(task.id || task.ID || "")] = true;
  });
  var teacherStudyRecordIds = {};
  listRecords("CalismaKayitlari").forEach(function(record) {
    if (teacherTaskIds[String(record.dailyTaskId || "")]) {
      teacherStudyRecordIds[String(record.id || record.ID || "")] = true;
    }
  });
  var dependencyCounts = {
    user: teacherUserId ? 1 : 0,
    teacherProfile: teacherProfile ? 1 : 0,
    institutionalRelations: activeTeacherRelationRows.filter(function(row) {
      return String(row.relationType || row.iliskiTuru || "INSTITUTIONAL").toUpperCase() === "INSTITUTIONAL";
    }).length,
    privateTutorRelations: activeTeacherRelationRows.filter(function(row) {
      return String(row.relationType || row.iliskiTuru || "").toUpperCase() === "PRIVATE_TUTOR";
    }).length,
    teacherClassRelations: activeTeacherClassRows.length,
    teacherResourceAssignments: activeTeacherResourceRows.length,
    tasks: activeTasksToArchive.length,
    activeTasksToArchive: activeTasksToArchive.length,
    completedVerifiedTasks: completedVerifiedTasks.length,
    studyRecords: listRecords("CalismaKayitlari").filter(function(row) {
      return belongs("CalismaKayitlari", row) && teacherTaskIds[String(row.dailyTaskId || "")];
    }).length,
    weeklyPlans: listRecords("HaftalikPlanlar").filter(function(row) {
      return belongs("HaftalikPlanlar", row) && teacherTaskRows.some(function(task) {
          return String(task.weeklyPlanId || "") === String(row.id || row.ID || "");
        });
    }).length,
    completedPages: listRecords("TamamlananSayfalar").filter(function(row) {
      return belongs("TamamlananSayfalar", row) && teacherStudyRecordIds[String(row.studyRecordId || "")];
    }).length,
    studentResourceAssignments: listRecords("OgrenciKaynakAtamalari").filter(function(row) {
      return belongs("OgrenciKaynakAtamalari", row)
        && String(row.assignedByTeacherId || "") === selectedTeacher;
    }).length,
    studentAccounts: listRecords("Kullanicilar").filter(function(row) {
      return belongs("Kullanicilar", row)
        && String(row.role || "").toUpperCase() === "STUDENT";
    }).length,
    studentProfiles: listRecords("Ogrenciler").filter(function(row) {
      return belongs("Ogrenciler", row);
    }).length,
    classes: listRecords("Siniflar").filter(function(row) {
      return belongs("Siniflar", row);
    }).length,
    resources: listRecords("Kaynaklar").filter(function(row) {
      return belongs("Kaynaklar", row);
    }).length,
    /*
     * These counts are intentionally scoped to the teacher's task ids. They
     * describe preserved history, never mutation targets.
     */
    preservedStudyRecords: listRecords("CalismaKayitlari").filter(function(row) {
      return belongs("CalismaKayitlari", row) && teacherTaskIds[String(row.dailyTaskId || "")];
    }).length,
    preservedCompletedPages: listRecords("TamamlananSayfalar").filter(function(row) {
      return belongs("TamamlananSayfalar", row) && teacherStudyRecordIds[String(row.studyRecordId || "")];
    }).length
  };
  var protectedCounts = {
    users: users.filter(function(row) { return belongs("Kullanicilar", row); }).length,
    teachers: teachers.filter(function(row) { return belongs("Ogretmenler", row); }).length,
    students: listRecords("Ogrenciler").filter(function(row) { return belongs("Ogrenciler", row); }).length,
    classes: listRecords("Siniflar").filter(function(row) { return belongs("Siniflar", row); }).length,
    organizations: listRecords("Kurumlar").filter(function(row) { return canonicalOrganizationId(String(row.id || "")) === organization; }).length,
    subjects: listRecords("Dersler").filter(function(row) { return !dataManagementOrganizationOf(row) || dataManagementOrganizationOf(row) === organization; }).length,
    resources: listRecords("Kaynaklar").filter(function(row) { return belongs("Kaynaklar", row); }).length,
    resourceTopics: listRecords("KaynakKonulari").filter(function(row) { return belongs("KaynakKonulari", row); }).length,
    teacherClassRelations: listRecords("OgretmenSinifIliskileri").filter(function(row) { return belongs("OgretmenSinifIliskileri", row); }).length,
    studentResourceAssignments: listRecords("OgrenciKaynakAtamalari").filter(function(row) { return belongs("OgrenciKaynakAtamalari", row); }).length
  };
  var archiveTargetIds = operation === "TEACHER_ARCHIVE" ? {
    users: targets.map(function(row) { return String(row.id || row.ID || ""); }),
    relations: activeTeacherRelationRows.map(function(row) { return String(row.id || row.ID || ""); }),
    classRelations: activeTeacherClassRows.map(function(row) { return String(row.id || row.ID || ""); }),
    resourceAssignments: activeTeacherResourceRows.map(function(row) { return String(row.id || row.ID || ""); }),
    tasks: activeTasksToArchive.map(function(row) { return String(row.id || row.ID || ""); })
  } : undefined;
  var ids = targets.map(function(row) { return String(row.id || row.ID || ""); }).sort();
  var archiveFingerprint = archiveTargetIds ? [
    archiveTargetIds.users,
    archiveTargetIds.relations,
    archiveTargetIds.classRelations,
    archiveTargetIds.resourceAssignments,
    archiveTargetIds.tasks
  ].map(function(group) { return group.slice().sort().join(","); }).join("|") : "";
  var fingerprint = [operation, organization, selectedTeacher, selectedRelation, selectedStudents.sort().join(","), ids.join(","), archiveFingerprint].join("|");
  var archiveTargetCount = archiveTargetIds
    ? archiveTargetIds.users.length
      + archiveTargetIds.relations.length
      + archiveTargetIds.classRelations.length
      + archiveTargetIds.resourceAssignments.length
      + archiveTargetIds.tasks.length
    : ids.length;
  return {
    operation: operation,
    organizationId: organization,
    teacherId: ["INSTITUTIONAL_RELATIONS_BY_TEACHER", "INSTITUTIONAL_RELATIONS_BY_TEACHER_AND_STUDENTS", "TEACHER_ARCHIVE"].indexOf(operation) !== -1 ? selectedTeacher : undefined,
    relationId: operation === "INSTITUTIONAL_RELATION_BY_ID" ? selectedRelation : undefined,
    studentIds: operation === "INSTITUTIONAL_RELATIONS_BY_TEACHER_AND_STUDENTS" ? selectedStudents : undefined,
    targetCount: archiveTargetCount,
    protectedPrivateTutorCount: operation === "TEACHER_ARCHIVE" ? 0 : privateTutorCount,
    protectedRecords: protectedCounts,
    planToken: assertionBase64UrlEncode(Utilities.computeHmacSha256Signature(fingerprint, String(PropertiesService.getScriptProperties().getProperty("API_TOKEN") || "data-management"))),
    targetIds: ids,
    targetEntity: targetEntity,
    dependencyCounts: operation === "TEACHER_ARCHIVE" ? dependencyCounts : undefined,
    archiveTargetIds: archiveTargetIds,
    blocked: false,
    blockedReason: undefined
  };
}

function assertDataManagementAdmin(auth, operation) {
  if (!DATA_MANAGEMENT_OPERATIONS[operation] || auth.actor.role !== "INSTITUTE_ADMIN") {
    throw new Error("Veri yönetimi işlemleri yalnızca kurum yöneticisi tarafından yapılabilir.");
  }
}

function dataManagementAudit(auth, operation, plan, cleanedCount) {
  createRecord("IslemKayitlari", {
    action: "DATA_MANAGEMENT",
    operation: operation,
    organizationId: auth.organizationId,
    targetCount: plan.targetCount,
    cleanedCount: cleanedCount,
    timestamp: new Date().toISOString()
  });
}

function createTeacherArchiveTiming() {
  return {
    authorization: 0,
    lockAcquisition: 0,
    initialPlan: 0,
    prepareUsers: 0,
    prepareRelations: 0,
    prepareClassRelations: 0,
    prepareResourceAssignments: 0,
    prepareTasks: 0,
    prepareTotal: 0,
    writeUsers: 0,
    writeRelations: 0,
    writeClassRelations: 0,
    writeResourceAssignments: 0,
    writeTasks: 0,
    writeTotal: 0,
    residualPlan: 0,
    residualVerification: 0,
    cacheInvalidation: 0,
    audit: 0,
    total: 0
  };
}

function teacherArchiveTimingKey(phase) {
  var keys = {
    "authorization": "authorization",
    "lock acquisition": "lockAcquisition",
    "initial dataManagementPlan": "initialPlan",
    "prepare Kullanicilar": "prepareUsers",
    "prepare OgretmenOgrenciIliskileri": "prepareRelations",
    "prepare OgretmenSinifIliskileri": "prepareClassRelations",
    "prepare OgretmenKaynakAtamalari": "prepareResourceAssignments",
    "prepare Gorevler": "prepareTasks",
    "prepareTeacherArchiveBatch total": "prepareTotal",
    "write Kullanicilar": "writeUsers",
    "write OgretmenOgrenciIliskileri": "writeRelations",
    "write OgretmenSinifIliskileri": "writeClassRelations",
    "write OgretmenKaynakAtamalari": "writeResourceAssignments",
    "write Gorevler": "writeTasks",
    "writeTeacherArchiveBatch total": "writeTotal",
    "residual dataManagementPlan": "residualPlan",
    "residual verification": "residualVerification",
    "cache invalidation": "cacheInvalidation",
    "audit": "audit",
    "total executeDataManagement": "total"
  };
  return keys[phase] || null;
}

function logTeacherArchiveTiming(phase, startedAt, timing) {
  var durationMs = Date.now() - startedAt;
  var key = teacherArchiveTimingKey(phase);
  if (timing && key) timing[key] = durationMs;
  if (typeof Logger !== "undefined" && Logger.log) {
    Logger.log(JSON.stringify({
      operation: "TEACHER_ARCHIVE",
      phase: phase,
      durationMs: durationMs
    }));
  }
}

function measureTeacherArchivePhase(phase, callback, timing) {
  var startedAt = Date.now();
  try {
    return callback();
  } finally {
    logTeacherArchiveTiming(phase, startedAt, timing);
  }
}

function teacherArchiveDiagnosticTiming(timing) {
  return {
    operation: "TEACHER_ARCHIVE",
    phases: {
      authorization: timing.authorization,
      lockAcquisition: timing.lockAcquisition,
      initialPlan: timing.initialPlan,
      prepareUsers: timing.prepareUsers,
      prepareRelations: timing.prepareRelations,
      prepareClassRelations: timing.prepareClassRelations,
      prepareResourceAssignments: timing.prepareResourceAssignments,
      prepareTasks: timing.prepareTasks,
      prepareTotal: timing.prepareTotal,
      writeUsers: timing.writeUsers,
      writeRelations: timing.writeRelations,
      writeClassRelations: timing.writeClassRelations,
      writeResourceAssignments: timing.writeResourceAssignments,
      writeTasks: timing.writeTasks,
      writeTotal: timing.writeTotal,
      residualPlan: timing.residualPlan,
      residualVerification: timing.residualVerification,
      cacheInvalidation: timing.cacheInvalidation,
      audit: timing.audit,
      total: timing.total
    }
  };
}

function prepareTeacherArchiveBatch(
  entity,
  targetIds,
  archivedAt,
  organizationId,
  teacherId,
  teacherUserId,
  authContext
) {
  var allowedEntities = {
    Kullanicilar: true,
    OgretmenOgrenciIliskileri: true,
    OgretmenSinifIliskileri: true,
    OgretmenKaynakAtamalari: true,
    Gorevler: true
  };
  if (!allowedEntities[entity]) {
    throw new Error("TEACHER_ARCHIVE batch entity desteklenmiyor.");
  }
  if (!authContext || !authContext.tenant) {
    throw new Error("TEACHER_ARCHIVE batch authorization context eksik.");
  }

  var ids = (targetIds || []).map(function(id) { return String(id); });
  var requestedIds = {};
  ids.forEach(function(id) {
    if (!id || requestedIds[id]) throw new Error("TEACHER_ARCHIVE batch hedef ID listesi geçersiz.");
    requestedIds[id] = true;
  });

  var sheet = getSheet(entity);
  var headers = getHeaders(sheet);
  var idHeader = headers.indexOf("id") !== -1
    ? "id"
    : headers.indexOf("key") !== -1
    ? "key"
    : headers.indexOf("ID") !== -1
    ? "ID"
    : null;
  if (!idHeader) throw new Error(entity + " sayfasında batch ID alanı bulunamadı.");

  var lastRow = sheet.getLastRow();
  if (lastRow <= 1 && ids.length > 0) {
    throw new Error(entity + " sayfasında TEACHER_ARCHIVE hedefi bulunamadı.");
  }
  var values = lastRow <= 1
    ? []
    : sheet.getRange(2, 1, lastRow - 1, headers.length).getValues();
  var found = {};
  var preparedRows = [];
  values.forEach(function(row, index) {
    var sheetCurrent = rowToObject(entity, headers, row);
    var id = String(sheetCurrent[idHeader] || "");
    if (!id) return;
    if (found[id]) throw new Error(entity + " sayfasında duplicate ID bulundu: " + id);
    found[id] = true;
    if (!requestedIds[id]) return;
    var current = sheetCurrent;

    var belongsToOrganization = false;
    try {
      belongsToOrganization =
        authContext.tenant(entity, current) === canonicalOrganizationId(organizationId);
    } catch (e) {
      belongsToOrganization = false;
    }
    if (!belongsToOrganization) throw new Error("TEACHER_ARCHIVE batch tenant kapsamı geçersiz.");

    if (entity === "Kullanicilar") {
      if (id !== String(teacherUserId) || isProtectedAdminId(id)) {
        throw new Error("TEACHER_ARCHIVE batch kullanıcı hedefi geçersiz.");
      }
    } else {
      var currentTeacherId = String(
        current.teacherId || current.ogretmenId || ""
      );
      if (currentTeacherId !== String(teacherId)) {
        throw new Error("TEACHER_ARCHIVE batch öğretmen hedefi geçersiz.");
      }
    }

    if (entity === "Gorevler") {
      if (parseLookupBoolean(current.isDeleted, false)
        || parseLookupBoolean(current.isCompleted, false)
        || String(current.verificationStatus || "").trim().toUpperCase() === "VERIFIED") {
        throw new Error("Tamamlanmış veya doğrulanmış görev batch ile arşivlenemez.");
      }
    } else if (!parseLookupBoolean(current.isActive, true)) {
      throw new Error("Pasif kayıt TEACHER_ARCHIVE batch hedefine alınamaz.");
    }

    var updated = Object.assign({}, sheetCurrent);
    if (entity === "Gorevler") {
      updated.isDeleted = true;
      updated.deletedAt = archivedAt;
      updated.updatedAt = archivedAt;
    } else {
      updated.isActive = false;
      updated.updatedAt = archivedAt;
    }
    preparedRows.push({
      rowNumber: index + 2,
      originalValues: row.slice(),
      values: headers.map(function(header) {
        return prepareForSheet(entity, header, updated[header]);
      })
    });
  });

  ids.forEach(function(id) {
    if (!found[id] || !requestedIds[id]) {
      throw new Error("TEACHER_ARCHIVE batch hedef kaydı bulunamadı: " + id);
    }
  });

  preparedRows.sort(function(left, right) {
    return left.rowNumber - right.rowNumber;
  });
  var groups = [];
  preparedRows.forEach(function(item) {
    var currentGroup = groups[groups.length - 1];
    if (!currentGroup || item.rowNumber !== currentGroup.endRow + 1) {
      currentGroup = {
        startRow: item.rowNumber,
        endRow: item.rowNumber,
        values: [],
        originalValues: []
      };
      groups.push(currentGroup);
    }
    currentGroup.endRow = item.rowNumber;
    currentGroup.values.push(item.values);
    currentGroup.originalValues.push(item.originalValues);
  });
  return {
    entity: entity,
    sheet: sheet,
    headers: headers,
    groups: groups
  };
}

function writeTeacherArchiveBatch(batch) {
  batch.attemptedGroups = [];
  batch.groups.forEach(function(group) {
    batch.attemptedGroups.push(group);
    batch.sheet
      .getRange(
        group.startRow,
        1,
        group.values.length,
        batch.headers.length
      )
      .setValues(group.values);
  });
  invalidateRequestLocalCacheEntity(batch.entity);
}

function rollbackTeacherArchiveBatches(batches) {
  var rollbackError = null;
  for (var batchIndex = batches.length - 1; batchIndex >= 0; batchIndex -= 1) {
    var batch = batches[batchIndex];
    var attemptedGroups = batch.attemptedGroups || [];
    for (var groupIndex = attemptedGroups.length - 1; groupIndex >= 0; groupIndex -= 1) {
      var group = attemptedGroups[groupIndex];
      try {
        batch.sheet
          .getRange(
            group.startRow,
            1,
            group.originalValues.length,
            batch.headers.length
          )
          .setValues(group.originalValues);
      } catch (error) {
        rollbackError = error;
      }
    }
    if (attemptedGroups.length) invalidateRequestLocalCacheEntity(batch.entity);
  }
  if (rollbackError) {
    throw new Error("TEACHER_ARCHIVE rollback başarısız: " + rollbackError.message);
  }
}

function executeDataManagement(auth, data) {
  var totalStartedAt = Date.now();
  var operation = String(data.operation || "");
  var timing = operation === "TEACHER_ARCHIVE" ? createTeacherArchiveTiming() : null;
  var timingTotalLogged = false;
  var authorizationStartedAt = Date.now();
  assertDataManagementAdmin(auth, operation);
  if (String(data.confirmation || "") !== DATA_MANAGEMENT_CONFIRMATIONS[operation]) {
    throw new Error("Onay metni hatalı.");
  }
  if (operation === "TEACHER_ARCHIVE") {
    logTeacherArchiveTiming("authorization", authorizationStartedAt, timing);
  }
  var lock = LockService.getScriptLock();
  var mutationStarted = false;
  var scopedSnapshotInvalidated = false;
  var lockStartedAt = Date.now();
  lock.waitLock(30000);
  if (operation === "TEACHER_ARCHIVE") {
    logTeacherArchiveTiming("lock acquisition", lockStartedAt, timing);
  }
  try {
    var latest = operation === "TEACHER_ARCHIVE"
      ? measureTeacherArchivePhase("initial dataManagementPlan", function() {
          return dataManagementPlan(
            operation,
            auth.organizationId,
            data.teacherId,
            auth,
            data.relationId,
            data.studentIds
          );
        })
      : dataManagementPlan(
          operation,
          auth.organizationId,
          data.teacherId,
          auth,
          data.relationId,
          data.studentIds
        );
    if (!data.planToken || String(data.planToken) !== latest.planToken) {
      throw new Error("Önizleme güncel değil; yeniden önizleme alın.");
    }
    if (latest.blocked) throw new Error(latest.blockedReason || "Öğretmen arşivlenemedi.");
    if (operation === "TEACHER_ARCHIVE") {
      var archiveIds = latest.archiveTargetIds;
      var archivedAt = new Date().toISOString();
      var teacherArchiveBatches = measureTeacherArchivePhase("prepareTeacherArchiveBatch total", function() {
        return [
          measureTeacherArchivePhase("prepare Kullanicilar", function() { return prepareTeacherArchiveBatch("Kullanicilar", archiveIds.users, archivedAt, auth.organizationId, data.teacherId, archiveIds.users[0], auth); }, timing),
          measureTeacherArchivePhase("prepare OgretmenOgrenciIliskileri", function() { return prepareTeacherArchiveBatch("OgretmenOgrenciIliskileri", archiveIds.relations, archivedAt, auth.organizationId, data.teacherId, archiveIds.users[0], auth); }, timing),
          measureTeacherArchivePhase("prepare OgretmenSinifIliskileri", function() { return prepareTeacherArchiveBatch("OgretmenSinifIliskileri", archiveIds.classRelations, archivedAt, auth.organizationId, data.teacherId, archiveIds.users[0], auth); }, timing),
          measureTeacherArchivePhase("prepare OgretmenKaynakAtamalari", function() { return prepareTeacherArchiveBatch("OgretmenKaynakAtamalari", archiveIds.resourceAssignments, archivedAt, auth.organizationId, data.teacherId, archiveIds.users[0], auth); }, timing),
          measureTeacherArchivePhase("prepare Gorevler", function() { return prepareTeacherArchiveBatch("Gorevler", archiveIds.tasks, archivedAt, auth.organizationId, data.teacherId, archiveIds.users[0], auth); }, timing)
        ];
      }, timing);
      var writtenBatches = [];
      try {
        measureTeacherArchivePhase("writeTeacherArchiveBatch total", function() {
          teacherArchiveBatches.forEach(function(batch) {
            writtenBatches.push(batch);
            mutationStarted = true;
            measureTeacherArchivePhase("write " + batch.entity, function() { writeTeacherArchiveBatch(batch); }, timing);
          });
        }, timing);
      } catch (error) {
        try {
          rollbackTeacherArchiveBatches(writtenBatches);
        } catch (rollbackError) {
          throw new Error(
            String(error && error.message || error)
              + " | TEACHER_ARCHIVE rollback başarısız: "
              + String(rollbackError && rollbackError.message || rollbackError)
          );
        }
        throw error;
      }
    } else {
      latest.targetIds.forEach(function(id) {
        mutationStarted = true;
        deleteResourceCleanupRows(latest.targetEntity, [id]);
      });
    }
    var residual = operation === "TEACHER_ARCHIVE"
      ? measureTeacherArchivePhase("residual dataManagementPlan", function() { return dataManagementPlan(operation, auth.organizationId, data.teacherId, auth, data.relationId, data.studentIds); }, timing)
      : dataManagementPlan(operation, auth.organizationId, data.teacherId, auth, data.relationId, data.studentIds);
    if (operation === "TEACHER_ARCHIVE") {
      measureTeacherArchivePhase("residual verification", function() {
        var residualIds = residual.archiveTargetIds;
        residual.targetCount = residualIds.users.length + residualIds.relations.length + residualIds.classRelations.length + residualIds.resourceAssignments.length + residualIds.tasks.length;
        if (residual.targetCount !== 0) throw new Error("Residual doğrulaması başarısız.");
      });
    } else if (residual.targetCount !== 0) throw new Error("Residual doğrulaması başarısız.");
    if (operation === "TEACHER_ARCHIVE") measureTeacherArchivePhase("cache invalidation", function() { invalidateScopedSnapshotCaches(); }, timing);
    else invalidateScopedSnapshotCaches();
    scopedSnapshotInvalidated = true;
    if (operation === "TEACHER_ARCHIVE") measureTeacherArchivePhase("audit", function() { dataManagementAudit(auth, operation, latest, latest.targetCount); }, timing);
    else dataManagementAudit(auth, operation, latest, latest.targetCount);
    if (operation === "TEACHER_ARCHIVE") {
      logTeacherArchiveTiming("total executeDataManagement", totalStartedAt, timing);
      timingTotalLogged = true;
    }
    return Object.assign({}, latest, {
      cleanedCount: latest.targetCount,
      residualCount: residual.targetCount,
      diagnosticTiming: timing ? teacherArchiveDiagnosticTiming(timing) : undefined
    });
  } finally {
    if (mutationStarted && !scopedSnapshotInvalidated) invalidateScopedSnapshotCaches();
    lock.releaseLock();
    if (operation === "TEACHER_ARCHIVE" && !timingTotalLogged) {
      logTeacherArchiveTiming("total executeDataManagement", totalStartedAt, timing);
    }
  }
}


/*
 * API authorization boundary. authenticatedUserId is supplied only by the
 * session-verifying proxy, after validateToken authenticates that service.
 * Never use scope/data identity fields to resolve the caller.
 */
function createAuthorizationContext(userId, taskAuthorization) {
  function rows(entity) {
    return listRecords(entity);
  }
  function id(row) { return String(row.id || row.key || row.ID || ""); }
  function find(entity, value) {
    const matches = rows(entity).filter(function(row) { return id(row) === String(value); });
    return matches.length === 1 ? matches[0] : null;
  }
  function field(row, names) {
    const values = names.map(function(name) { return row[name]; }).filter(function(value) {
      return value !== undefined && value !== null && String(value).trim() !== "";
    }).map(String);
    if (new Set(values).size > 1) throw new Error("Çelişkili kimlik alanları.");
    return values[0] || "";
  }
  const references = [
    ["Kullanicilar", ["userId", "kullaniciId"]],
    ["Kullanicilar", ["actorId"]],
    ["Kullanicilar", ["createdBy"]],
    ["Kullanicilar", ["assignedBy", "atananId"]],
    ["Ogrenciler", ["studentId", "ogrenciId"]],
    ["Ogrenciler", ["relatedStudentId"]],
    ["Ogretmenler", ["teacherId", "ogretmenId"]],
    ["Ogretmenler", ["assignedByTeacherId"]],
    ["Ogretmenler", ["createdByTeacherId"]],
    ["Siniflar", ["classId", "sinifId"]],
    ["Kaynaklar", ["resourceId", "kaynakId"]],
    ["KaynakKonulari", ["resourceTopicId", "kaynakKonuId"]],
    ["OgrenciKaynakAtamalari", ["studentResourceId", "ogrenciKaynakId"]],
    ["HaftalikPlanlar", ["weeklyPlanId"]],
    ["Gorevler", ["dailyTaskId", "relatedTaskId"]],
    ["CalismaKayitlari", ["studyRecordId"]],
    ["Dersler", ["subjectId", "dersId", "branchSubjectId", "bransDersId"]]
  ];
  function tenant(entity, row, seen) {
    if (!row) return "";
    const key = entity + ":" + id(row);
    if ((seen || []).indexOf(key) !== -1) return "";
    const path = (seen || []).concat(key);
    const directValue = entity === "Kurumlar" ? id(row)
      : field(row, ["organizationId", "institutionId", "kurumId"]);
    const direct = directValue
      ? canonicalOrganizationId(directValue)
      : (entity === "Kullanicilar" || entity === "Kaynaklar" ? "kurum-1" : "");
    const tenants = direct ? [direct] : [];
    let invalid = false;
    references.forEach(function(ref) {
      const value = field(row, ref[1]);
      if (!value) return;
      const parent = find(ref[0], value);
      if (!parent) { invalid = true; return; }
      const parentTenant = tenant(ref[0], parent, path);
      // Subjects with no tenant are shared curriculum, read-only to clients.
      if (!parentTenant && ref[0] !== "Dersler") invalid = true;
      if (parentTenant) tenants.push(parentTenant);
    });
    return !invalid && new Set(tenants).size === 1 ? tenants[0] : "";
  }
  const actor = find("Kullanicilar", userId);
  if (!actor || !parseLookupBoolean(actor.isActive, false)
    || ["INSTITUTE_ADMIN", "TEACHER", "STUDENT"].indexOf(String(actor.role)) === -1) {
    throw new Error("Aktif oturum kullanıcısı bulunamadı.");
  }
  const organizationId = tenant("Kullanicilar", actor);
  if (!organizationId) throw new Error("Kullanıcının kurumu doğrulanamadı.");
  const admin = actor.role === "INSTITUTE_ADMIN";
  function inTenant(entity, row) {
    try {
      if (entity === "Dersler" && !field(row, ["organizationId", "institutionId", "kurumId"])) return true;
      return tenant(entity, row) === organizationId;
    } catch (e) { return false; }
  }
  function authorizeTeacherTaskCreate(row) {
    const teacherId = teacherIds[0] || "";
    const teacher = find("Ogretmenler", teacherId);
    if (!teacher || !inTenant("Ogretmenler", teacher)
      || field(teacher, SCOPE_USER_FIELDS) !== id(actor)) {
      throw new Error("Görev oluşturma yetkisi yok.");
    }
    const teacherSubjectId = field(teacher, ["branchSubjectId", "bransDersId", "subjectId"]);
    if (!teacherSubjectId
      || field(row, SCOPE_TEACHER_FIELDS) !== teacherId
      || field(row, ["subjectId", "dersId"]) !== teacherSubjectId) {
      throw new Error("Görev oluşturma yetkisi yok.");
    }

    const suppliedRelations = taskAuthorization && taskAuthorization.teacherClassRelations;
    const suppliedAssignments = taskAuthorization && taskAuthorization.classResourceAssignments;
    if (!Array.isArray(suppliedRelations) || !Array.isArray(suppliedAssignments)) {
      throw new Error("Güncel öğretmen-sınıf yetkisi doğrulanamadı.");
    }

    const supervisedClassIds = new Set();
    suppliedRelations.forEach(function(relation) {
      if (!relation || relation.teacherId !== teacherId || relation.isActive !== true
        || relation.subjectId !== teacherSubjectId
        || !String(relation.organizationId || "").trim()
        || canonicalOrganizationId(relation.organizationId) !== organizationId) return;
      const classId = String(relation.classId || "");
      const classRecord = find("Siniflar", classId);
      if (!classId || !classRecord || !inTenant("Siniflar", classRecord)
        || parseLookupBoolean(classRecord.isActive, true) === false
        || parseLookupBoolean(classRecord.isDeleted, false)) return;
      supervisedClassIds.add(classId);
    });

    const studentId = field(row, SCOPE_STUDENT_FIELDS);
    const student = find("Ogrenciler", studentId);
    const studentUser = student && find("Kullanicilar", field(student, SCOPE_USER_FIELDS));
    if (!student || !inTenant("Ogrenciler", student)
      || !studentUser || String(studentUser.role || "") !== "STUDENT"
      || !parseLookupBoolean(studentUser.isActive, false)
      || !inTenant("Kullanicilar", studentUser)) {
      throw new Error("Görev öğrencisi etkin kurum kapsamında değil.");
    }

    const studentClassId = field(student, ["classId", "sinifId"]);
    const studentHasTeacherAccess = studentClassId
      ? supervisedClassIds.has(studentClassId)
      : rows("OgretmenOgrenciIliskileri").some(function(relation) {
          return field(relation, SCOPE_TEACHER_FIELDS) === teacherId
            && field(relation, SCOPE_STUDENT_FIELDS) === studentId
            && String(relation.relationType || relation.iliskiTuru || "") === "PRIVATE_TUTOR"
            && parseLookupBoolean(relation.isActive, false)
            && !parseLookupBoolean(relation.isDeleted, false)
            && inTenant("OgretmenOgrenciIliskileri", relation);
        });
    if (!studentHasTeacherAccess) throw new Error("Görev öğrencisi etkin öğretmen kapsamı dışında.");

    const resourceId = field(row, ["resourceId", "kaynakId"]);
    if (!resourceId) return;
    const resource = find("Kaynaklar", resourceId);
    const resourceStatus = String(resource && (resource.status || resource.durum) || "").toUpperCase();
    if (!resource || !inTenant("Kaynaklar", resource)
      || field(resource, ["subjectId", "dersId", "branchSubjectId", "bransDersId"]) !== teacherSubjectId
      || parseLookupBoolean(resource.isActive, true) === false
      || parseLookupBoolean(resource.isArchived, false)
      || parseLookupBoolean(resource.isDeleted, false)
      || (resourceStatus && resourceStatus !== "ACTIVE")) {
      throw new Error("Görev kaynağı etkin, aynı kurumda ve öğretmen branşıyla eşleşen bir kaynak olmalıdır.");
    }

    const hasClassAssignment = studentClassId
      && supervisedClassIds.has(studentClassId)
      && suppliedAssignments.some(function(assignment) {
        return assignment
          && assignment.isActive === true
          && String(assignment.classId || "") === studentClassId
          && String(assignment.resourceId || "") === resourceId
          && String(assignment.organizationId || "").trim()
          && canonicalOrganizationId(assignment.organizationId) === organizationId;
      });
    const hasStudentAssignment = rows("OgrenciKaynakAtamalari").some(function(assignment) {
      const status = String(assignment.status || assignment.durum || "ACTIVE").toUpperCase();
      return field(assignment, SCOPE_STUDENT_FIELDS) === studentId
        && field(assignment, ["resourceId", "kaynakId"]) === resourceId
        && status === "ACTIVE"
        && parseLookupBoolean(assignment.isActive, true)
        && !parseLookupBoolean(assignment.isDeleted, false)
        && inTenant("OgrenciKaynakAtamalari", assignment);
    });
    if (!hasClassAssignment && !hasStudentAssignment) {
      throw new Error("Kaynak bu öğrenciye etkin sınıf veya öğrenci atamasıyla verilmemiş.");
    }
  }
  const teacherIds = rows("Ogretmenler").filter(function(row) {
    return inTenant("Ogretmenler", row) && field(row, SCOPE_USER_FIELDS) === id(actor);
  }).map(id);
  const ownStudentIds = rows("Ogrenciler").filter(function(row) {
    return inTenant("Ogrenciler", row) && field(row, SCOPE_USER_FIELDS) === id(actor);
  }).map(id);
  const classIds = rows("OgretmenSinifIliskileri").filter(function(row) {
    return inTenant("OgretmenSinifIliskileri", row) && parseLookupBoolean(row.isActive, true)
      && teacherIds.indexOf(field(row, SCOPE_TEACHER_FIELDS)) !== -1;
  }).map(function(row) { return field(row, ["classId", "sinifId"]); });
  const relatedStudentIds = rows("OgretmenOgrenciIliskileri").filter(function(row) {
    return inTenant("OgretmenOgrenciIliskileri", row) && parseLookupBoolean(row.isActive, true)
      && teacherIds.indexOf(field(row, SCOPE_TEACHER_FIELDS)) !== -1;
  }).map(function(row) { return field(row, SCOPE_STUDENT_FIELDS); });
  const studentIds = rows("Ogrenciler").filter(function(row) {
    return inTenant("Ogrenciler", row) && (admin || ownStudentIds.indexOf(id(row)) !== -1
      || (actor.role === "TEACHER" && (relatedStudentIds.indexOf(id(row)) !== -1
        || classIds.indexOf(field(row, ["classId", "sinifId"])) !== -1)));
  }).map(id);
  function readable(entity, row) {
    if (!row || !inTenant(entity, row)) return false;
    if (admin) return true;
    if (entity === "IslemKayitlari") return field(row, SCOPE_ACTOR_FIELDS) === id(actor);
    if (entity === "Bildirimler") return field(row, SCOPE_USER_FIELDS) === id(actor);
    if (entity === "Ogrenciler") return studentIds.indexOf(id(row)) !== -1;
    const studentId = field(row, SCOPE_STUDENT_FIELDS);
    if (studentId) return studentIds.indexOf(studentId) !== -1;
    if (entity === "OgretmenKaynakAtamalari") return teacherIds.indexOf(field(row, SCOPE_TEACHER_FIELDS)) !== -1;
    // Existing directory/resource screens retain their tenant-wide catalogs.
    return true;
  }
  function requireRow(entity, value) {
    const row = find(entity, value);
    if (!readable(entity, row)) throw new Error("Kayıt erişim yetkisi yok.");
    return row;
  }
  function write(entity, action, data, current) {
    const row = Object.assign({}, current || {}, data || {});
    const isTeacherTaskCreate = actor.role === "TEACHER" && entity === "Gorevler" && action === "create";
    if (isTeacherTaskCreate) authorizeTeacherTaskCreate(row);
    if (entity === "OgretmenKaynakAtamalari" && (action === "create" || (action === "update" && data.isActive !== false))) {
      throw new Error("Manual teacher resource assignment is disabled.");
    }
    if (entity === "OgrenciKaynakAtamalari") {
      if (!admin) throw new Error("Only admins may change resource assignments.");
      if (action === "create") {
        row.assignedBy = id(actor);
        row.organizationId = organizationId;
        row.isActive = true;
        delete row.assignedByTeacherId;
        delete row.teacherId;
      }
    }
    if (current && !readable(entity, current)) throw new Error("Kayıt erişim yetkisi yok.");
    if (current && ["id", "key", "ID"].some(function(key) {
      return data[key] !== undefined && String(data[key]) !== String(current[key] || "");
    })) throw new Error("Kayıt kimliği değiştirilemez.");
    if (!inTenant(entity, row) || (entity === "Dersler" && tenant(entity, row) !== organizationId)) {
      throw new Error("Kurum dışına yazma yetkisi yok.");
    }
    references.forEach(function(ref) {
      const value = field(row, ref[1]);
      if (!value || ["Gorevler", "HaftalikPlanlar", "OgrenciKaynakAtamalari", "CalismaKayitlari", "KaynakKonulari"].indexOf(ref[0]) === -1) return;
      const parent = isTeacherTaskCreate && ref[0] === "Ogrenciler"
        ? find(ref[0], value)
        : requireRow(ref[0], value);
      if (!parent || (isTeacherTaskCreate && ref[0] === "Ogrenciler" && !inTenant(ref[0], parent))) {
        throw new Error("Kayıt erişim yetkisi yok.");
      }
      [SCOPE_STUDENT_FIELDS, ["resourceId", "kaynakId"]].forEach(function(names) {
        const childValue = field(row, names);
        const parentValue = field(parent, names);
        if (childValue && parentValue && childValue !== parentValue) throw new Error("Kayıt ilişkileri uyuşmuyor.");
      });
    });
    if (action === "create" && id(row) && rows(entity).some(function(existing) { return id(existing) === id(row); })) {
      throw new Error("Kayıt kimliği zaten mevcut.");
    }
    // Audit identity is always server-owned.
    if (entity === "IslemKayitlari") {
      if (action !== "create") throw new Error("İşlem kayıtları değiştirilemez.");
      row.actorId = id(actor); row.actorName = actor.fullName; row.actorRole = actor.role;
      row.timestamp = new Date().toISOString();
      return row;
    }
    if (admin) return row;
    if (entity === "Bildirimler") {
      if (action === "create") {
        const task = requireRow("Gorevler", field(row, ["relatedTaskId"]));
        const student = find("Ogrenciler", field(task, SCOPE_STUDENT_FIELDS));
        const teacher = find("Ogretmenler", field(task, SCOPE_TEACHER_FIELDS));
        const recipient = field(row, SCOPE_USER_FIELDS);
        if ([student && field(student, SCOPE_USER_FIELDS), teacher && field(teacher, SCOPE_USER_FIELDS)].indexOf(recipient) === -1) {
          throw new Error("Bildirim alıcısı görev kapsamında değil.");
        }
      } else if (!current || field(current, SCOPE_USER_FIELDS) !== id(actor)
        || action !== "update" || Object.keys(data).some(function(key) { return ["isRead", "updatedAt"].indexOf(key) === -1; })) {
        throw new Error("Bildirim değiştirme yetkisi yok.");
      }
      return row;
    }
    if (entity === "Kullanicilar") {
      if (!current || id(current) !== id(actor) || action !== "update"
        || Object.keys(data).some(function(key) { return ["fullName", "phone", "avatarUrl", "updatedAt"].indexOf(key) === -1; })) {
        throw new Error("Kullanıcı değiştirme yetkisi yok.");
      }
      return row;
    }
    if (actor.role === "TEACHER") {
      // Narrow gate: a teacher may create their own PRIVATE_TUTOR student, never a class-assigned one.
      if (entity === "Ogrenciler") {
        if (action !== "create" || field(row, ["classId", "sinifId"])) throw new Error("Öğretmen yazma yetkisi yok.");
        return row;
      }
      if (entity === "OgretmenOgrenciIliskileri") {
        if (action !== "create" || String(row.relationType || row.iliskiTuru || "") !== "PRIVATE_TUTOR"
          || field(row, SCOPE_TEACHER_FIELDS) !== teacherIds[0]) throw new Error("Öğretmen yazma yetkisi yok.");
        return row;
      }
      if (["HaftalikPlanlar", "Gorevler"].indexOf(entity) === -1
        || (!isTeacherTaskCreate && studentIds.indexOf(field(row, SCOPE_STUDENT_FIELDS)) === -1)) {
        throw new Error("Öğretmen yazma yetkisi yok.");
      }
      if (entity === "Gorevler" && teacherIds.indexOf(field(row, SCOPE_TEACHER_FIELDS)) === -1) throw new Error("Başka öğretmenin görevi değiştirilemez.");
      if (entity === "Gorevler" && current && teacherIds.indexOf(field(current, SCOPE_TEACHER_FIELDS)) === -1) throw new Error("Başka öğretmenin görevi değiştirilemez.");
      if (entity === "Gorevler") {
        const teacher = find("Ogretmenler", field(row, SCOPE_TEACHER_FIELDS));
        if (field(teacher, ["branchSubjectId", "bransDersId", "subjectId"]) !== field(row, ["subjectId", "dersId"])) throw new Error("Branş yetkisi yok.");
        if (action === "update" && Object.keys(data).some(function(key) {
          return ["isCompleted", "status", "completionDate", "verificationStatus", "verifiedBy", "verifiedAt", "verificationNote", "updatedAt"].indexOf(key) === -1;
        })) throw new Error("Görev güncelleme alanı yetkili değil.");
      }

      return row;
    }
    if (["Gorevler", "CalismaKayitlari", "TamamlananSayfalar"].indexOf(entity) === -1
      || ownStudentIds.indexOf(field(row, SCOPE_STUDENT_FIELDS)) === -1) throw new Error("Öğrenci yazma yetkisi yok.");
    if (entity === "Gorevler") {
      if (action !== "update" || !current || current.verificationStatus === "VERIFIED"
        || Object.keys(data).some(function(key) { return ["isCompleted", "status", "completionDate", "verificationStatus", "updatedAt"].indexOf(key) === -1; })
        || (data.verificationStatus !== undefined && data.verificationStatus !== "PENDING")) throw new Error("Görev ilerlemesi değiştirme yetkisi yok.");
    } else {
      const taskId = field(row, ["dailyTaskId"]);
      if (entity === "CalismaKayitlari") {
        const task = requireRow("Gorevler", taskId);
        if (task.verificationStatus === "VERIFIED" || field(task, SCOPE_STUDENT_FIELDS) !== field(row, SCOPE_STUDENT_FIELDS)) throw new Error("Çalışma kaydı kilitli veya kapsam dışı.");
      }
      if (current && field(current, ["dailyTaskId", "studentResourceId"]) !== field(row, ["dailyTaskId", "studentResourceId"])) throw new Error("Kayıt ilişkisi değiştirilemez.");
    }
    return row;
  }
  return {actor: actor, organizationId: organizationId, rows: rows, id: id, field: field,
    tenant: tenant, readable: readable, requireRow: requireRow, write: write, teacherIds: teacherIds, studentIds: studentIds};
}

function handleAuthorizedRequest(body, verifiedAssertion) {
  const auth = createVerifiedAuthorizationContext(verifiedAssertion, body.taskAuthorization);
  const action = body.action;
  const entity = body.entity;
  const data = body.data && typeof body.data === "object" && !Array.isArray(body.data) ? body.data : {};
  const actorId = auth.id(auth.actor);
  if (action === "snapshot" || action === "scopedSnapshot") {
    const result = {};
    const mapping = action === "snapshot" ? SNAPSHOT_ENTITIES : SCOPED_SNAPSHOT_ENTITIES;
    Object.keys(mapping).forEach(function(key) {
      result[key] = auth.rows(mapping[key]).filter(function(row) {
        return auth.readable(mapping[key], row) && row.isDeleted !== true;
      });
    });
    if (action === "scopedSnapshot") {
      result.scope = {userId: actorId, role: auth.actor.role, organizationId: auth.organizationId};
      result.generatedAt = new Date().toISOString();
      result.teacherStudentRelations = result.teacherStudentRelations.filter(function(row) { return parseLookupBoolean(row.isActive, true); });
    }
    // No shared cache: authorization is re-evaluated against current user/relations.
    return sanitizeSnapshotValue(result);
  }
  if (action === "data-management-preview") {
    assertDataManagementAdmin(auth, String(data.operation || ""));
    var previewEntity = String(data.operation || "") === "STUDENT_RESOURCE_ASSIGNMENTS"
      ? "OgrenciKaynakAtamalari"
      : String(data.operation || "") === "TEACHER_ARCHIVE" ? "Ogretmenler" : "OgretmenOgrenciIliskileri";
    if (entity !== previewEntity) throw new Error("Veri yönetimi entity eşleşmiyor.");
    var preview = dataManagementPlan(
      String(data.operation || ""),
      auth.organizationId,
      data.teacherId,
      auth,
      data.relationId,
      data.studentIds
    );
    delete preview.targetIds;
    delete preview.targetEntity;
    delete preview.archiveTargetIds;
    return sanitizeSnapshotValue(preview);
  }
  if (action === "data-management-execute") {
    var executeEntity = String(data.operation || "") === "STUDENT_RESOURCE_ASSIGNMENTS"
      ? "OgrenciKaynakAtamalari"
      : String(data.operation || "") === "TEACHER_ARCHIVE" ? "Ogretmenler" : "OgretmenOgrenciIliskileri";
    if (entity !== executeEntity) throw new Error("Veri yönetimi entity eşleşmiyor.");
    return sanitizeSnapshotValue(executeDataManagement(auth, data));
  }
  validateEntity(entity);
  validateProtectedAdminOperation(action, entity, body.id, data);
  if (action === "list") return sanitizeSnapshotValue(auth.rows(entity).filter(function(row) { return auth.readable(entity, row); }));
  if (action === "get") return sanitizeSnapshotValue(auth.requireRow(entity, body.id));
  if (action === "resource-delete-preview" || action === "resource-delete") {
    if (entity !== "Kaynaklar" || auth.actor.role !== "INSTITUTE_ADMIN") throw new Error("Kaynak silme yetkisi yok.");
    auth.requireRow(entity, body.id);
    if (action === "resource-delete-preview") return buildResourceDeletionPreview(body.id, actorId);
    const result = deleteResourceSafely(body.id, actorId);
    invalidateScopedSnapshotCaches();
    return result;
  }
  if (action === "student-resource-batch-create") {
    if (entity !== "OgrenciKaynakAtamalari" || auth.actor.role !== "INSTITUTE_ADMIN") throw new Error("Kaynak atama yetkisi yok.");
    auth.requireRow("Kaynaklar", data.resourceId);
    const studentIds = Array.isArray(data.studentIds) ? data.studentIds : [];
    studentIds.forEach(function(id) { auth.requireRow("Ogrenciler", id); });
    const assignment = Object.assign({}, data.assignment || {}, {organizationId: auth.organizationId});
    assignment.assignedBy = actorId;
    assignment.isActive = true;
    delete assignment.assignedByTeacherId;
    delete assignment.teacherId;
    // Validate every relationship, including institutionId/kurumId aliases.
    studentIds.forEach(function(id) { auth.write(entity, "create", Object.assign({}, assignment, {studentId: String(id), resourceId: data.resourceId})); });
    const result = createStudentResourceBatch(Object.assign({}, data, {assignment: assignment}), actorId);
    invalidateScopedSnapshotCaches();
    return sanitizeSnapshotValue(result);
  }
  if (["create", "update", "delete"].indexOf(action) === -1) throw new Error("Desteklenmeyen işlem.");
  const current = action === "create" ? null : auth.requireRow(entity, body.id);
  const prepared = Object.assign({}, data);
  if (entity === "OgretmenOgrenciIliskileri") {
    const candidate = Object.assign({}, current || {}, prepared);
    const relationType = String(candidate.relationType || candidate.iliskiTuru || "");
    if (relationType === "PRIVATE_TUTOR" && parseLookupBoolean(candidate.isActive, true)) {
      const isOwnTeacherCreation = auth.actor.role === "TEACHER" && action === "create";
      if (auth.actor.role !== "INSTITUTE_ADMIN" && !isOwnTeacherCreation) {
        throw new Error("Bireysel öğrenci atamasını yalnızca kurum yöneticisi yapabilir.");
      }
      if (isOwnTeacherCreation) {
        if (!auth.teacherIds[0]) throw new Error("Öğretmen profili bulunamadı.");
        // A teacher can only ever create the PRIVATE_TUTOR relation for their own verified profile,
        // never for another teacherId supplied by the client.
        prepared.teacherId = auth.teacherIds[0];
        delete prepared.ogretmenId;
        candidate.teacherId = auth.teacherIds[0];
        delete candidate.ogretmenId;
      }
      const teacherId = auth.field(candidate, SCOPE_TEACHER_FIELDS);
      const studentId = auth.field(candidate, SCOPE_STUDENT_FIELDS);
      if (isOwnTeacherCreation && teacherId !== auth.teacherIds[0]) {
        throw new Error("Başka öğretmen adına bireysel öğrenci ataması yapılamaz.");
      }
      const teacher = auth.rows("Ogretmenler").find(function(row) { return auth.id(row) === teacherId; });
      const student = auth.rows("Ogrenciler").find(function(row) { return auth.id(row) === studentId; });
      const teacherUser = teacher && auth.rows("Kullanicilar").find(function(row) {
        return auth.id(row) === auth.field(teacher, SCOPE_USER_FIELDS);
      });
      if (!teacher || !student || !teacherUser
        || String(teacherUser.role || "") !== "TEACHER"
        || !parseLookupBoolean(teacherUser.isActive, false)) {
        throw new Error("Aktif öğretmen bulunamadı.");
      }
      if (auth.tenant("Ogretmenler", teacher) !== auth.organizationId
        || auth.tenant("Ogrenciler", student) !== auth.organizationId) {
        throw new Error("Öğretmen ve öğrenci aynı kurumda olmalıdır.");
      }
      if (auth.field(student, ["classId", "sinifId"])) throw new Error("PRIVATE_TUTOR öğrencisinin sınıfı olamaz.");
      const duplicate = auth.rows("OgretmenOgrenciIliskileri").some(function(row) {
        return (!current || auth.id(row) !== auth.id(current))
          && parseLookupBoolean(row.isActive, true)
          && auth.field(row, SCOPE_TEACHER_FIELDS) === teacherId
          && auth.field(row, SCOPE_STUDENT_FIELDS) === studentId
          && String(row.relationType || row.iliskiTuru || "") === "PRIVATE_TUTOR"
          && auth.tenant("OgretmenOgrenciIliskileri", row) === auth.organizationId;
      });
      if (duplicate) throw new Error("Bu bireysel öğrenci öğretmene zaten atanmış.");
      prepared.organizationId = auth.organizationId;
      if (action === "create" && !auth.id(prepared)) prepared.id = "tsr-" + new Date().getTime();
      prepared.relationType = "PRIVATE_TUTOR";
      prepared.isActive = true;
    }
  }
  // Only root records store a tenant. Child rows derive it through existing links.
  if (action === "create" && ["Kullanicilar", "Siniflar", "Kaynaklar", "Dersler", "UygulamaAyarlari"].indexOf(entity) !== -1
    && !auth.field(prepared, ["organizationId", "institutionId", "kurumId"])) prepared.organizationId = auth.organizationId;
  if (entity === "IslemKayitlari") { prepared.actorId = actorId; prepared.actorName = auth.actor.fullName; prepared.actorRole = auth.actor.role; }
  // Passwords are exclusively managed by the password-verifying auth endpoint.
  if (entity === "Kullanicilar" && (action === "create" || ["passwordHash", "password", "mustChangePassword"].some(function(key) { return prepared[key] !== undefined; }))) throw new Error("Hesap kimlik bilgileri auth servisi üzerinden yönetilmelidir.");
  const row = auth.write(entity, action, prepared, current);
  let result;
  if (entity === "Gorevler" && action === "delete") {
    if (parseLookupBoolean(current.isCompleted, false) || String(current.verificationStatus || "") === "VERIFIED") {
      throw new Error("Tamamlanmış veya doğrulanmış görev silinemez.");
    }
    if (current.status && String(current.status) !== "PLANNED") {
      throw new Error("Yalnızca planlanmış görevler silinebilir.");
    }
    const hasStudyRecord = auth.rows("CalismaKayitlari").some(function(record) {
      return auth.field(record, ["dailyTaskId"]) === body.id && !parseLookupBoolean(record.isDeleted, false);
    });
    if (hasStudyRecord) throw new Error("Çalışma kaydı bulunan görev silinemez.");
  }
  if (entity === "Gorevler" && action === "create") {
    const lock = LockService.getScriptLock();
    lock.waitLock(30000);
    try {
      const newStart = Number(row.startPage);
      const newEnd = Number(row.endPage);
      if (row.studentId && row.resourceId && Number.isFinite(newStart) && Number.isFinite(newEnd)) {
        const normalizedStart = Math.min(newStart, newEnd);
        const normalizedEnd = Math.max(newStart, newEnd);
        const duplicate = auth.rows("Gorevler").some(function(existing) {
          if (
            parseLookupBoolean(existing.isDeleted, false) ||
            auth.field(existing, SCOPE_STUDENT_FIELDS) !== auth.field(row, SCOPE_STUDENT_FIELDS) ||
            auth.field(existing, ["resourceId", "kaynakId"]) !== auth.field(row, ["resourceId", "kaynakId"])
          ) return false;
          const existingStart = Number(existing.startPage);
          const existingEnd = Number(existing.endPage);
          if (!Number.isFinite(existingStart) || !Number.isFinite(existingEnd)) return false;
          return normalizedStart <= Math.max(existingStart, existingEnd)
            && normalizedEnd >= Math.min(existingStart, existingEnd);
        });
        if (duplicate) {
          throw new Error("Bu öğrenciye bu kaynaktan çakışan sayfa aralığıyla bir görev daha önce verilmiş.");
        }
      }
      result = createRecord(entity, row);
    } finally {
      lock.releaseLock();
    }
  } else {
    if (action === "create") result = entity === "OgretmenSinifIliskileri" ? createTeacherClassRelationRecord(row) : createRecord(entity, row);
    if (action === "update") result = updateRecord(entity, body.id, row);
    if (action === "delete") result = deleteRecord(entity, body.id);
  }
  invalidateScopedSnapshotCaches();
  return sanitizeSnapshotValue(result);
}
