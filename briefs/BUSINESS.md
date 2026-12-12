# GlossQuote 商業系統系列｜製作合約 2026-12-12
主責統一作品入口與 SQLite 伺服器。每位製作者負責一個可營運流程的雙語展示沙盒。最新指示指定 gpt-6.3-astra / ultra。只在 D 槽下方工作，禁止互改、切分支、提交、部署、裝新服務或覆蓋他人產物。編號獨立於 V 系列，主要驗收依本文件與各作 brief，工作頁優先可用，可全程用 DOM，避免不必要的 GPU 特效。

- 唯一寫入範圍為 systems/public/<slug>/ （index.html、外部樣式和模組、本地授權圖片）、systems/domains/<slug>.mjs 和 systems/tests/<slug>.test.mjs。零外部 runtime、無建置步驟。後端 Node 24，資料庫由主責處理。只用虛構示範資料和別名，明示試用，不觸發真交易。初次讀取即有可試的擬真案例。主責提供服務及瀏覽器整合測試。
- 伺服器領域模組同步 export function seed() 回傳可 JSON 序列化物件，export function apply(state,action,payload) 回傳完整新狀態（可在 state 原地修改後回傳）。失敗 throw new Error('繁中提示 | English message')。每次操作由後端驗證所有參數、狀態轉移及金額，不能依賴前端檢查。__reset 為保留字。日期用台北當地今天動態推算。為正常、非法、邊界、重複動作寫 node:test，不寫死今天。
- UI 入口 /<slug>/，支援 ?lang=en。import { connect, lang } from '../client.mjs'，lang 是 'zh-Hant' 或 'en'。用 const api = connect('實際slug', (state)=>{...})，api.ready 是首次取得資料的 Promise，回呼一定異步。await api.send('action',payload) 會調用回呼並 resolve 新 state，失敗會 reject 本地化的 Error。api.refresh() 可主動讀取，頁籤聚焦或其他頁籤有操作時自動同步。保護未送出的草稿。主責提供語言和重設按鈕的獨立共用頁腳，由 client 自動插入 body 末端。請你在頁首留一個自然的返回作品集連結，繁中 /，英文 /?lang=en。至少一個 h1。CSP 允許本地模組、圖檔、字型、inline style，禁止 inline JS 與 onclick。不要 innerHTML 插值不可信字串。模組需在普通 HTTP 根路徑上即可工作。
- 控制尺寸主要目標 44px，支援鍵盤、觸控、動態偏好。320/390/768/1440 與 200% 不破版。前後台可見切換，場景變化要有明確結果，重開還能看到，錯誤可復原。選用適合職業的美感與資訊密度。素材不可外連、不可挪用其他商家標誌；可使用 imagegen 產出的自有素材或授權明確的免費實拍圖，授權出處放在各自子目錄 credits.txt。注意資料夾內全部檔案都能被瀏覽器下載。
- 執行 node --test systems/tests/<slug>.test.mjs，檢查前端語法。勿控制使用者桌面。若要自驗，採獨立暫存 profile headless Chrome 和專用埠，禁止操作使用者工作階段，勿佔用 4178。無須等待別人實作，主責負責共用資源及統一驗收。提交回報正常操作順序與可重現測試，明列未驗項。
