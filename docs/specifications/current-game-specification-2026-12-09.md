# 潮路の商会：現行ゲーム仕様書

> **注意（2026-12-11）**：この文書は再構成前（2026-12-09、v0.4.6・セーブ v9）の実装を記録したものです。その後の再構成（PR #89〜）でフォルダ構成・報酬式・燃料単価・初期資金・精算方式・港と貨物が変わりました。現在の仕様は `HANDOFF.md`、変更点は `CHANGELOG.md` を見てください。

> **調査サマリー（冒頭まとめ）**
>
> - **調査日**：2026-12-09
> - **対象リポジトリ / ブランチ**：`Shienori/shioji-no-shokai` / `main`
> - **対象コミット**：`02ed614405d4843a652ccad72551291d4fc22156`（2026-11-21 19:55:39 +0200「chore: remove stored repaired chart verification results」）。以下、本文では `@02ed614` と略記する。
> - **アプリ版数**：`0.4.6`（`shioji-no-shokai-mvp/package.json` の `version`）。保存形式版数 `9`。
>
> **確認できたこと（事実）**
> - 型チェック＋本番ビルド（`npm run build`）は成功する。
> - 既存テスト63本のうち **38本成功・25本失敗**（多くは現行仕様に追従していない古い期待値。ただし一部は実際の不具合を示す）。
> - 起動画面・依頼板・船団・海図・受注計画ダイアログ1段目を実ブラウザ（ヘッドレスChromium）で表示確認した。
> - 実コードを直接呼ぶ検証スクリプトで、受注→出港→到着→荷卸→精算の一連を再現した。その結果、次の**最重要の挙動**を確認した。
>   1. **通常の画面操作で受注した航海（確定計画航海）は精算できない。** 精算処理の保存前検査が例外を投げ、所持金・航海メモ・船の状態はいずれも更新されない（§5.9、§7.7、§8.6-R1）。
>   2. **精算に成功した場合でも、次の依頼を受注できない。** 精算後も `activeVoyage` が残り、受注判定が「すでに依頼を受注しています」で拒否する（§5.9、§7.7、§8.6-R2）。
>   3. 燃料切れで帰港した場合だけ、`activeVoyage` が空になり次の受注が可能になる。
>   4. 途中寄港を含む計画で受注すると、**第1寄港港の補油目標（%）まで出発港で無料補給**される（§5.6）。
>
> **確認できなかったこと**
> - 依頼文で指定された既存資料（`reports/…/Shioji_Current_Implementation_Manual.md`、`Shioji_Quick_Reference.md`、`design-docs/…` の各PDF・MD、各レポートPDF）は、**対象コミットにも、全リモートブランチにも、main の全履歴にも存在しなかった**。そのため、それらとの突き合わせは実施できていない（§11 では、リポジトリ内に実在する `HANDOFF.md`・`CHANGELOG.md`・`shioji-no-shokai-mvp/README.md` を代替の比較対象とした）。
> - 本番環境（Vercel 等）の動作、利用者端末に残る実セーブデータの内容。
> - 実機（スマートフォン）での表示とタッチ操作。
>
> **表記の区別**：本文中の記述は原則として**事実**（コードと実行結果で確認したこと）である。推奨・提案は「**【推奨】**」、確定できない事項は「**【未確認】**」と明示する。

---

## 0. 文書の位置づけ

### 0.1 この文書が記録するもの
- `main` ブランチ `@02ed614` 時点で**実装されているゲームの挙動**。理想の仕様や設計意図ではなく、コードが実際に行うことを記録する。
- 特に、既存セーブに影響する領域（保存形式、金額計算、航海計画、港・航路・貨物・船・燃料・精算）を優先して精査した。

### 0.2 対象と調査方法
| 項目 | 内容 |
|---|---|
| 対象コミット | `02ed614405d4843a652ccad72551291d4fc22156` |
| 版数 | `package.json` の `0.4.6`、タグ `v0.4.5` が別に存在 |
| 調査日 | 2026-12-09 |
| 調査環境 | Node.js 22.23.5、npm 10.9.9（CI定義は Node 24 を指定。§2.4） |
| 調査方法 | 全ソース精読、`npm install`→全テスト→`npm run build` 実行、検証スクリプトによるストア直接操作、ヘッドレスChromiumでの画面表示 |
| 作業場所 | リポジトリを `/tmp` 配下に展開したコピー。リポジトリ本体には一切書き込んでいない |

### 0.3 この文書に含まれないもの
- 改善案・新機能の設計（推奨は最小限にとどめ、明示する）。
- 世界観・物語・ビジュアル設計（既存PDF類が入手できなかったため）。
- 本番デプロイ設定（リポジトリ内に Vercel 設定ファイルは無い）。

### 0.4 用語の読み方（初出時の短い説明）
| 用語 | 意味 |
|---|---|
| 実時間 | 端末の時計（`Date.now()`）の時刻。ミリ秒。 |
| 運用時間（operationTime） | 航海中だけ進む「ゲーム内の経過時間」。実時間の6倍速で進む。ミリ秒。 |
| HEX | 六角形のマス。海図の1マス。1マス＝15海里として扱う。 |
| 海里（nm） | 距離の単位。1海里≒1.852km。 |
| ノット（kn） | 速さの単位。1時間に進む海里数。 |
| ロット | 貨物の数量単位。貨物ごとに1ロットの重量・容積が決まっている。 |
| テンプレート | 依頼の「ひな形」。固定データ。 |
| 提示依頼（offer） | テンプレートから生成された、港の依頼板に並ぶ個別の依頼。 |
| 受注契約（acceptedContract） | 受注した時点の契約内容の控え（スナップショット）。 |
| スナップショット | ある時点の値を複製して保存したもの。後で元データが変わっても変わらない。 |
| 確定計画航海（planned voyage） | 3段階の受注計画画面で航路・速力を確定して受注した航海。`voyage.plannedNavigation` を持つ。現行UIの通常経路。 |
| 旧方式航海（legacy voyage） | 確定計画を持たない航海。現行UIからは通常到達しない（§3.2）。旧セーブ向けに処理が残っている。 |
| 前払金（prepayment） | 途中寄港での補油代を受注時に先に支払うお金。 |
| ストア | アプリ全体の状態を1か所で持つ仕組み（Zustand ライブラリ）。 |
| localStorage | ブラウザが端末内に文字列を保存する領域。 |

### 0.5 根拠の書き方
- パスは原則 `shioji-no-shokai-mvp/src/` からの相対パスで書く（例：`state/gameStore.ts:1430-1441`）。リポジトリ直下のファイルは `/` から書く（例：`/HANDOFF.md`）。
- すべて `@02ed614` 時点の行番号である。

---

## 1. ゲーム概要

### 1.1 ゲームの目的（コード上で確認できる範囲）
プレイヤーは海運会社として、港に出ている輸送依頼を受注し、自社船（潮鳴号1隻）で貨物を運び、精算して所持金（G）を増やす。ゲーム内に勝利・敗北条件、目標金額、船購入などの「次の目標」は実装されていない。

### 1.2 プレイヤーが行う一連の操作（現行UIの通常経路）
1. 依頼タブで港を選び、依頼板から依頼を選ぶ。
2. 受注計画ダイアログ（3段階）で、①船を選ぶ ②航路（途中寄港・補油目標・通過地点）と速力を決める ③最終確認して受注を確定する。
3. 船は自動で積込→出港→（途中寄港・補油）→到着→荷卸と進む（実時間で進行、ゲーム内は6倍速）。
4. 荷卸が終わると「精算」が可能になる。
5. 精算で報酬を受け取る。**ただし現行コードでは、手順2で受注した確定計画航海の精算は保存検査で失敗する**（§5.9）。

### 1.3 現在実装済みの機能（事実）
- 4港（セレネ・アルデラ・リゲル・ミラ）、34件の依頼テンプレート（うち1件はチュートリアル固定依頼）。
- 港ごとに3件の提示依頼。1時間ごとの一斉更新と、受注時の補充。
- 新ロット方式の貨物（9品目）と、重量・容積による積載可否判定。
- HEX海図、最短航路探索、通過地点（最大8個）と途中寄港の編集、ルート自動編集。
- 速力3択（節約5kn／標準6kn／全速7kn）。
- 石炭燃料（容量5t、速力の3乗に比例する消費）、風による速度変化、燃料切れ時の無料帰港。
- 途中補油の前払いと、到着時の実費充当・残額返金。出発港での有料補給（120G/t）。
- 風の実況モデルと、7日先までの風予報（的中率80%）。受注時の風予報スナップショット保存。
- 遅延ペナルティ、最低利益保証、航海メモ（航海記録）。
- localStorage への自動保存（毎秒）と、厳格な読込検査。
- デバッグ機能：30分スキップ（旧方式のみ）、次の区切りへ進める（確定計画のみ）、初期化。

### 1.4 未実装・計画中の機能（コードで確認できる範囲）
| 機能 | 状態 | 根拠 |
|---|---|---|
| 複数船・同時航海 | 未実装。状態は `activeVoyage`・`acceptedContract` を1つずつしか持たない | `domain/types.ts:97` |
| 船購入 | 関数のみ存在（2隻目30,000G）。どこからも呼ばれない | `domain/fleetPurchase.ts:4-24`、`state/gameStoreEconomy.ts:65-69`（被参照なし） |
| 評判の変化 | 変化量を計算するが状態に反映しない | `domain/settlement.ts:51`、`state/gameStore.ts:1430-1439` |
| 空荷回航・定期輸送・外洋制限 | コード上に該当処理なし | 全ソース検索で該当なし |
| 航海メモの実到着時刻・ETA差分 | 項目はあるが常に `null` のまま | `state/gameStore.ts:1271-1272`、他に代入箇所なし |

### 1.5 ゲームの核となるループ（コード上の設計）
依頼選択 → 航海計画 → 受注（前払い） → 自動航行（燃料消費・寄港補油） → 到着（前払金の精算・返金） → 荷卸 → 精算（報酬入金） → 次の依頼。
**現行コードでは「精算」と「次の依頼」の2か所でループが途切れる**（§5.9）。

### 根拠
`pages/MainPage.tsx:33-206`、`state/gameStore.ts:779-1471`、`data/*.ts`、検証スクリプト実行結果（§10.5）。

### 未確認事項
- ゲームとしての最終目標（設計資料が入手できず）。

---

## 2. 技術構成

### 2.1 使用技術
| 区分 | 内容（`package.json` 指定 / 調査時に解決された版） |
|---|---|
| UI | React `^18.3.1` / 18.3.1、react-dom `^18.3.0` / 18.3.1 |
| 状態管理 | zustand `^4.5.5` / 4.5.7 |
| ビルド | Vite `^5.4.6` / 5.4.21、@vitejs/plugin-react `^4.3.1` / 4.7.0 |
| 型 | TypeScript `^5.5.4` / 5.9.3（`strict: true`） |
| テスト | 専用フレームワークなし。`node tests/*.test.mjs` を Vite の SSR 読込で実行 |
| Lint | 設定なし（ESLint 等の設定ファイル・依存なし） |

**注意（事実）**：リポジトリに `package-lock.json` が無い。`npm install` のたびに範囲内の最新版が解決されるため、環境ごとに依存の版が変わりうる。

### 2.2 ディレクトリ構成
```
/ (リポジトリ直下)
├─ .github/workflows/   … 17本のCI定義（多くは特定ブランチへのpush時のみ実行）
├─ CHANGELOG.md / HANDOFF.md
├─ docs/l-coast-map-proposal.json … 海図データ（アプリが直接 import する）
├─ scripts/convert-hexer-map.mjs  … 海図変換スクリプト
└─ shioji-no-shokai-mvp/
   ├─ index.html / package.json / tsconfig.json / vite.config.ts / README.md
   ├─ src/
   │  ├─ main.tsx, App.tsx       … 起動、1秒ごとの tick
   │  ├─ pages/MainPage.tsx      … 画面切替の中心
   │  ├─ components/             … 画面部品（contract / fleet / map / settlement / layout / debug）
   │  ├─ data/                   … 固定データ（港・航路・貨物・依頼・船・定数・海図）
   │  ├─ domain/                 … 計算・規則（純粋関数が中心）
   │  ├─ state/                  … ストア、補給、デバッグ時計、ログ
   │  └─ styles/
   └─ tests/                     … 63本の *.test.mjs と helpers
```
`src` は約11,200行（`.ts/.tsx/.css` 合計）。

### 2.3 主要ファイルと役割
| ファイル | 役割 |
|---|---|
| `state/gameStore.ts` | 全状態、tick、受注、精算、依頼更新、保存呼出し（1471行） |
| `domain/save.ts` | 保存・読込・旧データ移行 |
| `domain/plannedSaveValidation.ts` | 確定計画航海の保存・読込時の厳格検査 |
| `domain/confirmedPlanLifecycle.ts` | 確定計画航海の進行、到着、燃料切れ、前払金精算 |
| `domain/plannedVoyage.ts` / `windNavigation.ts` | 区間ごとの航行積分（距離・燃料・時刻） |
| `domain/voyagePlanRoute.ts` / `voyagePlanPrediction.ts` / `autoRefuelPlan.ts` | 航路の組立て、計画値の試算、ルート自動編集 |
| `domain/contractSchedule.ts` / `offeredReward.ts` / `reward.ts` / `settlement.ts` | 依頼生成、報酬、精算額 |
| `domain/contractAcceptance.ts` | 受注可否判定 |
| `domain/shipPerformance.ts` / `windTimeline.ts` / `coastalWind.ts` / `windForecast.ts` | 船速・燃費、風の実況、風予報 |
| `state/portRefuel.ts` | 出発港での有料補給 |
| `data/gameConstants.ts` | 主要定数（倍速、経費率、遅延率、燃料単価、保存版数・キー、初期資金） |

### 2.4 ローカル開発・ビルド・テストコマンド（実行結果つき）
作業ディレクトリは `shioji-no-shokai-mvp/`。

| 目的 | コマンド | 調査時の結果 |
|---|---|---|
| 依存導入 | `npm install --no-audit --no-fund` | 成功（終了コード0）。lockfile 無しのため版は実行時に解決 |
| 開発サーバー | `npm run dev`（= `vite`） | 起動成功（155ms）。`http://localhost:5173` |
| 型チェック＋ビルド | `npm run build`（= `tsc && vite build`） | 成功。154モジュール、JS 376.87kB（gzip 117.85kB）、CSS 25.44kB |
| プレビュー | `npm run preview` | 未実行 |
| テスト | `for s in tests/*.test.mjs; do node "$s"; done` | 63本中 **38成功／25失敗**（§10） |
| Lint | なし | ― |

CI：`.github/workflows/*.yml` は Node 24 で `npm install` → テスト → `npm run build` を行う定義だが、トリガーはほぼ全て**特定の作業ブランチへの push**であり、`main` への push・PR では走らない（例：`voyage-planning-tests.yml` の `on.push.branches`）。

