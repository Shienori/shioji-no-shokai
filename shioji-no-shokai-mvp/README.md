# 潮路の商会

海運経営ゲーム『潮路の商会』のMVP実装です。

## 起動方法

```bash
npm install
npm run dev
```

ブラウザで http://localhost:5173 を開きます。

## 確認コマンド

```bash
npm run build     # 型チェック（tsc、ファイルは出力しない）とビルド
npm test          # tests/**/*.test.mjs をすべて実行（Node の組み込みテストランナー）
npm run test:e2e  # ブラウザでチュートリアル依頼を1周する確認（Playwright）
```

`npm run test:e2e` を初めて動かすときは `npx playwright install chromium` でブラウザを入れてください。
main への PR では、この3つが GitHub Actions（`.github/workflows/ci.yml`）で自動実行されます。

## フォルダ構成（src/）

| フォルダ | 中身 |
|---|---|
| `app/` | 起動と画面の切り替え（`main.tsx`, `App.tsx`, `MainPage.tsx`） |
| `data/` | 固定データ（港・貨物・依頼・船・定数）。`data/map/` に海図JSON |
| `domain/` | ルールと計算（React やストアに依存しない。画面用の文言づくりは置かない）。`time` `map` `weather` `ship` `cargo` `contract` `voyage` `settlement` に分割 |
| `state/` | zustand ストアと状態遷移（受注・時間経過と自動精算・取り消し・到着報告） |
| `persistence/` | セーブの保存・読込・整合検査 |
| `ui/` | 画面部品。`common` `contracts` `voyagePlan` `fleet` `map` `arrival`（到着報告） `styles`。`presenters/` は画面に出す文言・数値の整形（貨物・燃料・時刻・船の状況・位置の言い方・状態名・金額）で、画面の作り直しでも使い回せる |
| `debug/` | デバッグ用の時間送りなど |

依存の向きは `app → ui → state → persistence → domain・data`。`tests/architecture/` のテストで逆向きの import を検出します。
テストも `tests/domain/<区分>/`・`tests/state/`・`tests/ui/` に同じ区切りで置いています。

## いまできること

- 5つの港の依頼板から依頼を選び、航海計画（航路・速力・補油）を確かめて受注する
- 積込・航海・荷揚げは現実の時間で進む（ゲーム内時間は6倍速）。画面を閉じていても進む
- 荷揚げが終わると自動で精算し、到着報告を出す
- 出発前なら依頼を取り消せる（依頼主の評判が下がる）
- 港で燃料を有料で補給する
- localStorage に自動保存

仕様の要点は リポジトリ直下の `HANDOFF.md`、変更履歴は `CHANGELOG.md` にあります。
