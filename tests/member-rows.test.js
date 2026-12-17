// 月ごとに氏名の列・行が異なるシフト表で、本人の行を正しく特定できるかを確認する
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

function sheetFrom(name, nameColumn, rowsByName, extra) {
  const cells = {};
  Object.entries(rowsByName).forEach(([n, r]) => { cells[`${r},${nameColumn}`] = n; });
  Object.entries(extra || {}).forEach(([k, v]) => { cells[k] = v; });
  return {
    getName: () => name,
    getLastRow: () => 60,
    getLastColumn: () => 50,
    getRange(row, col, rows = 1, cols = 1) {
      const grid = () => Array.from({ length: rows }, (_, i) => Array.from({ length: cols }, (_, j) => String(cells[`${row + i},${col + j}`] ?? '')));
      return { getDisplayValues: grid, getDisplayValue: () => grid()[0][0] };
    }
  };
}

const members = ['塚越　涼', '本橋　広美', '長岡　千尋', '森谷　真美', '竹山　朗', '加藤　剛', '小山田　涼子', '深見　桃花'];
const ctx = { console };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(__dirname + '/../gas/AppApi.gs', 'utf8'), ctx);
ctx.getShiftAppMembers_ = () => members.slice();

// 2026年12月: 氏名はB列、規定出勤日数はAR列（44）
const dec = sheetFrom('2026年12月', 2, { '塚越　涼': 8, '長岡　千尋': 26, '深見　桃花': 29, '森谷　真美': 39, '小山田　涼子': 40, '本橋　広美': 48, '竹山　朗': 53, '加藤　剛': 54 },
  { '7,44': '規定出勤日数', '26,44': '5', '30,2': '6', '41,2': '10', '23,2': 'タイミーさん希望人数', '22,2': 'タイミーさん希望人数' });
// 2027年1月: 氏名はC列、規定出勤日数はAS列（45）
const jan = sheetFrom('2027年1月', 3, { '塚越　涼': 8, '長岡　千尋': 26, '深見　桃花': 29, '森谷　真美': 39, '小山田　涼子': 40, '本橋　広美': 48, '竹山　朗': 52, '加藤　剛': 53 },
  { '7,45': '規定出勤日数', '26,45': '5', '40,45': '4', '30,3': '5', '41,3': '9' });
// 2027年2月: 旧レイアウト。小山田・深見桃花の行はまだ無い
const feb = sheetFrom('2027年2月', 3, { '塚越　涼': 8, '本橋　広美': 26, '森谷　真美': 38, '長岡　千尋': 46, '竹山　朗': 50, '加藤　剛': 51 }, { '7,45': '規定出勤日数' });
// 2027年3月: 深見桃花の行があっても対象外にする
const mar = sheetFrom('2027年3月', 3, { '塚越　涼': 8, '深見　桃花': 29, '小山田　涼子': 40 }, {});

const row = (s, n) => ctx.findShiftAppMemberRowInSheet_(s, n);
assert.equal(row(jan, '本橋 広美'), 48);
assert.equal(row(jan, '長岡千尋'), 26);
assert.equal(row(jan, '森谷　真美'), 39);
assert.equal(row(jan, '竹山　朗'), 52);
assert.equal(row(jan, '加藤　剛'), 53);
assert.equal(row(jan, '小山田　涼子'), 40);
assert.equal(row(jan, '深見　桃花'), 29);
assert.equal(row(feb, '本橋　広美'), 26);
assert.equal(row(feb, '長岡　千尋'), 46);
assert.equal(row(dec, '竹山　朗'), 53);
assert.equal(row(dec, '本橋　広美'), 48);

// 期間外・行が無い場合は送信させない（別人の行へ書かない）
assert.throws(() => row(dec, '小山田　涼子'), /申請対象外/);
assert.throws(() => row(dec, '深見　桃花'), /申請対象外/);
assert.throws(() => row(mar, '深見　桃花'), /申請対象外/);
assert.equal(row(mar, '小山田　涼子'), 40);
assert.throws(() => row(feb, '小山田　涼子'), /行がありません/);
assert.throws(() => row(feb, '深見　桃花'), /行がありません/);
assert.throws(() => row(jan, '未登録　太郎'), /登録済みの氏名/);