### 2.5 状態管理とデータフロー
```
[固定データ data/*] ──参照──▶ [domain/* 純粋関数] ◀──呼出し── [state/gameStore.ts]
                                                              │  set() で公開
[App.tsx 1秒ごと tick()] ─────────────────────────────────────▶│
[画面操作 MainPage / components] ── acceptContract/settleContract 等 ─▶│
                                                              ▼
                                         persist() → saveGame() → localStorage
```
- **状態の持ち方**：Zustand ストア1個（`useGameStore`）。保存対象は `gameState`（型 `GameState`）。画面用の一時状態 `selectedContractId`・`selectedShipId`・`activeTab` は保存しない（`state/gameStore.ts:77-96, 779-783`）。
- **更新の原則**：各操作は「次の状態を作る → `saveGame()` で保存 → 成功したら `set()` で画面へ公開」の順。保存が例外を投げると公開しない（`state/gameStore.ts:115-129, 816-817, 900-901, 1300-1304, 1441-1442`）。
  - 例外：`selectPort` は保存せず `set()` のみ（次の tick で保存される。`state/gameStore.ts:852-858`）。`resetGame` は保存後に公開するが検査失敗時の扱いは他と同じ（`1460-1470`）。
- **tick（1秒ごと）**：`App.tsx:6-12` が `setInterval(..., 1000)` で `tick()` を呼ぶ。tick は時計更新 → 航海進行 → 船位置同期 → 依頼更新 → **保存** → 公開を毎回行う（`state/gameStore.ts:785-841`）。つまり**通常時は毎秒 localStorage に書き込む**。

### 根拠
`shioji-no-shokai-mvp/package.json`、`tsconfig.json`、`vite.config.ts`、`App.tsx:6-12`、`state/gameStore.ts:77-129, 779-841`、`.github/workflows/voyage-planning-tests.yml`、実行ログ。

### 未確認事項
- 本番ビルドで使われる `VITE_BUILD_NAME` の値（未設定時は `local` と表示。`components/layout/AppHeader.tsx:6`）。
- 本番環境が使う Node / 依存の版。

---

## 3. 画面仕様

### 3.1 起動時の画面
- 初回（保存なし）：依頼タブ、選択港「セレネ港」、所持金 `1000G`。チュートリアル固定依頼＋通常依頼3件の計4件が並ぶ（実画面で確認）。
- 保存ありの場合：保存状態を読み込んで同じ画面構成で表示。
- **保存データが読込検査に失敗した場合、アプリは描画されない。** `loadGame()` はモジュール読込時（`state/gameStore.ts:757`）に try なしで呼ばれ、例外がそのまま上がるため。画面内の「初期化」ボタンにも到達できない（§8.3）。

### 3.2 画面の切替え規則（`pages/MainPage.tsx`）
優先順に評価される。
1. 依頼が選択され、かつ船に動力船以外が含まれる場合 → 旧方式の依頼詳細画面 `ContractDetailScreen`（`MainPage.tsx:182-184`）。
2. 船が選択され、計画ダイアログが閉じている場合 → 船詳細画面 `ShipDetailScreen`（`186-188`）。
3. それ以外 → ヘッダー＋タブ＋タブ内容（`190-205`）。依頼が選択され**全船が動力船**の場合は、その上に受注計画ダイアログ `PlannedContractDetailScreen` をモーダル表示（`78, 204`）。

初期船「潮鳴号」は `kind: "powered"`（動力船）なので、**通常は常に3の受注計画ダイアログが開く**。1の旧方式詳細画面は現行データでは到達しない。

### 3.3 タブ構成
| タブ | 表示名 | 内容 |
|---|---|---|
| `contracts` | 依頼 | 依頼板（`components/contract/ContractBoard.tsx`） |
| `fleet` | 船団 | 船ごとのカード（`components/fleet/FleetPanel.tsx`、`FleetCard.tsx`） |
| `chart` | 海図 | 「現在」「予報」切替の海図（`components/map/WorldMapTab.tsx`） |

タブの下に常時、デバッグボタン3つ（次の区切りへ進める／待ち時間を30分スキップ／初期化）が並ぶ（`MainPage.tsx:200-202`）。

### 3.4 各画面の表示内容と操作
#### 3.4.1 ヘッダー（`components/layout/AppHeader.tsx`）
タイトル、現在時刻（端末の現地時刻、`YYYY/MM/DD（曜）HH:mm`）、`v0.4.6 / <ビルド名>`、所持金 `○○G`。

#### 3.4.2 依頼板（`ContractBoard.tsx`）
- 港タブ4つ（アルデラ／セレネ／リゲル／ミラ。`data/ports.ts` の並び順）。押すと選択中の依頼を解除して港を切替える。
- 「依頼更新 次まで ○時間○分」：`nextRefreshAt - 現在` を分切り上げで表示（`ContractBoard.tsx:27-32`）。
- 進行中の依頼カード：貨物、重量、容積、到着期限、進捗、「到着まで」、ETA。精算可能時は「精算へ」ボタン。
- 固定依頼（チュートリアル）カード：セレネ港選択中かつ未受注のときだけ表示（`MainPage.tsx:55-58`）。
- 依頼カード（`ContractCard.tsx`）：貨物名、発着港、ロット数、重量／容積、受注可否と理由、「航海所要時間／ETA」、到着期限、報酬。
  - **注意（事実）**：カードの「航海所要時間・ETA・到着期限」は、提示依頼に保存された期限ではなく、**テンプレートの `deadlineHours` と航路の `baseVoyageHours` から、表示時刻を起点に毎回計算した値**である（`ContractCard.tsx:25, 46`、`domain/contractSchedule.ts:71-86`）。実際の受注期限 `offer.deadlineAt`（§5.5.4）とは一致しない。受注計画ダイアログ内の到着期限は `offer.deadlineAt` を表示する（`PlannedContractDetailScreen.tsx:161`）。

#### 3.4.3 受注計画ダイアログ（`PlannedContractDetailScreen.tsx`）
3段階。Esc で閉じる（編集があれば破棄確認）。Tab キーはダイアログ内で循環。
| 段階 | 表示 | 次へ進める条件 |
|---|---|---|
| 1. 依頼・船選択 | 受注可否バッジ、依頼主、貨物・数量、距離（報酬算定距離。§5.4.4）、到着期限、必要重量・容積、報酬、船の選択（重量・容積ゲージ） | 受注可能な動力船を選び、燃料残量 > 0 |
| 2. 航海計画 | ルート編集（§3.4.4）、速力（節約・標準・全速）、燃料補給パネル（到着予想時刻、必要燃料、区間ごとの判定、前払金合計、予想返金額、支払い後残高、詳細） | 計画が作れること、速力が節約／標準／全速のいずれか（`79-81`） |
| 3. 最終確認 | 報酬、速力、計画の確認明細（`VoyagePlanConfirmation.tsx`） | 「この計画で受注を確定」（燃料不足時は「燃料不足の警告を確認して受注を確定」） |

- 燃料不足（`hasFuelShortage`）でも受注は**拒否されない**。ボタン文言が変わるだけ（`PlannedContractDetailScreen.tsx:194`）。
- 確定時、ストアが条件を再計算し、署名（§5.8.3）が変わっていれば「条件が変わりました…まだ受注していません」と表示して再確認を求める（`122-126`）。
- 受注成功で「受注・保存が完了しました。」、船団タブへ移動（`MainPage.tsx:169-180`）。

#### 3.4.4 ルート編集（`VoyageRouteEditor.tsx`）
- 初期値は最短ルート（寄港なし・通過地点なし）。
- 海HEXをタップ→通過地点を追加。青丸をドラッグ→移動。港をタップ→途中寄港を追加（補油目標の初期値100%）。
- 途中寄港ごとに補油目標スライダー（0〜100%、1%刻み）と「半載（50%）」「満載（100%）」ボタン、「寄港を削除」。
- 「取り消し」（履歴は最大50件）、「最短ルートへ戻す」、拡大・縮小（1〜4倍）、「全体表示」。
- 「計画距離 ○海里 ／ 最短との差 ○海里」「通過地点 n / 8」を表示。
- 「ルート自動編集」：§5.6.6 の自動案を作り反映。
- 「出発港で補油」：補給パネル（§3.4.6）をモーダル表示。

#### 3.4.5 船団タブ・船カード（`FleetCard.tsx`）
船名、状態（待機中／積込中／航海中／揚荷中／精算待ち）、バッジ（精算可能／到着／燃料少＝残量が容量の20%以下）、行先、現在位置、進捗、到着予想、「精算する」（精算可能時）、「詳細」。

#### 3.4.6 船詳細画面（`ShipDetailScreen.tsx`）と石炭補給（`PortRefuelPanel.tsx`）
- 現在状況（確定計画航海中は `PlannedShipVoyageStatus`）、折りたたみ：依頼と航路／燃料（石炭補給パネル）／船の性能／船の基本情報（旧単位の上限 20／10 も表示）。
- 航海メモ（Voyage Memo）一覧・詳細：航路、積荷、重量、容積、石炭消費量、受注日時、予定ETA、実到着（常に「-」）、ETA差分、燃料切れ記録、精算内訳。
- 石炭補給：目標積載量を 0〜100%（1%刻み）・半載・満載で選び、「この量まで補給（○G）」。

#### 3.4.7 精算画面（`components/settlement/SettlementPage.tsx`）
- 金額：契約報酬、遅延ペナルティ、受取報酬、経費、（あれば）最低利益保証、最終受取額。
- 航海の詳細：航路（**港名ではなく `port_selene → port_aldera` のような内部IDを表示**。`MainPage.tsx:134-136`）、積荷、到着状況。
- 燃料欄：`voyage.fuelNavigation` がある旧方式航海のみ表示。**確定計画航海では表示されない**（`MainPage.tsx:140`、`SettlementPage.tsx:17-19, 124`）。
- 「精算する」押下で `settleContract()` を呼び、続けて完了表示に切替える（`MainPage.tsx:158-161`）。ストアが条件不一致で**早期 return した場合も完了表示になる**。例外が出た場合（確定計画航海の現状。§5.9）は完了表示にならない。

#### 3.4.8 海図タブ（`WorldMapTab.tsx`）
「現在」：ドラッグ・拡大縮小できる海図（`MapViewport.tsx`）。「予報」：航海中なら航路の風予報図、確定計画航海なら計画用の予報図。

### 3.5 画面遷移図
```
[起動]
  └▶ ヘッダー＋タブ
       ├─ 依頼 ──(カード選択)──▶ 受注計画ダイアログ 1 ⇄ 2 ⇄ 3 ──(確定成功)──▶ 船団タブ
       │      └─(精算へ)──▶ 精算画面 ──(精算する)──▶ 完了表示 ──(依頼へ戻る)──▶ 依頼
       ├─ 船団 ──(詳細)──▶ 船詳細画面 ──(戻る)──▶ 船団
       │      └─(精算する)──▶ 精算画面 ──…──▶ 船団
       └─ 海図（現在／予報）
```

### 3.6 操作後の状態変化（要約）
| 操作 | 状態の変化 | 保存 |
|---|---|---|
| 港タブ切替 | `selectedPortId` | 次の tick |
| 受注確定 | 所持金−前払金、船・契約・航海・メモ・提示依頼が更新（§7.2） | 即時 |
| 石炭補給 | 所持金−費用、燃料残量＝目標 | 即時（失敗時は反映しない） |
| 精算 | 所持金＋最終受取額、メモに精算内訳（§7.7）。**確定計画航海では失敗** | 即時 |
| 初期化 | 新規状態で上書き | 即時 |

### 根拠
`pages/MainPage.tsx:33-206`、`components/**`（上記各行）、ヘッドレスChromiumでの表示（起動画面・船団・海図・計画ダイアログ1段目）。

### 未確認事項
- 実機スマートフォンでのドラッグ・ピンチ操作、フォーカス移動の体感。
- 計画ダイアログ2・3段目、精算画面の実ブラウザでのクリック操作（ストア直接操作では確認済み）。

---

## 4. データ仕様

### 4.1 主要な型（`domain/types.ts`）
| 型 | 主な項目 | 保存対象 |
|---|---|---|
| `GameState` | `playerId, currentGameTime, operationTime, lastRealTimeSyncedAt, money, ships[], activeVoyage, acceptedContract, offeredContractIds[], acceptedContractIds[], voyageMemos[], reputations[], tutorialCompleted, selectedPortId, portOffers, nextRefreshAt`（`:97`） | ○ |
| `SaveData` | `version, savedAtRealTime, gameState`（`:98`） | ○（最上位） |
| `Ship` | 識別、`kind`、`role`、旧単位の積載上限、4種の速力、機関名、`currentPortId`、`currentHexId`、`status`、`activeContractId`、`fuel?`（`:90`） | ○ |
| `ShipFuelState` | `fuelType:"coal", capacityTons, remainingTons, referenceSpeedKnots, referenceConsumptionTonsPerVoyageHour`（`:33-39`） | ○ |
| `OfferedContract` | `id, templateId, generatedAt, deadlineAt, timeAllowanceRatio, offeredReward`（`:88`） | ○ |
| `AcceptedContract` | `id, templateId, shipperId, routeId, cargoId, quantity, reward{…}, acceptedAt, deadlineAt, seaForecast?, windForecastSnapshot?, windForecastSnapshotIssue?, cargoLotSnapshot?`（`:89`） | ○ |
| `Voyage` | 段階、各種時刻（運用時間／実時間）、進行位置、`settled`、`fuelNavigation?`、`fuelPrepayment?`、`plannedNavigation?`（`:91-93`） | ○ |
| `PlannedVoyageState` | `modelVersion:"planned-voyage-v1"`、性能・風モデル版、参照ID、`departureRealTime`、`route`、`settings`、`checkpoint`（`domain/plannedVoyageState.ts:11-22`） | ○ |
| `PlannedVoyageCheckpoint` | `schemaVersion:1, currentSectionIndex, processedRealTime, legIndex, distanceIntoLegNm, totalFuelUsedTons, portCalls[]`（`domain/plannedVoyage.ts:20-28`） | ○ |
| `VoyagePortCallRecord` | `sectionIndex, portId, arrivedAtRealTime, arrivalFuelTons, targetPercent, addedFuelTons, departureFuelTons`（`domain/voyagePortCall.ts:4-12`） | ○ |
| `ConfirmedVoyageRoute` | `schemaVersion:1, departurePortId, destinationPortId, sections[{fromPortId,toPortId,waypointHexIds,hexIds,refuelTargetPercent?}]`（`domain/voyagePlanTypes.ts:10-20`） | ○ |
| `FuelPrepayment` | `status:"pending"|"settled"|"refunded", prepaidGold, consumedGold, refundedGold`（`types.ts:65-72`） | ○ |
| `CargoLotSnapshot` | 版、貨物ID・名、単位、荷姿、ロット数、1ロット当たり値、合計重量・容積・価額・荷役時間（`domain/cargoLotUnits.ts:30-42`） | ○ |
| `ContractWindForecastSnapshot` | 版、発表時刻、航路の海HEX、HEXごと96枠の予報（`domain/contractWindForecast.ts:11-17`） | ○ |
| `VoyageMemo` | 番号、ラベル、契約・船、航路・積荷ラベル、受注時刻、予定ETA、実到着、ETA差、精算内訳、燃料消費、燃料切れ記録、貨物スナップショット（`types.ts:95`） | ○ |

