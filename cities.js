// SPDX-License-Identifier: MIT
import {readFileSync,readdirSync} from 'node:fs';
import {gunzipSync} from 'node:zlib';
const dir=new URL('./data/',import.meta.url);
let index;
const normalize=s=>s.normalize('NFKD').replace(/\p{M}/gu,'').toLowerCase().trim();
export function searchCities(query, limit=10) {
  const terms=normalize(query).split(/[\s,]+/).filter(Boolean);
  if(!terms.length)return [];
  index??=readdirSync(dir).filter(f=>/^cities-\d+\.json\.gz$/.test(f)).flatMap(f=>JSON.parse(gunzipSync(readFileSync(new URL(f,dir)))));
  const countries=new Intl.DisplayNames(['en'],{type:'region'});
  return index.flatMap(([id,name,ascii,code,region,timezone,population])=>{
    const country=countries.of(code)||code,haystack=normalize([name,ascii,region,country,code,timezone].join(' '));
    if(!terms.every(t=>haystack.includes(t)))return [];
    const q=normalize(query),n=normalize(name),a=normalize(ascii);
    return [{id,name,region,country,code,timezone,population,rank:n===q||a===q?3:n.startsWith(q)||a.startsWith(q)?2:1}];
  }).sort((a,b)=>b.rank-a.rank||b.population-a.population||a.name.localeCompare(b.name)).slice(0,limit);
}
