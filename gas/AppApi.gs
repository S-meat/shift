/**
 * 製造部 1課 ミート 希望休申請WebアプリのAPI（フォーム不要）
 */
var SHIFT_APP = {
  spreadsheetId: '1_jq2tl3Wfx61p-J3EvfeHOQwIh1B5Qo5KP8UCCfPnVQ',
  title: '製造部　1課　ミート　希望休申請',
  defaultSheet: '2026年9月',
  monthSheets: ['2026年9月', '2026年10月', '2026年11月', '2026年12月', '2027年1月', '2027年2月', '2027年3月'],
  memberSheet: '希望休メンバー',
  ownershipSheet: '希望休アプリ管理',
  draftSheet: '希望休入力途中保存',
  memberRows: [8,9,10,11,12,13,15,16,17,18,24,25,26,27,28,30,31,32,33,34,35,36,37,38,41,42,43,44,45,46,47,49,50,51,52,53,54,55,56,57,58,59,60,61,62], // 45名（34名＋空き11枠）
  categoryProperty: 'SHIFT_APP_MEMBER_CATEGORIES',
  // 申請できる月を限定する人（氏名はスペースを除いて記載）。from/to は対象タブ名。省略時は制限なし。
  memberPeriods: {
    '小山田涼子': { from: '2027年1月' },                 // 2027年1月から長期アルバイト
    '深見桃花': { from: '2027年1月', to: '2027年2月' }   // 短期アルバイト（1月・2月のみ）
  },
  // 月タブ内で氏名を探す範囲（月ごとに氏名の列・行が異なるため、毎回シート上の氏名から行を特定する）
  nameSearch: { firstRow: 8, lastRow: 120, maxColumn: 4 },
  scheduledDaysHeader: '規定出勤日数',
  scheduledDaysFallbackColumn: 45,
  categories: [
    { id: 'employee', label: '社員', summaryRow: 14, defaultNames: ['塚越　涼','池上　和一','坂田　寛明','伊藤　智子','吉田　良秀','清水　佑'] },
    { id: 'atoz', label: 'AtoZ', summaryRow: 19, defaultNames: ['石田　明','河野　千春','福山　優子','高橋　哲也'] },
    { id: 'packer', label: '半加工・パッカー', summaryRow: 29, defaultNames: ['深見　真岐子','春原　美鈴','本橋　広美','嘉数　由香理','蜂谷　久美子'] },
    { id: 'offal', label: '内臓', summaryRow: 39, defaultNames: ['中森　由紀子','坂井　恭子','馬場　厚津子','加藤　あずみ','小峰　ヒロミ','高橋　祐子','宮﨑　千晴','ガメロ・ワタナベ'] },
    { id: 'stuffing', label: '詰め物', summaryRow: 48, defaultNames: ['浅野　秋江','佐久田　愛子','唯野　智恵','城間　麻智子','山田　和代','長岡　千尋','神田 梓'] },
    { id: 'male_part_time', label: '男性アルバイト', summaryRow: 64, defaultNames: ['大林　孝久','竹山　朗','加藤　剛'] }
  ],
  leaveMark: '希', paidMark: '有', consecutiveNote: '連休制度', consecutiveColor: '#e4d8f2',
  leaveColor: '#fff2cc', paidColor: '#f4cccc', timeColor: '#cfe2f3'
};

var SHIFT_APP_MEMBER_SAVE_ENABLED = false;

var SHIFT_APP_SLACK = {
  webhookProperty: 'SHIFT_APP_SLACK_WEBHOOK_URL',
  channelId: 'C03D1D78XDF',
  channelName: '#888-シフト確認_休み希望提出'
};

function getShiftAppData(targetSheet) {
  var sheet = getShiftAppSheet_(targetSheet);
  var dates = getShiftAppDates_(sheet);
  return {
    title: SHIFT_APP.title,
    targetSheet: sheet.getName(),
    period: dates.period,
    months: SHIFT_APP.monthSheets.map(function(name) {
      return { value: name, label: name.replace('年', '年').replace('月', '月') };
    }),
    members: getShiftAppMembersForSheet_(sheet),
    consecutiveLimits: getShiftAppConsecutiveLimits_(sheet),
    dates: dates.labels
  };
}

