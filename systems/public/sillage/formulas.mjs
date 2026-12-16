// The store and the workspace domain use the same cost table, in whole TWD.
export const blends = [
  {
    key:'ambre', name:['暮橙','Ambre'], title:'Ambre', family:['琥珀柑橘調','Citrus amber'],
    intro:['喜歡溫暖木香的人，試試剛剝開的橘皮和日曬後的雪松。','For lovers of warm woods. Freshly peeled mandarin meets sun-warmed cedar.'],
    notes:[['橘皮','Mandarin peel'],['橙花','Orange blossom'],['琥珀、雪松','Amber & cedar']],
    readings:[
      ['橘皮在指間裂開，細小的油滴帶著一點青苦。','A twist of peel releases a mist of oil with a green, bitter edge.'],
      ['白色橙花的蜜意慢慢浮出，柔化了柑橘的酸。','The honeyed scent of white blossoms softens the tart citrus.'],
      ['雪松留下乾爽的木紋，琥珀的暖意貼著肌膚。','Dry cedar grain settles close to the skin in a veil of warm amber.']
    ],
    prices:{30:2680,50:3680,100:5280}, dye:[0.08,1.12,3.55]
  },{
    key:'rose', name:['緋絨','Velours'], title:'Velours', family:['辛香玫瑰調','Spiced rose'],
    intro:['給偏愛濃郁花香的人。粉紅胡椒先落下，玫瑰和安息香隨後展開。','For those drawn to full florals. Pink pepper leads into rose and benzoin.'],
    notes:[['粉紅胡椒','Pink pepper'],['大馬士革玫瑰','Damask rose'],['安息香','Benzoin']],
    readings:[
      ['輕咬般的胡椒辛香很快散去，留下一點果甜。','A brief prickle of pepper leaves a trace of sweet fruit.'],
      ['花瓣一層層打開，從清晨的露水到熟透的莓果。','Petal by petal, the rose turns from morning dew to ripe berries.'],
      ['安息香的樹脂氣息，讓花香收在柔軟的香草尾韻裡。','Benzoin resin rounds off the flowers with a soft vanilla finish.']
    ],
    prices:{30:2880,50:3980,100:5680},dye:[0.25,3.4,0.95]
  },{
    key:'bois', name:['霧林','Bois'], title:'Bois', family:['杜松木質調','Juniper woods'],
    intro:['喜歡清冽氣息的人，可以從一顆杜松子走進雨後的林間。','For a crisp, cool trail. Crushed juniper leads into a rain-washed forest.'],
    notes:[['杜松子','Juniper berry'],['柏樹','Cypress'],['岩蘭草','Vetiver']],
    readings:[
      ['壓碎一顆杜松子，微涼的辛香裡藏著柑橘氣息。','A crushed juniper berry carries citrus beneath its cool spice.'],
      ['青綠柏葉沾著雨，清透的樹脂香逐漸變得深沉。','Rain on green cypress needles gives way to deeper resin.'],
      ['泥土和草根的氣味慢慢升起，乾燥中帶一點煙燻。','Earth and roots rise slowly into a dry, smoky finish.']
    ],
    prices:{30:2780,50:3780,100:5480},dye:[2.0,0.72,0.7]
  }
]
export const sizes=[30,50,100]
export const stages=[['前調','Top'],['中調','Heart'],['後調','Base']]
export const statusText={
  placed:['待調製','Awaiting blend'], blending:['調製中','Blending'], packed:['已裝盒','Packed'],
  shipped:['已模擬出貨','Simulated shipment'], cancelled:['已取消','Cancelled']
}
export const advance={placed:'blend',blending:'pack',packed:'ship'}
export const capacity=12
export const giftFee=360, markFee=200
export const standard={formula:'ambre',size:50,mark:'',gift:false,qty:1}
export const findBlend=key=>blends.find(b=>b.key===key)
export const totalFor=({formula,size,mark,gift,qty})=>
  (findBlend(formula).prices[size]+(gift?giftFee:0)+(mark?markFee:0))*qty
export const validMark=s=>typeof s==='string' && (!s || (/^[A-Za-z0-9][A-Za-z0-9 .'-]{0,11}$/.test(s)&&s.trim()===s))
export const validAlias=s=>typeof s==='string' && /^\p{L}[\p{L}\p{M}\d .'-]{0,19}$/u.test(s)&&s.trim()===s
export const codes={nickname:['請輸入 1 到 20 字的假名，以文字開頭。','Use a fictional name of 1–20 characters starting with a letter.'],
  mark:['刻字限 12 字，以英文字母或數字開頭，可含空格、點、單引號及連字號。','Use up to 12 letters A–Z, numbers, spaces, periods, apostrophes or hyphens. Start with a letter or number.'],
  qty:['每筆可選 1 到 3 瓶。','Choose 1–3 bottles per order.'],
  sold:['這批配方剩餘瓶數不足，請減少數量或換款。','This batch is short. Choose fewer bottles or another scent.']}
