/**
 * 製造部 1課 ミート 希望休申請 — API（画面は GitHub Pages: https://s-meat.github.io/shift/）
 *
 *  GET  ?action=getShiftAppData&args=[...]&callback=fn   … 読み取り（JSONP）
 *  GET  ?action=result&reqId=...&callback=fn             … POST結果の再取得（postMessageが届かない時の保険）
 *  POST request={"reqId":"...","action":"...","args":[...]} … 書き込み（hidden form + iframe）
 *  GET  （パラメータなし）                                 … 旧URL用の「URLが変わりました」案内
 */
var SHIFT_APP_PUBLIC_URL = 'https://s-meat.github.io/shift/';

// 画面から呼べる関数（GET で呼べるのは読み取りだけ）
var SHIFT_APP_API = {
  getShiftAppData: { get: true },
  getShiftAppDraft: { get: true },
  submitShiftAppRequest: { get: false },
  saveShiftAppDraft: { get: false },
  verifyShiftAppAdmin: { get: false },
  saveShiftAppMembers: { get: false }
};

function doGet(e) {
  var p = (e && e.parameter) || {};
  if (!p.action) return shiftAppMovedPage_();

  var body;
  if (p.action === 'result') {
    var cached = p.reqId ? CacheService.getScriptCache().get('shiftApi:' + p.reqId) : null;
    body = cached ? JSON.parse(cached) : { ok: null, pending: true };
  } else {
    var def = SHIFT_APP_API[p.action];
    if (!def || !def.get) {
      body = { ok: false, error: 'この操作は利用できません' };
    } else {
      body = callShiftAppApi_(p.action, parseShiftAppArgs_(p.args));
    }
  }
  return shiftAppJson_(body, p.callback);
}

function doPost(e) {
  var p = (e && e.parameter) || {};
  var req = {};
  var body;
  try {
    req = JSON.parse(p.request || '{}');
    if (!SHIFT_APP_API[req.action]) throw new Error('この操作は利用できません');
    body = callShiftAppApi_(req.action, req.args || []);
  } catch (err) {
    body = { ok: false, error: String((err && err.message) || err) };
  }
  body.reqId = req.reqId || '';
  if (req.reqId) {
    try { CacheService.getScriptCache().put('shiftApi:' + req.reqId, JSON.stringify(body), 600); } catch (ignore) {}
  }
  var msg = JSON.stringify({ shiftApi: body }).replace(/</g, '\\u003c');
  return HtmlService.createHtmlOutput(
    '<script>try{window.top.postMessage(' + msg + ',"*");}catch(e){}</script>'
  );
}

function callShiftAppApi_(action, args) {
  try {
    var fns = {
      getShiftAppData: getShiftAppData,
      getShiftAppDraft: getShiftAppDraft,
      submitShiftAppRequest: submitShiftAppRequest,
      saveShiftAppDraft: saveShiftAppDraft,
      verifyShiftAppAdmin: verifyShiftAppAdmin,
      saveShiftAppMembers: saveShiftAppMembers
    };
    var fn = fns[action];
    if (typeof fn !== 'function') throw new Error('関数が見つかりません：' + action);
    return { ok: true, result: fn.apply(null, args) };
  } catch (err) {
    return { ok: false, error: String((err && err.message) || err) };
  }
}

function parseShiftAppArgs_(text) {
  if (!text) return [];
  try {
    var a = JSON.parse(text);
    return Object.prototype.toString.call(a) === '[object Array]' ? a : [a];
  } catch (e) {
    return [];
  }
}

function shiftAppJson_(body, callback) {
  var json = JSON.stringify(body);
  if (callback && /^[\w.$]+$/.test(callback)) {
    return ContentService.createTextOutput(callback + '(' + json + ')')
      .setMimeType(ContentService.MimeType.JAVASCRIPT);
  }
  return ContentService.createTextOutput(json).setMimeType(ContentService.MimeType.JSON);
}

/** 旧URL（…/exec）を開いた人への案内 */
function shiftAppMovedPage_() {
  var url = SHIFT_APP_PUBLIC_URL;
  var html =
    '<!doctype html><html lang="ja"><head><meta charset="utf-8">' +
    '<meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<style>' +
    'body{margin:0;font-family:-apple-system,BlinkMacSystemFont,"Hiragino Sans","Yu Gothic",sans-serif;color:#151515;background:#fff}' +
    '.box{max-width:420px;margin:12vh auto 0;padding:28px 22px;text-align:center}' +
    '.tag{display:inline-block;font-size:11px;letter-spacing:.12em;font-weight:700;border:1px solid #151515;padding:3px 10px;margin-bottom:16px}' +
    'h1{font-size:20px;margin:0 0 12px}' +
    'p{font-size:14px;line-height:1.8;color:#555;margin:0 0 22px}' +
    'a.btn{display:block;padding:15px;border-radius:6px;background:#151515;color:#fff;font-weight:700;text-decoration:none;font-size:16px}' +
    '.url{margin-top:14px;font-size:12px;color:#777;word-break:break-all}' +
    '</style></head><body><div class="box">' +
    '<span class="tag">お知らせ</span>' +
    '<h1>希望休申請アプリの<br>URLが変わりました</h1>' +
    '<p>下のボタンから新しいアプリを開いてください。<br>ホーム画面に追加している方は、<br>新しいアプリを開いてから追加し直してください。</p>' +
    '<a class="btn" href="' + url + '" target="_top">新しいアプリを開く</a>' +
    '<div class="url">' + url + '</div>' +
    '</div></body></html>';
  return HtmlService.createHtmlOutput(html)
    .setTitle('希望休申請アプリのURLが変わりました')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}