function submitShiftAppRequest(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    if (!payload || !payload.name) throw new Error('氏名を選択してください。');
    var sheet = getShiftAppSheet_(payload.targetSheet);
    var dates = getShiftAppDates_(sheet);
    var row = findShiftAppMemberRowInSheet_(sheet, payload.name);
    var requests = {};

    (payload.leaveDates || []).forEach(function(label) {
      var key = shiftAppDateKey_(label);
      if (dates.columns[key]) requests[key] = { label: label, value: SHIFT_APP.leaveMark, color: SHIFT_APP.leaveColor };
    });

    (payload.timeRequests || []).forEach(function(item) {
      if (!item || !item.date) return;
      var key = shiftAppDateKey_(item.date);
      if (!dates.columns[key]) return;
      if (item.type === 'consecutive') {
        requests[key] = { label: item.date, value: SHIFT_APP.leaveMark, color: SHIFT_APP.consecutiveColor, consecutive: true };
        return;
      }
      if (item.type === 'paid') {
        requests[key] = { label: item.date, value: SHIFT_APP.paidMark, color: SHIFT_APP.paidColor };
        return;
      }
      var start = normalizeShiftAppTime_(item.start);
      var end = normalizeShiftAppTime_(item.end);
      if (!start && !end) throw new Error(item.date + ' は開始または終了時刻を入力してください。');
      requests[key] = {
        label: item.date,
        value: start && end ? start + ' ' + end : (start ? start + '～' : '～' + end),
        color: SHIFT_APP.timeColor
      };
    });

    var keys = Object.keys(requests);
    if (!keys.length) throw new Error('希望休・有給・時間指定・連休制度のいずれかを入力してください。');
    var consecutiveCount = keys.filter(function(key) { return requests[key].consecutive; }).length;
    assertShiftAppConsecutiveLimit_(sheet, row, consecutiveCount);
    var cleared = clearPreviousShiftAppRequests_(sheet, row, payload.name, dates);
    var results = cleared ? ['以前の申請 ' + cleared + '件を新しい内容に置き換え'] : [];
    var written = [];
    var conflicts = [];
    keys.sort().forEach(function(key) {
      var item = requests[key];
      var cell = sheet.getRange(row, dates.columns[key]);
      var previous = cell.getDisplayValue();
      if (previous) {
        results.push(item.label + '：記入済みのため変更なし（' + previous + '）');
        if (isShiftAppConflict_(previous, item.value)) {
          conflicts.push(item.label + '（表：' + compactShiftAppValue_(previous) + ' ／ 申請：' + item.value + '）');
        }
      }
      else {
        cell.setValue(item.value).setBackground(item.color);
        if (item.consecutive) {
          var existingNote = cell.getNote();
          cell.setNote(existingNote ? existingNote + '\n' + SHIFT_APP.consecutiveNote : SHIFT_APP.consecutiveNote);
        }
        results.push(item.label + '：' + item.value + (item.consecutive ? '（連休制度）' : '') + ' を反映');
        written.push({ dateKey: key, label: item.label, cell: cell.getA1Notation(), value: item.value });
      }
    });

    recordShiftAppOwnership_(sheet.getName(), payload.name, written);
    completeShiftAppDraft_(sheet.getName(), payload.name);
    if (conflicts.length) {
      results.unshift('【要確認】次の日はシフト表にすでに別の記入があるため、申請内容に変更できませんでした。変更が必要な場合は社員へ連絡してください。\n' + conflicts.join('\n'));
    }
    var slackNotification = notifyShiftSubmissionToSlack_(payload.name, sheet.getName(), consecutiveCount > 0, conflicts);
    appendShiftAppLog_(payload, sheet.getName(), results, slackNotification.status);
    return {
      ok: true,
      conflicts: conflicts,
      message: results.join('\n'),
      slackNotification: slackNotification.status
    };
  } finally {
    lock.releaseLock();
  }
}

function saveShiftAppDraft(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    if (!payload || !payload.name) throw new Error('先に氏名を選択してください。');
    var sheet = getShiftAppSheet_(payload.targetSheet);
    findShiftAppMemberRowInSheet_(getShiftAppSheet_(payload.targetSheet), payload.name);
    var dates = getShiftAppDates_(sheet);
    var allowed = {};
    dates.labels.forEach(function(label) { allowed[label] = true; });
    var selections = {};
    Object.keys(payload.selections || {}).forEach(function(label) {
      if (!allowed[label]) return;
      var item = payload.selections[label] || {};
      if (item.kind === 'leave' || item.kind === 'paid' || item.kind === 'consecutive') {
        selections[label] = { kind: item.kind };
      } else if (item.kind === 'time') {
        var start = normalizeShiftAppTime_(item.start);
        var end = normalizeShiftAppTime_(item.end);
        if (start || end) selections[label] = { kind: 'time', start: start, end: end };
      }
    });
    assertShiftAppConsecutiveLimit_(sheet, findShiftAppMemberRow_(payload.name), Object.keys(selections).filter(function(label) { return selections[label].kind === 'consecutive'; }).length);
    var savedAt = new Date();
    var record = {
      target: sheet.getName(),
      name: String(payload.name).trim(),
      note: String(payload.note || '').substring(0, 1000),
      selections: selections,
      savedAt: savedAt.getTime()
    };
    var draftSheet = ensureShiftAppDraftSheet_();
    var row = findShiftAppDraftRow_(draftSheet, record.target, record.name);
    var values = [[savedAt, record.target, record.name, JSON.stringify(record), '保存中']];
    if (row) draftSheet.getRange(row, 1, 1, 5).setValues(values);
    else draftSheet.getRange(draftSheet.getLastRow() + 1, 1, 1, 5).setValues(values);
    return { ok: true, message: '入力内容を保存しました。アプリを閉じても、同じ月と氏名を選ぶと続きから再開できます。', savedAt: record.savedAt };
  } finally {
    lock.releaseLock();
  }
}

function getShiftAppDraft(targetSheet, name) {
  var memberName = String(name || '').trim();
  if (!memberName) return { found: false };
  var sheet = getShiftAppSheet_(targetSheet);
  if (!findShiftAppMemberRow_(memberName)) return { found: false };
  var ss = SpreadsheetApp.openById(SHIFT_APP.spreadsheetId);
  var draftSheet = ss.getSheetByName(SHIFT_APP.draftSheet);
  if (!draftSheet || draftSheet.getLastRow() < 2) return { found: false };
  var row = findShiftAppDraftRow_(draftSheet, sheet.getName(), memberName);
  if (!row) return { found: false };
  var values = draftSheet.getRange(row, 1, 1, 5).getDisplayValues()[0];
  if (values[4] !== '保存中') return { found: false };
  try {
    var draft = JSON.parse(values[3] || '{}');
    if (draft.target !== sheet.getName() || normalizeShiftAppName_(draft.name) !== normalizeShiftAppName_(memberName)) return { found: false };
    return { found: true, draft: draft };
  } catch (error) {
    return { found: false };
  }
}

