// SPDX-License-Identifier: MIT
import {iso,validate} from './guard.js';
const DAY=86_400_000;
function boundedInteger(value,min,max,label) {
  if (!Number.isInteger(value)||value<min||value>max) throw Error('Invalid '+label);
  return value;
}
export function importHebcal(payload, {before=30,after=15}={}) {
  if (!Array.isArray(payload?.items)) throw Error('Calendar response has no items');
  const events=payload.items.filter(i=>['candles','havdalah'].includes(i.category));
  if (!events.length) throw Error('Calendar response has no observance times');
  const windows=[];
  let start=null,last=-Infinity;
  for (const event of events) {
    const date=event.date;
    if (typeof date!=='string'||!/(Z|[+-]\d{2}:\d{2})$/.test(date)||!Number.isFinite(Date.parse(date))) throw Error('Calendar time has no valid offset');
    const t=Date.parse(date);
    if(t<last) throw Error('Calendar events are not chronological');
    last=t;
    if(event.category==='candles') {
      if(start===null) start=date;
    } else {
      // An initial Havdalah may belong to an interval begun before the requested range.
      if(start===null) { if(windows.length===0) continue; throw Error('Unexpected Havdalah without candle lighting'); }
      windows.push({start:iso(Date.parse(start)),end:iso(t)});
      start=null;
    }
  }
  if(windows.length<2) throw Error('Calendar requires at least two complete intervals');
  // Bound coverage strictly to completed intervals. A future unmatched candle is not covered.
  const policy={version:1,source:'hebcal',bufferBeforeMinutes:boundedInteger(before,0,180,'buffer'),
    bufferAfterMinutes:boundedInteger(after,0,180,'buffer'),
    coverageStart:windows[0].start,coverageEnd:windows.at(-1).end,windows};
  validate(policy);
  if(payload.location?.tzid) {
    const tz=payload.location.tzid;
    const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit',weekday:'short',hour:'2-digit',hourCycle:'h23'});
    const holy=new Set(payload.items.filter(i=>i.category==='holiday'&&i.yomtov===true).map(i=>i.date));
    // Sample local noon (hourly UTC sweep handles all offsets, including fractional offsets).
    const first=Date.parse(policy.coverageStart)+DAY,lastCovered=Date.parse(policy.coverageEnd)-DAY;
    for(let t=first;t<lastCovered;t+=3600000){
      const d=Object.fromEntries(fmt.formatToParts(new Date(t)).map(x=>[x.type,x.value]));
      if(d.hour!=='12')continue;
      const key=d.year+'-'+d.month+'-'+d.day;
      const protectedDay=d.weekday==='Sat'||holy.has(key);
      const covered=policy.windows.some(w=>t>=Date.parse(w.start)&&t<Date.parse(w.end));
      if(protectedDay!==covered)throw Error('Calendar coverage disagrees with a protected-day marker: '+key);
    }
  }
  return policy;
}
export function calendarURL(options, now=new Date()) {
  const {zip,geonameid,israel=false,candles,havdalah}=options;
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
  const policy=importHebcal(payload,options);
  if(Date.parse(policy.coverageStart)>now.getTime()||Date.parse(policy.coverageEnd)<now.getTime()+30*DAY) throw Error('Calendar does not cover the present and next 30 days');
  onLocation({name:payload.location.title||payload.location.city||'',timezone:payload.location.tzid});
  return policy;
}
