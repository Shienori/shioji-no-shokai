# ゲームのデータ（CSV）

ゲームはこのフォルダの CSV を読み込みます。表計算ソフトで開いて行を直したり足したりすれば、そのままゲームに出ます（UTF-8で保存してください）。
値にカンマや改行を入れたいときは `"` で囲みます。入力ミス（知らない港・貨物、列の数の違いなど）は読み込み時にエラーになり、`npm test` で分かります。

| ファイル | 中身 |
| --- | --- |
| `ports.csv` | 港（港名・説明・名産） |
| `cargos.csv` | 貨物（名前・荷姿・重さ・容積・値打ちなど） |
| `parties.csv` | 荷主（発荷主・着荷主・復興局の支局） |
| `contracts.csv` | 依頼の一覧（誰がどの港へ何を何ロット、どの復興段階で出るか） |
| `recovery.csv` | 港ごとの復興段階と、段階が上がる区切り |
| `texts.csv` | 依頼の文・船長の報告・到着報告に添える関係者の一言 |

id は他のファイルやセーブから参照されるので、一度使い始めたら変えないでください（名前や説明はいつでも変えられます）。

## ports.csv（港）

| 列 | 意味 |
| --- | --- |
| id | 港の id（`port_selene` など）。母港 `port_selene` は消さない |
| name | 港名（画面と海図に出る） |
| description | 港の説明 |
| specialties | 名産。貨物の id を `|` で区切る（例：`cargo_wheat|cargo_wine`）。依頼はここにある貨物しか出せない |

港の位置は海図（`src/data/map/bayMap.json`）が持っています。港を増やすときは海図にも港を置く必要があります。

## cargos.csv（貨物）

| 列 | 意味 |
| --- | --- |
| id | 貨物の id（`cargo_wheat` など） |
| name | 貨物の名前（画面に出る） |
| category | `normal`／`valuable`（壊れ物・高価品）／`perishable`／`dangerous` |
| packaging | 荷姿（麻袋・樽など） |
| weight_tons・volume_m3 | 1ロットの重さ(t)・容積(m³)。潮鳴号は10t・12m³まで積める |
| unit_price | 1ロットの荷の値打ち（G、1G≒パン1個） |
| loading_seconds・unloading_seconds | 1ロットの積み込み・荷揚げの時間（秒） |
| reward_multiplier | 運賃式の品目係数（1.0が基準。高価品は高め、かさばる木材は低め） |

## parties.csv（荷主）

荷主は荷の持ち主です。画面では発荷主・着荷主と呼びます。

| 列 | 意味 |
| --- | --- |
| id | 荷主の id。発荷主の id はセーブ（評判）に使うので変えない |
| kind | `shipper`＝発荷主（荷を出して運賃を払う。その港の大きな産業の組合など）／`consignee`＝着荷主（届け先の港で荷を買い受ける。1港に1つ）／`bureau`＝復興局の支局（復興の依頼で着荷主になる） |
| port_id | 港の id |
| name | 団体の名前 |
| representative | 団体の中で話す人の役職（組合長・支局長など）。一言の名乗りに使う |
| description | 説明 |

## contracts.csv（依頼の一覧）

港の依頼板には、その港から出る依頼の中から3件（うち通常難度2件以上）が出ます。

| 列 | 意味 |
| --- | --- |
| id | 依頼の id。`contract_tutorial_001` はチュートリアルなので消さない |
| shipper_id | 発荷主（parties.csv の shipper）。出発港の荷主にする |
| route_id | 航路（`route_selene_aldera`＝セレネ→アルデラ。どの2港の組み合わせもある） |
| cargo_id | 貨物。出発港の名産（ports.csv の specialties）にする |
| quantity | ロット数 |
| difficulty | `easy`・`normal`・`hard`（期限の厳しさ） |
| deadline_hours | チュートリアルの期限（時間）。他の依頼では使わない |
| consignee_id | 着荷主。空欄なら届け先の港の着荷主。復興局の依頼は `bureau_mira` など |
| recovery_stages | 届け先の港がどの復興段階のときに出るか。`0|1` のように段階の番号を `|` で区切る。空欄ならいつでも出る |
| recovery_points | 届けたとき届け先の港に入る復興の点。空欄なら1 |
| note | メモ（ゲームでは使わない） |

## recovery.csv（復興段階）

港ごとの復興の点（画面には出さない）は、その港に荷を届けるたびに増えます。点が `min_points` 以上になった段階のうち、いちばん上がその港の今の段階です。

| 列 | 意味 |
| --- | --- |
| port_id | 港の id |
| stage | 段階の番号。0から順に（0は min_points 0 にする） |
| name | 段階の名前（いまは画面に出ない。メモ用） |
| min_points | この段階になる点 |

## texts.csv（依頼と到着報告の文）

| 列 | 意味 |
| --- | --- |
| kind | `purpose`＝依頼の内容／`report`＝船長の報告／`comment`＝到着報告に添える関係者の一言 |
| cargo_id | 貨物の id。`*` はどの貨物にも合う |
| port_id | 届け先の港の id。`*` はどの港にも合う |
| party | 着荷主。荷主の id（`bureau_mira` など）か種類（`consignee`＝普段の着荷主／`bureau`＝復興局）。空欄はどれにも合う |
| timing | `on_time`＝期限内／`late`＝遅れ／空欄はどちらにも合う |
| speaker_kind | comment の話し手：`consignee`＝着荷主／`seller`＝売り手／`buyer`＝買い手・使う人 |
| speaker | 話し手の名乗り（例：アルデラの料理屋の若旦那）。`consignee` で空欄なら着荷主の団体名と役職 |
| text | 文。`{port}`（港名）・`{cargo}`（積荷）・`{consignee}`（着荷主の団体名）・`{ship}`（船名）を差し込める |

選び方：

- `purpose` と `report` は、合う行のうち最も絞り込んだ行（`*` や空欄が少ない行）から選びます。同じ依頼・航海なら毎回同じ文です。
- `comment` は、合う行すべてから1つ選びます。行を足すほど一言の種類が増えます。ただし `party` を指定した行が合うときは、その行だけから選びます（復興局の依頼に普段の一言が混ざらないように）。