### 4.2 固定データと可変データ
| 固定データ（コードに埋め込み） | 可変データ（セーブに入る） |
|---|---|
| 港 `data/ports.ts`、航路 `data/routes.ts`、旧貨物 `data/cargos.ts`、新ロット貨物 `data/cargoLots.ts`、依頼テンプレート `data/contracts.ts`、依頼主 `data/shippers.ts`、初期船 `data/ships.ts`、船設計 `data/shipDesigns.ts`、定数 `data/gameConstants.ts`、海図 `/docs/l-coast-map-proposal.json` | `GameState` 全体（§8.1） |

### 4.3 ID の命名規則と参照関係
| 種類 | 形式 | 例 |
|---|---|---|
| 港 | `port_<名>` | `port_selene` |
| 航路 | `route_<発>_<着>` | `route_selene_aldera` |
| 貨物 | `cargo_<品目>` | `cargo_wheat` |
| 依頼テンプレート | `contract_<港>_<連番>` 等 | `contract_tutorial_001` |
| 依頼主 | `shipper_<名>` | `shipper_mira_salt_guild` |
| 船 | `ship_<名>` | `ship_shionami` |
| 港HEX | `hex_<港ID>` | `hex_port_selene` |
| 海HEX | `hex_sea_q<q>_r<r>`（負数は `m` 接頭） | `hex_sea_q0_rm2`（q=0, r=−2）（`data/hexMap.ts:6-28`） |
| 提示依頼 | `offer_<UUID>_<連番36進>` | 実行時生成（`domain/contractIdentity.ts:4-9`） |
| 受注契約 | `accepted_<UUID>_<連番36進>` | 同上 |
| 航海 | `voyage_<受注契約ID>` | `voyage_accepted_…`（`domain/voyage.ts:60`、`confirmedPlanVoyage.ts:51`） |
| 航海メモ | `V.<2桁>` | `V.01`（`state/gameStore.ts:1257`） |

参照関係：`OfferedContract.templateId → ContractTemplate.id → routeId / cargoId / shipperId`、`AcceptedContract.id ⇔ Ship.activeContractId ⇔ Voyage.contractId ⇔ VoyageMemo.contractId`、`Voyage.shipId → Ship.id`、`PlannedVoyageState.voyageId/shipId/contractId` は同じ値を重複保持し、進行時に一致を検査する（`domain/confirmedPlanNavigation.ts:34-36`）。

### 4.4 固定データの内容
#### 4.4.1 港（`data/ports.ts`、座標は海図JSON）
| ID | 名称 | HEX座標(q,r) | 説明 |
|---|---|---|---|
| port_aldera | アルデラ港 | (0,0) | 王国の中心に位置する大港 |
| port_selene | セレネ港 | (1,−3) | 農業と漁業の港 |
| port_rigel | リゲル港 | (4,−1) | 鉄と武器を扱う工業港 |
| port_mira | ミラ港 | (7,−2) | 白い塩田と市場が広がる交易港 |

#### 4.4.2 海図（`/docs/l-coast-map-proposal.json`、`data/worldMap.ts`、`data/hexMap.ts`）
- メタ：`world_l_coast_v1`「沿岸交易海域」、`hexSpacingNm: 15`。
- 地形88マス（陸34・外洋50・沿岸水域4）。航行可能な海HEX 50（全て `open_sea`、`isNavigable: true`）。港HEX 4。
- 航行可能なのは「海HEX」と「その区間の出発港・到着港HEX」のみ。途中の他港HEXは通過できない（`domain/routePath.ts:22-28`、`voyagePlanRoute.ts:40`）。

#### 4.4.3 航路（`data/routes.ts`）と実距離
| 航路 | 定義上の `distance` | `baseVoyageHours` | 航行距離（海HEX数×15） | 報酬算定距離（§5.4.4） |
|---|---|---|---|---|
| セレネ⇄アルデラ | 30 | 5 | 30 | 45 |
| リゲル→アルデラ／アルデラ→リゲル | 45 | 7.5 | 45 | 60 |
| セレネ→リゲル | 60 | 10 | 60 | 75 |
| アルデラ⇄ミラ | 90 | 15 | 90 | 105 |
| セレネ⇄ミラ | 90 | 15 | 90 | 105 |
| リゲル⇄ミラ | 30 | 5 | 30 | 45 |
- 航路は**片方向ごとの定義**。リゲル→セレネの航路定義は無い（そのため該当テンプレートも無い）。
- `distance` は依頼の期限計算に、`baseVoyageHours` は依頼カード表示と固定依頼の期限計算に使われる（§5.5）。

#### 4.4.4 貨物（新ロット方式、`data/cargoLots.ts`）
| ID | 名称 | 区分 | 1ロット重量t | 1ロット容積m³ | 単価 | 積込/荷卸 ms/ロット（運用時間） | 報酬係数 |
|---|---|---|---|---|---|---|---|
| cargo_wheat | 袋詰め小麦 | normal | 0.50 | 1.00 | 3 | 30,000 | 1.0 |
| cargo_steel | 鋼材 | normal | 2.00 | 0.50 | 7 | 45,000 | 1.3 |
| cargo_silk | 絹布 | valuable | 0.20 | 2.00 | 5 | 40,000 | 0.7 |
| cargo_iron_ore | 鉄鉱石 | normal | 1.00 | 0.50 | 4 | 30,000 | 1.0 |
| cargo_pottery | 陶器 | normal | 0.30 | 1.50 | 7 | 35,000 | 0.8 |
| cargo_timber | 木材 | normal | 0.80 | 2.00 | 2 | 25,000 | 0.8 |
| cargo_wine | ワイン | valuable | 0.50 | 1.00 | 10 | 50,000 | 1.0 |
| cargo_salt | 塩 | normal | 0.50 | 0.80 | 3 | 30,000 | 1.0 |
| cargo_spices | 香辛料 | valuable | 0.20 | 1.00 | 12 | 45,000 | 1.0 |

旧単位の貨物定義（`data/cargos.ts`）も同じIDで残っており、旧契約（`cargoLotSnapshot` を持たない保存済み契約）の計算と、固定依頼の報酬計算に使われる（§5.3.4、§5.5.3）。

#### 4.4.5 依頼テンプレート（`data/contracts.ts`）と、初期船への積載可否
数値は検証スクリプトで `calculateOfferedReward` を直接呼んだ結果（新規生成時の報酬）。

| ID | 難易度 | 発→着 | 貨物 | ロット | 重量t | 容積m³ | 積載 | 新規提示報酬G |
|---|---|---|---|---|---|---|---|---|
| contract_tutorial_001 | normal | セレネ→アルデラ | 小麦 | 10 | 5 | 10 | 可 | （固定依頼は別計算で 2,250。§5.5.3） |
| contract_selene_002 | normal | セレネ→リゲル | 小麦 | 15 | 7.5 | 15 | **不可** | 7,988 |
| contract_selene_003 | normal | セレネ→アルデラ | 絹布 | 4 | 0.8 | 8 | 可 | 1,834 |
| contract_selene_005 | easy | セレネ→アルデラ | 小麦 | 8 | 4 | 8 | 可 | 2,620 |
| contract_aldera_001 | normal | アルデラ→セレネ | 鋼材 | 6 | 12 | 3 | **不可** | 5,109 |
| contract_aldera_002 | normal | アルデラ→リゲル | 絹布 | 3 | 0.6 | 6 | 可 | 1,806 |
| contract_aldera_003 | easy | アルデラ→セレネ | 小麦 | 12 | 6 | 12 | 可 | 3,930 |
| contract_aldera_004 | normal | アルデラ→リゲル | 鋼材 | 4 | 8 | 2 | 可 | 4,472 |
| contract_aldera_005 | hard | アルデラ→セレネ | 絹布 | 5 | 1 | 10 | 可 | 2,293 |
| contract_aldera_006 | normal | アルデラ→リゲル | 陶器 | 2 | 0.6 | 3 | 可 | 1,032 |
| contract_aldera_007 | normal | アルデラ→リゲル | 陶器 | 3 | 0.9 | 4.5 | 可 | 1,548 |
| contract_aldera_008 | normal | アルデラ→セレネ | 陶器 | 4 | 1.2 | 6 | 可 | 1,572 |
| contract_aldera_009 | normal | アルデラ→リゲル | ワイン | 2 | 1 | 2 | 可 | 860 |
| contract_aldera_010 | normal | アルデラ→リゲル | ワイン | 3 | 1.5 | 3 | 可 | 1,290 |
| contract_aldera_011 | normal | アルデラ→セレネ | ワイン | 4 | 2 | 4 | 可 | 1,310 |
| contract_aldera_mira_001 | normal | アルデラ→ミラ | 陶器 | 3 | 0.9 | 4.5 | 可 | 2,655 |
| contract_rigel_001 | normal | リゲル→アルデラ | 鋼材 | 5 | 10 | 2.5 | 可（重量100%→速度×0.9） | 5,590 |
| contract_rigel_002 | hard | リゲル→アルデラ | 鋼材 | 8 | 16 | 4 | **不可** | 8,944 |
| contract_rigel_003 | normal | リゲル→アルデラ | 絹布 | 2 | 0.4 | 4 | 可 | 1,204 |
| contract_rigel_004 | easy | リゲル→アルデラ | 鋼材 | 3 | 6 | 1.5 | 可 | 3,354 |
| contract_rigel_005 | normal | リゲル→アルデラ | 絹布 | 4 | 0.8 | 8 | 可 | 2,408 |
| contract_rigel_006 | normal | リゲル→アルデラ | 鉄鉱石 | 3 | 3 | 1.5 | 可 | 1,290 |
| contract_rigel_007 | normal | リゲル→アルデラ | 鉄鉱石 | 4 | 4 | 2 | 可 | 1,720 |
| contract_rigel_008 | normal | リゲル→アルデラ | 鉄鉱石 | 5 | 5 | 2.5 | 可 | 2,150 |
| contract_rigel_009 | normal | リゲル→アルデラ | 木材 | 4 | 3.2 | 8 | 可 | 2,752 |
| contract_rigel_010 | normal | リゲル→アルデラ | 木材 | 6 | 4.8 | 12 | 可 | 4,128 |
| contract_rigel_011 | normal | リゲル→アルデラ | 木材 | 8 | 6.4 | 16 | **不可** | 5,504 |
| contract_rigel_mira_001 | normal | リゲル→ミラ | 木材 | 4 | 3.2 | 8 | 可 | 2,096 |
| contract_mira_001 | normal | ミラ→リゲル | 塩 | 6 | 3 | 4.8 | 可 | 1,572 |
| contract_mira_002 | normal | ミラ→アルデラ | 塩 | 8 | 4 | 6.4 | 可 | 4,720 |
| contract_mira_003 | normal | ミラ→セレネ | 香辛料 | 3 | 0.6 | 3 | 可 | 2,213 |
| contract_mira_004 | easy | ミラ→リゲル | 香辛料 | 2 | 0.4 | 2 | 可 | 655 |
| contract_mira_005 | hard | ミラ→アルデラ | 香辛料 | 5 | 1 | 5 | 可 | 3,688 |
| contract_selene_mira_001 | normal | セレネ→ミラ | 小麦 | 8 | 4 | 8 | 可 | 5,900 |

- テンプレートの `offeredReward` と `deadlineHours` の値は、**新規提示依頼の報酬・期限には使われない**（報酬は §5.5.2、期限は §5.5.4）。`deadlineHours` は固定依頼の期限と依頼カード表示に使われる。
- 積載「不可」の4件は、提示されても常に受注不可と表示される。

#### 4.4.6 依頼主（`data/shippers.ts`）
セレネ農業組合（`shipper_selene_farmers`）、アルデラ商人会（`shipper_aldera_merchants`）、リゲル製鉄組合（`shipper_rigel_forge`）、ミラ塩商組合（`shipper_mira_salt_guild`）。UIでは「依頼主」と表示。

#### 4.4.7 初期船（`data/ships.ts`、`data/shipDesigns.ts`、`domain/coalFuel.ts`）
| 項目 | 値 | 備考 |
|---|---|---|
| ID / 名称 | `ship_shionami` / 潮鳴号 | |
| 種別 | `powered`（動力船）、`general_cargo` | |
| 速力 | 節約5 / 標準6 / 巡航6 / 最大7 kn | |
| 旧単位の積載上限 | `maxCargoWeight: 20`、`maxCargoVolume: 10` | 旧契約専用。画面では「旧重量単位／旧容積単位」と表示 |
| 新ロット方式の積載上限 | **10t / 12m³** | 船設計 `shionamiDesignV1.cargoCapacity` から取得。`ship_shionami` 以外のIDは上限を取得できず例外（`domain/lotContract.ts:41-48`） |
| 石炭庫 | 容量5t、初期5t（無料） | |
| 燃費基準 | 6kn で 0.2t/航海時間 | |
| 初期位置 | セレネ港、`hex_port_selene`、`docked` | |

### 4.5 データ変更時の影響範囲（事実に基づく分類）
| 変更対象 | 影響 |
|---|---|
| `SAVE_VERSION`・`SAVE_KEY` | 既存セーブが一切読まれなくなる（§8.4） |
| 港ID・航路ID・貨物ID・テンプレートID・HEX座標・海図 | 保存済みの提示依頼・契約・航路・チェックポイントの参照が壊れ、読込検査または進行処理で例外 → 起動不能になりうる |
| 貨物ロット値 | 新規依頼にのみ影響。受注済み契約は `cargoLotSnapshot` を使う。ただしスナップショットの合計値は保存値と再計算値の完全一致を検査する（`domain/lotContract.ts:30-37`） |
| 燃料単価 `FUEL_PRICE_GOLD_PER_TON` | 確定計画航海の保存検査が前払額を再計算して一致を要求するため（`plannedSaveValidation.ts:111-116`）、**航海中セーブが読めなくなる** |
| 船の速力・燃費・倍速 `GAME_TIME_MULTIPLIER` | 保存検査が計画時刻・期限を再計算して比較するため（`plannedSaveValidation.ts:69-85`）、航海中セーブが読めなくなる |
| 風モデル・性能モデルの版文字列 | 版不一致で進行処理が例外（`confirmedPlanNavigation.ts:30-33`、`coalVoyage.ts:71-75`） |

### 根拠
上表の各ファイル・行、および検証スクリプト `fit.mjs` の出力。

### 未確認事項
- 海図JSONの生成元（`scripts/convert-hexer-map.mjs` の入力データ）は確認していない。

---

## 5. ゲームルール仕様

