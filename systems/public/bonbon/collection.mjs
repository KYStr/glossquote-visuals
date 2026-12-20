// The desk, the member's list and the server share the same six recipes.
export const pieces = [
  {id:'rouge',name:['覆盆子','Raspberry'],fruit:['酸甜','Tangy'],
    inside:['紅寶石巧克力包著覆盆子果凍和酸奶甘納許。','Ruby shell, raspberry jelly and yogurt ganache.'],
    contains:['牛奶、大豆','Milk, soy']},
  {id:'noir',name:['海鹽焦糖','Salt caramel'],fruit:['濃郁','Rich'],
    inside:['金紋黑巧克力，夾著海鹽奶油焦糖和 70% 黑巧甘納許。','Gold-printed dark shell, salted butter caramel and 70% dark ganache.'],
    contains:['牛奶、大豆','Milk, soy']},
  {id:'pistache',name:['開心果','Pistachio'],fruit:['清香','Mellow'],
    inside:['旋紋白巧克力、開心果碎和細磨開心果醬。','Swirled white chocolate, crushed pistachios and silky pistachio paste.'],
    contains:['牛奶、大豆、開心果','Milk, soy, pistachio']},
  {id:'noisette',name:['烤榛果','Hazelnut'],fruit:['酥脆','Crunchy'],
    inside:['牛奶巧克力淋線下，藏著榛果糖霜和薄脆餅乾。','Milk chocolate with dark ribbons, hazelnut praline and wafer crunch.'],
    contains:['牛奶、大豆、榛果、小麥','Milk, soy, hazelnut, wheat']},
  {id:'rose',name:['荔枝玫瑰','Rose & lychee'],fruit:['花香','Floral'],
    inside:['粉紅心形薄殼，裡面是荔枝果泥與玫瑰白巧甘納許。','A pink heart filled with lychee purée and white chocolate rose ganache.'],
    contains:['牛奶、大豆','Milk, soy']},
  {id:'cafe',name:['濃縮咖啡','Espresso'],fruit:['微苦','Bittersweet'],
    inside:['可可粉與金箔點綴的黑巧圓頂，夾著雙份濃縮咖啡餡。','Dark dome with cocoa dust, gold leaf and double espresso cream.'],
    contains:['牛奶、大豆','Milk, soy']}
]
export const classic = pieces.map(p=>p.id)
export const recipe = id=>pieces[classic.indexOf(id)]
export const gifts=[
  {id:'petal',name:['花果雙入','Fruit & flowers'],box:['rouge','rose']},
  {id:'roast',name:['堅果雙入','Nut duo'],box:['noisette','pistache']}
]
export const price=680, goal=3, maxBoxes=5
export const validAlias=s=>typeof s==='string' && /^[\p{L}][\p{L}\p{M}\p{N} _-]{0,15}$/u.test(s) && s===s.trim()
export function available(orders,rewards){
  const used=new Set(rewards.flatMap(r=>r.stamps))
  return orders.filter(o=>o.status==='complete'&&!used.has(o.id)).reverse()
}
