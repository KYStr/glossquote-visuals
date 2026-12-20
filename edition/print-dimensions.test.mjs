import test from 'node:test';
import assert from 'node:assert/strict';
import { dimensions, mountPrint } from './print-dimensions.mjs';

test('trim sizes, bleed per edge, exact multiples and rounding',()=>{
  assert.deepEqual(dimensions('card','landscape','1','300'),{trim:[90,54],file:[92,56],pixels:[1087,662]});
  assert.deepEqual(dimensions('card','portrait','0','300'),{trim:[54,90],file:[54,90],pixels:[638,1063]});
  assert.deepEqual(dimensions('A3','portrait','3','300'),{trim:[297,420],file:[303,426],pixels:[3579,5032]});
  assert.deepEqual(dimensions('A2','landscape','3','300'),{trim:[594,420],file:[600,426],pixels:[7087,5032]});
  assert.deepEqual(dimensions('A2','portrait',' 1.2 ',' 254 '),{trim:[420,594],file:[422.4,596.4],pixels:[4224,5964]});
  assert.deepEqual(dimensions('card','landscape','.5','254').pixels,[910,550]);
});

test('never round down and do not add an extra pixel on exact boundaries',()=>{
  for(const [key,w,h] of [['A3',297,420],['A2',420,594],['card',54,90]]) {
    for(const orientation of ['portrait','landscape']) {
      for(let margin=0;margin<=100;margin++) for(const ppi of [72,96,127,150,254,300,508,600,1200]) {
        const result=dimensions(key,orientation,String(margin/10),String(ppi));
        const sides=orientation==='portrait'?[w,h]:[h,w];
        assert.deepEqual(result.trim,sides);
        sides.forEach((side,i)=>{
          const tenths=side*10+2*margin;
          assert.equal(result.file[i],tenths/10);
          assert((result.pixels[i]-1)*254<tenths*ppi && result.pixels[i]*254>=tenths*ppi);
        });
      }
    }
  }
});

test('reject unsupported formats, non-numeric values, invalid ranges and partial input',()=>{
  for(const key of ['toString','constructor','__proto__','A4','',null,[]]) {
    assert.equal(dimensions(key,'portrait','1','300').error,'format');
  }
  assert.equal(dimensions('card','left','1','300').error,'orientation');
  const invalid=['',' ','.','1e1','0xA','+2','-1','2.','1,0','10.1','11.0','3mm','Infinity',null,undefined,0,[],{}];
  for(const bleed of [...invalid,'0.01','11','01.20']) assert.equal(dimensions('card','landscape',bleed,'300').error,'bleed');
  for(const dpi of [...invalid,'0','71','1201','300.0']) assert.equal(dimensions('A3','portrait','0',dpi).error,'ppi');
});

test('mount outside order controls, update format, change orientation and clear stale output in both locales',()=>{
  for(const en of [true,false]) for(const card of [true,false]) {
    const values=card ? {orientation:'landscape',bleed:'1',ppi:'300'} :
      {format:'A3',orientation:'portrait',bleed:'3',ppi:'300'};
    const fields=Object.fromEntries(Object.entries(values).map(([print,value])=>[print,{
      value,dataset:{print},setAttribute(k,v){this[k]=v},removeAttribute(k){delete this[k]}
    }]));
    const output={}, hooks={};
    const root={dataset:card?{fixed:'card'}:{},
      querySelectorAll(key){assert.equal(key,'[data-print]');return Object.values(fields)},
      querySelector(key){assert.equal(key,'output');return output},
      addEventListener(key,fn){hooks[key]=fn}
    };
    mountPrint(root,en);
    assert(output.textContent.includes(card?'1087 × 662 px':'3579 × 5032 px'));
    if(!card) fields.format.value='A2';
    fields.orientation.value=card?'portrait':'landscape';
    hooks.change();
    assert(output.textContent.includes(card?'662 × 1087 px':'7087 × 5032 px'));
    fields.bleed.value='';
    hooks.input();
    assert(!output.textContent.includes('px') && output.textContent.includes(en?'edge':'出血'));
    assert.equal(fields.bleed['aria-invalid'],'true');
    fields.bleed.value='0';fields.ppi.value='71';hooks.input();
    assert.equal(fields.bleed['aria-invalid'],undefined);
    assert.equal(fields.ppi['aria-invalid'],'true');
    assert(output.textContent.includes('1200') && !output.textContent.includes('px'));
    fields.ppi.value='300';hooks.input();
    assert(output.textContent.includes(card?'638 × 1063 px':'7016 × 4961 px'));
    assert.equal(fields.ppi['aria-invalid'],undefined);
  }
});
