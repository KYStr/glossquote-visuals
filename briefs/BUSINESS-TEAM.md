# 商業系統多人試用版 2026-12-12

沿用 briefs/BUSINESS.md，這次提升原六作、分工不變。新服務於同一站支援訪客個人試玩、建立團隊帳號、在不同裝置登入共用資料、權限隔離。團隊以虛構試用資料開局，一個團隊對應一件作品。後台入口須清楚，不能只有報表數字。實際可執行、能核對前因後果，無外部服務或真實金流。

## 分工與介面

- 原作者僅寫原本各自 public/<slug>/、domains/<slug>.mjs、tests/<slug>.test.mjs。原本 seed() 與 apply(state,action,payload) 繼續支援，apply 第四參數 actor = { role, id }，id 為字串使用者識別碼，role 為 'demo' (預設個人試用)、'owner' (負責人)、'staff' (同事)、'guest' (受邀顧客)。demo 及 owner 可用全部流程；同事可處理日常作業，老闆專屬功能不可執行；guest 僅提供個人顧客操作 (合庫及巡修不開放 guest)。每個 domain 另匯出 function project(state,actor) 給伺服器回傳針對 staff/guest 的可視資料，避免同事看到私人經營資訊，guest 不可讀取其他顧客身分、單據明細或後台，同時維持合理的可用額度/時段等。需要時標記新單據 actor.id 並由後端核對所有權。用 function authorize(state,action,payload,actor) 匯出，嚴格白名單回傳 true 或 false，同事和受邀者皆需做，未授權伺服器將直接拒絕。owner 和 demo 伺服器會略過此二函數。測試需含權限和資料隔離。請相容原資料，所有舊版 apply 動作繼續支援，並維持舊 flows 測試的操作與文案。無需更改跨裝置同步，主責做。
- 前端使用 connect(slug,(state,actor)=>{...}) 的第二個參數，actor 規格同上 (預設 {role:'demo',id:'demo'}，務必相容目前沒有第二參數)。限制可見操作、給各角色預設適當入口，不可直接靠 hash 繞過。使用者另從共享入口 /team/ 建團隊或登入，公共頁尾主責做。不在你的頁面做登入。驗收附上新功能實際操作步驟、權限測試、限制。外部付款、真簡訊、電子發票、硬體等一律只做本地紀錄、可匯出成對應文件或行事曆等，不偽稱已完成串接。圖片限自有，無 CDN。跨裝置同步時不要無故清掉使用者正在打的字。別修改共用檔案或其他作品。
- B01 炭町：老闆菜單管理 (改價/品名、停售)、桌況、收銀 (防重複結帳、找零、日營收和熱銷排行)，顧客下單廚房即時交接。staff 可廚房/收銀，不可改價與營收報表。guest 點餐看本人。
- B02 合庫：可操作供應商名冊、進貨建立應付、出貨建立應收、收付款及未結金額、防超額重付、老闆看收支對帳匯出。staff 可管庫存、採購出貨，不做財務核銷。無 guest。
- B03 留白髮所：會員服務史、到店、收款完工、設計師抽成設定與業績結算、即將到店提醒清單及顧客可匯出有提醒的 .ics 日曆。staff 排班接待，guest 個人預約。正確防撞期。
- B04 巡修：客戶歷次工單、技師上傳壓縮完工照 (canvas 重編 JPEG 小於 36 KiB、後端限量驗證、僅顯示 img，不傳外站)、可操作區域示意路線圖、主管月結對帳、匯出。staff 可接案填報不可主管結案。無 guest。
- B05 土日陶所：老師建立新場次、學員與歷次報名、點名、候補、收款退費明細與當期結算。staff 可開課與日常處理、老闆財務結算。guest 僅本人預約。
- B06 映樣：客戶資料管理、報價核定後產生可列印合約、分期請款與收款帳、未收款提醒。staff 設計師、guest 為此報價案的單一對口，後端同一團隊限一個有效 guest 身分，不可讀內部備註與收款後台，不向 guest 暴露未送出的版本。

## 共用實作分工
- 後端帳號與儲存作者寫 systems/workspace.mjs、systems/db*.mjs 和 systems/workspace.test.mjs。export async function openWorkspace({ databasePath, postgresUrl }) 回傳含 async account(op,body,token), async access(token,sandbox,slug,domain,command), async close()。PostgreSQL 依 postgresUrl 啟用，否則 SQLite，databasePath 可以是 ':memory:'。預設本機由主責接到 server.mjs。token 是原始隨機憑證字串或空字串，sandbox 是既有匿名 sha256。domain 傳入的是封裝物件，為 {seed(), run(state,command,actor), project(state,actor)}。收到 command 時做 version 核對與原子更新，run 回新 state 或拋錯。project 提供只讀投影。回傳 {state:投影, version, actor:{id,role}}。有 token 但過期回 401，不默默轉試用，已登入禁止跨 slug。匿名使用獨立空間、因應 7 天未動清除。workspace 使用獨立資料表，請沿用 SQLite 原 demos 表相容匿名狀態。team 30天未操作自動過期 (登入/寫入延長)，登入 cookie 7 天。所有錯誤可拋 Error 附數字 status 與「繁中 | English」訊息。輸入限制、長度和權限非常重要。稽核紀錄限量。
- 主責處理 HTTP、限流、cookie、登出與事件同步。帳號介面 GET /api/team/me 及 POST /api/team/<op> (JSON)。workspace.account(op,body,token) 回 {data,token?}，其中設定新 cookie 時傳 token 原字串，清除時傳 null，不變則省略。data 永遠是 me 形狀 {user:null} 或 {user:{id,username,role},team:{name,slug},members:[{id,username,role}],audit:[{username,action,at}]}，at 是 ISO 字串。members/audit 限 owner。op: me(無效登入視為匿名並清除 cookie)、register({name,slug,username,password}) 直接建立並登入老闆、login({username,password})、logout({})、add({username,password,role})、remove({id})、password({current,password}) 個人改密碼。帳號全域唯一 ASCII 英數._- 3–32，不分大小寫，密碼 12–96 字元，團隊名稱 1–40。每隊最多 10 人。無法建立 guest 的系統如上。remove 立即停權、撤銷 session，不重用 id。入口 UI 寫 systems/public/team/ 獨立 HTML+CSS+JS 與 ../studio.css 等既有素材搭配。支援 ?lang=en 與 ?system=ember 預選，登入後顯示該作深連結、姓名角色及老闆管理同事與稽核等，登出清除裝置草稿。使用 location.replace 或 location.assign 離開帳號時完整重新載入。無其他共享檔改動。