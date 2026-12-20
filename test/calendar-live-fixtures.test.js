import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {importHebcal} from '../calendar.js';
import {decide} from '../guard.js';
// Public example calendars fetched from Hebcal on 2026-12-19, CC BY 4.0.
// Calendar markers are a cross-check against the importer, not an independent halachic source.
const expected={
 ny:['2027-04-22','2027-04-23','2027-04-28','2027-04-29','2027-06-11','2027-06-12','2027-10-02','2027-10-03','2027-10-11','2027-10-16','2027-10-17','2027-10-23','2027-10-24'],
 jerusalem:['2027-04-22','2027-04-28','2027-06-11','2027-10-02','2027-10-03','2027-10-11','2027-10-16','2027-10-23']
};
for(const city of Object.keys(expected)){
 test(city+' full 2027 observance calendar: 365 sampled dates and every interior boundary',()=>{
  const payload=JSON.parse(readFileSync(new URL('./fixtures/'+city+'.json',import.meta.url)));
  const p=importHebcal(payload);
  assert.deepEqual(payload.items.filter(i=>i.yomtov).map(i=>i.date),expected[city]);
  const tz=payload.location.tzid;
  const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit',weekday:'short'});
  for(let t=Date.UTC(2027,0,1,12);t<Date.UTC(2028,0,1,12);t+=86400000){
    const x=Object.fromEntries(fmt.formatToParts(new Date(t)).map(p=>[p.type,p.value]));
    const day=x.year+'-'+x.month+'-'+x.day;
    const block=x.weekday==='Sat'||expected[city].includes(day);
    assert.equal(decide(p,new Date(t)).decision,block?'defer':'allow',city+' '+day);
  }
  for(const w of p.windows.slice(1,-1)){
    const start=Date.parse(w.start)-30*60000,end=Date.parse(w.end)+15*60000;
    assert.equal(decide(p,new Date(start)).decision,'defer');
    assert.equal(decide(p,new Date(end-1)).decision,'defer');
    // A later adjacent window may conservatively extend the blackout.
    if(!p.windows.some(x=>Date.parse(x.start)-30*60000<=end&&Date.parse(x.end)+15*60000>end))assert.equal(decide(p,new Date(end)).decision,'allow');
  }
 });
 test(city+' missing candle/Havdalah pair is rejected when calendar markers disagree',()=>{
  const payload=JSON.parse(readFileSync(new URL('./fixtures/'+city+'.json',import.meta.url)));
  const candle=payload.items.findIndex(x=>x.category==='candles'&&x.date.startsWith('2027-01-08'));
  const end=payload.items.findIndex(x=>x.category==='havdalah'&&x.date.startsWith('2027-01-09'));
  payload.items=payload.items.filter((_,i)=>i!==candle&&i!==end);
  assert.throws(()=>importHebcal(payload));
 });
}
