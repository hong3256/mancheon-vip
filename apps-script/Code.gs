/**
 * 만천초등학교 모임 참석여부 조사 — Google Apps Script 백엔드
 * ------------------------------------------------------------------
 * 시트(만천초_모임_참석여부_DB)의 Staff / Events / Responses 탭을 읽고 씁니다.
 * 교직원 이름은 이 비공개 시트에만 있고 GitHub(공개 저장소)에는 없습니다.
 * 이 스크립트는 이름·직위와 본인 확인용 휴대폰 뒷 4자리(phoneLast4)만 다루며
 * 전체 전화번호는 저장하지 않습니다.
 *
 * 배포 방법
 *  1) 시트에서 확장 프로그램 → Apps Script 를 열고 이 파일 내용을 붙여 넣습니다.
 *  2) 배포 → 새 배포 → 유형 '웹 앱'
 *     - 다음 사용자로 실행: 나
 *     - 액세스 권한: 모든 사용자
 *  3) 배포 후 나오는 /exec 주소를 앱의 ⚙️ 서버 연결에 넣습니다.
 *  4) (권장) 프로젝트 설정 → 스크립트 속성 에 ADMIN_PIN 값을 넣으면
 *     아래 기본값 대신 그 값을 관리자 비밀번호로 씁니다.
 *
 * API
 *  GET  ?action=ping
 *  GET  ?action=get&eventId=E...
 *  POST {action:'submit', eventId, staffId, status:'attend'|'absent', memo}
 *  POST {action:'adminCheck', pin}
 *  POST {action:'adminGet', pin, eventId}
 *  POST {action:'adminSaveEvent', pin, eventId?, title, dateText, location, note, status, showListToAll}
 *  POST {action:'adminDeleteEvent', pin, eventId}
 *  POST {action:'adminSaveStaff', pin, staffId?, name, role, active, phoneLast4}
 *       - 새 직원(staffId 없음)은 phoneLast4(숫자 4자리)가 꼭 필요합니다.
 *       - 수정할 때 phoneLast4를 비워 보내면 지금 값을 그대로 둡니다.
 *  POST {action:'adminDeleteStaff', pin, staffId}
 *  POST {action:'adminResetResponse', pin, eventId, staffId}
 *       - 직원 한 명의 응답을 지워 '미응답'으로 되돌립니다. (같은 사람 행이 여러 개면 모두 삭제)
 *       - 응답: { ok:true, eventId, staffId, removed: 삭제한 행 수 }
 *  POST {action:'adminResetAllResponses', pin, eventId}
 *       - 모임 하나의 응답을 모두 지워 전원 '미응답'으로 되돌립니다. (모임·직원 명단은 그대로)
 *       - 응답: { ok:true, eventId, removedCount: 삭제한 행 수 }
 */

var VERSION = '1.3.0';

/* 스프레드시트 ID (만천초_모임_참석여부_DB). 비워 두면 이 스크립트가 붙어 있는 시트를 씁니다. */
var SPREADSHEET_ID = '1UT6eOzKjvMvKxo3sRcPi6_t0zy0wdqTSoCeTgKrPWk4';

var TAB_STAFF = 'Staff';
var TAB_EVENTS = 'Events';
var TAB_RESPONSES = 'Responses';

/* 관리자 비밀번호: 스크립트 속성 ADMIN_PIN 이 있으면 그 값을 먼저 씁니다. */
var ADMIN_PIN_PROP = 'ADMIN_PIN';
var DEFAULT_ADMIN_PIN = '2557766';

var TZ = 'Asia/Seoul';
var LOCK_WAIT_MS = 20000;
var MEMO_MAX = 120;
var TITLE_MAX = 60;
var DATE_MAX = 60;
var PLACE_MAX = 60;
var NOTE_MAX = 300;
var NAME_MAX = 30;
var ROLE_MAX = 60;

/* ============================================================
 * 진입점
 * ============================================================ */