### 5.1 会社・資金
- **初期所持金**：1,000G（`data/gameConstants.ts:9`、`state/gameStore.ts:246`）。
- **通貨**：G。整数で扱う箇所が多いが、型上は `number`。
- **資金が増減する全処理**（全ソースで `money:` を書き換える箇所を確認）：

| # | 処理 | 増減 | 根拠 |
|---|---|---|---|
| 1 | 受注（確定計画・旧方式とも） | −前払金（途中寄港がなければ0） | `state/gameStore.ts:1203-1234, 1280` |
| 2 | 確定計画航海の最終目的港到着 | ＋前払金の未使用分（返金） | `domain/confirmedPlanLifecycle.ts:252-262, 286` |
| 3 | 確定計画航海の燃料切れ | ＋前払金の未使用分（返金） | `domain/confirmedPlanLifecycle.ts:183, 196` |
| 4 | 旧方式航海の燃料切れ | ＋保存済み前払金の未使用分（旧データのみ） | `state/gameStore.ts:586-612, 628` |
| 5 | 精算 | ＋最終受取額 | `state/gameStore.ts:1432` |
| 6 | 出発港での石炭補給 | −補給費用 | `state/portRefuel.ts:51-57` |
| 7 | ストアの `refuelShip` | −補給費用 | `state/gameStore.ts:860-918`（**画面からは呼ばれない**） |
| 8 | 2隻目購入 | −30,000G | `domain/fleetPurchase.ts:6-24`（**どこからも呼ばれない**） |
| 9 | 初期化 | 1,000G に戻す | `state/gameStore.ts:1460-1470` |

- **順序（確定計画航海）**：受注時に前払い → 途中寄港で補油（お金は動かない。記録のみ） → 最終目的港に到着した tick で「途中寄港で買った燃料の実費」を前払金から差し引き、残額を返金 → 荷卸完了後に精算で報酬入金（§5.9）。**燃料代は精算額から差し引かれない**（前払金で清算済み）。
- 所持金がマイナスになる経路は見当たらない（受注・補給とも残高不足で拒否）。

### 5.2 船
- 船は配列 `ships[]` で持つが、初期状態は1隻のみ。航海・契約は `activeVoyage`・`acceptedContract` が1つずつで、**同時航海は不可**（`domain/types.ts:97`、`domain/contractAcceptance.ts:18-20`）。
- **船の状態** `status`：`docked`（待機）→ `loading`（積込）→ `sailing`（航行）→ `unloading`（揚荷。荷卸完了＝`completed` 段階でも `unloading` のまま）→ 精算で `docked`。
- **速力**：受注時に節約・標準・全速のいずれかを選ぶ。ストアは「船の4種の速力値のどれか」と一致する整数のみ許す（`domain/voyageSpeedValidation.ts:12-25`、`state/gameStore.ts:1011-1037`）。計画画面は節約・標準・全速のみ選択可（`PlannedContractDetailScreen.tsx:79-81`）。
- **重荷時の減速**：貨物重量÷船の重量上限 ≥ 0.9 なら速度×0.9（`domain/voyage.ts:15-37`）。新ロット契約の上限は10t。例：鋼材5ロット＝10t → 比率1.0 → ×0.9。
- **積載容積**は速度に影響しない。
- 保存：`ships[]` 全体を `gameState` に含めて保存。

### 5.3 貨物
#### 5.3.1 種類と単位
§4.4.4 の9品目。数量はロット（正の整数）。重量t、容積m³。

#### 5.3.2 受注可否の判定（`domain/contractAcceptance.ts:11-52`、上から順に最初に該当した理由で拒否）
1. 進行中の契約または航海がある → 「すでに依頼を受注しています」（**`activeVoyage` が精算済みでも残っていれば該当**）
2. 選択中の港・船の所在港が出発港と違う → 「船または選択中の港が仕出港と一致しません」
3. 船が `docked` でない → 「船がフリーではありません」
4. 動力船で燃料データ不正 → 「燃料データが未設定または不正です」／残量0 → 「石炭がありません。補給が必要です」
5. 重量または容積が上限超過 → 「必要な貨物重量（t）または貨物容積（m³）が上限を超えています」（浮動小数の許容誤差 `EPSILON×8×max(1,値)`。`domain/lotContract.ts:61-66`）
6. 貨物データ・船上限が取得できない → 「新ロット方式の貨物データ・数量または船の積載上限を確認できません」
7. 固定依頼：受注済みまたは `tutorialCompleted` → 「チュートリアル依頼は受注済みです」
8. 通常依頼：その港の提示一覧に同じ `offerId`・テンプレートが無い → 「この依頼は現在提示されていません」
9. 通常依頼：`offer.deadlineAt` が現在時刻以下 → 「この依頼は到着期限を過ぎています」

#### 5.3.3 受注時のスナップショット
受注時に `cargoLotSnapshot`（1ロット当たり値と合計値）を契約と航海メモの両方に複製保存する（`domain/contractSchedule.ts:111`、`state/gameStore.ts:1141-1154, 1264-1267`）。以後の計算（荷役時間、重量比）は保存スナップショットを使う。

#### 5.3.4 旧単位契約
`acceptedAt` を持ち `cargoLotSnapshot` を持たない契約は「旧契約」とみなし、旧単位の貨物定義と旧単位の船上限（20/10）で計算する（`domain/lotContract.ts:11-14, 50-59`、`domain/voyage.ts:33`）。スナップショットが存在するが壊れている場合は旧単位に**置き換えず**例外にする（`lotContract.ts:16-20`）。

#### 5.3.5 荷役（積込・揚荷）
- 積込時間（運用時間）＝1ロット当たり積込時間×ロット数。実時間ではその1/6。例：小麦10ロット＝300,000ms（5分）→ 実時間50秒。
- 荷卸時間も同様。到着時刻を起点に、運用時間が荷卸完了時刻に達すると `completed`（`domain/voyage.ts:170-186`）。
- 積込中・荷卸中は燃料を消費しない。

### 5.4 港・航路
#### 5.4.1 航路の決め方
- 契約の発着港は固定。実際の航路は HEX 上の**幅優先探索（BFS：隣接マスを近い順に調べて最短手数の経路を見つける方法）**で求める（`domain/hexMap.ts:43-81`）。隣接の探索順は `(+1,0),(−1,0),(0,+1),(0,−1),(+1,−1),(−1,+1)` で、同手数の経路が複数あるときはこの順序で最初に見つかったものになる。
- 通過可能：海HEXと、その区間の出発港・到着港のHEX。

#### 5.4.2 航路編集の制約（`domain/voyagePlanRoute.ts:7-60`）
- 出発港≠目的港。区間数＝途中寄港数＋1。
- 通過地点は航海全体で最大8個、海HEXのみ、同一区間で重複不可、指定順に通過すること。
- 途中寄港：実在の港、出発港・目的港以外、重複不可。補油目標は0〜100の整数。
- 1区間内で同じHEXを再通過する経路は不可（「同一区間で同じHEXを再通過しています」）。
- 区間の内部は海HEXのみ、区間は最低3HEX（港-海-港）。
- 違反時は確定せず、直前の航路を維持してメッセージ表示（`VoyageRouteEditor.tsx:42-46`）。

#### 5.4.3 不通区間・寄港・往復
- 経路が見つからない場合は「指定地点間に経路がありません」で不可。現行海図では4港間すべてに経路がある（検証スクリプトで12方向すべて取得）。
- 途中寄港は「補油のための寄港」のみ。積み下ろしはしない。
- 往復航海の概念はない（1契約＝片道1回）。

#### 5.4.4 距離の2つの定義（**重要**）
| 用途 | 計算 | 根拠 |
|---|---|---|
| 報酬算定距離・計画画面1段目の「距離」 | （最短経路のHEX数−1）×15。**港HEXへの最後の1歩も数える** | `domain/routeDistance.ts:4-17` |
| 実航行距離・計画距離・燃料計算 | 海HEX数×15。港HEXは距離0 | `domain/routeWind.ts:33-63` |
例：セレネ→アルデラの最短経路は `港-海-海-港` の4HEX → 報酬算定45海里、航行30海里。

### 5.5 依頼
#### 5.5.1 提示数・生成・更新
- **提示数**：各港3件（固定依頼は別枠）（`state/gameStore.ts:151-203`）。
- **選び方**：その港発のテンプレート（固定依頼と、残す依頼のテンプレートを除く）から、`normal` 難易度を最低2件（`MIN_NORMAL_CONTRACTS = 2`）優先して無作為に選び、残り枠を他の候補から無作為に埋める。乱数は `Math.random()`（再現性なし）。
- **一斉更新**：`nextRefreshAt` に達した tick で、**全4港の提示を作り直す**（`refreshContractsIfDue`、`state/gameStore.ts:723-755`）。受注中契約のテンプレートが現在の提示に残っていればそれだけ残す。次回は「次の正時」（UNIX時刻を1時間で割った切上げ。UTCの正時＝日本時間でも毎時0分）。
- **受注時の補充**：受注した提示依頼を除き、空いた枠を同じ港の候補で補充。残りの `normal` が2件未満なら不足分を `normal` から優先補充（`state/gameStore.ts:205-236, 1243-1252`）。他港は変わらない。
- **期限切れ**：提示期限を過ぎた依頼は一覧に残るが受注不可（§5.3.2-9）。次の一斉更新で入れ替わる。

#### 5.5.2 報酬（通常依頼：生成時に確定して保存）
`domain/offeredReward.ts:14-31`
```
Q = max(合計重量t, 合計容積m³) × 報酬係数
基準時間h = 報酬算定距離nm ÷ 6
報酬G = round( Q × (20 + 35×基準時間h + 報酬算定距離nm) )
```
- 生成後は `offer.offeredReward` に保存され、表示・受注・精算は保存値を使う。受注時に `acceptedContract.reward.offeredReward` へ複製（`domain/contractSchedule.ts:88-100, 113`）。
- 報酬内訳は `cargoValue = 報酬額`、`voyageDistanceAllowance = 0`、`otherAdjustment = 0` という形で保存される（内訳としての意味は持たない）。

#### 5.5.3 報酬（固定依頼＝チュートリアル）
旧単位の貨物定義と航路定義の `distance` で計算する（`domain/contractSchedule.ts:30-42`、`domain/reward.ts:23-31`）。
```
Q = max(数量×旧1単位重量, 数量×旧1単位容積) × 報酬係数
報酬G = round( Q × (20 + 35×(distance÷6) + distance) )
```
小麦10・distance30 → Q=10 → 10×(20+175+30)＝**2,250G**（画面表示と受注額で一致。実画面・スクリプトで確認）。

#### 5.5.4 期限（到着期限）
- **通常依頼**（生成時に確定、`domain/contractSchedule.ts:44-69`）：
  - 余裕倍率 `timeAllowanceRatio` を難易度別の範囲から一様乱数で選ぶ：hard 1.0〜1.5未満、normal 1.5〜2.5未満、easy 2.5〜3.0（上限含む）。
  - 期限（ゲーム時間h）＝ 航路定義 `distance`÷6 × 余裕倍率 ＋ 1
  - `deadlineAt` ＝ 30分単位に切上げ（生成時刻 ＋ 期限h×3,600,000÷6）。
- **固定依頼**（受注時に計算、`calculateContractSchedule`、`contractSchedule.ts:71-86`）：`deadlineAt` ＝ 30分単位に切上げ（受注時刻 ＋ 16h÷6）。
- 期限は「最終目的港への到着期限」。荷卸完了ではない（§5.9.2）。

#### 5.5.5 受注後の状態変化
§7.2 を参照。

#### 5.5.6 次の依頼への遷移
- 仕様上は「精算後に船が着港先で `docked` になり、その港の依頼を受注」する流れだが、**現行コードでは精算後も `activeVoyage` が残るため受注できない**（§5.9.4、§8.6-R2）。
- 燃料切れで帰港した場合は `activeVoyage` が空になり、出発港で次の受注が可能。

### 5.6 燃料
#### 5.6.1 単位・単価
石炭、t（小数で保持）。単価 120G/t（`data/gameConstants.ts:6`）。支払額・返金額は整数G（切上げ。§6.7）。

#### 5.6.2 消費（航行中のみ）
`domain/shipPerformance.ts:77-89`
```
燃料消費率 t/航海時間 = 0.2 × (0.20 + 0.80 × (選択速力 ÷ 6)^3)
```
- 選択速力（エンジン設定）で決まり、風や積載による実速度の低下は消費率に影響しない。遅くなった分は航行時間が延びて消費が増える。
- 節約5kn：0.13259 t/h、標準6kn：0.2000 t/h、全速7kn：0.29407 t/h。
- 1航海時間＝実時間10分（6倍速）。

#### 5.6.3 出発港での補給（有料、`state/portRefuel.ts`）
- 条件：動力船、燃料データ正常、`docked`、契約なし、`activeVoyage` がその船でない、所在港とHEXが一致。
- 目標積載量（0〜容量）を指定。現在残量より少なくはできない。補給量＝目標−残量、費用＝ceil(補給量×120)。
- 所持金不足なら拒否。保存失敗なら反映しない。
- **注意**：精算後も `activeVoyage.shipId` がその船を指したまま残るため、精算後の補給は「依頼の精算後、港で停泊中に補給できます」で拒否される（`state/portRefuel.ts:24-27`）。受注前（新規開始直後や燃料切れ帰港後）は補給可能。

#### 5.6.4 途中補油・前払い・返金（確定計画航海）
- **前払額**（受注時）＝途中寄港ごとに ceil(容量×目標%÷100×120) の合計（`state/gameStore.ts:423-468`）。「残量0から目標まで買う場合」の最大額。
- 前払額 > 所持金なら受注拒否（`1208-1222`）。
- **途中寄港での補油量**＝max(到着時残量, 容量×目標%) − 到着時残量（`domain/voyagePortCall.ts:14-23`）。お金は動かず、`portCalls` に記録。
- **最終目的港到着時**：実費＝ceil(全寄港の補油量合計×120)。返金＝前払額−実費。`status` を `settled` にし、`consumedGold`・`refundedGold` を保存。実費が前払額を超えると例外（`domain/confirmedPlanLifecycle.ts:16-80`）。
- 前払金が `pending` でない場合は何もしない（**二重返金防止**）。

#### 5.6.5 受注時の無料補給（**重要・事実**）
確定計画で受注すると、`route.sections[0].refuelTargetPercent`（＝**第1途中寄港港での補油目標**）を使って、**出発港で無料補給**する（`domain/freeRefuel.ts:35-42`、`state/gameStore.ts:1156-1164`）。
- 補給後残量＝max(現残量, round(容量×目標%÷10)÷10)（0.1t単位）。費用0G。
- 途中寄港がなければ目標は未定義 → 補給なし。
- 最終確認の燃料試算は**補給前**の残量で計算されるため、画面上「不足」でも、実際は受注時に補給される場合がある。
- 検証例：残量2t、リゲル寄港80%で受注 → 受注直後に残量4t（無料）、前払金480G。到着時に実費317G、返金163G（スクリプトで確認）。

