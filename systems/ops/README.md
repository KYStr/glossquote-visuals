# 品牌網站與商業系統的 VPS 維運

此服務只負責 demo.glossquote.com。勿覆蓋舊 Studio、Nginx、其他 Tunnel 或靜態畫廊。網站只使用試用資料，勿將 SSH 金鑰、Tunnel 憑證、連線密碼、資料庫或備份放入 Git、工作目錄或 ZIP。

## 公開索引的範圍

伺服器預設回傳 `X-Robots-Tag: noindex, nofollow`。僅正式的 `https://demo.glossquote.com` 解除首頁、七篇操作指南（餐飲點餐、進銷存、設計報價、美髮預約、維修派工、課程候補、房務交接）及其 `?lang=en` 版本的限制。這十六個頁面使用固定的作品與教學資料。登入、團隊、試用介面、API、未列入的網址及預覽站保留限制。存取權限由原有身分檢查與資料隔離負責。

發布前從專案根目錄執行 `node --test systems/tests/studio-indexing.test.mjs`，再執行完整測試。發布後檢查 `/robots.txt` 含正確的 Sitemap 行、`/sitemap.xml` 僅列上述十頁。餐飲與進銷存指南的雙語核對表須與試用程式的實際算例相符，兩個試用入口均須保留語系。抽查每頁的繁英切換、原始 HTML 的標題和內容、canonical、自訂試用連結和標頭。確認 `/team/`、`/api/team/me` 及試用介面仍有 noindex，且正式網域以外的預覽不開放索引。若代理層額外加上限制，先核對實際 HTTP 回應及規則範圍。

## 環境與更新

- Ubuntu 24.04，Node 22.23.5，PostgreSQL 16。資料庫與非特權系統帳號均為 gqsystems，使用 Unix socket 與 peer 驗證。資料庫設定見 postgres.conf，只適用於本系統的專用叢集。應用程式依 systems/package-lock.json 安裝。用獨立的 gqsystems-tunnel 身分執行 connector，憑證僅供該連線使用。Ingress 僅將指定子網域轉發至 http://127.0.0.1:4179，其他一律 404。代理需保留 Host 與 X-Forwarded-Proto，不開放外部存取應用埠。
- 先在獨立環境執行 systems/README.md 的測試。VPS 上的 `GQ_TEST_POSTGRES=peer node --test workspace.test.mjs` 由 gqsystems 執行，測試建立並清理自己的隨機 schema。不可使用其他專案角色。
- 發行包使用已驗收 commit 的 systems/{server.mjs,db.mjs,workspace.mjs,package.json,package-lock.json,public,domains}，另加依 lockfile 安裝並檢查過的 production 模組。先對照 SHA256，再以 root 持有、群組 gqsystems 唯讀，放進 /opt/gqsystems/releases/REVISION。確認上一版路徑及先完成備份，以原子替換方式切換 /opt/gqsystems/current 連結，重啟 gqsystems.service。服務設定見同目錄的 unit。讀回 HTTPS 首頁、帳號、九件作品的 API 及資產，再做不同工作階段交接。部署不需要改 DNS。
- 回退程式先核對 schema 相容性，再將 current 連結切回原 release 並重啟該服務。不要使用清除資料庫的方式回退。第一版若無前版，先停止該專案的公開連線，保留 DB 供診斷。

## 備份及還原演練

gqsystems-backup.timer 每日 03:15（台北）執行，以 postgres 身分將團隊資料輸出至 /var/backups/gqsystems，保留 7 天。排除登入工作階段和匿名試用的資料列。備份含密碼雜湊及試用資料，限管理員使用。同機備份無法防止整台 VPS 遺失。

1. 查看 `systemctl list-timers gqsystems-backup.timer` 和 `systemctl show gqsystems-backup.service -p Result`。需要手動建立備份可執行 `sudo systemctl start gqsystems-backup.service`。
2. 由 postgres 在備份目錄執行 `sha256sum -c BACKUP.dump.sha256`，再用 `pg_restore -l BACKUP.dump` 核對內容。
3. 選擇未使用的演練庫名，以 `createdb -T template0 -O gqsystems RESTORE_DB` 建立空庫。執行 `pg_restore --no-owner --no-acl --exit-on-error --role=gqsystems -d RESTORE_DB BACKUP.dump`，只對空庫演練。核對 gq_teams、gq_members 及代表性資料，gq_sessions 應為空。
4. 確認測試完成後，僅移除當次演練建立的空間。若真的需要接管正式服務，先確認要保留的現況與可回復時間點，停寫、保留原庫、另行切換，勿直接覆蓋。