function doGet(e) {
  try {
    var p = (e && e.parameter) || {};
    var action = String(p.action || 'ping').trim();
    if (action === 'ping') return ok_({ action: 'ping', version: VERSION, adminPinSet: !!adminPin_() });
    if (action === 'get') return get_(p);
    return fail_('UNKNOWN_ACTION', '알 수 없는 요청입니다: ' + action);
  } catch (err) {
    return fail_('SERVER_ERROR', errText_(err));
  }
}

function doPost(e) {
  try {
    var body = parseBody_(e);
    var action = String(body.action || '').trim();
    if (!action) return fail_('BAD_REQUEST', 'action 값이 없습니다.');

    if (action === 'ping') return ok_({ action: 'ping', version: VERSION, adminPinSet: !!adminPin_() });
    if (action === 'get') return get_(body);
    if (action === 'submit') return submit_(body);

    if (action === 'adminCheck') return adminCheck_(body);
    if (action === 'adminGet') return adminGet_(body);
    if (action === 'adminSaveEvent') return adminSaveEvent_(body);
    if (action === 'adminDeleteEvent') return adminDeleteEvent_(body);
    if (action === 'adminSaveStaff') return adminSaveStaff_(body);
    if (action === 'adminDeleteStaff') return adminDeleteStaff_(body);
    if (action === 'adminResetResponse') return adminResetResponse_(body);
    if (action === 'adminResetAllResponses') return adminResetAllResponses_(body);

    return fail_('UNKNOWN_ACTION', '알 수 없는 요청입니다: ' + action);
  } catch (err) {
    return fail_('SERVER_ERROR', errText_(err));
  }
}

function errText_(err) {
  if (!err) return '알 수 없는 오류';
  return String(err.message ? err.message : err);
}

/* JSON 본문 · 폼 인코딩 · 쿼리스트링을 하나로 합칩니다. */
function parseBody_(e) {
  var out = {};
  var params = (e && e.parameter) || {};
  for (var k in params) out[k] = params[k];

  var raw = e && e.postData && e.postData.contents;
  if (!raw) return out;
  var text = String(raw).trim();
  if (!text) return out;

  if (text.charAt(0) === '{' || text.charAt(0) === '[') {
    var obj = JSON.parse(text);
    if (obj && typeof obj === 'object' && !Array.isArray(obj)) {
      for (var key in obj) out[key] = obj[key];
    }
    return out;
  }

  var pairs = text.split('&');
  for (var i = 0; i < pairs.length; i++) {
    if (!pairs[i]) continue;
    var idx = pairs[i].indexOf('=');
    var name = idx >= 0 ? pairs[i].slice(0, idx) : pairs[i];
    var value = idx >= 0 ? pairs[i].slice(idx + 1) : '';
    try {
      out[decodeURIComponent(name.replace(/\+/g, ' '))] = decodeURIComponent(value.replace(/\+/g, ' '));
    } catch (err) {
      out[name] = value;
    }
  }
  return out;
}

/* ============================================================
 * 시트 읽기·쓰기
 * ============================================================ */
function ss_() {
  if (SPREADSHEET_ID) return SpreadsheetApp.openById(SPREADSHEET_ID);
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  if (!ss) throw new Error('스프레드시트를 찾지 못했습니다. Code.gs의 SPREADSHEET_ID를 확인해 주세요.');
  return ss;
}

function sheet_(name) {
  var sh = ss_().getSheetByName(name);
  if (!sh) throw new Error('시트 탭을 찾지 못했습니다: ' + name);
  return sh;
}

function header_(name) {
  var sh = sheet_(name);
  var lastCol = Math.max(1, sh.getLastColumn());
  return sh.getRange(1, 1, 1, lastCol).getValues()[0].map(function (h) {
    return String(h).trim();
  });
}

/** 헤더 이름을 키로 하는 객체 배열. 줄 번호는 _row 에 담깁니다. */
function rows_(name) {
  var sh = sheet_(name);
  var lastRow = sh.getLastRow();
  if (lastRow < 2) return [];
  var lastCol = Math.max(1, sh.getLastColumn());
  var values = sh.getRange(1, 1, lastRow, lastCol).getValues();
  if (!values.length) return [];

  var head = values[0].map(function (h) {
    return String(h).trim();
  });
  var out = [];
  for (var r = 1; r < values.length; r++) {
    var row = values[r];
    var obj = { _row: r + 1 };
    var empty = true;
    for (var c = 0; c < head.length; c++) {
      if (!head[c]) continue;
      obj[head[c]] = row[c];
      var v = row[c];
      if (v !== '' && v !== null && typeof v !== 'undefined') empty = false;
    }
    if (!empty) out.push(obj);
  }
  return out;
}