function ensureShiftAppDraftSheet_() {
  var ss = SpreadsheetApp.openById(SHIFT_APP.spreadsheetId);
  var sheet = ss.getSheetByName(SHIFT_APP.draftSheet);
  if (sheet) return sheet;
  sheet = ss.insertSheet(SHIFT_APP.draftSheet);
  sheet.appendRow(['更新日時','対象タブ','氏名','下書きJSON','状態']);
  sheet.setFrozenRows(1);
  sheet.hideSheet();
  return sheet;
}

function findShiftAppDraftRow_(sheet, targetSheet, name) {
  if (!sheet || sheet.getLastRow() < 2) return 0;
  var targetName = normalizeShiftAppName_(name);
  var values = sheet.getRange(2, 1, sheet.getLastRow() - 1, 5).getDisplayValues();
  for (var i = values.length - 1; i >= 0; i--) {
    if (values[i][1] === targetSheet && normalizeShiftAppName_(values[i][2]) === targetName) return i + 2;
  }
  return 0;
}

function completeShiftAppDraft_(targetSheet, name) {
  var ss = SpreadsheetApp.openById(SHIFT_APP.spreadsheetId);
  var sheet = ss.getSheetByName(SHIFT_APP.draftSheet);
  var row = findShiftAppDraftRow_(sheet, targetSheet, name);
  if (!row) return;
  var values = sheet.getRange(row, 1, 1, 5).getValues();
  values[0][4] = '提出済み';
  sheet.getRange(row, 1, 1, 5).setValues(values);
}

function verifyShiftAppAdmin(pin) {
  assertShiftAppAdmin_(pin);
  return getShiftAppAdminData_();
}

function saveShiftAppMembers(pin, pairs) {
  assertShiftAppAdmin_(pin);
  // 月タブごとに氏名の列・行・小計行が異なるため、固定行で書き換える旧処理は表を壊すおそれがある。
  // 構造を整理して安全な処理へ作り直すまで停止する。氏名の追加は「希望休メンバー」シートへ直接記入する。
  if (!SHIFT_APP_MEMBER_SAVE_ENABLED) {
    throw new Error('氏名一覧の保存は現在停止しています。氏名の追加・変更は管理者（塚越）へ連絡してください。');
  }
  assertShiftAppAdmin_(pin);
  var cleaned = sanitizeShiftAppMemberPairs_(pairs);
  if (!cleaned.length) throw new Error('氏名を1名以上登録してください。');
  if (cleaned.length > SHIFT_APP.memberRows.length) {
    throw new Error('登録できるのは最大' + SHIFT_APP.memberRows.length + '名です。');
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var oldRecords = getShiftAppMemberRecords_();
    var oldByName = {};
    oldRecords.forEach(function(record) { oldByName[normalizeShiftAppName_(record.name)] = record; });
    var usedRows = {};
    cleaned.forEach(function(pair) {
      var old = pair.from ? oldByName[normalizeShiftAppName_(pair.from)] : null;
      if (old && SHIFT_APP.memberRows.indexOf(old.row) >= 0) usedRows[old.row] = true;
    });
    var newRecords = cleaned.map(function(pair) {
      var old = pair.from ? oldByName[normalizeShiftAppName_(pair.from)] : null;
      var row = old && SHIFT_APP.memberRows.indexOf(old.row) >= 0 ? old.row : 0;
      if (!row) {
        row = SHIFT_APP.memberRows.filter(function(candidate) { return !usedRows[candidate]; })[0] || 0;
        if (!row) throw new Error('空いている登録行がありません。');
        usedRows[row] = true;
      }
      var category = normalizeShiftAppCategory_(pair.category || (old && old.category));
      if (!category) throw new Error('「' + pair.to + '」の区分を選択してください。');
      return { name: pair.to, row: row, category: category };
    });
    writeShiftAppMemberSheet_(newRecords);
    saveShiftAppCategoryMap_(newRecords);
    SHIFT_APP.monthSheets.forEach(function(sheetName) {
      var sheet = getShiftAppSheet_(sheetName);
      syncShiftAppRosterToSheet_(sheet, oldRecords, newRecords, cleaned);
    });
    updateShiftAppOwnershipRows_(newRecords, cleaned);
    return getShiftAppAdminData_();
  } finally {
    lock.releaseLock();
  }
}

function getShiftAppAdminData_() {
  var records = getShiftAppMemberRecords_();
  return {
    ok: true,
    members: records.map(function(record) { return record.name; }),
    records: records,
    categories: SHIFT_APP.categories.map(function(category) { return { id: category.id, label: category.label }; }),
    capacity: SHIFT_APP.memberRows.length,
    message: '氏名一覧を読み込みました。'
  };
}

function assertShiftAppAdmin_(pin) {
  var sheet = ensureShiftAppMemberSheet_();
  var expected = String(PropertiesService.getScriptProperties().getProperty('SHIFT_APP_ADMIN_PIN') || sheet.getRange('F2').getDisplayValue() || '').trim();
  if (!expected || String(pin || '').trim() !== expected) throw new Error('管理用暗証番号が違います。');
}

