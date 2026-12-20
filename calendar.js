// SPDX-License-Identifier: MIT
import {iso,validate,scheduledTime} from './guard.js';
const DAY=86_400_000;
function boundedInteger(value,min,max,label) {
  if (!Number.isInteger(value)||value<min||value>max) throw Error('Invalid '+label);
  return value;
}
// Map the local civil day at noon to its Hebrew date, independent of provider flags.
function holidayCheck(israel) {
  if(typeof israel!=='boolean')throw Error('Invalid Israel/Diaspora selection');
  const fmt=new Intl.DateTimeFormat('en-US-u-ca-hebrew',{timeZone:'UTC',month:'long',day:'numeric'});
  if(fmt.resolvedOptions().calendar!=='hebrew')throw Error('Hebrew calendar support required');
  const dates=new Set(['1 Tishri','2 Tishri','10 Tishri','15 Tishri','22 Tishri','15 Nisan','21 Nisan','6 Sivan']);
  if(!israel)for(const day of ['16 Tishri','23 Tishri','16 Nisan','22 Nisan','7 Sivan'])dates.add(day);
  return key=>dates.has(fmt.format(new Date(key+'T12:00:00Z')));
}
export function importHebcal(payload, {before=30,after=15,israel}={}) {
  if (!Array.isArray(payload?.items)) throw Error('Calendar response has no items');
  const events=payload.items.filter(i=>['candles','havdalah'].includes(i.category));
  if (!events.length) throw Error('Calendar response has no observance times');
  const windows=[];
  let start=null,last=-Infinity;
  for (const event of events) {
    const date=event.date;
    const t=scheduledTime(date);
    if(t<last) throw Error('Calendar events are not chronological');
    last=t;
    if(event.category==='candles') {
      if(start===null) start=t;
    } else {
      // An initial Havdalah may belong to an interval begun before the requested range.
      if(start===null) { if(windows.length===0) continue; throw Error('Unexpected Havdalah without candle lighting'); }
      windows.push({start:iso(start),end:iso(t)});
      start=null;
    }
  }
  if(windows.length<2) throw Error('Calendar requires at least two complete intervals');
  // Bound coverage strictly to completed intervals. A future unmatched candle is not covered.
  const policy={version:1,source:'hebcal',bufferBeforeMinutes:boundedInteger(before,0,180,'buffer'),
    bufferAfterMinutes:boundedInteger(after,0,180,'buffer'),
    coverageStart:windows[0].start,coverageEnd:windows.at(-1).end,windows};
  const {from:first,until:lastCovered}=validate(policy);
  if(israel!==undefined&&!payload.location?.tzid)throw Error('Calendar timezone required to verify observance');
  if(payload.location?.tzid) {
    const tz=payload.location.tzid;
    const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit',weekday:'short',hour:'2-digit',hourCycle:'h23'});
    const holy=new Set(payload.items.filter(i=>i.category==='holiday'&&i.yomtov===true).map(i=>i.date));
    // Sample local noon (hourly UTC sweep handles all offsets, including fractional offsets).
    const expected=israel===undefined?null:holidayCheck(israel);
    const intervals=windows.map(w=>({start:Date.parse(w.start),end:Date.parse(w.end)}));
    let previous;
    for(let t=first;t<lastCovered;t+=3600000){
      const d=Object.fromEntries(fmt.formatToParts(new Date(t)).map(x=>[x.type,x.value]));
      if(d.hour!=='12')continue;
      const key=d.year+'-'+d.month+'-'+d.day;
      if(expected&&expected(key)!==holy.has(key))
        throw Error('Calendar disagrees with the selected '+(israel?'Israel':'Diaspora')+' holidays on '+key+'. Review the location or import a reviewed policy.');
      const protectedDay=d.weekday==='Sat'||holy.has(key);
      const interval=intervals.find(w=>t>=w.start&&t<w.end);
      if(protectedDay!==Boolean(interval))throw Error('Calendar coverage disagrees with a protected-day marker: '+key);
      if(previous&&interval&&previous.end<interval.start)throw Error('Gap between consecutive protected days: '+key);
      previous=interval;
    }
  }
  return policy;
}
export function calendarURL(options, now=new Date()) {
  const {zip,geonameid,israel=false,candles,havdalah}=options;
  if(typeof israel!=='boolean')throw Error('Invalid Israel/Diaspora selection');
  if(Boolean(zip)===Boolean(geonameid)) throw Error('Specify exactly one --zip or --geonameid');
  if(zip&&!/^\d{5}$/.test(zip)) throw Error('ZIP must be five digits');
  if(geonameid&&!/^\d+$/.test(geonameid)) throw Error('GeoNames ID must be numeric');
  if(zip&&israel) throw Error('US ZIP cannot use Israel calendar');
  const url=new URL('https://www.hebcal.com/hebcal');
  url.search=new URLSearchParams({v:'1',cfg:'json',c:'on',maj:'on',i:israel?'on':'off',
    start:iso(now.getTime()-15*DAY).slice(0,10),end:iso(now.getTime()+400*DAY).slice(0,10),
    geo:zip?'zip':'geoname',[zip?'zip':'geonameid']:zip||geonameid});
  if(candles!==undefined) url.searchParams.set('b',String(boundedInteger(candles,1,120,'candle minutes')));
  if(havdalah!==undefined) url.searchParams.set('m',String(boundedInteger(havdalah,1,180,'Havdalah minutes')));
  else url.searchParams.set('M','on');
  return url;
}
export async function fetchPolicy(options, now=new Date(), fetcher=fetch, onLocation=()=>{}) {
  const url=calendarURL(options,now);
  const response=await fetcher(url,{signal:AbortSignal.timeout(15000),redirect:'error',headers:{accept:'application/json'}});
  if(!response.ok) throw Error('Hebcal request failed: '+response.status);
  const payload=await response.json();
  if(!payload.location?.tzid)throw Error('Calendar location or timezone missing');
  if(options.zip && payload.location.zip!==options.zip)throw Error('Calendar location does not match requested ZIP');
  if(options.geonameid && String(payload.location.geonameid)!==String(options.geonameid))throw Error('Calendar location does not match requested GeoNames ID');
  const policy=importHebcal(payload,{...options,israel:options.israel??false});
  if(Date.parse(policy.coverageStart)>now.getTime()||Date.parse(policy.coverageEnd)<now.getTime()+30*DAY) throw Error('Calendar does not cover the present and next 30 days');
  onLocation({name:payload.location.title||payload.location.city||'',timezone:payload.location.tzid});
  return policy;
}
