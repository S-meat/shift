const assert = require('node:assert/strict');
const fs = require('node:fs');

const html = fs.readFileSync('index.html', 'utf8');
const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);

assert.ok(scripts.length >= 2, 'API接続とアプリ本体のスクリプトが存在すること');
scripts.forEach((code, i) => assert.doesNotThrow(() => new Function(code), `インラインスクリプト${i + 1}に構文エラーがないこと`));
assert.ok(html.includes("var SHIFT_API_URL='https://script.google.com/macros/s/AKfycbzXu3o08Hjjo1KPSPAexQ8lfOjDRh8qz3YbAgbSiw4zUOPnN1dM94saxsCrNsTdB2GA/exec'"), 'APIは既存のデプロイURLを使うこと');
assert.ok(html.includes("Object.defineProperty(window.google.script,'run'"), 'google.script.run 互換の接続を用意すること');
assert.ok(!html.includes('<meta http-equiv="refresh"'), 'Apps Scriptへ転送しないこと');
assert.ok(html.includes('<option value="leave">希望休</option>'), '毎週まとめて設定に希望休の選択肢があること');
assert.ok(html.includes("type==='leave'?{kind:'leave'}"), '選択した曜日へ希望休を一括設定すること');
assert.ok(html.includes('id="saveDraftButton"'), '入力内容を保存するボタンがあること');
assert.ok(html.includes('.saveShiftAppDraft(draftPayload())'), '保存ボタンからサーバー保存を呼び出すこと');
assert.ok(html.includes('.getShiftAppDraft(target,name)'), '氏名と月から保存内容を復元すること');
assert.ok(html.includes('row.dataset.from=entry.from'), '氏名編集前の名前を行に保持すること');
assert.ok(html.includes('return{from:entry.from,to:entry.value'), '変更前後の氏名ペアをサーバーへ送ること');

console.log('Shift app UI syntax checks passed');