#### 5.6.6 ルート自動編集（`domain/autoRefuelPlan.ts:165-327`）
「全区間で予備20%以上（必要量×1.2以上）」を満たす案を探す。
1. 最短ルート・現残量で全区間充足 → そのまま（「補油なしで…」）。
2. 満タンなら最短で充足 → ルートは変えず「出発港の石炭補給で ○t（○%）以上まで補給してから受注してください」と案内（自動では補給しない）。
3. 途中寄港を1〜3港（港ID順の全順列、最大600通り）で試し、最少寄港数の案から「総距離→補油量→港ID」順で1案を採用。各寄港の目標%は「次区間の必要量×1.2」を満たす最小の整数%。
- 通過地点（手動）は自動案に含まれない（最短経路に戻る）。

#### 5.6.7 燃料切れ
- 航行中に残量が0になる、または途中寄港の補油後も0の場合に発生（`domain/plannedVoyage.ts:131-138`、`domain/windNavigation.ts:98-118`）。
- **確定計画航海**（`domain/confirmedPlanLifecycle.ts:159-212`）：船は**出発港へ瞬時に戻り**、燃料を**満タンに無料補充**、`docked`、契約・航海は消去（`activeVoyage = null`、`acceptedContract = null`）。前払金は「途中寄港で買った分の実費」を差し引いて返金。報酬なし、罰則なし、評判変化なし。航海メモに `fuelDepletionReturn`（発生時刻、停止HEX、HEX内距離、帰港先、消費量、無料補充量）を記録。
- **旧方式航海**（`state/gameStore.ts:558-644`）：同様に出発港へ戻り満タン無料補充。
- `domain/fuelDepletion.ts` の `handleFuelDepletion`（最寄港＝常に `ports[0]`、評判−2、燃料0）は**どこからも呼ばれない**。

#### 5.6.8 保存検査との関係
確定計画航海の保存・読込時に、前払金の整合（`pending` なら未使用、確定後は `consumed+refunded=prepaid`、前払額の再計算一致）、燃料保存則（初期燃料＝現残量＋消費−補油 が0超・容量以下）、寄港時の燃料履歴を検査する（`domain/plannedSaveValidation.ts:90-117`）。

### 5.7 時間・風
#### 5.7.1 実時間とゲーム内時間
- 倍速 `GAME_TIME_MULTIPLIER = 6`（`data/gameConstants.ts:1`）。
- `operationTime`（運用時間）は**航海（`activeVoyage`）がある間だけ**、実経過×6で進む（`state/gameStore.ts:793-799`、`domain/time.ts:5-8`）。オフライン中の経過も次の tick でまとめて反映される。
- 画面の時刻表示は実時間（端末の現地時刻）。

#### 5.7.2 日付・残り時間・ETA・納期
- **計画ETA**（`voyage.forecastEtaRealTime`）：計画値。風・積載を含まず、選択速力で計画距離を進む前提（`domain/voyagePlanPrediction.ts:69-144`）。出港予定＝受注時刻＋積込時間÷6。受注時に固定し、以後変更しない。
- **到着期限（運用時間）** `arrivalDeadlineAt` ＝ 受注時の運用時間 ＋ (deadlineAt − acceptedAt)×6。
- **実到着（運用時間）** `arrivedAt` ＝ 出港時運用時間 ＋ (実到着実時刻 − 出港実時刻)×6。
- **遅延時間** ＝ max(0, (arrivedAt − arrivalDeadlineAt)÷3,600,000)（小数の時間。`domain/voyage.ts:188-191`）。
- 表示の丸め：ETA・期限の多くは1分単位切上げ（`ceilTo1Minute`）。「到着まで」は分切捨て（`formatDuration`）。

#### 5.7.3 風の生成（実況、`domain/windTimeline.ts`、`coastalWind.ts`）
- 2時間ごとの枠（スロット）単位。HEXと枠番号から決定的（同じ入力なら常に同じ値）に生成。
- 背景風：10%無風、20% 2m/s、35% 5m/s、25% 7m/s、10% 10m/s。風向は8方位（45°刻み）。
- 沿岸風：近くの陸（3HEX以内）の向き・距離と、世界時刻（UTC+8固定）の時刻による日変化で加算。背景風が強いほど弱まる。
- モデル版 `wind-v2-coastal-1`。

#### 5.7.4 風予報（`domain/windForecast.ts`、`contractWindForecast.ts`）
- 発表時刻：毎日 世界時刻06:00（＝UTC 22:00、日本時間07:00）。予報期間8日、2時間枠。
- 的中率80%：的中時は風速±2m/s・風向±45°以内（弱風同士は的中扱い）。
- 受注時に、その時点の発表回の予報を**航路の海HEXごとに96枠**保存（`windForecastSnapshot`）。以後再生成しない。読込時に構造が不正なら削除して `windForecastSnapshotIssue: "invalid"` を付ける（旧方式経路のみ）。

#### 5.7.5 風が航海に与える影響（`domain/shipPerformance.ts:25-67`）
```
縦成分 = 風速×cos(風向−針路)  ※風向は「吹いてくる方位」
向かい風 head = max(縦,0)/10、追い風 tail = max(−縦,0)/10、横風 cross = |風速×sin(…)|/10
風係数 = clamp( 1 − 0.20×head² + 0.08×tail² − 0.05×cross², 0.60, 1.08 )
実速力 = 選択速力 × 積載係数(1 または 0.9) × 風係数
```
- 例：10m/s 真向かい→0.80、真追い→1.08、真横→0.95。
- 針路はHEXごとに「次のHEXへの方向」で代表させる。
- 影響するのは**速度（＝所要時間）だけ**。燃料消費率は変わらない（時間が延びた分だけ消費が増える）。航路そのものは変えない。

#### 5.7.6 予報欠落・無風・翌日またぎ
- 無風（0m/s）は風向 `null`、風係数1。
- 実況モデルは常に値を返すため、確定計画航海で「風データなし」（`windUnavailable`）は通常発生しない。【未確認】発生時の画面挙動（状態は `sailing` のまま進まない設計。`domain/plannedVoyage.ts:139`）。
- 2時間枠の境界、日付の境界で特別な処理はない（枠単位で積分を区切るだけ）。

#### 5.7.7 旧方式航海の時間計算（参考）
旧方式は「海況（凪0.6／追い風1.3／向かい風0.8倍）」による予測ETAと、燃料航行（風モデル）による実進行が混在する（`domain/voyage.ts:39-83`、`state/gameStore.ts:548-685`）。現行UIでは新規に作られない。

### 5.8 航海
#### 5.8.1 航海計画の作成
受注計画ダイアログ2段目で、航路（§5.4.2）、速力、途中補油目標を決める。計画値（距離、区間ごとの必要燃料・到着時残量・判定、ETA、前払金、予想返金額）を表示（`VoyagePlanCalculationPanel.tsx`）。

#### 5.8.2 燃料判定（計画値、`domain/voyagePlanPrediction.ts:61-67`）
| 判定 | 条件 | 表示 |
|---|---|---|
| sufficient（充足） | 残量 ≥ 必要量×1.2 | 「計画必要量と20%以上の予備燃料があります」 |
| lowReserve（予備僅少） | 必要量 ≤ 残量 < 必要量×1.2 | 「予備燃料が少なくなっています…」 |
| insufficient（不足） | 残量 < 必要量 | 「目的地までの燃料が足りません」 |
| unreachable | 前区間が不足 | 「前区間不足のため算出不可」 |
比較には相対誤差 `EPSILON×32` を許容。

#### 5.8.3 受注確定時の再検証（`state/gameStore.ts:1069-1129`）
- 最終確認の内容（`ConfirmedPlanReview`）と、確定時点で再計算した内容の**署名**（依頼・船・航路・貨物・速力・1分切上げの期限/出港/ETA・必要燃料・最終残量・各区間判定をJSON化した文字列）を比較。違えば受注せず `reviewRequired` を返す（`domain/confirmedPlanReview.ts:26-49`）。
- 通常依頼では期限 `deadlineAt` の一致も確認。

#### 5.8.4 出発・航行・寄港・着港・揚荷（確定計画航海）
| 段階 | 遷移条件 | 内容 |
|---|---|---|
| loading | 受注直後 | 船は出発港、`status: loading` |
| → sailing | 運用時間 ≥ 積込完了 かつ 実時間 ≥ 出港予定 | `departedAt` 設定 |
| sailing | 毎 tick | 実況の風で区間ごとに積分。距離・燃料・位置を更新 |
| 途中寄港 | 区間の終点港に到着 | 補油（§5.6.4）、次区間へ。滞在時間0 |
| → unloading | 最終区間の終点に到着 | `arrivedAt`、遅延時間、`isOnTime`、前払金の精算・返金 |
| → completed | 運用時間 ≥ 到着＋荷卸時間 | `unloadingCompletedAt`、`completedAtWorldTime` |
- 船の表示位置はチェックポイントの現在HEX（到着後は目的港HEX）。

#### 5.8.5 中断・再開・遅延
- **中断（ユーザー操作）**：受注取消・航海中断の操作は無い。
- **再開**：ブラウザを閉じても、次回起動の最初の tick で経過分をまとめて積分する（チェックポイントから再開）。
- **遅延**：期限を過ぎても航海は続き、精算時に遅延ペナルティ（§6.5）。

#### 5.8.6 航海記録（航海メモ）
受注時に1件追加（番号＝既存件数＋1）。航行中は `fuelConsumedTons` を更新。燃料切れで `fuelDepletionReturn`、精算で `settlement`（報酬・遅延減額・受取報酬・経費・燃料費・保証・最終受取額）を記録。`actualArrivalRealTime`・`etaDiffMinutes` は常に `null`（§1.4）。

### 5.9 精算
#### 5.9.1 開始条件（`state/gameStore.ts:1337-1362`）
`activeVoyage` と `acceptedContract` がある、`settled = false`、`phase = "completed"`。確定計画航海は前払金が `pending` でないこと。画面では「精算へ」「精算する」が `phase === "completed" && !settled` で出る。

#### 5.9.2 計算（`domain/settlement.ts:20-55`、`domain/reward.ts`）
```
遅延ペナルティ = 遅延時間>0 ? floor(提示報酬 × 0.1 × 遅延時間) : 0
受取報酬       = max(0, 提示報酬 − 遅延ペナルティ)
経費           = ceil(受取報酬 × 0)  … 経費率 EXPENSE_RATE = 0
純利益         = 受取報酬 − 経費
最終受取額     = 期限内 かつ 純利益 < 5 なら 5（差額を「最低利益保証」）、それ以外は純利益
```
- 燃料費 `fuelCostGold` は記録用に計算されるだけで、**最終受取額から差し引かない**。確定計画航海は `fuelNavigation` を持たないため燃料費0として記録される。
- 評判変化 ±0.25 は計算されるが**状態に反映しない**。

#### 5.9.3 二重計上・二重控除の防止
- 精算は `settled = true` を見て2回目を拒否（旧方式で2回押しても所持金不変をスクリプトで確認）。
- 前払金の返金は `status !== "pending"` なら行わない。
- 燃料代は前払金で清算し、精算では控除しない（二重控除なし）。

#### 5.9.4 精算後の状態と、**現行コードで確認した不具合的挙動**
精算処理が作る次の状態（`state/gameStore.ts:1380-1439`）：
- 所持金＋最終受取額、`activeVoyage` は `settled: true` にして**残す**、`acceptedContract = null`、船は着港先で `docked`、航海メモに精算内訳。

**R1：確定計画航海は精算できない。** 上記の状態を保存する際、`assertValidPlannedSave` が「`activeVoyage.plannedNavigation` があるのに `acceptedContract` が null」を不正とみなし `Invalid planned save: contract reference` を投げる（`domain/plannedSaveValidation.ts:19-24`）。保存前に例外となるため何も公開されない。現行UIの受注は全て確定計画航海なので、**通常プレイでは一度も精算できない**。
- 再現：検証スクリプト `e2e.mjs`（固定依頼を計画受注→完了→精算）で `SETTLE THREW: Invalid planned save: contract reference`、所持金1000Gのまま、メモの `settlement` は `null`。既存テスト `confirmedPlanStore.test.mjs:60` も同じ例外で失敗。
- 仮に `settled` を残す設計でも、同関数は `voyage.settled === false` を要求する（`plannedSaveValidation.ts:26`）。

**R2：精算できても次の依頼を受注できない。** 旧方式航海では精算は成功するが、`activeVoyage`（`settled: true`）が残るため、受注判定（`contractAcceptance.ts:18-20`）とストア（`state/gameStore.ts:936-943`）が受注を拒否する。再現：`e2e3.mjs` で精算後の判定が「すでに依頼を受注しています」。既存テスト `coalVoyageStore.test.mjs:105`、`voyageMemoCargoPersistence.test.mjs:53` は「精算後 `activeVoyage` が null」を期待して失敗している。
- `activeVoyage` を null にするのは燃料切れ処理のみ（`confirmedPlanLifecycle.ts:197`、`gameStore.ts:629`）。

#### 5.9.5 再読込・再開時
- 完了（未精算）状態で再読込しても、保存検査は通り精算待ちに戻る（`settled=false` のため）。
- 旧方式で精算済みの状態は、再読込後も `activeVoyage.settled=true` のまま残る（スクリプトで確認）。

### 5.10 保存
§8 にまとめる。

### 根拠
各節に記載した行。実行確認：`e2e.mjs`、`e2e2.mjs`、`e2e3.mjs`、`fit.mjs`（§10.5）。

### 未確認事項
- 評判（`reputations`）を将来どう使う設計か（コード上は表示されず変化もしない）。
- `windUnavailable` 発生時の画面表示。

---

## 6. 計算式仕様

### 6.1 報酬計算
§5.5.2（通常）、§5.5.3（固定）。
**計算例（通常）**：絹布4ロット、セレネ→アルデラ。合計0.8t・8m³ → Q=max(0.8,8)×0.7=5.6。報酬算定距離45 → 基準時間7.5h → 20+262.5+45=327.5 → 5.6×327.5=1,834.0 → **1,834G**（実画面の提示と一致）。

### 6.2 距離計算
- 報酬算定：（最短経路HEX数−1）×15（§5.4.4）。
- 航行：海HEX数×15。
- 計画距離（編集後）：各区間の海HEX数×15の合計（`voyagePlanRoute.ts:55`）。

### 6.3 航海時間・ETA
- 計画所要（航海時間h）＝計画距離÷選択速力。実時間＝×60÷6分。
- 計画ETA＝受注時刻＋積込(運用ms)÷6＋計画所要h×3,600,000÷6。
**例**：固定依頼（小麦10ロット、30海里、標準6kn）。積込300,000ms→実50秒。航海5h→実50分。受注01:00:00 UTC → 出港予定01:00:50、計画ETA 01:50:50（スクリプトで確認）。
- 実到着は風で変わる。上例の実行では運用時間5.141h時点で到着（期限内）。