function truthy_(v) {
  if (v === true) return true;
  var s = String(v === null || typeof v === 'undefined' ? '' : v).trim().toUpperCase();
  return s === 'TRUE' || s === 'Y' || s === '1' || s === '예' || s === 'O';
}

function num_(v, fallback) {
  var n = Number(v);
  return isFinite(n) ? n : fallback;
}

function fmt_(date, pattern) {
  return Utilities.formatDate(date, TZ, pattern);
}

function stamp_() {
  return fmt_(new Date(), 'yyyy-MM-dd HH:mm:ss');
}

function clean_(v, max) {
  var s = String(v === null || typeof v === 'undefined' ? '' : v).replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim();
  if (max && s.length > max) s = s.slice(0, max);
  return s;
}

/** 헤더 순서에 맞춰 한 줄 추가 */
function appendByHeader_(name, obj) {
  var sh = sheet_(name);
  var head = header_(name);
  var arr = head.map(function (h) {
    return (obj[h] === undefined || obj[h] === null) ? '' : obj[h];
  });
  sh.appendRow(arr);
}

/** 지정한 줄을 헤더 순서에 맞춰 덮어쓰기 */
function updateRowByHeader_(name, rowIndex, obj) {
  var sh = sheet_(name);
  var head = header_(name);
  var arr = head.map(function (h) {
    return (obj[h] === undefined || obj[h] === null) ? '' : obj[h];
  });
  sh.getRange(rowIndex, 1, 1, head.length).setValues([arr]);
}

function withLock_(fn, busyMsg) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(LOCK_WAIT_MS)) return fail_('LOCK_TIMEOUT', busyMsg || '다른 사람이 저장 중입니다. 잠시 뒤 다시 시도해 주세요.');
  try {
    return fn();
  } finally {
    try { lock.releaseLock(); } catch (err) {}
  }
}

/* ============================================================
 * 공통 계산
 * ============================================================ */
function staffAll_() {
  return rows_(TAB_STAFF).map(function (s) {
    return {
      staffId: String(s.staffId || '').trim(),
      name: String(s.name || '').trim(),
      role: String(s.role || '').trim(),
      phoneLast4: String(s.phoneLast4 || '').replace(/\D/g, '').slice(-4),
      active: truthy_(s.active),
      _row: s._row
    };
  }).filter(function (s) {
    return s.staffId || s.name;
  });
}

function staffSort_(list) {
  return list.slice().sort(function (a, b) {
    return String(a.staffId).localeCompare(String(b.staffId), 'en', { numeric: true });
  });
}

/** 앱으로 내보내는 교직원 정보 — 번호·연락처 등은 담지 않고, 재직(active) 직원만 냅니다. */
function staffPublic_(list) {
  return staffSort_((list || staffAll_()).filter(function (s) { return s.active; })).map(function (s) {
    return { staffId: s.staffId, name: s.name, role: s.role };
  });
}

function eventsAll_() {
  return rows_(TAB_EVENTS).map(function (e) {
    return {
      eventId: String(e.eventId || '').trim(),
      title: String(e.title || '').trim(),
      dateText: String(e.dateText || '').trim(),
      location: String(e.location || '').trim(),
      note: String(e.note || '').trim(),
      status: String(e.status || 'open').trim() === 'closed' ? 'closed' : 'open',
      showListToAll: truthy_(e.showListToAll),
      createdAt: String(e.createdAt || '').trim(),
      _row: e._row
    };
  }).filter(function (e) {
    return e.eventId;
  });
}

function eventPublic_(e) {
  if (!e) return null;
  return {
    eventId: e.eventId,
    title: e.title,
    dateText: e.dateText,
    location: e.location,
    note: e.note,
    status: e.status,
    showListToAll: e.showListToAll,
    createdAt: e.createdAt
  };
}

