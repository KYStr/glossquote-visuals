// This catalog is also the server's price list. Only option IDs cross the write API.
export const catalog={
  shell:{title:['鋁合金外殼','Aluminum case'],options:{
    graphite:['石墨黑','Graphite',0,'#424347'],
    silver:['霧銀','Silver',480,'#b7b9bb'],
    flare:['熔岩橙','Lava',680,'#f5471c']
  }},
  caps:{title:['PBT 鍵帽','PBT keycaps'],options:{
    porcelain:['瓷白','Porcelain',0,'#f0ede5'],
    carbon:['墨炭','Carbon',200,'#272831'],
    mist:['霧藍','Mist',320,'#94afc3']
  }},
  stem:{title:['機械軸','Switches'],options:{
    linear:['焰紅線性','Linear',0,'#fa3918','45 gf · 4.0 mm'],
    tactile:['琥珀段落','Tactile',380,'#e19f16','55 gf · 3.8 mm'],
    silent:['霜藍靜音','Silent',580,'#87beda','42 gf · 3.6 mm']
  }},
  kit:{title:['配件組','Accessory kit'],options:{
    core:['標準組','Standard',0,null,['USB-C 線與拔鍵器','USB-C cable and key puller']],
    travel:['攜行組','Travel',690,null,['標準組加硬殼收納包','Standard kit and hard-shell case']],
    desk:['桌面組','Desk',890,null,['標準組加 80 × 35 cm 桌墊','Standard kit and 80 × 35 cm desk mat']]
  }}
};
export const fields=Object.keys(catalog);
export const basePrice=4280;
export const defaults=Object.fromEntries(fields.map(k=>[k,Object.keys(catalog[k].options)[0]]));
export const total=options=>fields.reduce((sum,key)=>sum+catalog[key].options[options[key]][2],basePrice);
export const validName=name=>typeof name==='string'&&name.length<=40&&/^[\p{L}][\p{L}\p{N} _-]{0,19}$/u.test(name.trim());
export const statuses={
  placed:['待接單','Submitted'],accepted:['已接單','Accepted'],built:['已組裝','Assembled'],
  delivered:['已交付','Delivered'],cancelled:['已取消','Cancelled']
};
export const nextStep={placed:'accept',accepted:'assemble',built:'deliver'};