### 6.4 燃料消費・補油費
- 計画必要燃料＝消費率×航海時間。例：上例 0.2×5＝1.0t（スクリプト値1）。
- セレネ→ミラ 90海里、全速7kn：12.857h×0.29407＝3.781t。充足に必要な出発燃料＝×1.2＝4.537t → 自動編集の案内は「4.54t（91%）」（小数第2位切上げ、%は整数切上げ）。
- 出発港補給費＝ceil(補給量t×120)。例：2.6405t → ceil(316.86)＝317G。
- 前払額＝Σceil(容量×目標%÷100×120)。例：容量5t、80% → ceil(480)＝480G。

### 6.5 遅延金
floor(提示報酬×0.1×遅延時間)。遅延時間は小数（分単位以下も含む）。
**例**：報酬2,250G、遅延0.5h → floor(112.5)＝112G。遅延10h以上でペナルティが報酬以上 → 受取0G（期限外なので最低利益保証なし）→ 最終0G。

### 6.6 精算金額
§5.9.2。**例**：期限内、報酬2,250G → 受取2,250、経費0、最終2,250G（旧方式でスクリプト確認：1,000→3,250G）。

### 6.7 丸め規則一覧
| 箇所 | 規則 | 根拠 |
|---|---|---|
| 報酬 | 四捨五入 `Math.round` | `offeredReward.ts:26`、`reward.ts:28-30` |
| 遅延ペナルティ | 切捨て `Math.floor` | `settlement.ts:22` |
| 経費 | 切上げ（率0なので常に0） | `reward.ts:33-35` |
| 前払額・補給費・燃料実費 | 切上げ `Math.ceil`（区間ごと／合計に対して） | `gameStore.ts:458-460`、`portRefuel.ts:40`、`confirmedPlanLifecycle.ts:57-59` |
| 提示依頼の期限 | 30分単位切上げ | `contractSchedule.ts:65`、`time.ts:15-18` |
| ETA・期限の表示 | 1分単位切上げ | `time.ts:20-23` |
| 所要時間表示 | 分切捨て | `time.ts:40-45` |
| 依頼更新までの表示 | 分切上げ | `ContractBoard.tsx:27-32` |
| 受注時無料補給 | 0.1t単位四捨五入（目標tenths） | `freeRefuel.ts:40` |
| 燃料表示（計画） | 小数1桁、0.05t未満は「0.1t未満」 | `freeRefuel.ts:44-48` |
| 燃料表示（補給・貨物） | 小数2桁、0.01未満は「0.01t未満」 | `PortRefuelPanel.tsx`、`cargoPresentation.ts:6-10` |
| 自動編集の補油目標% | 整数切上げ | `autoRefuelPlan.ts:176-177` |
| 精算画面の燃料 | 小数1桁 `toFixed(1)` | `SettlementPage.tsx:129-131` |

### 6.8 境界値の扱い
- 積載上限ちょうど（10t/12m³）は可。浮動小数の誤差は許容（§5.3.2）。
- 重荷判定 0.9 ちょうどで減速（`>=`）。
- 期限ちょうどの到着は期限内（`arrivedAt <= deadline`）。
- 提示期限ちょうどの時刻は受注不可（`deadlineAt <= now` で拒否）。
- 燃料判定は残量＝必要量×1.2 ちょうどで「充足」。
- 燃料残量0の船は受注不可。

### 根拠
各行、検証スクリプト出力。

### 未確認事項
- 浮動小数の累積誤差が長距離航海で境界判定に与える影響（テストは部分的のみ）。

---

## 7. 状態遷移仕様

### 7.1 新規開始時（`state/gameStore.ts:238-268`）
所持金1,000、潮鳴号（セレネ、燃料5t）、航海なし、評判4依頼主すべて0、チュートリアル未完了、選択港セレネ、4港×3件の提示依頼、次回更新＝次の正時。`operationTime = 0`。

### 7.2 依頼受注時（確定計画、`state/gameStore.ts:919-1327`）
検査順：進行中なし → 提示の存在 → テンプレート → 固定依頼の誤用 → 船の存在 → 速力 → 受注可否（§5.3.2）→ 計画の検証・署名（§5.8.3）→ 貨物スナップショット → 無料補給（§5.6.5）→ 航海作成 → 前払額と残高。全て通れば一括で：
- `money −= 前払額`
- 船：`loading`、出発港HEX、`activeContractId` 設定、燃料は無料補給後
- `activeVoyage`（`plannedNavigation`・`fuelPrepayment` 付き）、`acceptedContract`
- 提示依頼の補充、`acceptedContractIds` に受注契約ID追加、航海メモ追加
- 固定依頼なら `tutorialCompleted = true`
- 保存 → 公開。拒否時は状態も保存も変えず、ログに警告（画面には「受注条件を確認してください。受注は成立していません。」）。

### 7.3 航海開始時
§5.8.4 の loading → sailing。

### 7.4 航海中
毎 tick：運用時間更新 → 進行（距離・燃料・位置・メモの消費量）→ 依頼更新判定 → 保存。

### 7.5 寄港時
`portCalls` に記録、燃料を目標まで、次区間へ。所持金は動かない。

### 7.6 着港時
`unloading`、到着時刻・遅延の確定、前払金の精算と返金（所持金増）、船は目的港。

### 7.7 精算時
§5.9.4。**確定計画航海：例外で失敗（状態不変）。旧方式：成功するが `activeVoyage` が残り以後受注不可。**

### 7.8 再読込時
`loadGame()` → 既定状態と合成（`reputations` にミラ追加、`selectedPortId`・`portOffers`・`nextRefreshAt` の欠落を補完。`state/gameStore.ts:757-778`）→ 最初の tick で経過分を進行。オフライン中に依頼更新時刻を過ぎていれば一斉更新。

### 7.9 燃料切れ時
§5.6.7。契約・航海は消え、船は出発港で満タン、次の受注が可能。

### 7.10 エラー・拒否時
| 事象 | 挙動 |
|---|---|
| 受注条件不一致 | 早期 return。状態・保存変化なし。ログ警告 |
| 受注中の例外（保存失敗含む） | 例外を再送出。画面「受注または保存に失敗しました…」 |
| tick 中の例外 | ログ「自動更新失敗（状態は確定しません）」、例外再送出。状態は進まず、次の秒に再試行 |
| 精算中の例外 | ログ「精算失敗」、例外再送出。画面は完了表示にならない |
| 精算条件不一致 | 早期 return。**画面は完了表示になる** |
| 補給拒否 | 理由文言を表示 |
| 読込失敗 | 起動不能（§8.3） |

### 根拠
上記各行。

### 未確認事項
- 例外が React のイベント処理外（`setInterval`）で出たときのブラウザ上の見え方（コンソールのみと推定されるが、実ブラウザでは未確認）。

---

## 8. 保存仕様

### 8.1 セーブデータの構造
- **保存場所**：`localStorage`、キー `shioji-no-shokai:save:v9`（`data/gameConstants.ts:8`）。
- **形式**：JSON 文字列。
```json
{ "version": 9, "savedAtRealTime": <ms>, "gameState": { …GameState全体… } }
```
- `gameState` は §4.1 の全項目。確定計画航海中は `activeVoyage.plannedNavigation`（航路・設定・チェックポイント）、`acceptedContract.windForecastSnapshot`（海HEX×96枠の予報）、`cargoLotSnapshot` を含む。
- デバッグ「次の区切りへ進める」を使うと `gameState.debugClock = { version: 1, offsetMs }` が追加保存される（`state/debugAdvanceBoundary.ts:31-34`）。
- **サイズ実測**：固定依頼（海HEX2）受注直後で約58KB（`e2e.mjs`）。航路が長いほど、航海メモが増えるほど大きくなる。

### 8.2 保存タイミング
| タイミング | 関数 |
|---|---|
| 毎秒の tick | `persist(next, "tick")`（`gameStore.ts:816`） |
| 受注確定 | `gameStore.ts:1300` |
| 精算 | `gameStore.ts:1441` |
| 出発港補給 | `state/portRefuel.ts:58` |
| ストア `refuelShip`（画面未使用） | `gameStore.ts:900` |
| 初期化 | `gameStore.ts:1463` |
| デバッグ：次の区切り | `state/debugAdvanceBoundary.ts:34` |
| デバッグ：30分スキップ | 直接保存しない。内部で tick を呼ぶため tick 経由で保存 |
`saveGame()` は保存前に必ず `assertValidPlannedSave()` を通す（`domain/save.ts:104-108`）。

### 8.3 読込検査（`domain/save.ts:110-133`）
1. キーが無い → 新規開始。
2. JSON 解析失敗 → 例外「保存データを解析できません。既存データを保護するため読込を停止しました。」
3. `version !== 9`、`gameState` 欠落、`savedAtRealTime` が数値でない → 例外「保存形式を確認できません…」
4. `activeVoyage.plannedNavigation` がある → **移行なし**で `assertValidPlannedSave`（§8.3.1）。失敗は例外。
5. それ以外 → 旧データ移行（魚関連の削除済み依頼の除去、提示依頼のID形式移行、旧海況航海の欠落項目補完、風予報スナップショットの構造検査、潮鳴号の燃料初期化）。失敗は例外「保存内容を確認できません…」。
- **例外はモジュール読込時に発生するため、アプリが描画されない**（`state/gameStore.ts:757`）。localStorage を手動で消す以外に復旧手段は無い。
- 旧キー（v7 等）は読まず、削除もしない（`save.ts:111` のコメント）。

#### 8.3.1 確定計画航海の検査項目（`domain/plannedSaveValidation.ts:18-118`）
契約参照の一致、`phase` と `settled === false`、進行モデルの整合、貨物スナップショット、航路の端点・再構築一致（HEX順まで完全一致）、チェックポイントが検査中に進まないこと、寄港記録が出港後であること、段階と進行の整合、重複保持項目の一致、時計、積込段階の初期チェックポイント、船の位置と状態、積載係数、計画時刻（出港・ETA）の再計算一致、期限の再計算一致、到着・完了時刻の再計算一致、進行中メモがちょうど1件、燃料保存則、寄港時燃料の単調性、前払金の状態と金額の再計算一致。

### 8.4 バージョン管理
- 版数は `SAVE_VERSION = 9` の1つのみ。移行は「旧方式航海用の項目補完」だけで、**版数間の移行処理は無い**（v8以前は読まない）。
- 確定計画の各構造は内部版（`planned-voyage-v1`、`schemaVersion: 1`、`ship-performance-v1`、`wind-v2-coastal-1`、`wind-forecast-v1`、`cargo-lot-v1`、`coal-fuel-v1`）を持ち、不一致は例外。

### 8.5 既存セーブへの影響
- 保存検査は「保存値」と「現行コード・現行固定データで再計算した値」の完全一致を多数要求する。そのため、**計算式・定数・固定データの変更は、航海中の既存セーブを読めなくする**可能性が高い（§4.5）。
- 航海していない（`activeVoyage` が null）セーブは、提示依頼のテンプレートIDや港IDが有効なら読める。提示依頼の `templateId` が消えると、画面描画時に例外（`getContractTemplateById`）。

### 8.6 危険度分類
| ID | 危険度 | 内容 | なぜ危険か | 検証方法 |
|---|---|---|---|---|
| R1 | **最重要** | 確定計画航海の精算が保存検査で必ず失敗 | 通常プレイで報酬を一度も受け取れない。所持金・メモが更新されず、プレイヤーは先へ進めない | `e2e.mjs` 手順（固定依頼を確定計画で受注→完了まで tick→`settleContract()`）で例外と状態不変を確認。テスト `confirmedPlanStore.test.mjs` |
| R2 | **最重要** | 精算後も `activeVoyage` が残り、次の受注・補給が不可 | 1航海でゲームが止まる。精算済みセーブが固定化される | `e2e3.mjs`（旧方式で受注→精算→次の依頼を判定）。テスト `coalVoyageStore`、`voyageMemoCargoPersistence` |
| R3 | **最重要** | 読込検査の失敗でアプリが起動しない | 1か所の不整合で全データにアクセス不能。画面から初期化もできない | 保存JSONの任意項目（例：前払額）を1変えて再読込 |
| R4 | **最重要** | 定数・固定データ変更で航海中セーブが読めなくなる | §4.5。更新リリースで利用者のセーブが起動不能になる | 変更前のコードで航海中セーブを作成→変更後コードで `loadGame()` |
| R5 | 高 | 受注時に第1寄港港の目標%まで出発港で無料補給 | 経済バランス・燃料保存則の意図と異なる可能性。表示（補給前の試算）と実際が食い違う | `e2e2.mjs`（残量2t、寄港80%で受注→残量4t、費用0） |
| R6 | 高 | 報酬算定距離（港HEX含む）と航行距離（海HEXのみ）が異なる | 報酬・表示距離と実航海が一致しない | §5.4.4 の比較 |
| R7 | 中 | 依頼カードの期限・ETAが実際の提示期限と異なる | 表示を信じた判断を誤らせる | 同一依頼でカードと計画ダイアログ1段目の期限を比較 |
| R8 | 中 | 毎秒の localStorage 書込み（数十KB） | 端末負荷、保存容量（一般に約5MB）への到達 | 長時間プレイ後のセーブサイズ計測 |
| R9 | 中 | 評判が変化しない・経費率0・最低保証5G | HANDOFF の記述と異なる（§11） | 精算前後の `reputations` 比較 |
| R10 | 低 | `debugClock` が本番セーブに混入しうる | デバッグボタンが本番UIに常時表示 | 「次の区切りへ進める」使用後の保存JSON確認 |

### 8.7 変更前の必須確認事項（【推奨】）
1. 変更が `SAVE_VERSION`・保存構造・固定データ・定数・計算式のどれに触れるかを分類する。
2. 航海中（loading／sailing／途中寄港後／unloading／completed）と非航海中の各セーブを変更前コードで作り、変更後コードで `loadGame()` が通るか確かめる。
3. 精算・燃料切れ・再読込・二重押下で、所持金・メモ・前払金が一度だけ動くことを確かめる。
4. 失敗しているテスト25本のうち、変更領域に関わるものの期待値が現行仕様と一致しているか先に判断する。

### 根拠
`domain/save.ts`、`domain/plannedSaveValidation.ts`、`data/gameConstants.ts`、`state/gameStore.ts`（上記各行）、検証スクリプト。

### 未確認事項
- 本番利用者の実セーブが v9 か、航海中か、`debugClock` を含むか。
- localStorage 容量超過時の挙動（`setItem` 例外→保存失敗として扱われる設計だが未検証）。

---

## 9. UI仕様

### 9.1 表示項目
§3.4 の通り。主要な表示文言は以下。
- 船状態：待機中／積込中／航海中／揚荷中／精算待ち／確認不可。
- バッジ：受注可能／受注不可：理由、精算可能、到着、燃料少。
- 燃料判定：充足／予備燃料僅少／不足／前区間不足のため算出不可。