function findEvent_(eventId) {
  var id = String(eventId || '').trim();
  var list = eventsAll_();
  if (id) {
    for (var i = 0; i < list.length; i++) if (list[i].eventId === id) return list[i];
    return null;
  }
  /* 지정이 없으면: 열린 모임 중 가장 최근 → 없으면 전체에서 가장 최근 */
  var open = list.filter(function (e) { return e.status === 'open'; });
  var pool = open.length ? open : list;
  if (!pool.length) return null;
  pool.sort(function (a, b) {
    return String(b.createdAt).localeCompare(String(a.createdAt));
  });
  return pool[0];
}

function responsesFor_(eventId) {
  var id = String(eventId || '');
  return rows_(TAB_RESPONSES).filter(function (r) {
    return String(r.eventId || '') === id;
  }).map(function (r) {
    return {
      staffId: String(r.staffId || '').trim(),
      name: String(r.name || '').trim(),
      status: String(r.status || '').trim() === 'absent' ? 'absent' : 'attend',
      memo: String(r.memo || '').trim(),
      updatedAt: String(r.updatedAt || '').trim(),
      _row: r._row
    };
  });
}

/** 응답을 바탕으로 참석/불참/미응답 집계. 재직(active) 직원만 셉니다. */
function tally_(eventId, staff, responses) {
  var active = (staff || staffAll_()).filter(function (s) { return s.active; });
  var map = {};
  (responses || responsesFor_(eventId)).forEach(function (r) {
    map[r.staffId] = r.status;
  });
  var attend = 0, absent = 0, pending = 0;
  var attendList = [], absentList = [], pendingList = [];
  active.forEach(function (s) {
    var st = map[s.staffId];
    var item = { staffId: s.staffId, name: s.name, role: s.role };
    if (st === 'attend') { attend++; attendList.push(item); }
    else if (st === 'absent') { absent++; absentList.push(item); }
    else { pending++; pendingList.push(item); }
  });
  return {
    counts: { attend: attend, absent: absent, pending: pending, total: active.length },
    lists: { attend: attendList, absent: absentList, pending: pendingList }
  };
}

function responsePublic_(r) {
  return {
    staffId: r.staffId,
    name: r.name,
    status: r.status,
    memo: r.memo,
    updatedAt: r.updatedAt
  };
}

/* ============================================================
 * GET get — 직원 화면
 * ============================================================ */
function get_(p) {
  var staff = staffAll_();
  var events = eventsAll_();
  var responsesAll = rows_(TAB_RESPONSES);
  var target = findEvent_(p && p.eventId);

  var eventList = events.map(function (e) {
    var rs = responsesAll.filter(function (r) { return String(r.eventId || '') === e.eventId; })
      .map(function (r) {
        return { staffId: String(r.staffId || '').trim(), status: String(r.status || '').trim() };
      });
    var t = tally_(e.eventId, staff, rs);
    var pub = eventPublic_(e);
    pub.counts = t.counts;
    return pub;
  }).sort(function (a, b) {
    return String(b.createdAt).localeCompare(String(a.createdAt));
  });

  var result = {
    version: VERSION,
    events: eventList,
    event: null,
    counts: { attend: 0, absent: 0, pending: staff.filter(function (s) { return s.active; }).length, total: staff.filter(function (s) { return s.active; }).length },
    staff: staffPublic_(staff),
    listVisible: false,
    responses: []
  };

  if (target) {
    var rs2 = responsesFor_(target.eventId);
    var t2 = tally_(target.eventId, staff, rs2);
    var pub2 = eventPublic_(target);
    pub2.counts = t2.counts;
    result.event = pub2;
    result.counts = t2.counts;
    /* 전체 명단 공개를 켠 모임만 이름이 담긴 응답을 내보냅니다. */
    if (target.showListToAll) {
      result.listVisible = true;
      result.responses = rs2.map(responsePublic_);
    }
  }
  return ok_(result);
}