function sanitizeShiftAppMembers_(names) {
  var seen = {}, result = [];
  (names || []).forEach(function(value) {
    var name = String(value || '').trim();
    var key = normalizeShiftAppName_(name);
    if (!key || seen[key]) return;
    seen[key] = true;
    result.push(name);
  });
  return result;
}

function sanitizeShiftAppMemberPairs_(pairs) {
  var seen = {}, result = [];
  (pairs || []).forEach(function(pair) {
    var to = String((pair && pair.to) || '').trim();
    var from = pair && pair.from ? String(pair.from).trim() : '';
    var key = normalizeShiftAppName_(to);
    if (!key || seen[key]) return;
    seen[key] = true;
    result.push({
      from: from,
      to: to,
      category: normalizeShiftAppCategory_(pair && pair.category),
      row: Number(pair && pair.row) || 0
    });
  });
  return result;
}

function normalizeShiftAppCategory_(value) {
  var id = String(value || '').trim();
  for (var i = 0; i < SHIFT_APP.categories.length; i++) {
    if (SHIFT_APP.categories[i].id === id) return id;
  }
  return '';
}

function getShiftAppDefaultCategoryMap_() {
  var map = {};
  SHIFT_APP.categories.forEach(function(category) {
    category.defaultNames.forEach(function(name) {
      map[normalizeShiftAppName_(name)] = category.id;
    });
  });
  return map;
}

function getShiftAppCategoryMap_() {
  var map = getShiftAppDefaultCategoryMap_();
  try {
    var saved = JSON.parse(PropertiesService.getScriptProperties().getProperty(SHIFT_APP.categoryProperty) || '{}');
    Object.keys(saved).forEach(function(key) {
      var category = normalizeShiftAppCategory_(saved[key]);
      if (category) map[key] = category;
    });
  } catch (error) {}
  return map;
}

function saveShiftAppCategoryMap_(records) {
  var map = {};
  records.forEach(function(record) {
    map[normalizeShiftAppName_(record.name)] = record.category;
  });
  PropertiesService.getScriptProperties().setProperty(SHIFT_APP.categoryProperty, JSON.stringify(map));
}

function getShiftAppMemberRecords_() {
  var sheet = ensureShiftAppMemberSheet_();
  if (sheet.getLastRow() < 2) return [];
  var values = sheet.getRange(2, 2, sheet.getLastRow() - 1, 2).getDisplayValues();
  var categories = getShiftAppCategoryMap_();
  var usedRows = {}, seen = {}, records = [];
  values.forEach(function(source) {
    var name = String(source[0] || '').trim();
    var key = normalizeShiftAppName_(name);
    if (!key || seen[key]) return;
    var row = Number(source[1]) || 0;
    if (SHIFT_APP.memberRows.indexOf(row) < 0 || usedRows[row]) {
      row = SHIFT_APP.memberRows.filter(function(candidate) { return !usedRows[candidate]; })[0] || 0;
    }
    if (!row) return;
    seen[key] = true;
    usedRows[row] = true;
    records.push({ name: name, row: row, category: categories[key] || '' });
  });
  return records;
}

function ensureShiftAppMemberSheet_() {
  var ss = SpreadsheetApp.openById(SHIFT_APP.spreadsheetId);
  var sheet = ss.getSheetByName(SHIFT_APP.memberSheet);
  if (sheet) return sheet;
  sheet = ss.insertSheet(SHIFT_APP.memberSheet);
  sheet.getRange('A1:C1').setValues([['順番', '氏名', 'シフト表の行']]);
  sheet.getRange('F1').setValue('管理用暗証番号');
  var source = getShiftAppSheet_(SHIFT_APP.defaultSheet);
  var names = SHIFT_APP.memberRows.map(function(row) {
    return source.getRange(row, 3).getDisplayValue().trim();
  }).filter(String);
  writeShiftAppMemberSheet_(names, sheet);
  sheet.setFrozenRows(1);
  sheet.autoResizeColumns(1, 3);
  return sheet;
}

function writeShiftAppMemberSheet_(records, existingSheet) {
  var sheet = existingSheet || ensureShiftAppMemberSheet_();
  var height = Math.max(SHIFT_APP.memberRows.length, sheet.getLastRow() - 1, 1);
  sheet.getRange(2, 1, height, 3).clearContent();
  if (!records.length) return;
  var defaults = getShiftAppDefaultCategoryMap_();
  var normalized = records.map(function(item, index) {
    if (typeof item === 'string') {
      return { name: item, row: SHIFT_APP.memberRows[index], category: defaults[normalizeShiftAppName_(item)] || '' };
    }
    return item;
  });
  var rows = normalized.map(function(record, index) {
    return [index + 1, record.name, record.row];
  });
  sheet.getRange(2, 1, rows.length, 3).setValues(rows);
}

function getShiftAppMembers_() {
  return getShiftAppMemberRecords_().map(function(record) { return record.name; });
}

function findShiftAppMemberRow_(name) {
  var target = normalizeShiftAppName_(name);
  var records = getShiftAppMemberRecords_();
  for (var i = 0; i < records.length; i++) {
    if (normalizeShiftAppName_(records[i].name) === target) return records[i].row;
  }
  return 0;
}