### 9.2 操作可能な要素
タブ、港タブ、依頼カード、計画ダイアログ（船選択、ルート編集、速力、時刻を更新、次へ／戻る／確定／閉じる）、石炭補給（半載・満載・スライダー・補給）、船詳細、航海メモ、精算、海図（現在／予報、ドラッグ、拡大縮小）、デバッグ3ボタン。

### 9.3 表示更新のタイミング
- ストアの `gameState` が tick（1秒）で置き換わるたびに再描画。
- 依頼カードの期限・ETA・受注可否は描画のたびに現在時刻から再計算（§3.4.2）。
- 計画ダイアログの試算は「時刻を更新」または船・速力・航路の変更で再計算。最終確認の内容は確定時に再検証。

### 9.4 エラー・警告・拒否メッセージ（主なもの）
| 場面 | 文言 |
|---|---|
| 受注可否 | §5.3.2 の各理由 |
| 計画ダイアログ | 「報酬を確認できないため受注できません。」「最終確認を作成できません。…」「条件が変わりました。…まだ受注していません。」「受注条件を確認してください。受注は成立していません。」「受注または保存に失敗しました。…」 |
| ルート編集 | 「ウェイポイントは航海全体で8個までです。」「途中寄港先が不正または重複しています。」「補油目標は0から100の整数で指定してください。」「指定地点間に経路がありません。」「同一区間で同じHEXを再通過しています。…」「ウェイポイントの通過順が指定順と一致しません。」「出発港と最終目的港は固定です。」 |
| 補給 | 「依頼の精算後、港で停泊中に補給できます」「現在残量より少なくできません。…」「石炭は満載です」「所持金が足りません。必要額 ○G」「保存できなかったため補給していません。…」 |
| 依頼板 | 「進行中依頼の貨物データを確認できません。旧単位へ置き換えず、保存データを保持しています。」 |
| デバッグ | 「確定計画の航海中は旧方式の30分スキップを使用できません。…」「進行中の確定計画航海がありません。」 |
| 読込 | §8.3 の3種（画面には出ない。起動不能） |

### 9.5 レスポンシブ対応
- 画面全体を `.phone` コンテナで縦長レイアウト。メディアクエリは2か所のみ：`styles/voyagePlanFlow.css:80`（600px以下）、`components/fleet/FleetCard.css:137`（480px以下）。
- ルート編集の海図は拡大時に横スクロール（`VoyageRouteEditor.tsx:153-154`）。
- 幅420pxでの表示を確認（起動画面・計画ダイアログ1段目）。

### 9.6 アクセシビリティ上の現状（事実）
- 計画ダイアログ：`role="dialog"`、`aria-modal`、見出し連結、Tab 循環、Esc で閉じる、背景に `inert` と `aria-hidden`（`MainPage.tsx:81-86`、`PlannedContractDetailScreen.tsx:135-143`）。
- 状態メッセージに `role="status"`・`aria-live="polite"`、警告に `role="alert"`。
- ルート編集の各HEXは `role="button"`・`tabIndex=0`・Enter/Space で選択可。ただし海HEXの読み上げ名は内部ID（例「通過地点を追加 hex_sea_q0_rm2」）。
- 精算画面の航路は内部ID表示（§3.4.7）。
- 船団見出しは英語「Fleet」、航海メモ見出しは「Voyage Memo」。

### 根拠
上記各ファイル・行、実画面表示。

### 未確認事項
- スクリーンリーダー実機での読み上げ順。
- 色のコントラスト比。

---

## 10. テスト仕様

### 10.1 実行方法と結果
`shioji-no-shokai-mvp/` で `for s in tests/*.test.mjs; do timeout 180s node "$s"; done`。各テストは Vite の SSR 読込で TypeScript を直接読み、多くは `localStorage` と `Date.now` を差し替えて実行する。
**結果：63本中 成功38・失敗25**（Node 22.23.5、`@02ed614`）。

### 10.2 既存テスト一覧（目的と結果）
失敗の分類：**A＝現行仕様に追従していない古い期待値**、**B＝現行コードの不具合的挙動を検出**、**C＝テスト環境の不備（localStorage 未設定で読込失敗）**。分類はテストの失敗行とコードを照合して判断した。

| テスト | 主な目的 | 結果 | 分類・失敗理由 |
|---|---|---|---|
| cargoLotUnits | ロット合計計算・検証 | 成功 | |
| cargoPresentation | 貨物表示ラベル | 成功 | |
| coalVoyageStore | 旧方式燃料航海のストア処理 | 失敗 | B：精算後 `activeVoyage` が null を期待（:105） |
| coastalWindTimeline | 沿岸風モデル | 成功 | |
| confirmedPlanAcceptance | 確定計画の受注・再確認 | 失敗 | A：保存版8前提、燃料容量100t等の前提で受注が拒否される（:28） |
| confirmedPlanLifecycle | 確定計画の進行 | 失敗 | A：前払い導入前の「所持金1000のまま」を期待（:48） |
| confirmedPlanNavigation | 計画航行アダプタ | 成功 | |
| confirmedPlanStore | 計画航海の tick・精算・保存失敗 | 失敗 | **B：精算で `Invalid planned save: contract reference`（:60）** |
| confirmedPlanVoyage | 計画航海の生成 | 成功 | |
| contractAcceptanceStore | 受注のストア処理 | 成功 | |
| contractDifficultySchedule | 難易度別期限 | 失敗 | A：旧報酬額を期待（6450≠80） |
| contractIdentity | ID生成・参照 | 成功 | |
| contractWindForecastSnapshot | 受注時風予報保存 | 失敗 | A：旧報酬額を期待（630≠40） |
| contractWindPreview | 風予報プレビュー | 成功 | |
| debugVoyageBoundary | 次の区切り探索 | 失敗 | A：前払い導入前の所持金を期待 |
| departureFreeRefuelAcceptance | 受注時無料補給の補助関数 | 成功 | （結合・再読込は未テストと明記） |
| fleetCargoPresentation | 船団の貨物表示 | 失敗 | A：旧表示文言 |
| freeRefuel | 無料補給計算 | 成功 | |
| lotContractAcceptance | ロット契約の受注 | 成功 | |
| mapPresentationRefactor | 地図表示の互換 | 成功 | |
| miraTrade | ミラ交易データ | 成功 | |
| normalOfferReplenishment | 受注時の補充 | 失敗 | 【未確認】補充後件数2≠3（:63）。原因は特定していない |
| normalOfferReward | 通常依頼の報酬 | 成功 | |
| numericWindDisplay | 数値風表示 | 成功 | |
| planSpeedSelector | 速力選択表示 | 失敗 | A：旧表示「ECO · 6ノット」 |
| planWeather | 計画の気象表示 | 成功 | |
| plannedDebugSkipGuard | 計画航海中の30分スキップ禁止 | 成功 | |
| plannedFleetPresentation | 計画航海の船団表示 | 失敗 | A：旧表示「航路距離の進捗」 |
| plannedSaveValidation | 計画セーブ検査 | 失敗 | A：保存版8を期待 |
| plannedShipPresentation | 船詳細の計画表示 | 成功 | |
| plannedVoyage | 区間航行積分 | 成功 | |
| plannedVoyageState | 計画状態の生成 | 成功 | |
| portRefuel | 港補給 | 失敗 | A：無料補給時代の期待（所持金不変） |
| portRefuelTargets | 補給目標 | 失敗 | A：同上 |
| requesterDisplay | 依頼主表示 | 失敗 | A：依頼主の説明文が詳細画面に出ることを期待 |
| routeWeatherView | 航路気象表示 | 成功 | |
| shipDesigns | 船設計データ | 成功 | |
| shipPerformance | 速度・燃費式 | 成功 | |
| shipSpeedValidationBaseline | 速力検証の基準 | 失敗 | A：旧仕様（巡航〜最大の範囲）前提 |
| unifiedOfferedReward | 報酬計算の統一 | 成功 | |
| voyageMemoCargoPersistence | メモの貨物保存 | 失敗 | B：精算後 `activeVoyage` が null を期待（:53） |
| voyageMemoSelectionBaseline | メモ選択 | 失敗 | A/B 混在の可能性。【未確認】 |
| voyagePlanConfirmationRendering | 最終確認表示 | 失敗 | C：`localStorage is not defined` |
| voyagePlanFlow | 3段階フロー | 失敗 | C：同上 |
| voyagePlanIntegration | 計画統合 | 失敗 | C：同上 |
| voyagePlanPrediction | 計画値試算 | 成功 | |
| voyagePlanRoute | 航路組立て | 成功 | |
| voyagePlanSummary | 計画要約表示 | 成功 | |
| voyageRouteEditorRendering | ルート編集表示 | 成功 | |
| voyageSpeedSelection | 速力選択 | 失敗 | A：旧速力検証前提 |
| voyageSpeedValidation | 速力検証関数 | 失敗 | A：旧仕様（巡航〜最大の範囲を許可）前提 |
| voyageTimeDisplayRendering | 時刻表示 | 失敗 | A：旧表示 |
| voyageTimePresentation | 時刻表示モデル | 成功 | |
| windForecastAccuracy / Generation / Integration / Map / MapRendering / Timeline | 風予報 | 成功 | |
| windNavigation / windVoyagePrediction | 風航行 | 成功 | |
| worldMapIntegration | 海図統合 | 失敗 | A：保存版8を期待 |
| worldPlanForecast | 全海域予報 | 成功 | |

### 10.3 テストされていない重要領域
- 確定計画航海の**精算成功**と、精算後の次受注（現状は失敗する。テストが失敗のまま放置）。
- 受注時無料補給の**ストア結合**と再読込（テスト自身が未テストと明記）。
- 依頼カードの期限表示と実期限の一致。
- 報酬算定距離と航行距離の関係。
- 読込失敗時の画面挙動（起動不能）。
- 長期プレイでのセーブサイズ。
- 実ブラウザでのクリック・ドラッグ（多くのテストが「ブラウザ操作は未検証」と明記）。

### 10.4 推奨する追加テスト（【推奨】）
1. 固定依頼を確定計画で受注→完了→精算→所持金・メモ・`activeVoyage`・船状態を検証→同港の通常依頼を受注できること。
2. 精算の二重押下、精算直後の再読込。
3. 途中寄港あり受注での出発燃料・前払金・返金・保存検査の整合。
4. 読込失敗時に既存データを壊さず、利用者が状況を知れること。
5. 失敗中の A 分類テストを、現行仕様に合わせて期待値を更新するか削除するかの判断。

### 10.5 検証スクリプト（本調査で作成、リポジトリ外 `/tmp/spec-scripts/`）
| スクリプト | 内容 | 主な結果 |
|---|---|---|
| `e2e.mjs` | 新規状態、全港の提示依頼、港間距離、固定依頼を確定計画で受注→完了→精算 | 精算で例外、状態不変 |
| `e2e2.mjs` | 残量2t・リゲル寄港80%・全速で受注→完了、自動編集2例 | 無料補給2→4t、前払480、実費317、返金163 |
| `e2e3.mjs` | 旧方式で受注→完了→精算→次受注判定→再読込→二重精算 | 精算成功（1000→3250G）、次受注不可、二重精算なし |
| `fit.mjs` | 全テンプレートの積載可否と新規報酬 | §4.4.5 の表 |
| `shot.cjs` | 開発サーバーをヘッドレスChromiumで表示 | 起動画面・船団・海図・計画1段目を確認 |

### 10.6 手動確認手順（期待結果は現行コードの挙動）
| # | 操作 | 期待結果（現行） |
|---|---|---|
| 1 | 初回起動 | 依頼タブ、セレネ港、1000G、4件 |
| 2 | 固定依頼→潮鳴号→航海計画へ→最終確認へ→確定 | 船団タブへ移動、積込中、所持金1000G（寄港なし） |
| 3 | 「デバッグ: 次の区切りへ進める」を繰返す | 出港→目的港到着→荷卸完了・精算待ち |
| 4 | 「精算する」→「精算する」 | **完了表示にならない**、所持金不変、コンソールにエラー |
| 5 | 再読込 | 精算待ちのまま起動 |
| 6 | 「デバッグ: 初期化」 | 新規状態に戻る |

**セーブ前後で比較すべき項目**：`money`、`activeVoyage`（有無・`phase`・`settled`・`fuelPrepayment`）、`acceptedContract`、`ships[0]`（`status`・`currentPortId`・`currentHexId`・`fuel.remainingTons`）、`voyageMemos` 最終要素（`settlement`・`fuelConsumedTons`・`fuelDepletionReturn`）、`portOffers`、`nextRefreshAt`、`tutorialCompleted`、`acceptedContractIds`。

### 根拠
`/tmp` 配下での実行ログ、各テストファイルの失敗行。

### 未確認事項
- `normalOfferReplenishment`、`voyageMemoSelectionBaseline` の失敗原因の確定。
- CI での最終実行結果（main では CI が走らない）。

---

## 11. 既存資料との差分

### 11.1 比較対象
依頼で指定された既存資料（`reports/shioji-current-implementation-2026-11-21/…`、`design-docs/…`、各レポートPDF）は、**対象コミット・全リモートブランチ・main 全履歴のいずれにも存在しなかった**。そのため比較できていない（§12）。
代わりに、リポジトリ内に実在する次の3点と比較した。
- `/HANDOFF.md`（整理日 2026-11-11）
- `/CHANGELOG.md`
- `/shioji-no-shokai-mvp/README.md`

### 11.2 差分表
判定：一致／更新必要（古いが方向は同じ）／矛盾（コードと反対・別の値）／未記載（資料に無い重要事実）。根拠のコミットは全て `@02ed614`。