/* ============================================================
 * POST submit — 참석/불참 저장(같은 사람은 덮어쓰기)
 * ============================================================ */
function submit_(body) {
  var eventId = String(body.eventId || '').trim();
  var staffId = String(body.staffId || '').trim();
  var status = String(body.status || '').trim();
  var memo = clean_(body.memo, MEMO_MAX);

  if (!eventId) return fail_('BAD_REQUEST', '모임을 먼저 선택해 주세요.');
  if (status !== 'attend' && status !== 'absent') return fail_('BAD_REQUEST', '참석 또는 불참을 선택해 주세요.');
  if (!staffId) return fail_('BAD_REQUEST', '명단에서 본인 이름을 선택해 주세요.');

  var event = findEvent_(eventId);
  if (!event) return fail_('EVENT_NOT_FOUND', '모임을 찾지 못했습니다. 새로고침 후 다시 시도해 주세요.');
  if (event.status !== 'open') return fail_('EVENT_CLOSED', '이 모임은 마감되었습니다. 관리자에게 문의해 주세요.');

  var staff = staffAll_();
  var person = null;
  for (var i = 0; i < staff.length; i++) {
    if (staff[i].staffId === staffId) { person = staff[i]; break; }
  }
  if (!person) return fail_('STAFF_NOT_FOUND', '명단에서 찾을 수 없는 번호입니다. 새로고침 후 다시 시도해 주세요.');
  if (!person.active) return fail_('STAFF_INACTIVE', '현재 명단에서 비활성으로 표시된 직원입니다. 관리자에게 문의해 주세요.');
  /* 시트에 4자리 값이 있을 때만 본인 확인을 합니다. (비어 있거나 자릿수가 어긋난 값은 건너뜁니다.) */
  if (/^\d{4}$/.test(person.phoneLast4)) {
    var phoneLast4 = String(body.phoneLast4 || '').replace(/\D/g, '').slice(-4);
    if (phoneLast4.length !== 4) {
      return fail_('PHONE_REQUIRED', '본인 확인을 위해 휴대폰 뒷 4자리를 입력해 주세요.');
    }
    if (phoneLast4 !== person.phoneLast4) {
      return fail_('PHONE_MISMATCH', '휴대폰 뒷 4자리가 맞지 않습니다. 다시 확인해 주세요.');
    }
  }

  return withLock_(function () {
    var now = stamp_();
    var record = {
      eventId: eventId,
      staffId: staffId,
      name: person.name,
      status: status,
      memo: memo,
      updatedAt: now
    };

    var existing = null;
    var all = rows_(TAB_RESPONSES);
    for (var j = 0; j < all.length; j++) {
      if (String(all[j].eventId || '') === eventId && String(all[j].staffId || '').trim() === staffId) {
        existing = all[j];
        break;
      }
    }
    if (existing) updateRowByHeader_(TAB_RESPONSES, existing._row, record);
    else appendByHeader_(TAB_RESPONSES, record);

    var rs = responsesFor_(eventId);
    var t = tally_(eventId, staff, rs);
    var out = {
      saved: true,
      updated: !!existing,
      response: responsePublic_(record),
      counts: t.counts,
      listVisible: !!event.showListToAll,
      responses: []
    };
    if (event.showListToAll) out.responses = rs.map(responsePublic_);
    return ok_(out);
  });
}

/* ============================================================
 * 관리자
 * ============================================================ */
function adminPin_() {
  var v = '';
  try { v = PropertiesService.getScriptProperties().getProperty(ADMIN_PIN_PROP); } catch (e) { v = ''; }
  v = String(v === null || typeof v === 'undefined' ? '' : v).trim();
  return v || DEFAULT_ADMIN_PIN;
}

function pinGuard_(body) {
  var pin = adminPin_();
  if (!pin) return fail_('PIN_NOT_SET', '관리자 비밀번호가 설정되지 않았습니다.');
  var given = String(body.pin === undefined || body.pin === null ? '' : body.pin).trim();
  if (given !== pin) return fail_('PIN_MISMATCH', '비밀번호가 맞지 않습니다.');
  return null;
}