function syncShiftAppRosterToSheet_(sheet, oldRecords, newRecords, pairs) {
  var dates = getShiftAppDates_(sheet);
  var dateColumns = (dates.visibleColumns || Object.keys(dates.columns).map(function(key) {
    return dates.columns[key];
  })).slice().sort(function(a, b) { return a - b; });
  if (!dateColumns.length) throw new Error(sheet.getName() + 'の日付列を確認できません。');
  var startColumn = dateColumns[0];
  var width = dateColumns[dateColumns.length - 1] - startColumn + 1;
  if (width !== dateColumns.length) throw new Error(sheet.getName() + 'の日付列が連続していません。');

  var saved = {};
  oldRecords.forEach(function(record) {
    var range = sheet.getRange(record.row, startColumn, 1, width);
    var values = range.getValues()[0];
    var formulas = range.getFormulas()[0];
    saved[normalizeShiftAppName_(record.name)] = {
      values: values.map(function(value, column) { return formulas[column] || value; }),
      backgrounds: range.getBackgrounds()[0],
      notes: range.getNotes()[0]
    };
  });

  SHIFT_APP.memberRows.forEach(function(row) {
    sheet.getRange(row, 3).clearContent();
    sheet.getRange(row, startColumn, 1, width).clearContent().clearNote().setBackground(null);
  });

  var pairByName = {};
  pairs.forEach(function(pair) { pairByName[normalizeShiftAppName_(pair.to)] = pair; });
  newRecords.forEach(function(record) {
    sheet.getRange(record.row, 3).setValue(record.name);
    var pair = pairByName[normalizeShiftAppName_(record.name)];
    var sourceName = pair && pair.from ? pair.from : record.name;
    var prior = saved[normalizeShiftAppName_(sourceName)];
    if (prior) {
      var range = sheet.getRange(record.row, startColumn, 1, width);
      range.setValues([prior.values]);
      range.setBackgrounds([prior.backgrounds]);
      range.setNotes([prior.notes]);
    }
  });
  updateShiftAppCategorySummaries_(sheet, newRecords, dateColumns);
}

function shiftAppColumnLetter_(column) {
  var result = '';
  while (column > 0) {
    var remainder = (column - 1) % 26;
    result = String.fromCharCode(65 + remainder) + result;
    column = Math.floor((column - 1) / 26);
  }
  return result;
}

function updateShiftAppCategorySummaries_(sheet, records, dateColumns) {
  SHIFT_APP.categories.forEach(function(category) {
    var rows = records.filter(function(record) { return record.category === category.id; }).map(function(record) { return record.row; });
    sheet.getRange(category.summaryRow, 3).setValue(rows.length);
    var formulas = dateColumns.map(function(column) {
      if (!rows.length) return '=0';
      var letter = shiftAppColumnLetter_(column);
      var values = '{' + rows.map(function(row) { return letter + row; }).join(';') + '}';
      return '=$C$' + category.summaryRow + '-(' +
        'COUNTIF(' + values + ',$AY$8)+' +
        'COUNTIF(' + values + ',$AZ$8)+' +
        'COUNTIF(' + values + ',$BA$8)+' +
        'COUNTIF(' + values + ',$BB$8))';
    });
    sheet.getRange(category.summaryRow, dateColumns[0], 1, formulas.length).setFormulas([formulas]);
  });
}

function updateShiftAppOwnershipRows_(newRecords, pairs) {
  var ss = SpreadsheetApp.openById(SHIFT_APP.spreadsheetId);
  var owner = ss.getSheetByName(SHIFT_APP.ownershipSheet);
  if (!owner || owner.getLastRow() < 2) return;
  var values = owner.getRange(2, 1, owner.getLastRow() - 1, 7).getValues();
  var rowByName = {};
  newRecords.forEach(function(record) { rowByName[normalizeShiftAppName_(record.name)] = record.row; });
  var renameByOldName = {};
  pairs.forEach(function(pair) {
    if (!pair.from) return;
    var fromKey = normalizeShiftAppName_(pair.from);
    var toKey = normalizeShiftAppName_(pair.to);
    if (fromKey !== toKey) renameByOldName[fromKey] = { name: pair.to, row: rowByName[toKey] };
  });
  values.forEach(function(row) {
    if (row[6] !== '有効') return;
    var oldKey = normalizeShiftAppName_(row[2]);
    var renamed = renameByOldName[oldKey];
    var newRow = renamed ? renamed.row : rowByName[oldKey];
    if (!newRow) { row[6] = '氏名削除済み'; return; }
    if (renamed) row[2] = renamed.name;
    row[4] = String(row[4] || '').replace(/d+$/, String(newRow));
  });
  owner.getRange(2, 1, values.length, 7).setValues(values);
}

