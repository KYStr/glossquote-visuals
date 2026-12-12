# GlossQuote Studio 商業系統試用版

以 Node.js 24.14.0 執行，使用內建 SQLite。啟動服務與跑業務測試都只需要 Node.js。

## 開啟作品集

在 Windows 雙擊同目錄的 `start.cmd`，或從專案根目錄執行 `node systems/server.mjs`。瀏覽 [繁中作品集](http://127.0.0.1:4178/) 或 [English](http://127.0.0.1:4178/?lang=en)。在終端按 Ctrl+C 可以停止自行啟動的服務。

| 入口 | 建議試一次 |
|---|---|
| [炭町](http://127.0.0.1:4178/ember/) | 在一個分頁選桌、點餐，另一個分頁切到廚房。接單並出餐，回第一頁看進度。 |
| [合庫](http://127.0.0.1:4178/stockroom/) | 建立印尼曼特寧 70 公斤的銷貨單。先看缺口，補 6 公斤並收貨，回原單出貨，匯出庫存異動。 |
| [留白髮所](http://127.0.0.1:4178/bloom/) | 挑剪髮、設計師與空檔，輸入示範別名送出。改期後從預約查詢核對新時間。 |
| [巡修](http://127.0.0.1:4178/relay/) | 客服建單指派，技師接案到場，填入工料，主管核帳後列印完工單。 |
| [土日陶所](http://127.0.0.1:4178/kiln/) | 選額滿場次候補兩席。到老師名冊依次取消兩個單人名額，回我的報名查遞補結果。 |
| [映樣](http://127.0.0.1:4178/proof/) | 從第二版送交客戶、提出修改、建立修訂版。重送簽核後下載定稿。 |

首頁「整理開發需求」可選功能並加上團隊的具體情況，下載繁中或英文純文字清單。內容由瀏覽器產生。另見[完整 36 項需求清單](../docs/BUSINESS-CATALOG.md)。

## 資料與部署範圍

同一瀏覽器設定檔透過 HttpOnly Cookie 找到自己的試用空間，可開多個分頁模擬交接。各系統的角色切換是展示功能。另一台裝置會取得自己的案例。只輸入虛構資料。頁尾有語言和單件重設操作。餐點與報價的部分未送出編輯會暫存於分頁的 sessionStorage。

啟動預設只監聽本機。資料在專案的 `.runs/systems/demo.sqlite`，可透過程序內的 `GQ_DB_PATH` 指定另一個持久路徑，`GQ_PORT` 指定連接埠。試用 Cookie 最多 7 天。資料庫在新的 API 請求進來時，每小時至多清理一次七天未更新的紀錄。頁尾重設會將該系統恢復成示範資料。每次送出都在後端核對動作、版本和金額或容量，版本衝突會提示核對最新內容。

這套服務獨立於原有靜態品牌畫廊，兩者可並存。若選定 VPS 提供公開試用，需設定 HTTPS 反向代理、精確的公開 Host 和 Origin、Secure Cookie、用量限制及備份策略。提供商家正式使用時另需組織帳號、角色授權、租戶隔離、稽核和資料保留設定。展示用的報價核准、結帳金額及派工皆屬虛構案例。

## 檢查

從專案根目錄執行 `node --test systems/server.test.mjs systems/tests/*.test.mjs`。瀏覽器驗收由存放庫鎖定的 Playwright 1.65.0 執行。Chrome、Edge 採獨立的無頭設定檔，各腳本使用專用暫存資料庫。

- `node systems/check-layout.mjs` 逐頁擷取雙語畫面，檢查水平溢出、鍵盤、例外和載入失敗。
- `node systems/flows/sales.mjs` 走作品集篩選、清單下載、報價修訂與點餐出單。
- `node systems/flows/booking.mjs` 走預約改期、課程簽到與候補遞補。
- `node --test systems/flows/operations.mjs` 走跨角色庫存收發、工單派修與核帳。
- `node systems/flows/engines.mjs chrome msedge firefox webkit` 逐引擎檢查入口、讀取與控制項。
- `node systems/capture-previews.mjs` 由各作品的初始資料產生雙語作品預覽。這會改寫 `systems/public/shots/`，只在更新預覽時使用。

首頁主視覺為本案生成的原創工作物件靜物。Bricolage Grotesque 字型及 OFL 授權在 public 目錄。各作的攝影、插畫與字型來源見所屬目錄的 credits.txt 或本地向量原始檔。