function adminCheck_(body) {
  var guard = pinGuard_(body);
  if (guard) return guard;
  return ok_({ unlocked: true });
}

function adminGet_(body) {
  var guard = pinGuard_(body);
  if (guard) return guard;

  var staff = staffAll_();
  var responsesAll = rows_(TAB_RESPONSES);
  var target = findEvent_(body.eventId);
  var events = eventsAll_().map(function (e) {
    var rs = responsesAll.filter(function (r) { return String(r.eventId || '') === e.eventId; })
      .map(function (r) { return { staffId: String(r.staffId || '').trim(), status: String(r.status || '').trim() }; });
    var t = tally_(e.eventId, staff, rs);
    var pub = eventPublic_(e);
    pub.counts = t.counts;
    return pub;
  }).sort(function (a, b) { return String(b.createdAt).localeCompare(String(a.createdAt)); });

  var out = {
    events: events,
    event: null,
    counts: { attend: 0, absent: 0, pending: 0, total: 0 },
    /* 휴대폰 뒷 4자리 숫자 자체는 내보내지 않고, 등록 여부(hasPhone4)만 알려 줍니다. */
    staff: staffSort_(staff).map(function (s) {
      return { staffId: s.staffId, name: s.name, role: s.role, active: s.active, hasPhone4: /^\d{4}$/.test(s.phoneLast4) };
    }),
    responses: [],
    lists: { attend: [], absent: [], pending: [] }
  };

  if (target) {
    var rs2 = responsesFor_(target.eventId);
    var t2 = tally_(target.eventId, staff, rs2);
    var pub2 = eventPublic_(target);
    pub2.counts = t2.counts;
    out.event = pub2;
    out.counts = t2.counts;
    out.responses = rs2.map(responsePublic_);
    out.lists = t2.lists;
  }
  return ok_(out);
}

function adminSaveEvent_(body) {
  var guard = pinGuard_(body);
  if (guard) return guard;

  var title = clean_(body.title, TITLE_MAX);
  if (!title) return fail_('BAD_REQUEST', '모임 이름을 넣어 주세요.');

  var fields = {
    title: title,
    dateText: clean_(body.dateText, DATE_MAX),
    location: clean_(body.location, PLACE_MAX),
    note: clean_(body.note, NOTE_MAX),
    status: String(body.status || 'open').trim() === 'closed' ? 'closed' : 'open',
    showListToAll: truthy_(body.showListToAll)
  };
  var eventId = String(body.eventId || '').trim();

  return withLock_(function () {
    var saved;
    if (eventId) {
      var event = findEvent_(eventId);
      if (!event) return fail_('EVENT_NOT_FOUND', '수정할 모임을 찾지 못했습니다.');
      var record = {
        eventId: event.eventId,
        title: fields.title,
        dateText: fields.dateText,
        location: fields.location,
        note: fields.note,
        status: fields.status,
        showListToAll: fields.showListToAll,
        createdAt: event.createdAt
      };
      updateRowByHeader_(TAB_EVENTS, event._row, record);
      saved = record;
    } else {
      var id = 'E' + fmt_(new Date(), 'yyyyMMddHHmmss');
      var dup = findEvent_(id);
      if (dup) id = id + String(Math.floor(Math.random() * 90) + 10);
      saved = {
        eventId: id,
        title: fields.title,
        dateText: fields.dateText,
        location: fields.location,
        note: fields.note,
        status: fields.status,
        showListToAll: fields.showListToAll,
        createdAt: stamp_()
      };
      appendByHeader_(TAB_EVENTS, saved);
    }
    var pub = eventPublic_(saved);
    var rs = responsesFor_(saved.eventId);
    pub.counts = tally_(saved.eventId, null, rs).counts;
    return ok_({ event: pub, created: !eventId });
  });
}