// 氏名の選択肢は月ごとに出し分ける
const list = (s) => Array.from(ctx.getShiftAppMembersForSheet_(s));
assert.ok(list(jan).includes('小山田　涼子') && list(jan).includes('深見　桃花'));
assert.ok(!list(dec).includes('小山田　涼子') && !list(dec).includes('深見　桃花'));
assert.ok(!list(feb).includes('深見　桃花'));
assert.ok(!list(mar).includes('深見　桃花') && list(mar).includes('小山田　涼子'));

// 連休制度の上限は各月の「規定出勤日数」列から読む
assert.equal(ctx.getShiftAppScheduledDaysColumn_(dec), 44);
assert.equal(ctx.getShiftAppScheduledDaysColumn_(jan), 45);
const limits = ctx.getShiftAppConsecutiveLimits_(jan);
assert.equal(limits['長岡　千尋'], 3);
assert.equal(limits['小山田　涼子'], 2);
assert.equal(ctx.getShiftAppConsecutiveLimits_(dec)['長岡　千尋'], 3);

// 氏名一覧の保存は停止中
ctx.assertShiftAppAdmin_ = () => {};
assert.throws(() => ctx.saveShiftAppMembers('x', []), /停止/);

// 2026-12-09 行追加後の2027年2月・3月（実シートの並び）
const feb2 = sheetFrom('2027年2月', 3, { '塚越　涼': 8, '本橋　広美': 26, '深見　桃花': 29, '森谷　真美': 39, '小山田　涼子': 40, '長岡　千尋': 48, '竹山　朗': 52, '加藤　剛': 53 },
  { '7,45': '規定出勤日数', '30,3': '6', '41,3': '10' });
const mar2 = sheetFrom('2027年3月', 3, { '塚越　涼': 8, '森谷　真美': 38, '小山田　涼子': 39, '長岡　千尋': 47 }, { '7,45': '規定出勤日数', '40,3': '10' });
assert.equal(row(feb2, '深見　桃花'), 29);
assert.equal(row(feb2, '小山田　涼子'), 40);
assert.equal(row(feb2, '長岡　千尋'), 48);
assert.equal(row(mar2, '小山田　涼子'), 39);
assert.throws(() => row(mar2, '深見　桃花'), /申請対象外/);
assert.ok(list(feb2).includes('深見　桃花') && list(feb2).includes('小山田　涼子'));
assert.ok(!list(mar2).includes('深見　桃花') && list(mar2).includes('小山田　涼子'));
assert.equal(ctx.getShiftAppConsecutiveLimits_(feb2)['小山田　涼子'], 0);

// 開いた直後の対象月は翌月
assert.equal(ctx.getShiftAppDefaultSheetName_(new Date(2026, 11, 10)), '2027年1月');
assert.equal(ctx.getShiftAppDefaultSheetName_(new Date(2027, 0, 20)), '2027年2月');
assert.equal(ctx.getShiftAppDefaultSheetName_(new Date(2026, 5, 1)), '2026年9月');
assert.equal(ctx.getShiftAppDefaultSheetName_(new Date(2027, 5, 1)), '2027年3月');

// 表の既存値と申請の食い違い判定
assert.equal(ctx.isShiftAppConflict_('8:15 \n13:15', '8:15 13:15'), false);
assert.equal(ctx.isShiftAppConflict_('希', '10:15～'), true);
assert.equal(ctx.isShiftAppConflict_('8:15 \n13:15', '8:15 12:15'), true);
assert.equal(ctx.isShiftAppConflict_('休', '希'), false);
assert.equal(ctx.isShiftAppConflict_('10:15～', '10:15～'), false);
const slack = ctx.buildShiftAppSubmissionSlackText_('加藤　あずみ', '1月', false, ['1/5(火)（表：希 ／ 申請：10:15～）']);
assert.ok(slack.includes('反映できなかった日あり（1日）') && slack.includes('1/5(火)'));
assert.ok(!ctx.buildShiftAppSubmissionSlackText_('テスト', '1月', false, []).includes('反映できなかった'));

console.log('Member row lookup tests passed');
