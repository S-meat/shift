# 製造部 1課 ミート 希望休申請アプリ

2026年9月～2027年3月の希望休・時間指定・有給申請アプリです。

## 公開先

- GitHub Pages: https://s-meat.github.io/shift/
- 使い方マニュアル: https://s-meat.github.io/shift/manual.html
- 印刷配布用PDF: https://s-meat.github.io/shift/output/pdf/shift-app-employee-guide.pdf
- Apps Script（API）: https://script.google.com/macros/s/AKfycbzXu3o08Hjjo1KPSPAexQ8lfOjDRh8qz3YbAgbSiw4zUOPnN1dM94saxsCrNsTdB2GA/exec
  - 2026年11月から画面は GitHub Pages に移行。このURLを直接開くと「URLが変わりました」の案内が出て、新しいアプリへ移動できます。

## 操作

- カレンダーの日付を1回タップ: 希望休（シフト表に「希」）
- 日付をすばやく2回タップ: 時間指定・有給のポップアップ
- ポップアップで「有給」を選択: シフト表に「有」
- 時間指定・有給の日を1回タップ: 内容の変更・解除
- 「毎週同じ曜日」: 指定した曜日すべてを希望休、または同じ時間指定へ一括設定
- 「期間をまとめて」: 開始日から終了日まで同じ時間を一括設定
- 入力途中の内容: 端末内へ自動保存。「入力内容を保存」を押すとスプレッドシート側にも保存し、同じ月と氏名を選んだ際に復元
- 再提出: 前回このアプリで反映した値を消し、今回の全内容へ置換
- 月選択: 2026年9月～2027年3月
- ハンバーガーメニュー: 暗証番号で氏名の追加・削除・並び替えを管理し、全月のシフト表へ同期

## 構成

- `index.html`: アプリ本体（GitHub Pages）。冒頭の `google.script.run` 互換の接続部分で Apps Script の API を呼ぶ（読み取り＝JSONP、書き込み＝hidden form + iframe POST）。
- `manual.html`: 実際の申請画面を見ながら操作できる、QRコード・Googleアカウント・ホーム画面追加つきマニュアル。
- `manifest.webmanifest`: iPhone・Androidのホーム画面アイコンとアプリ表示設定。
- `output/manual/`: 公開中のアプリ画面を掲載するための手順書用画像。
- `output/pdf/shift-app-employee-guide.pdf`: 実画面つき4ページ構成のA4印刷用従業員ガイド。
- Slack通知はApps Scriptのスクリプトプロパティ `SHIFT_APP_SLACK_WEBHOOK_URL` に、`#888-シフト確認_休み希望提出` 用のIncoming Webhook URLを設定します。
- `assets/saiboku-logo.png`: 元画像を無加工・無圧縮で配置。
- `gas/`: Apps Script側のソース控え。`WebApp.gs` がAPIの入口（doGet / doPost）と旧URL用の案内ページ、`AppApi.gs` がシフト表の読み書き。
- `tests/app-api.test.js`: 再提出時の置換と有給反映の自動テスト。
- `CLAUDE.md`: Claude Code / Codex向けの引継ぎ。

画面はすべて GitHub Pages で表示し（Apps Script特有の上部の「ユーザー…」表示が出ない）、シフト表への書き込みは Apps Script 側で行います。