function adminDeleteEvent_(body) {
  var guard = pinGuard_(body);
  if (guard) return guard;
  var eventId = String(body.eventId || '').trim();
  if (!eventId) return fail_('BAD_REQUEST', '삭제할 모임을 선택해 주세요.');

  return withLock_(function () {
    var event = findEvent_(eventId);
    if (!event) return fail_('EVENT_NOT_FOUND', '이미 지워졌거나 없는 모임입니다.');

    var removed = 0;
    var sh = sheet_(TAB_RESPONSES);
    var rs = rows_(TAB_RESPONSES);
    for (var i = rs.length - 1; i >= 0; i--) {
      if (String(rs[i].eventId || '') === eventId) {
        sh.deleteRow(rs[i]._row);
        removed++;
      }
    }
    sheet_(TAB_EVENTS).deleteRow(event._row);
    return ok_({ deleted: eventId, removedResponses: removed });
  });
}

function nextStaffId_(staff) {
  var max = 0;
  staff.forEach(function (s) {
    var m = /^S(\d+)$/.exec(s.staffId);
    if (m) max = Math.max(max, parseInt(m[1], 10));
  });
  var n = max + 1;
  var pad = n < 1000 ? 3 : String(n).length;
  var id = 'S' + ('000' + n).slice(-pad);
  while (findStaff_(staff, id)) {
    n++;
    id = 'S' + ('000' + n).slice(-pad);
  }
  return id;
}

function findStaff_(staff, staffId) {
  for (var i = 0; i < staff.length; i++) if (staff[i].staffId === String(staffId || '').trim()) return staff[i];
  return null;
}

function adminSaveStaff_(body) {
  var guard = pinGuard_(body);
  if (guard) return guard;

  var name = clean_(body.name, NAME_MAX);
  if (!name) return fail_('BAD_REQUEST', '직원 이름을 넣어 주세요.');
  var role = clean_(body.role, ROLE_MAX);
  var active = body.active === undefined || body.active === null || body.active === '' ? true : truthy_(body.active);
  var staffId = String(body.staffId || '').trim();

  /* 휴대폰 뒷 4자리: 새 직원은 꼭 넣어야 하고, 수정할 때는 비워 보내면 지금 값을 그대로 둡니다. */
  var phoneRaw = body.phoneLast4;
  var phoneText = String(phoneRaw === undefined || phoneRaw === null ? '' : phoneRaw).trim();
  var phoneGiven = phoneText !== '';
  var phoneDigits = phoneText.replace(/\D/g, '');
  if (phoneGiven && !/^\d{4}$/.test(phoneDigits)) {
    return fail_('PHONE_INVALID', '휴대폰 뒷 4자리는 숫자 4자리로 넣어 주세요.');
  }
  if (!staffId && !phoneGiven) {
    return fail_('PHONE_REQUIRED', '새 직원을 등록할 때 휴대폰 뒷 4자리(숫자 4자리)를 넣어 주세요.');
  }

  return withLock_(function () {
    var staff = staffAll_();
    var saved;
    if (staffId) {
      var person = findStaff_(staff, staffId);
      if (!person) return fail_('STAFF_NOT_FOUND', '수정할 직원을 찾지 못했습니다.');
      var nextPhone = phoneGiven ? phoneDigits : person.phoneLast4;
      saved = { staffId: person.staffId, name: name, role: role, active: active, phoneLast4: nextPhone };
      updateRowByHeader_(TAB_STAFF, person._row, {
        staffId: saved.staffId,
        name: saved.name,
        role: saved.role,
        active: saved.active,
        phoneLast4: nextPhone
      });
    } else {
      var id = nextStaffId_(staff);
      saved = { staffId: id, name: name, role: role, active: active, phoneLast4: phoneDigits };
      appendByHeader_(TAB_STAFF, { staffId: id, name: name, role: role, active: active, phoneLast4: phoneDigits });
    }
    var pub = {
      staffId: saved.staffId,
      name: saved.name,
      role: saved.role,
      active: saved.active,
      hasPhone4: /^\d{4}$/.test(String(saved.phoneLast4 || ''))
    };
    return ok_({ staff: pub, created: !staffId, staffCount: staffAll_().filter(function (s) { return s.active; }).length });
  });
}

