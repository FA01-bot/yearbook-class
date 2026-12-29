# 拾頁 · 全班選圖室

[全班共用入口](https://fa01-bot.github.io/yearbook-class/)　·　[直接進入](https://yearbook-class-32.yearbook-picker.workers.dev/)

## 同學使用方式

點自己的座號並確認，1 至 32 號都用同一個網址。初選每人看 215 張，順序因座號而異，換機後仍然固定。左右滑動或按方向鍵投票。稍後再看不算完成。離開前等「已儲存」，換裝置點同一座號即可。

選完請檢查，再按「固定選票」並確認。這時才計票，座號會從首頁隱藏。固定後可以看到本輪即時統計。原瀏覽器記住查閱碼，換機請在首頁「用查閱碼看本輪結果」輸入含座號的完整代碼。共用電腦請先保存查閱碼，再清除此機查閱紀錄。未固定前無法查看本輪統計。全班結束一輪後，該輪統計公開。

全班固定後自動開下一輪。初選取前 30 張，複選每人選 10 張，取前 10 張進決選。兩輪分界同票全數保留。決選每人選 3 張，遇到最後名額平票會再投同票候選，若仍無法縮小範圍，由班級討論後管理者確認。最後可取得三張原圖及排名 CSV。

## 限制

座號採信任制。知道網址的人可操作未鎖定座號，不能防止冒用。查閱碼只用於固定後跨裝置看統計，請勿外傳。任何知道網站網址的人都可下載圖片。網站不要求第三方 Cookie，需要瀏覽器允許本機網站儲存。首頁和投票頁在前景每 8 秒更新。未同步的票只在原裝置。

## 維護

此專案單獨使用 Cloudflare Worker yearbook-class-32 與 SQLite Durable Object ClassBook。資料表 data 存放 meta 輪次、累計票數與每輪各座號獨立列。GitHub Pages 來源 main /docs。請勿將全班程式部署到三人版 Worker。

用 Node 24 執行 npm ci 和 npx playwright install chromium。原圖及 public/media 另存。初次可用安裝 Pillow 的 Python 執行 python prepare.py "原圖資料夾" 和 python verify.py "原圖資料夾"。投票途中勿重新排列圖片、改座號或更改亂數算法。npm test 驗證模型。分別開全新的 npx wrangler dev --local --port 28801 --persist-to ../flow-new 和 28803 埠不同目錄，執行 node flow.mjs 與 node api-test.mjs。測試僅寫入本機。部署用 npx wrangler deploy。可透過 Cloudflare 部署歷程回滾程式，資料獨立保存。

管理 API 預設停用。如需提前結算、當輪解鎖、備份或處理再次平手，管理者用 npx wrangler secret put MANAGER 設長隨機密鑰，在本機環境變數 MANAGER 設同值，不要提交或傳給同學。先執行 node manage.mjs backup 保存私人備份，再以 node manage.mjs status 取得當前輪次與版本。使用 node manage.mjs unlock 輪次 版本 座號 可撤回當輪固定並扣除該票。node manage.mjs advance 輪次 版本 僅計入已固定的票並結束本輪。node manage.mjs resolve 輪次 版本 圖片索引... 僅可選再次同票者，以 names.json 從 0 開始的索引表示。管理後以 npx wrangler secret delete MANAGER 關閉管理入口。備份包含查閱碼，務必保密。
