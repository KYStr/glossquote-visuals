import assert from 'node:assert/strict';
import test from 'node:test';
import { convertArea, mountArea } from './area-converter.mjs';

test('round only the final display, including a half at the fourth decimal', () => {
  for (const [input, ping] of [['100','30.25'],['0.02','≈ 0.0061'],[' ．５ ','≈ 0.1513'],['000.0001','< 0.0001']]) {
    assert.equal(convertArea('sqm',[input]).ping,ping);
  }
  for (const [input, sqm] of [['30.25','100'],['1','≈ 3.3058'],['5','≈ 16.5289']]) {
    assert.equal(convertArea('ping',[input]).sqm,sqm);
  }
  for (let i=1;i<=100;i++) {
    assert.deepEqual(convertArea('ping',[String(i*121)]), {sqm:String(i*400),ping:String(i*121)});
  }
});

test('centimetres can represent small rooms and fractional measurements', () => {
  assert.deepEqual(convertArea('cm', ['300','400']), {sqm:'12',ping:'3.63'});
  assert.deepEqual(convertArea('cm', ['４００','３００']), {sqm:'12',ping:'3.63'});
  assert.deepEqual(convertArea('cm', ['３０５．５','３９８']), {sqm:'12.1589',ping:'≈ 3.6781'});
  assert.deepEqual(convertArea('cm', ['1','1']), {sqm:'0.0001',ping:'< 0.0001'});
  assert.deepEqual(convertArea('cm', ['.0001','.0001']), {sqm:'< 0.0001',ping:'< 0.0001'});
  assert.deepEqual(convertArea('cm', ['9999999.9999','9999999.9999']),
    {sqm:'≈ 9999999999.8',ping:'≈ 3024999999.9395'});
});

test('empty, malformed and nonpositive measurements never yield a stale area', () => {
  for (const raw of ['-1','+1','0','０．００','1,123','.','1e-1','Infinity','NaN','1.22222','10000000','１２。５','9cm','<b>']) {
    assert.deepEqual(convertArea('cm',['400',raw]),{invalid:[false,true]});
  }
  assert.deepEqual(convertArea('cm',['','350']),{invalid:[false,false]});
  assert.deepEqual(convertArea('cm',['  ','-1']),{invalid:[false,true]});
  assert.throws(()=>convertArea('other',['300']),RangeError);
  assert.throws(()=>convertArea('cm',['300']),RangeError);
});

function setup(en) {
  const selectable = value => {
    const events={};
    return { value, addEventListener(k,fn) { events[k]=fn; },
      setAttribute(k,v) { this[k]=v; }, removeAttribute(k) { delete this[k]; },
      change(v,type='input') {this.value=v;events[type]();} };
  };
  const groups=['sqm','ping','cm'].map(areaMode=>({dataset:{areaMode}}));
  const inputs=['100','1','300','400'].map((n,i)=>({
    ...selectable(n),closest:()=>groups[Math.min(2,i)]
  }));
  const select=selectable('sqm'),output={};
  const root={ querySelector:key=>({select,output})[key],
    querySelectorAll:key=>({'[data-area-mode]':groups,input:inputs})[key] };
  let mounted=false;
  mountArea({content:{cloneNode:()=>root},replaceWith:node=>{mounted=node===root;}},en);
  assert(mounted);
  return {select,output,inputs,groups};
}

for(const en of [false,true]) test((en?'en':'zh-Hant')+' unit switches, invalid state and recovery', () => {
  const {select,output,inputs,groups}=setup(en), unit=en?'ping':'坪';
  const show=()=>groups.filter(el=>!el.hidden).map(el=>el.dataset.areaMode);
  assert.deepEqual(show(),['sqm']);
  assert.equal(output.textContent,'30.25 '+unit+'  /  100 m²');
  select.change('cm','change');
  assert.deepEqual(show(),['cm']);
  assert.equal(output.textContent,'3.63 '+unit+'  /  12 m²');
  inputs[2].change('0');
  assert.match(output.textContent,en?/positive numbers/:/大於 0/);
  assert.equal(inputs[2]['aria-invalid'],'true');
  inputs[2].change('');
  assert.match(output.textContent,en?/Enter all/:/所有尺寸/);
  assert.equal(inputs[2]['aria-invalid'],undefined);
  inputs[2].change('500');
  assert.equal(output.textContent,'6.05 '+unit+'  /  20 m²');
  select.change('ping','change');
  assert.deepEqual(show(),['ping']);
  assert.equal(output.textContent,'≈ 3.3058 m²  /  1 '+unit);
  inputs[1].change('30.25');
  assert.equal(output.textContent,'100 m²  /  30.25 '+unit);
  select.change('cm','change');
  assert.equal(output.textContent,'6.05 '+unit+'  /  20 m²');
});
