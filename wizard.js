// SPDX-License-Identifier: MIT
import {decide,validate} from './guard.js';
import {searchCities} from './cities.js';
const line='────────────────────────────────────────';
const CANCEL=Symbol('cancel');
export async function runWizard({ask,write=console.log,lookup=searchCities,fetchPolicy,install,now=()=>new Date(),existingFiles=[],github=false,preview}) {
  async function input(prompt) {
    const answer=await ask(prompt);
    if(answer===undefined||answer===null||/^q(uit)?$/i.test(answer.trim()))throw CANCEL;
    return answer.trim();
  }
  async function choice(prompt,choices,defaultValue) {
    for(;;) {
      const answer=await input(prompt);
      if(!answer&&defaultValue!==undefined)return defaultValue;
      if(choices.includes(answer))return answer;
      write('  Please choose '+choices.join(' / ')+'.');
    }
  }
  async function minutes(prompt,defaultValue,min,max) {
    for(;;){
      const value=await input(prompt+' ['+defaultValue+']: ');
      if(!value)return defaultValue;
      if(/^\d+$/.test(value)&&Number(value)>=min&&Number(value)<=max)return Number(value);
      write('  Enter a whole number from '+min+' to '+max+'.');
    }
  }
  try {
    write('\n'+line+'\n  My Agents Keep Shabbat\n  שבתות וימים טובים\n  Made with purpose by Hankified\n'+line+'\n  Technology should adapt to Jewish life,\n  not the other way around.\n  Type q at any prompt to cancel. Nothing is written before approval.\n');
    let location,options;
    for(;;){
      const query=await input('City or US ZIP (or GeoNames ID as id:123): ');
      if(/^\d{5}$/.test(query)){options={zip:query};location={name:'US ZIP '+query};break;}
      if(/^id:\d+$/.test(query)){options={geonameid:query.slice(3)};location={name:'GeoNames '+options.geonameid};break;}
      const matches=lookup(query);
      if(!matches.length){write('  No match. Try a nearby city, US ZIP, or known GeoNames ID.');continue;}
      matches.forEach((c,i)=>write('  '+(i+1)+'. '+[c.name,c.region,c.country].filter(Boolean).join(', ')+' · '+c.timezone));
      const picked=await choice('Choose a city (0 to search again): ',['0',...matches.map((_,i)=>String(i+1))]);
      if(picked==='0')continue;
      location=matches[Number(picked)-1];options={geonameid:location.id};break;
    }
    write('\nCalendar tradition\n  1. Diaspora'+(options.zip?' (US ZIP)':'\n  2. Israel'));
    options.israel=(await choice(options.zip?'Confirm Diaspora (1): ':'Choose 1 or 2 (explicit selection): ',options.zip?['1']:['1','2']))==='2';
    write('\nCandle lighting: use provider local default or your approved custom offset.');
    if(await choice('1. Local default  2. Custom [1]: ',['1','2'],'1')==='2')options.candles=await minutes('Minutes before sunset',18,1,120);
    write('\nHavdalah: choose your approved minhag. No setting is a halachic ruling.');
    const end=await choice('1. Nightfall (8.5°)  2. 72 minutes after sunset  3. Custom minutes [1]: ',['1','2','3'],'1');
    if(end==='2')options.havdalah=72;
    if(end==='3')options.havdalah=await minutes('Minutes after sunset',42,1,180);
    options.before=await minutes('Additional minutes before candle lighting',30,0,180);
    options.after=await minutes('Additional minutes after Havdalah',15,0,180);
    const hints={
      'AGENTS.md':'Shared instructions', '.codex':'Codex', '.cursor':'Cursor', '.windsurf':'Windsurf',
      '.claude':'Claude Code','CLAUDE.md':'Claude Code','.gemini':'Gemini CLI','GEMINI.md':'Gemini CLI',
      '.github/copilot-instructions.md':'GitHub Copilot','.continue':'Continue (manual rules)',
      '.aider.conf.yml':'Aider (--read AGENTS.md)','package.json':'Node project (use run)',
      'pyproject.toml':'Python project (use run)','requirements.txt':'Python project (use run)'
    };
    const detected=new Set(existingFiles.map(f=>hints[f]).filter(Boolean));
    write('\nProject hints only: '+([...detected].join(', ')||'none detected'));
    const suggests=(...names)=>names.some(name=>existingFiles.includes(name));
    if(suggests('.claude','CLAUDE.md'))write('  Claude Code: review CLAUDE.md and any imports first.');
    if(suggests('.gemini','GEMINI.md'))write('  Gemini CLI: choose GEMINI.md for project context.');
    if(suggests('.cursor','.windsurf','.codex','AGENTS.md'))write('  Share one AGENTS.md across tools that read it. Check for nested overrides.');
    if(suggests('.github/copilot-instructions.md')&&github)write('  Copilot: review the existing repository instructions (option 5).');
    if(suggests('.continue','.aider.conf.yml','requirements.txt','package.json','pyproject.toml'))
      write('  For custom agents, choose policy only and connect run. Review manual editor rules separately.');
    if(existingFiles.includes('SHABBAT.md')){
      write('Existing SHABBAT.md left untouched. Its rules and coverage cannot be inferred safely.');
      if(!/^y$/i.test(await input('Set up an independent policy after reviewing any conflicts? [y/N]: ')))throw CANCEL;
    }
    const files={'1':'AGENTS.md','2':'CLAUDE.md','3':null,'4':'GEMINI.md'};
    if(github)files['5']='.github/copilot-instructions.md';
    write('\nAdvisory instructions · choose one shared file or policy only');
    for(const [key,file] of Object.entries(files)){
      write('  '+key+'. '+(file||'Policy only')+(existingFiles.includes(file)?' (exists)':'')+
        (key==='1'?' · Codex / compatible Cursor and Windsurf versions':''));
    }
    const agentFile=files[await choice('Choose [1]: ',Object.keys(files),'1')];
    const plan=agentFile&&preview?preview(agentFile):null;
    write('\nHebcal will receive your location ID or ZIP, calendar choice and time settings.\n  Your extra buffers stay local. No telemetry.');
    if(await choice('Fetch calendar and preview? [y/N]: ',['y','Y','n','N'],'n').then(v=>v.toLowerCase())!=='y')throw CANCEL;
    let providerLocation;
    const policy=await fetchPolicy(options,now(),undefined,value=>{providerLocation=value;});
    const outcome=decide(policy,now());
    if(outcome.decision!=='allow')throw Error('Setup blocked: '+outcome.reason);
    const upcoming=validate(policy).windows.filter(w=>w.start>now().getTime()).slice(0,3);
    const timezone=providerLocation?.timezone||location.timezone||'UTC';
    const fmt=new Intl.DateTimeFormat('en-US',{timeZone:timezone,dateStyle:'full',timeStyle:'short'});
    write('\n'+line+'\n  Review your observance policy\n'+line);
    write('Location: '+(providerLocation?.name||[location.name,location.region,location.country].filter(Boolean).join(', ')));
    write('Calendar: '+(options.israel?'Israel':'Diaspora')+' · Shabbat + all work-prohibited Yom Tov (not Chol Hamoed)');
    write('Candle lighting: '+(options.candles===undefined?'local default':options.candles+' min before sunset')+' · Havdalah: '+(options.havdalah===undefined?'8.5° nightfall':options.havdalah+' min after sunset'));
    write('Buffers: '+options.before+' min before / '+options.after+' min after');
    upcoming.forEach((w,i)=>write((i?'Following blackout':'Next blackout')+' ('+timezone+'): '+fmt.format(w.start)+' → '+fmt.format(w.end)));
    write('Coverage through: '+policy.coverageEnd+'\nFiles: .shabbat-policy.json'+(agentFile?', '+agentFile:'')+'\nExisting schedules and tasks: unchanged. Native scheduler integration required for zero invocations.');
    write('Create .shabbat-policy.json. Admission requires run. Durable recovery requires a queue.');
    if(plan)write((plan.old===null?'Create ':plan.addition?'Append to ':'Keep unchanged ')+agentFile+plan.addition);
    if(await choice('Install this policy? [y/N]: ',['y','Y','n','N'],'n').then(v=>v.toLowerCase())!=='y')throw CANCEL;
    await install(policy,agentFile,plan);
    if(agentFile)write('Remove managed instructions outside observance: npx my-agents-keep-shabbat uninstall --agent-file '+agentFile);
    write('\n  Policy installed. שבת שלום ומבורך\n  Verify: npx my-agents-keep-shabbat check\n  Next: use plan to prepare one-time triggers and run to check admission.\n  Test deferral and recovery before enabling your scheduler.\n  Keep the local policy and queue out of public repositories.\n  https://github.com/hankified/my-agents-keep-shabbat\n');
    write('  Save privately for your next calendar refresh (outside observance):\n  npx my-agents-keep-shabbat refresh '+(options.zip?'--zip '+options.zip:'--geonameid '+options.geonameid+' '+(options.israel?'--israel':'--diaspora'))+' --before '+options.before+' --after '+options.after+(options.candles!==undefined?' --candles '+options.candles:'')+(options.havdalah!==undefined?' --havdalah '+options.havdalah:'')+'\n');
    return 0;
  }catch(e){if(e===CANCEL){write('\nSetup cancelled. No files changed.');return 0;}throw e;}
}
