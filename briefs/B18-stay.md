# 汀舍 STAY｜旅宿前台房務

這是 demo.glossquote.com/stay/ 的實際商業系統，取代第三輯的視覺藝術和 WebGPU 要求。以體驗好、第一眼就知道今天要處理哪些房為優先，讓旅宿業者想用。只負責 systems/public/stay/、systems/domains/stay.mjs、systems/tests/stay.test.mjs 和 .runs/stage/stay/，其他含首頁、名冊、API slug 和部署主責處理。先讀 briefs/BUSINESS.md、BUSINESS-TEAM.md 及現有 stockroom 和 bloom。繁英 /stay/ 與 ?lang=en，../client.mjs 的 connect，使用既有 API 介面和 actor，匿名 demo + owner/staff 模式，純內部系統，不開放 guest。僅虛構房客代號，不收個資，不串真扣款。處理日期用台北時間。

視覺如設計旅店櫃檯，清爽奶油白、深青和陶紅，簡明大型房號、精緻房型平面小圖、可點的真狀態。第一眼看到下一個該處理的工作和按鈕，日期/今天、樓層或區域、可用/待清/待驗/入住等狀態能快速找房，顏色搭文字，不用無關大圖和數據牆。點房有有用的下一步，櫃檯可查指定日期區間、訂房、調整或取消、入住退房；房務清潔、待驗收、驗收退回/通過，再次開房、維修鎖房與解鎖、當班紀錄或交接單下載。避免撞期、未驗房不得入住、後端重驗日期及狀態，搶訂同房與重送不能重複寫入，移除成員無權更新。準備可在 30 秒內走完退房到整房驗收的示範資料與明確操作。中英文 320/390/768/1440/200% 流暢，手機好按。寫 .runs/stage/stay/flow.mjs 本機隔離背景 Chrome 真正執行閉環與截圖，報告測試結果、限制與 actions。勿碰其他檔案、Git、部署或另開對話。
