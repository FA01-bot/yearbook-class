# 拾頁 · 全班選圖室

[全班共用入口](https://fa01-bot.github.io/yearbook-class/)　·　[直接進入](https://yearbook-class-32.yearbook-picker.workers.dev/)

## 同學使用方式

點自己的座號並確認，1 至 32 號都用同一個網址。初選每人看 215 張，順序因座號而異，換機後仍然固定。點按按鈕或按方向鍵投票。稍後再看不算完成。離開前等「已儲存」，換裝置點同一座號即可。

選完可從「我的選票」查看縮圖並改票。若想提前計票，按「固定選票」並確認，之後無法改票，座號會從首頁隱藏。固定後可以看到本輪即時統計。原瀏覽器記住查閱碼，換機請在首頁「用查閱碼看本輪結果」輸入含座號的完整代碼。共用電腦請先保存查閱碼，再清除此機查閱紀錄。未固定前無法查看本輪統計。全班結束一輪後，該輪統計公開。

全班只投一輪。投票於台灣時間 2027 年 1 月 7 日早上 7:30 截止，重新部署不會重算。到期由排程或下一次請求結算，當下已同步 215 張喜歡或淘汰的選票自動計入，不重複計票。未投完或仍有稍後再看者棄權。依喜歡票數取前三名，入選分界平票由班上討論，零票不入選。

首頁的「測試座號」只在該分頁記憶體內試玩，完成後重新洗牌，重整即清空，不計入統計。音樂預設關閉，可自行開關。

## 限制

座號採信任制。知道網址的人可操作未鎖定座號，不能防止冒用。查閱碼只用於固定後跨裝置看統計，請勿外傳。任何知道網站網址的人都可下載圖片。網站不要求第三方 Cookie，需要瀏覽器允許本機網站儲存。首頁和投票頁在前景每 8 秒更新。未同步的票只在原裝置。

## 維護

此專案單獨使用 Cloudflare Worker yearbook-class-32 與 SQLite Durable Object ClassBook。資料表 data 存放 meta 輪次、累計票數與每輪各座號獨立列。GitHub Pages 來源 main /docs。請勿將全班程式部署到三人版 Worker。

用 Node 24 執行 npm ci 和 npx playwright install chromium。原圖及 public/media 另存。初次可用安裝 Pillow 的 Python 執行 python prepare.py "原圖資料夾" 和 python verify.py "原圖資料夾"。投票途中勿重新排列圖片、改座號或更改亂數算法。npm test 驗證模型與截止結算，node experience-test.mjs 驗證試玩隔離、改票及音樂。分別開全新的 npx wrangler dev --local --port 28801 --persist-to ../flow-new 和 28803 埠不同目錄，執行 node flow.mjs 與 node api-test.mjs。測試僅寫入本機。部署用 npx wrangler deploy。可透過 Cloudflare 部署歷程回滾程式，資料獨立保存。

管理 API 預設停用。如需當輪解鎖、備份或處理平手，管理者用 npx wrangler secret put MANAGER 設長隨機密鑰，在本機環境變數 MANAGER 設同值，不要提交或傳給同學。先執行 node manage.mjs backup 保存私人備份，再以 node manage.mjs status 取得當前輪次與版本。使用 node manage.mjs unlock 輪次 版本 座號 可撤回當輪固定並扣除該票。node manage.mjs resolve 輪次 版本 圖片索引... 僅可選同票者，以 names.json 從 0 開始的索引表示。管理後以 npx wrangler secret delete MANAGER 關閉管理入口。備份包含查閱碼，務必保密。
