# Visuals 第二輯與 Studio 商業系統

2026-12-14 · [發行原始碼](https://github.com/KYStr/glossquote-visuals/tree/7c2f9dac462c8dbe99d1da32e2103f1d067d1537) · [PR 45](https://github.com/KYStr/glossquote-visuals/pull/45)

[Visuals](https://visuals.glossquote.com/zh-hant/) 展出六個品牌網站。切到 [English](https://visuals.glossquote.com/en/) 可從同一個品牌繼續瀏覽。[舊作品](https://visuals.glossquote.com/zh-hant/archive/) 保留 19 件和原有直達網址。原有 Studio 品牌直達頁保留，舊試用者可以在原站繼續操作。不同網域的匿名資料和登入憑證均獨立，不會自動移轉。

[Studio](https://demo.glossquote.com/) 僅列出六套商業系統。切換點餐、預約及採購單，可從收據直接進入對應系統。首圖是 OpenAI 內建生圖工具製作的虛構櫃檯攝影，票面文字、按鈕和動畫由網頁繪製。

## 主責畫面驗收

| 品牌 | 首屏和物體動態 | 使用者可以完成的工作 |
| --- | --- | --- |
| [鍵序](https://visuals.glossquote.com/zh-hant/works/keyform/) | 淺色底、粗黑 K65 字樣、橘色按鍵。鍵帽成波彈起露出軸體，按分解可查看定位板，再轉向與組裝。 | 81 種搭配、重算、修訂、取消、下載規格、工作室接單與交件 |
| [洄洋](https://visuals.glossquote.com/zh-hant/works/pelagic/) | 深藍夜場、細筆大字、半透明橘粉傘膜。收傘時口腕翻捲，觸鬚延遲跟上轉向。滑鼠、輕觸或方向鍵引導。 | 選夜場、查名額、改票、下載和入場核銷。開場後不得換票或重新核銷舊票 |
| [刻室](https://visuals.glossquote.com/zh-hant/works/groove/) | 粗標題、印刷原色封套和金屬唱盤。唱片移入轉盤、落針及換片。桌機三種標題都和封套分開。 | 九段原創合成音樂、版別、預留、改單、備貨與取片。試聽由訪客啟動 |
| [隅所](https://visuals.glossquote.com/zh-hant/works/sill/) | 第一案映庭由玄關走入，前景門框、茶几及窗外庭院隨景深產生不同視差。樹影與窗框陰影從同一份幾何投影。間接光預先烘焙。 | WASD、拖曳、手機走入與後退、重設、照片對照、設計費用與預約。另兩案為攝影案例 |

## 對照 14 條規則

依 [M04](M04-ACCEPTANCE.md) 和 [本輯 brief](../briefs/EDITION-02.md) 檢查。行動裝置採桌機瀏覽器的觸控與尺寸模擬。WebGPU 數據來自 Windows Chrome 158、NVIDIA Ampere、DPR 1，無法代表所有手機硬體。

| 規則 | 檢查結果 |
| --- | --- |
| ART-1 | 對照桌面、390 與 320 首屏，四個主體和主要動作可辨識。 |
| ART-2 | 比對開始、450、1200、1900、2600、5000、8100 ms。檢視鍵帽與軸座、水母傘緣與觸鬚、唱片與唱臂、從入口到客廳的遮蔽。 |
| ART-3 | 視覺差異見上表。另檢視拆解和選軸、展區和票券、曲目和留片、設計筆記和試算。 |
| GPU-1 | 四件各兩個尺寸均有變化的非空 WebGPU 像素，單一活動實例。完成版無著色器錯誤。 |
| GPU-2 | 桌機鍵盤與手機模擬觸控暫停，逾一秒比對畫面及送幀，恢復後物體繼續移動。 |
| PERF-1 | 下表為暖機 2 秒後連續 10 秒實際提交間隔。八組均符合 34、50、150 ms 三道上限。 |
| PERF-2 | Chrome 雙語首載按 gzip 計算，六站均低於 2 MiB。捲出視窗和模擬隱藏頁面停幀，回到頁面只保留一個實例。 |
| UI-1 | 14 個入口、兩語、五種視窗共 140 組無水平溢出或載入錯誤。含 320、390、768、1440、720×450 的 200% 等效重排。 |
| UI-2 | 逐頁檢查焦點、互動狀態、對比及觸控。刻室的 18px 選鈕有整列可點的標籤。動畫開關實測至少 44×44。 |
| BIZ-1 | 中英文選項、價格與試用界線一致。所有票券、訂單與店員交付皆為示範。 |
| BIZ-2 | 作者完整流程涵蓋下載、回改、取消及履約。主責另測三站權限、兩位顧客隔離、失效版本、重複寫入和撤銷登入。 |
| FALL-1 | 逐站擷取不開 JS、無 GPU 與減少動態畫面。不開 JS 可閱讀，實際提交需要 JS。減少動態可自行播放。 |
| FALL-2 | 裝置遺失切換靜態備援、快速切換、捲出與回返均保留可操作的頁面。 |
| SHIP-1 | 候選分支安裝鎖定依賴，check、55 項原站測試、build、121 項後端及 Worker 測試通過。Chrome、Edge、Firefox、WebKit 各 28 組入口通過。正式站比對見下。 |

| 畫面更新間隔，單位 ms | 1440×900 中位數 / p95 / 最大 | 390×844 中位數 / p95 / 最大 |
| --- | --- | --- |
| KEYFORM | 18.2 / 18.5 / 24.3 | 18.2 / 18.4 / 24.3 |
| PELAGIC | 6.1 / 6.3 / 12.0 | 6.1 / 6.5 / 18.4 |
| GROOVE | 6.1 / 6.5 / 12.7 | 6.1 / 6.5 / 12.0 |
| SILL | 6.1 / 6.4 / 12.0 | 6.1 / 6.4 / 7.0 |

## 從 GitHub 重建

使用 Node 24.14、Google Chrome 及專案鎖定的 Playwright。一般的 `npm run build` 仍是舊作品發布流程。Visuals 的發布目錄是 `.runs/edition/site`。

1. 執行 `npm ci --ignore-scripts`。新目錄執行 `node edition/restore-archive.mjs`，以簽入的清單從正式站還原舊資產，逐檔檢查 SHA-256，已有檔案不覆蓋。若有發行包也可直接使用其中的 `.runs/flagship/site`，執行 `node edition/restore-archive.mjs --check`。
2. 執行 `node edition/build.mjs` 再執行 `node edition/preview.mjs`，開啟 [本機 Visuals](http://127.0.0.1:4180/zh-hant/)。另開終端執行 `node systems/server.mjs` 檢視 [本機 Studio](http://127.0.0.1:4178/)。若要同時登入，請分開瀏覽器設定檔，本機連接埠之間會共用 Cookie。
3. 執行 `node --test systems/*.test.mjs systems/tests/*.test.mjs edition/worker.test.mjs`、`node systems/flows/edition-art.mjs`、`node systems/flows/edition-teams.mjs`、`node systems/flows/brand-gallery.mjs`。其餘腳本見 [系統說明](../systems/README.md)。動態測試務必打開影格自行檢查。
4. 發布時先按 [VPS 維運說明](../systems/ops/README.md) 備份 PostgreSQL、驗證發行包、原子切換服務，再以既有 Cloudflare Worker 和 `wrangler.jsonc` 發布 Visuals。只轉送六件品牌所需的 API 到 Studio。僅更新既有版本時保留自訂網域、變數與其他服務，不需要配置新 DNS。不要把金鑰或試用帳號放入原始碼或發行包。
5. 執行 `node scripts/verify-visuals-domain.mjs .runs/edition/site`。用程序內的 GQ_LIVE=1 執行 brand-gallery 可讀取正式雙站。edition-teams 使用 GQ_BASE_URL 會寫入測試團隊，請限獲授權時使用並於測試後僅清理這次的測試資料。

本次正式版為 `7c2f9dac462c8dbe99d1da32e2103f1d067d1537`，Worker `cfe6995e-f41f-413a-9619-8b7e89ad1317`。切換後第一次比對曾讀到前一版英文首頁，登入也曾回傳 405。複驗 55 個頁面共 611 個公開檔案完全相符，根目錄、舊路徑及 404 正確。Studio 兩個尺寸 16 個頁面逐份相符。三組新站的團隊流程均在正式環境完成，四個驗收團隊含首次未完成的測試均已移除。

正式站雙語 36 組流程中，繁中桌機首頁的 drift.webp 在切換初期曾回傳 404。單獨以乾淨 Chrome 重跑這組，確認該資產回傳 200、圖像可解碼，動態啟動、暫停與六件連結均通過。首次紀錄與重測分列在交付包內的 gallery.json 和 gallery-recheck.json。另以空目錄重建舊站，343 個公開資源與 6 個封存檔共 349 個雜湊相符。
