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

for(const [city,israel] of [['ny',false],['jerusalem',true]]){
 test(city+' must agree with the requested Hebrew calendar even if provider markers and times agree with each other',()=>{
  const payload=JSON.parse(readFileSync(new URL('./fixtures/'+city+'.json',import.meta.url)));
  assert.doesNotThrow(()=>importHebcal(payload,{israel}));
  assert.throws(()=>importHebcal(payload,{israel:!israel}),/2027-04-23/);
 });
}

test('Pesach I, Pesach II and Shabbat remain continuous even overnight',()=>{
 const payload=JSON.parse(readFileSync(new URL('./fixtures/ny.json',import.meta.url)));
 const p=importHebcal(payload,{israel:false});
 for(let t=Date.parse('2027-04-21T22:53Z');t<Date.parse('2027-04-25T00:43Z');t+=3600000)
  assert.equal(decide(p,new Date(t)).nextAllowed,'2027-04-25T00:43:00.000Z');
 const index=payload.items.findIndex(item=>item.date.startsWith('2027-04-22T'));
 payload.items.splice(index,0,{category:'havdalah',date:'2027-04-22T20:21:00-04:00'});
 assert.throws(()=>importHebcal(payload,{israel:false}),/Gap between consecutive/);
});

test('southern summer and winter, half-hour and quarter-hour zones',()=>{
 for(const [tzid,date,offset] of [
  ['Australia/Adelaide','2027-01-08','+10:30'],
  ['Australia/Adelaide','2027-07-09','+09:30'],
  ['Asia/Kathmandu','2027-01-08','+05:45']
 ]){
  const day=n=>new Date(Date.parse(date)+n*86400000).toISOString().slice(0,10);
  const items=[0,7].flatMap(n=>[
   {category:'candles',date:day(n)+'T18:00:00'+offset},
   {category:'havdalah',date:day(n+1)+'T19:00:00'+offset}
  ]);
  const p=importHebcal({location:{tzid},items},{israel:false});
  assert.equal(decide(p,new Date(day(1)+'T12:00:00'+offset)).decision,'defer');
  assert.equal(decide(p,new Date(day(1)+'T19:15:00'+offset)).decision,'allow');
 }
});

test('provider input rejects an impossible date even if normalizing would restore the original Saturday',()=>{
 const payload=JSON.parse(readFileSync(new URL('./fixtures/ny.json',import.meta.url)));
 const event=payload.items.find(i=>i.date.startsWith('2027-05-01T'));
 event.date=event.date.replace('05-01','04-31');
 assert.throws(()=>importHebcal(payload,{israel:false}),/Invalid calendar fields/);
});