function clearPreviousShiftAppRequests_(sheet, memberRow, name, dates) {
  var ss = SpreadsheetApp.openById(SHIFT_APP.spreadsheetId);
  var owner = ss.getSheetByName(SHIFT_APP.ownershipSheet);
  var normalizedName = normalizeShiftAppName_(name);
  var cleared = 0, handled = {};

  if (owner && owner.getLastRow() >= 2) {
    var values = owner.getRange(2, 1, owner.getLastRow() - 1, 7).getDisplayValues();
    var statuses = owner.getRange(2, 7, values.length, 1).getValues();
    values.forEach(function(row, index) {
      if (row[1] !== sheet.getName() || normalizeShiftAppName_(row[2]) !== normalizedName || row[6] !== '有効') return;
      var address = row[4], expected = row[5];
      try {
        var cell = sheet.getRange(address);
        handled[address] = true;
        if (cell.getRow() === memberRow && cell.getDisplayValue() === expected) {
          clearShiftAppConsecutiveNote_(cell);
          cell.clearContent().setBackground(null);
          cleared++;
        }
      } catch (error) {}
      statuses[index][0] = '置換済み';
    });
    owner.getRange(2, 7, statuses.length, 1).setValues(statuses);
  }

  var log = ss.getSheetByName('希望休提出ログ');
  if (log && log.getLastRow() >= 2) {
    var rows = log.getRange(2, 1, log.getLastRow() - 1, 7).getDisplayValues();
    var legacy = {};
    rows.forEach(function(row) {
      if (row[1] !== sheet.getName() || normalizeShiftAppName_(row[2]) !== normalizedName) return;
      var result = row[6] || '';
      dates.labels.forEach(function(label) {
        var marker = label + '：', start = result.indexOf(marker);
        if (start < 0) return;
        var tail = result.substring(start + marker.length), end = tail.indexOf(' を反映');
        if (end >= 0) legacy[shiftAppDateKey_(label)] = tail.substring(0, end);
      });
    });
    Object.keys(legacy).forEach(function(key) {
      var column = dates.columns[key];
      if (!column) return;
      var cell = sheet.getRange(memberRow, column), address = cell.getA1Notation();
      if (!handled[address] && cell.getDisplayValue() === legacy[key]) {
        clearShiftAppConsecutiveNote_(cell);
        cell.clearContent().setBackground(null);
        cleared++;
      }
    });
  }
  return cleared;
}

function recordShiftAppOwnership_(targetSheet, name, written) {
  if (!written.length) return;
  var ss = SpreadsheetApp.openById(SHIFT_APP.spreadsheetId);
  var owner = ss.getSheetByName(SHIFT_APP.ownershipSheet);
  if (!owner) {
    owner = ss.insertSheet(SHIFT_APP.ownershipSheet);
    owner.appendRow(['更新日時','対象タブ','氏名','日付','セル','記入値','状態']);
    owner.setFrozenRows(1);
    owner.hideSheet();
  }
  var now = new Date();
  var rows = written.map(function(item) {
    return [now, targetSheet, name, item.label, item.cell, item.value, '有効'];
  });
  owner.getRange(owner.getLastRow() + 1, 1, rows.length, 7).setValues(rows);
}

function getShiftAppSheet_(targetSheet) {
  var name = targetSheet || getShiftAppDefaultSheetName_();
  if (SHIFT_APP.monthSheets.indexOf(name) < 0) throw new Error('対象月を選び直してください。');
  var sheet = SpreadsheetApp.openById(SHIFT_APP.spreadsheetId).getSheetByName(name);
  if (!sheet) throw new Error('対象シート「' + name + '」が見つかりません。');
  return sheet;
}

function getShiftAppDates_(sheet) {
  var ym = sheet.getName().replace('年', '/').replace('月', '').split('/');
  var year = Number(ym[0]), month = Number(ym[1]);
  if (!year || !month) throw new Error('対象月の設定が見つかりません。');
  var width = sheet.getLastColumn(), found = null, visibleColumns = null;
  for (var r = 1; r <= Math.min(10, sheet.getLastRow()); r++) {
    var values = sheet.getRange(r, 1, 1, width).getValues()[0], items = [], allDateColumns = [];
    values.forEach(function(value, index) {
      if (value instanceof Date) allDateColumns.push(index + 1);
      if (value instanceof Date && value.getFullYear() === year && value.getMonth() + 1 === month) {
        var key = month + '/' + value.getDate();
        items.push({
          key: key,
          label: key + '(' + ['日','月','火','水','木','金','土'][value.getDay()] + ')',
          column: index + 1
        });
      }
    });
    if (items.length >= 20) { found = items; visibleColumns = allDateColumns; break; }
  }
  if (!found) throw new Error('シフト表の日付行を確認できません。');
  var columns = {};
  found.forEach(function(x) { columns[x.key] = x.column; });
  return {
    period: year + '年' + month + '月',
    labels: found.map(function(x) { return x.label; }),
    columns: columns,
    visibleColumns: visibleColumns
  };
}

function shiftAppDateKey_(label) {
  var part = String(label || '').split('(')[0].split('/');
  return part.length === 2 ? Number(part[0]) + '/' + Number(part[1]) : '';
}

function normalizeShiftAppName_(value) {
  return String(value || '').replace(/\s|　/g, '');
}

function normalizeShiftAppTime_(value) {
  var p = String(value || '').split(':');
  return p.length === 2 && p[0] !== '' && p[1] !== '' ? Number(p[0]) + ':' + p[1] : '';
}

function notifyShiftSubmissionToSlack_(name, targetSheet, hasConsecutive, conflicts) {
  var month = String(targetSheet || '').match(/年(\d{1,2})月/);
  var monthLabel = month ? Number(month[1]) + '月' : String(targetSheet || '対象月');
  return sendShiftAppSlackMessage_(buildShiftAppSubmissionSlackText_(name, monthLabel, hasConsecutive, conflicts));
}

