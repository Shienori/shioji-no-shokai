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

## MVP

- 固定契約1件の受注
- 積込・航海・揚荷
- ゲーム内時間は現実の6倍速
- オフライン復帰
- 精算と評判変化
- localStorageセーブ
