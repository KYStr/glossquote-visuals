import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { defaults, measure, activate } from './sofa-fit.mjs';
import { describeWork } from './discovery.mjs';

const calculate = (overrides={},en=false)=>measure({...defaults,...overrides},en);

test('the two example widths and the showroom sofa use both side clearances',()=>{
  assert.deepEqual(calculate().lines,[
    '扣掉兩側留白，沙發最寬可選 220 公分',
    '雙人座 190 公分，放得下，扣除留白後多出 30 公分',
    '三人座 228 公分，還差 8 公分',
    '展間疊嶼 224 公分，還差 4 公分'
  ]);
  assert.deepEqual(calculate({wall:'244'},true).lines.slice(-1),['Showroom Fold 224 cm · fits exactly']);
  assert.match(calculate({wall:'228',side:'0'},true).lines[2],/fits exactly$/);
  assert.match(calculate({wall:'300'},true).lines[3],/56 cm to spare$/);
});

test('full-width numerals, decimal cm and the last millimetre',()=>{
  assert.deepEqual(calculate({wall:'　２４０．０ ',side:'１０',two:'190,0'}),calculate());
  const {lines} = calculate({wall:'220.8',side:'.4',two:'219.9',three:'220.1'});
  assert.match(lines[0],/ 220 公分$/);
  assert.match(lines[1],/多出 0.1 公分$/);
  assert.match(lines[2],/還差 0.1 公分$/);
  assert.match(calculate({wall:'0.3',side:'0.1',two:'0.1'}).lines[1],/剛好放得下$/);
  assert.match(calculate({wall:'9999.9',side:'０'}).lines[0],/9999.9 公分$/);
});

test('no permissive parsing, no negative length or stale comparison',()=>{
  for(const bad of [' ',null,undefined,'1e3','NaN','-1','0x10','200cm','1.22','1,000','2.','10000','<i>','+8']){
    for(const key of Object.keys(defaults)){
      const {lines,invalid} = calculate({[key]:bad});
      assert.deepEqual(invalid,[key],key+String(bad));
      assert.equal(lines.length,1);
      assert(!lines[0].includes('<'));
    }
  }
  assert.deepEqual(calculate({wall:'0',two:'0',three:'0'}).invalid,['wall','two','three']);
  for (const side of ['120','120.1']) assert.deepEqual(calculate({side}).invalid,['wall','side']);
});

test('editing and resetting update a single live region and restore focus',()=>{
  for(const lang of ['zh-Hant','en']){
    const events={},controls={},output=Array.from({length:4},()=>({textContent:'previous'}));
    let focus;
    for(const key of Object.keys(defaults)){
      controls['#gq-fit-'+key]={value:defaults[key],
        setAttribute(k,v){this[k]=v},focus(){focus=key}};
    }
    controls['[data-fit-reset]']={addEventListener(k,f){events[k]=f}};
    const group={lang,disabled:true,querySelector:k=>controls[k],
      querySelectorAll:()=>output,addEventListener(k,f){events[k]=f}};
    activate(group);
    const read=()=>output.map(n=>n.textContent);
    assert.equal(group.disabled,false);
    assert.deepEqual(read(),calculate({},lang==='en').lines);
    const entry=controls['#gq-fit-three'];
    entry.value='';events.input();
    assert.equal(entry['aria-invalid'],'true');
    assert.deepEqual(read().slice(1),['','','']);
    entry.value='220';events.change();
    assert.equal(entry['aria-invalid'],'false');
    assert.match(read()[2],lang==='en'?/fits exactly$/:/剛好放得下$/);
    events.click();
    assert.equal(focus,'wall');
    assert.deepEqual(read(),calculate({},lang==='en').lines);
  }
});

test('no form submission, network calls, HTML insertion or persistence',async()=>{
  const source=await readFile(new URL('./sofa-fit.mjs',import.meta.url),'utf8');
  assert(!/innerHTML|fetch\(|\bXMLHttpRequest\b|localStorage|sessionStorage|document\.cookie|location\.|\.submit\(|import\(/.test(source));
  assert.throws(()=>describeWork('<html><head><title>Old</title></head></html>','zh-hant','forma'));
});