function adminDeleteStaff_(body) {
  var guard = pinGuard_(body);
  if (guard) return guard;
  var staffId = String(body.staffId || '').trim();
  if (!staffId) return fail_('BAD_REQUEST', '삭제할 직원을 선택해 주세요.');

  return withLock_(function () {
    var staff = staffAll_();
    var person = findStaff_(staff, staffId);
    if (!person) return fail_('STAFF_NOT_FOUND', '이미 지워졌거나 없는 직원입니다.');

    var used = rows_(TAB_RESPONSES).filter(function (r) {
      return String(r.staffId || '').trim() === staffId;
    });
    if (used.length) {
      return fail_('STAFF_HAS_RESPONSE', '이 직원의 참석 응답 ' + used.length + '건이 남아 있어 지울 수 없습니다. 대신 ‘비활성’으로 바꿔 주세요.');
    }
    sheet_(TAB_STAFF).deleteRow(person._row);
    return ok_({ deleted: staffId, staffCount: staffAll_().filter(function (s) { return s.active; }).length });
  });
}

/* 직원 한 명의 응답을 지워 '미응답'으로 되돌립니다. 같은 사람의 행이 여러 개면 모두 지웁니다. */
function adminResetResponse_(body) {
  var guard = pinGuard_(body);
  if (guard) return guard;
  var eventId = String(body.eventId || '').trim();
  var staffId = String(body.staffId || '').trim();
  if (!eventId) return fail_('BAD_REQUEST', '초기화할 모임을 선택해 주세요.');
  if (!staffId) return fail_('BAD_REQUEST', '초기화할 직원을 선택해 주세요.');

  return withLock_(function () {
    var event = findEvent_(eventId);
    if (!event) return fail_('EVENT_NOT_FOUND', '모임을 찾지 못했습니다. 새로고침 후 다시 시도해 주세요.');
    if (!findStaff_(staffAll_(), staffId)) return fail_('STAFF_NOT_FOUND', '명단에서 찾을 수 없는 직원입니다. 새로고침 후 다시 시도해 주세요.');

    var sh = sheet_(TAB_RESPONSES);
    var rs = rows_(TAB_RESPONSES);
    var removed = 0;
    /* 아래에서부터 지워야 위쪽 행 번호가 밀리지 않습니다. */
    for (var i = rs.length - 1; i >= 0; i--) {
      if (String(rs[i].eventId || '').trim() === eventId && String(rs[i].staffId || '').trim() === staffId) {
        sh.deleteRow(rs[i]._row);
        removed++;
      }
    }
    return ok_({ eventId: eventId, staffId: staffId, removed: removed });
  });
}

/* 모임 하나의 응답을 모두 지워 전원 '미응답'으로 되돌립니다. 모임과 직원 명단은 그대로 둡니다. */
function adminResetAllResponses_(body) {
  var guard = pinGuard_(body);
  if (guard) return guard;
  var eventId = String(body.eventId || '').trim();
  if (!eventId) return fail_('BAD_REQUEST', '초기화할 모임을 선택해 주세요.');

  return withLock_(function () {
    var event = findEvent_(eventId);
    if (!event) return fail_('EVENT_NOT_FOUND', '모임을 찾지 못했습니다. 새로고침 후 다시 시도해 주세요.');

    var sh = sheet_(TAB_RESPONSES);
    var rs = rows_(TAB_RESPONSES);
    var removedCount = 0;
    for (var i = rs.length - 1; i >= 0; i--) {
      if (String(rs[i].eventId || '').trim() === eventId) {
        sh.deleteRow(rs[i]._row);
        removedCount++;
      }
    }
    return ok_({ eventId: eventId, removedCount: removedCount });
  });
}

/* ============================================================
 * 응답
 * ============================================================ */
function ok_(data) {
  data = data || {};
  data.ok = true;
  data.version = VERSION;
  data.serverTime = stamp_();
  return out_(data);
}

function fail_(code, message, extra) {
  var payload = { ok: false, error: code, message: message || code };
  if (extra) for (var k in extra) payload[k] = extra[k];
  payload.version = VERSION;
  payload.serverTime = stamp_();
  return out_(payload);
}

function out_(data) {
  return ContentService.createTextOutput(JSON.stringify(data))
    .setMimeType(ContentService.MimeType.JSON);
}