function sendShiftAppSlackMessage_(text) {
  try {
    var webhookUrl = String(PropertiesService.getScriptProperties().getProperty(SHIFT_APP_SLACK.webhookProperty) || '').trim();
    if (!webhookUrl) return { ok: false, status: '未設定' };
    if (webhookUrl.indexOf('https://hooks.slack.com/services/') !== 0) {
      return { ok: false, status: '設定エラー（Webhook URL）' };
    }
    var response = UrlFetchApp.fetch(webhookUrl, {
      method: 'post',
      contentType: 'application/json; charset=utf-8',
      payload: JSON.stringify({ text: text }),
      muteHttpExceptions: true
    });
    var code = response.getResponseCode();
    if (code < 200 || code >= 300) return { ok: false, status: '送信失敗（HTTP ' + code + '）' };
    return { ok: true, status: '送信済み' };
  } catch (error) {
    console.error('Slack notification failed: ' + (error && error.message ? error.message : error));
    return { ok: false, status: '送信失敗' };
  }
}

function testShiftAppSlackNotification_() {
  return sendShiftAppSlackMessage_('【動作確認】希望休申請アプリからSlack通知を送信できました。');
}

function appendShiftAppLog_(payload, targetSheet, results, slackStatus) {
  var ss = SpreadsheetApp.openById(SHIFT_APP.spreadsheetId);
  var log = ss.getSheetByName('希望休提出ログ');
  if (!log) {
    log = ss.insertSheet('希望休提出ログ');
    log.appendRow(['提出日時','対象タブ','氏名','希望日','時間指定','備考','反映結果','Slack通知']);
    log.setFrozenRows(1);
  } else if (!log.getRange(1, 8).getDisplayValue()) {
    log.getRange(1, 8).setValue('Slack通知');
  }
  var times = (payload.timeRequests || []).map(function(x) {
    if (!x || !x.date) return '';
    return x.type === 'consecutive' ? x.date + ' 連休制度' : (x.type === 'paid' ? x.date + ' 有給' : x.date + ' ' + (x.start || '') + ' ' + (x.end || ''));
  }).filter(String).join(', ');
  log.appendRow([
    new Date(), targetSheet, payload.name, (payload.leaveDates || []).join(', '),
    times, payload.note || '', results.join(' / '), slackStatus || ''
  ]);
}

// 連休制度の上限は、申請対象月のAS列（指定出勤日数）を毎回確認する。
function shiftAppConsecutiveAllowance_(scheduledDays) {
  var value = Number(scheduledDays);
  return value === 5 ? 3 : (value === 4 ? 2 : (value === 3 ? 1 : 0));
}
function getShiftAppConsecutiveLimits_(sheet) {
  var limits = {};
  var column = getShiftAppScheduledDaysColumn_(sheet);
  var rows = getShiftAppSheetNameRows_(sheet);
  var first = SHIFT_APP.nameSearch.firstRow;
  var last = Math.max(first, Math.min(SHIFT_APP.nameSearch.lastRow, sheet.getLastRow()));
  var values = sheet.getRange(first, column, last - first + 1, 1).getDisplayValues();
  getShiftAppMembersForSheet_(sheet, rows).forEach(function(name) {
    var row = rows[normalizeShiftAppName_(name)];
    limits[name] = shiftAppConsecutiveAllowance_((values[row - first] || [''])[0]);
  });
  return limits;
}
function assertShiftAppConsecutiveLimit_(sheet, row, count) {
  if (!count) return;
  var allowed = shiftAppConsecutiveAllowance_(sheet.getRange(row, getShiftAppScheduledDaysColumn_(sheet)).getDisplayValue());
  if (count > allowed) throw new Error('連休制度はこの月に最大' + allowed + '日まで利用できます。選択した' + count + '日を見直してください。');
}
function buildShiftAppSubmissionSlackText_(name, monthLabel, hasConsecutive, conflicts) {
  var text = String(name || '').trim() + 'さんが、' + monthLabel + 'のシフトを提出しました' + (hasConsecutive ? '\n※連休制度申請あり' : '');
  if (conflicts && conflicts.length) {
    text += '\n※表に記入済みのため反映できなかった日あり（' + conflicts.length + '日）\n' + conflicts.join('\n');
  }
  return text;
}

// 表の既存値と申請値が実質的に違うか（空白・改行の違いは同じとみなす。休みの日に希望休を出すのは問題なし）
function compactShiftAppValue_(value) {
  return String(value || '').replace(/[\s\u3000]+/g, ' ').trim();
}

function isShiftAppConflict_(previous, requested) {
  var a = String(previous || '').replace(/[\s\u3000]+/g, '').replace(/~/g, '～');
  var b = String(requested || '').replace(/[\s\u3000]+/g, '').replace(/~/g, '～');
  if (a === b) return false;
  if (b === SHIFT_APP.leaveMark && a === '休') return false;
  return true;
}

