# C10 見間 FORMA
結合 CHANEL 虛擬試妝、Chaumet 與 Carolina Herrera 虛擬店、Leroy Merlin 空間靈感。原創台灣設計家具商店。滿版有深度的建築攝影感展示間，畫面有大膽朱橘絨布低椅、白梣木圓几、拱形燈、模組沙發等至少四件、奶油粉刷牆、磨石地、幾何天窗、橫向日照、接觸陰影、陳列小物。主視角攝影機推進停到對準焦點商品。商品可點選、左右切換位置與材質，顯示名稱、定價及真實三圍，桌機鍵盤 WASD 與手機導覽、觸控轉向可自由逛。精緻建模，請參考隅所的光照，可借用其方法但勿照搬房間。第一個畫面就有明確「放進我家」按鈕。
## 分工
你完整製作展間模型、主視覺、商品切換、購物清單與預約看樣、後台、測試。**主責另寫試擺視窗、相機、照片、WebXR 模組與範例房照片**。你不要寫 room.mjs、room.css、sample.webp、placement.mjs、xr.mjs。主視覺點擊試擺的函式用動態 import('./room.mjs') 的 openRoom({sku,finish,add,lang})，sku、finish 是字串，lang 為 zh-Hant 或 en，add(sku,finish) 將該品加入清單。沒有這個檔也要能單獨逛展間。關窗恢復展間，試擺時暫停主動畫，注意焦點。
**先寫一個 public/forma/furniture.mjs 給雙方使用**，匯出 products 陣列 [{id,zh,en,width,depth,height,price,finishes:[{id,zh,en}]}]，尺寸以公分為單位。匯出 mesh(sku,finish) 回傳扁平 Float32Array，每個頂點 x,y,z,nx,ny,nz,r,g,b 九個 float，三角形列表，右手米制，正面朝 +Z，Y 向上，原點為地面底部中央，sRGB 色彩 0..1。這份 mesh 同時在你的展間及我的 AR 使用，要有精緻幾何縫線和細節，形狀一致。若主場景需要不同格式，從你的模型轉換出 mesh 給我。所有其他規格見 EDITION-04.md。