| 項目 | 既存資料の記述 | 現在のコードの事実 | 判定 | 根拠 | 影響 |
|---|---|---|---|---|---|
| 初期所持金 | 1,000G（HANDOFF） | 1,000G | 一致 | `data/gameConstants.ts:9` `STARTING_MONEY` | なし |
| 経費率 | 報酬から経費30%（HANDOFF） | 経費率0 | 矛盾 | `data/gameConstants.ts:2` `EXPENSE_RATE`、`domain/reward.ts:33-35` | 精算額が資料より多い |
| 最低純利益保証 | 50G（HANDOFF） | 5G（期限内のみ） | 矛盾 | `data/gameConstants.ts:4`、`domain/reward.ts:41-46` | 同上 |
| 標準依頼報酬 | 序盤約1,000G（HANDOFF） | 655〜8,944G（新規提示）、固定依頼2,250G | 矛盾 | `domain/offeredReward.ts:14-31`、§4.4.5 | 経済バランス |
| 燃料単価 | 120G/t | 120G/t | 一致 | `data/gameConstants.ts:6` | なし |
| 前払いのタイミング | 受注時（HANDOFF） | 受注時 | 一致 | `state/gameStore.ts:1203-1234` | なし |
| 資金不足時 | 受注できない | 前払額>所持金で拒否 | 一致 | `state/gameStore.ts:1208-1222` | なし |
| 途中補油の精算 | 到着時に実費充当、残額を一度だけ返金 | 最終目的港到着時に実費充当・返金、`pending` 以外は再処理しない | 一致 | `domain/confirmedPlanLifecycle.ts:16-80, 252-262` | なし |
| 精算で燃料代を二重徴収しない | 記述あり | 精算は燃料代を控除しない | 一致 | `domain/settlement.ts:33-39` | なし |
| 依頼取消・中断時の返金 | 即返金（HANDOFF） | 取消・中断の操作自体が無い | 更新必要 | 全UI検索で該当操作なし | 資料の前提が実装に無い |
| 燃料切れ時 | 出発港へ戻り、無料補給・罰則なし | 同左（確定計画・旧方式とも）。前払金は返金 | 一致 | `domain/confirmedPlanLifecycle.ts:159-212` | なし |
| 出発港補油 | 無料（HANDOFF #60調査）→有料化予定 | 港の補給は有料120G/t。ただし**受注時に第1寄港港の目標%まで無料補給** | 更新必要（未記載の無料補給あり） | `state/portRefuel.ts:40`、`domain/freeRefuel.ts:35-42`、`state/gameStore.ts:1156-1164` | 経済・燃料の整合 |
| 船の積載 | 10t／12m³（HANDOFF） | 新ロット契約は10t／12m³。船データ本体の旧単位上限は20／10 | 更新必要 | `data/shipDesigns.ts:25-29`、`data/ships.ts:9-10` | 旧単位値の扱い |
| 速力 | 巡航6kn、最大7kn、ECO/MAXの2択（HANDOFF） | 節約5／標準6／全速7の3択 | 矛盾 | `components/contract/PlannedContractDetailScreen.tsx:79-81`、`data/ships.ts:11-14` | UI・テスト期待値 |
| 燃料容量・消費 | 5t、0.2t/h | 5t、6knで0.2t/h（速力の3乗に比例） | 更新必要 | `domain/coalFuel.ts:4-6`、`domain/shipPerformance.ts:77-89` | 計算の前提 |
| 重荷減速 | 積載重量9割以上で速度−10% | 同左（新ロット契約は10t基準） | 一致 | `domain/voyage.ts:15-37` | なし |
| 倍速 | 現実の6倍 | 6倍 | 一致 | `data/gameConstants.ts:1` | なし |
| 風予報 | 7日先まで2時間刻み、的中率80% | 予報発表回は8日分（96枠）保存、2時間刻み、80% | 更新必要 | `domain/windForecast.ts:6-8`、`domain/contractWindForecast.ts:28-29` | 表示期間の説明 |
| セーブ版数 | 現在8、燃料有料化で9へ（HANDOFF） | 9 | 更新必要 | `data/gameConstants.ts:7-8` | なし（CHANGELOG v0.4.3 は9と記載＝一致） |
| 旧セーブ互換 | 互換性を持たない | v9キー以外は読まない | 一致 | `domain/save.ts:110-120` | なし |
| 状態構造 | `activeVoyage`・`acceptedContract` が単一 | 単一 | 一致 | `domain/types.ts:97` | 複数船化の前提 |
| 複数船・船購入 | 未実装 | 未実装（購入関数のみ存在・未使用、2隻目30,000G） | 更新必要（関数の存在と価格が資料の6,000Gと異なる） | `domain/fleetPurchase.ts:4` | 将来の混乱 |
| 評判変化 | README「精算と評判変化」 | 評判は変化しない | 矛盾 | `domain/settlement.ts:51`、`state/gameStore.ts:1430-1439` | README が誤り |
| 契約 | README「固定契約1件の受注」 | 固定1件＋通常33件、港ごと3件提示 | 更新必要 | `data/contracts.ts`、`state/gameStore.ts:151-203` | README が古い |
| オフライン復帰 | README 記載 | 次の tick で経過分を処理 | 一致 | `state/gameStore.ts:785-841` | なし |
| ETA と納期の定義 | ETA＝最終目的港到着、納期＝到着期限（HANDOFF） | 同左 | 一致 | `domain/voyage.ts:188-191`、`domain/plannedSaveValidation.ts:74` | なし |
| 精算可能 | 荷役完了後 | `phase === "completed"` | 一致 | `state/gameStore.ts:1337-1349` | なし |
| 精算後の次受注 | （前提として可能） | **不可**（`activeVoyage` が残る） | 未記載 | `state/gameStore.ts:1433`、`domain/contractAcceptance.ts:18-20` | 最重要（R2） |
| 確定計画航海の精算 | （前提として可能。CHANGELOG v0.4.3 は実画面確認済みと記録） | **保存検査で失敗** | 未記載 | `domain/plannedSaveValidation.ts:19-24`、`state/gameStore.ts:1430-1441` | 最重要（R1） |
| 依頼カードの期限 | 記述なし | テンプレート値から表示、実期限と別 | 未記載 | `components/contract/ContractCard.tsx:25` | 表示誤り |
| 報酬算定距離 | CHANGELOG v0.4.4「最短経路距離による共通C案計算」 | 港HEXを含む歩数×15（航行距離より15海里長い） | 更新必要 | `domain/routeDistance.ts:12` | 報酬と実距離の差 |
| 精算・航海メモへの燃料費表示 | CHANGELOG v0.4.3「精算画面・航海メモへの燃料費表示は外した」 | 精算画面は旧方式のみ燃料（t）表示、メモに燃料費（G）表示は無い。メモには `fuelCost` を保存 | 一致 | `SettlementPage.tsx:124-133`、`state/gameStore.ts:1422` | なし |
| 船団カード | CHANGELOG v0.4.6 の項目 | 状態・行先・現在位置・進捗・到着予想・詳細、精算可能／到着／燃料少バッジ | 一致 | `components/fleet/FleetCard.tsx:95-146` | なし |

### 根拠
上表の各行。

### 未確認事項
- 指定された既存資料（Manual、Quick Reference、設計書、世界観資料、各レポート）との差分は**全て未確認**。

---

## 12. 未確認事項とリスク

### 12.1 コードだけでは確定できない事項
- 評判（`reputations`）の扱い（保存はされるが表示・変化なし）の設計意図。
- 受注時の無料補給（§5.6.5）が意図した仕様か。テスト名「departureFreeRefuelAcceptance」と CHANGELOG v0.4.1「出発時の無料補油（PR #68）」からは、少なくとも過去に意図された機能であることは読み取れる。現在の有料化方針との関係は未確認。
- 報酬算定距離に港HEXを含める扱いが意図か。
- `normalOfferReplenishment`、`voyageMemoSelectionBaseline` の失敗原因。

### 12.2 実画面確認が必要な事項
- 計画ダイアログ2・3段目の操作、ルート編集のドラッグ・ピンチ（実機）。
- 精算押下時の画面挙動（例外時に利用者へ何が見えるか）。
- 保存データ不正時の起動画面（白画面になるか）。

### 12.3 本番データ確認が必要な事項
- 本番の版数表示とビルド名、デプロイされているコミット。
- 利用者の既存セーブの状態（航海中か、精算待ちで止まっているか、`debugClock` を含むか）。

### 12.4 セーブ互換性に関わるリスク
§8.6 の R1〜R4 が最重要。特に R1・R2 を直す変更は、**すでに「精算待ちで止まっている」セーブ**（`activeVoyage.phase = "completed"`・`settled = false`）と、**旧方式で「精算済みだが `activeVoyage` が残っている」セーブ**の両方を正しく扱う必要がある。

### 12.5 今後、最初に確認すべき事項（【推奨】の優先順）
1. 依頼で指定された既存資料の所在（ファイルの提供を受け、本書 §11 を補完する）。
2. R1・R2 が既知の問題か、本番で再現するか（本番URLでの手動確認 §10.6）。
3. 受注時無料補給（R5）の仕様上の扱い。
4. 失敗テスト25本の整理方針。
5. 本番デプロイ対象コミットの特定。

---

## 13. 付録

### 13.1 主要ファイル索引（`shioji-no-shokai-mvp/src/` 相対）
| ファイル | 行数 | 要点 |
|---|---|---|
| state/gameStore.ts | 1471 | ストア全体。tick 785、受注 919、精算 1328 |
| domain/save.ts | 133 | 保存 104、読込 110 |
| domain/plannedSaveValidation.ts | 118 | 計画セーブ検査 |
| domain/confirmedPlanLifecycle.ts | 295 | 計画航海の進行・前払精算 |
| domain/plannedVoyage.ts | 143 | 区間積分・寄港補油 |
| domain/windNavigation.ts | 150 | 風航行積分 |
| domain/voyagePlanRoute.ts | 60 | 航路組立て |
| domain/voyagePlanPrediction.ts | 144 | 計画値 |
| domain/autoRefuelPlan.ts | 327 | ルート自動編集 |
| domain/contractSchedule.ts | 127 | 依頼生成・期限・受注契約 |
| domain/offeredReward.ts | 31 | 通常依頼の報酬 |
| domain/settlement.ts | 55 | 精算額 |
| domain/contractAcceptance.ts | 52 | 受注可否 |
| state/portRefuel.ts | 62 | 港補給 |
| pages/MainPage.tsx | 206 | 画面切替・精算画面の内容 |
| components/contract/PlannedContractDetailScreen.tsx | 212 | 受注計画ダイアログ |

### 13.2 主要関数・定数索引
| 名前 | 場所 | 値・役割 |
|---|---|---|
| `GAME_TIME_MULTIPLIER` | data/gameConstants.ts:1 | 6 |
| `EXPENSE_RATE` | :2 | 0 |
| `LATE_PENALTY_RATE_PER_HOUR` | :3 | 0.1 |
| `MINIMUM_NET_PROFIT` | :4 | 5 |
| `MINIMUM_OFFERED_REWARD` | :5 | 8（**未使用**） |
| `FUEL_PRICE_GOLD_PER_TON` | :6 | 120 |
| `SAVE_VERSION` / `SAVE_KEY` | :7-8 | 9 / `shioji-no-shokai:save:v9` |
| `STARTING_MONEY` | :9 | 1000 |
| `CONTRACT_REFRESH_INTERVAL_MS` | state/gameStore.ts:73 | 3,600,000 |
| `MIN_NORMAL_CONTRACTS` | state/gameStore.ts:75 | 2 |
| `HEX_DISTANCE_NM` | domain/hexMap.ts:16、data/hexMap.ts:4 | 15 |
| `SEA_CONDITION_SLOT_MS` | domain/seaCondition.ts:6 | 7,200,000（2時間） |
| `WIND_FORECAST_HORIZON_MS` | domain/windForecast.ts:8 | 8日 |
| `WORLD_UTC_OFFSET_MINUTES` | domain/windTimeline.ts:8 | 480（UTC+8） |
| `SECOND_SHIP_PRICE` | domain/fleetPurchase.ts:4 | 30,000（未使用） |
| `TIME_ALLOWANCE_RANGES` | domain/contractSchedule.ts:16-20 | hard 1–1.5、normal 1.5–2.5、easy 2.5–3 |
| `calculateOfferedReward` | domain/offeredReward.ts:14 | 通常依頼報酬 |
| `calculateCPlanOfferedReward` | domain/contractSchedule.ts:30 | 固定依頼報酬（旧単位） |
| `createOfferedContract` | domain/contractSchedule.ts:44 | 提示依頼生成 |
| `evaluateContractAcceptance` | domain/contractAcceptance.ts:11 | 受注可否 |
| `calculateFuelRate` | domain/shipPerformance.ts:77 | 燃料消費率 |
| `calculateWindSpeedFactor` | domain/shipPerformance.ts:25 | 風係数 |
| `getHeavyLoadSpeedFactor` | domain/voyage.ts:27 | 重荷係数 |
| `applyDepartureFreeRefuel` | domain/freeRefuel.ts:35 | 受注時無料補給 |
| `calculatePlannedFuelPrepayment` | state/gameStore.ts:423 | 前払額 |
| `finalizeFuelPrepayment` | domain/confirmedPlanLifecycle.ts:16 | 前払精算 |
| `settleContract`（domain） | domain/settlement.ts:25 | 精算額 |
| `assertValidPlannedSave` | domain/plannedSaveValidation.ts:18 | 計画セーブ検査 |

### 13.3 用語集
§0.4 に加え：
| 用語 | 意味 |
|---|---|
| チェックポイント | 計画航海の進行状況（何区間目・何HEX目・HEX内距離・累計燃料・寄港記録）の保存値 |
| 区間（section） | 港から次の港まで（途中寄港で分かれる） |
| 通過地点（waypoint） | 航路が必ず通る海HEX |
| 報酬算定距離 | 報酬計算と計画1段目に使う距離（港HEXを含む歩数×15） |
| 余裕倍率 | 提示依頼の期限を決める乱数倍率 |
| 署名（signature） | 最終確認内容をJSON化した比較用文字列 |
| 前払金 status | pending＝未精算、settled＝到着で精算済み、refunded＝燃料切れで返金済み |

### 13.4 検証コマンド一覧
```bash
# リポジトリを汚さないようコピーで実行
git archive 02ed614 | tar -x -C /tmp/verify
cd /tmp/verify/shioji-no-shokai-mvp
npm install --no-audit --no-fund
for s in tests/*.test.mjs; do echo "== $s"; timeout 180s node "$s"; echo "exit $?"; done
npm run build
npx vite --port 5173 --strictPort   # 開発サーバー
```

### 13.5 参照した既存資料一覧
| 資料 | 所在 | 参照結果 |
|---|---|---|
| `/HANDOFF.md` | 対象コミットに存在 | 比較済み（§11） |
| `/CHANGELOG.md` | 同上 | 比較済み |
| `/shioji-no-shokai-mvp/README.md` | 同上 | 比較済み |
| `reports/shioji-current-implementation-2026-11-21/Shioji_Current_Implementation_Manual.md` | **見つからず** | 未比較 |
| `reports/shioji-current-implementation-2026-11-21/Shioji_Quick_Reference.md` | **見つからず** | 未比較 |
| `design-docs/shioji-no-shokai-design-document-main-chapters.md` | **見つからず** | 未比較 |
| `design-docs/shioji-no-shokai-design-document.pdf` | **見つからず** | 未比較 |
| `design-docs/shioji-no-shokai-world-sourcebook.pdf` | **見つからず** | 未比較 |
| `reports/natural-cataclysm-worldbuilding-2026-11-19/…pdf` | **見つからず** | 未比較 |
| `reports/shioji-story-proposals-2026-11-20/…pdf` | **見つからず** | 未比較 |
| `reports/shioji-visual-ui-2026-11-07/…pdf` | **見つからず** | 未比較 |
探索範囲：`@02ed614` のツリー、全リモートブランチ（`git ls-remote` で列挙した53本）のツリー、`main` の全履歴（446コミット）のファイル名、GitHubコード検索。