// 外部送信・シート書込をせず、連休制度の境界値と通知文を検証する。
function testShiftAppConsecutiveRules() {
  var tested = 0;
  function check(condition, message) { if (!condition) throw new Error(message); tested++; }
  [[5,3],[4,2],[3,1],[2,0],['',0],['5',3],['4',2],['3',1]].forEach(function(pair) {
    check(shiftAppConsecutiveAllowance_(pair[0]) === pair[1], 'AS対応: ' + pair[0]);
    var sheet = { getRange: function(row, column) { check(column === 45, 'AS列'); return { getDisplayValue: function() { return String(pair[0]); } }; } };
    assertShiftAppConsecutiveLimit_(sheet, 8, pair[1]);
    var rejected = false;
    try { assertShiftAppConsecutiveLimit_(sheet, 8, pair[1] + 1); } catch (error) { rejected = true; }
    check(rejected, '上限超過を拒否: ' + pair[0]);
  });
  check(buildShiftAppSubmissionSlackText_('テスト', '11月', true).endsWith('\n※連休制度申請あり'), '連休制度通知');
  check(buildShiftAppSubmissionSlackText_('テスト', '11月', false).indexOf('※連休制度申請あり') < 0, '通常申請通知');
  ['連休制度', '既存メモ\n連休制度', '既存メモ'].forEach(function(initialNote) {
    var note = initialNote;
    var cell = { getNote: function() { return note; }, setNote: function(value) { note = value; } };
    clearShiftAppConsecutiveNote_(cell);
    check(note === (initialNote === '連休制度' ? '' : '既存メモ'), '再提出時のメモ保持');
  });
  console.log('連休制度の検証: ' + tested + '項目 OK（外部送信・シート書込なし）');
  return { ok: true, tested: tested };
}

function clearShiftAppConsecutiveNote_(cell) {
  var note = cell.getNote();
  var lines = note.split('\n');
  var kept = lines.filter(function(line) { return line !== SHIFT_APP.consecutiveNote; });
  if (kept.length !== lines.length) cell.setNote(kept.join('\n'));
}


// ===== 月ごとの氏名行の特定（2026-12 追加） =====
// 月タブによって氏名の列（B列/C列）や行が異なるため、固定の行番号は使わず、
// 対象月タブに書かれている氏名から本人の行を毎回探す。
function getShiftAppSheetNameRows_(sheet) {
  var cfg = SHIFT_APP.nameSearch;
  var lastRow = Math.min(cfg.lastRow, sheet.getLastRow());
  var rows = {}, duplicated = {};
  if (lastRow < cfg.firstRow) return rows;
  var values = sheet.getRange(cfg.firstRow, 1, lastRow - cfg.firstRow + 1, cfg.maxColumn).getDisplayValues();
  values.forEach(function(line, index) {
    line.forEach(function(value) {
      var key = normalizeShiftAppName_(value);
      if (!key || /^[0-9.]+$/.test(key)) return;
      var row = cfg.firstRow + index;
      if (rows[key] && rows[key] !== row) duplicated[key] = true;
      else rows[key] = row;
    });
  });
  Object.keys(duplicated).forEach(function(key) { delete rows[key]; });
  return rows;
}

function shiftAppMonthIndex_(sheetName) {
  var m = String(sheetName || '').match(/^(\d{4})年(\d{1,2})月$/);
  return m ? Number(m[1]) * 12 + Number(m[2]) : 0;
}

function isShiftAppMemberActiveForMonth_(name, sheetName) {
  var period = SHIFT_APP.memberPeriods[normalizeShiftAppName_(name)];
  if (!period) return true;
  var month = shiftAppMonthIndex_(sheetName);
  if (period.from && month < shiftAppMonthIndex_(period.from)) return false;
  if (period.to && month > shiftAppMonthIndex_(period.to)) return false;
  return true;
}

function getShiftAppMembersForSheet_(sheet, nameRows) {
  var rows = nameRows || getShiftAppSheetNameRows_(sheet);
  return getShiftAppMembers_().filter(function(name) {
    return isShiftAppMemberActiveForMonth_(name, sheet.getName()) && !!rows[normalizeShiftAppName_(name)];
  });
}

function findShiftAppMemberRowInSheet_(sheet, name) {
  var key = normalizeShiftAppName_(name);
  var registered = getShiftAppMembers_().some(function(member) { return normalizeShiftAppName_(member) === key; });
  if (!key || !registered) throw new Error('登録済みの氏名「' + name + '」が見つかりません。');
  if (!isShiftAppMemberActiveForMonth_(name, sheet.getName())) {
    throw new Error(name + 'さんは' + sheet.getName() + 'の申請対象外です。対象月を確認してください。');
  }
  var row = getShiftAppSheetNameRows_(sheet)[key];
  if (!row) throw new Error(sheet.getName() + 'のシフト表に「' + name + '」さんの行がありません。管理者へ連絡してください。');
  return row;
}

function getShiftAppScheduledDaysColumn_(sheet) {
  var width = sheet.getLastColumn();
  var values = sheet.getRange(1, 1, Math.min(10, sheet.getLastRow()), width).getDisplayValues();
  for (var r = 0; r < values.length; r++) {
    for (var c = 0; c < values[r].length; c++) {
      if (String(values[r][c]).trim() === SHIFT_APP.scheduledDaysHeader) return c + 1;
    }
  }
  return SHIFT_APP.scheduledDaysFallbackColumn;
}

// 画面を開いた直後の対象月: 今日（日本時間）の翌月。対象月リストの範囲外なら最初または最後の月。
function getShiftAppDefaultSheetName_(now) {
  var date = now || new Date();
  var ym = (typeof Utilities !== 'undefined')
    ? Utilities.formatDate(date, 'Asia/Tokyo', 'yyyy/M').split('/')
    : [date.getFullYear(), date.getMonth() + 1];
  var target = Number(ym[0]) * 12 + Number(ym[1]) + 1;
  var list = SHIFT_APP.monthSheets;
  for (var i = 0; i < list.length; i++) {
    if (shiftAppMonthIndex_(list[i]) === target) return list[i];
  }
  if (target < shiftAppMonthIndex_(list[0])) return list[0];
  return list[list.length - 1];
}
