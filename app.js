const APP_VERSION = '0.7.0';
const STORAGE_KEY = 'watw_tasting_state_v1';
const SETTINGS_KEY = 'watw_tasting_settings_v1';

const C = {
  burgundy: '#8B1E3F', gold: '#F2C849'
};

const TAXONOMY = {
  'Fruit': ['Lemon / Lime','Grapefruit','Orange / Mandarin','Apple / Pear','Peach / Apricot','Melon','Tropical Fruit','Strawberry','Raspberry','Cherry','Plum','Blackberry / Blackcurrant','Dried Fruit'],
  'Floral': ['White Blossom','Rose','Violet'],
  'Herbal & Vegetal': ['Fresh Herbs','Dried Herbs','Grass','Green Pepper','Leafy / Vegetal'],
  'Spice': ['Pepper','Sweet Spice','Licorice'],
  'Oak & Winemaking': ['Vanilla','Toast','Cedar','Smoke','Butter / Cream','Bread / Brioche'],
  'Earth & Mineral': ['Stone / Chalk','Flint / Smoky Mineral','Saline','Earth / Forest Floor','Mushroom'],
  'Development': ['Honey / Beeswax','Nuts','Leather','Tobacco','Dried / Savory Notes']
};

const COLOR_OPTIONS = {
  White: ['Greenish','Lemon','Gold','Amber'],
  Rosé: ['Pink','Salmon','Orange'],
  Red: ['Purple','Ruby','Garnet','Tawny']
};

const DEFAULT_STATE = { sessions: [], currentSessionId: null, currentWineId: null, route: 'home', step: null };
let state = load(STORAGE_KEY, DEFAULT_STATE);
let settings = load(SETTINGS_KEY, { taster: 'Birgit', googleScriptUrl: '', googleExportKey: '' });
const openDescriptorGroups = new Set();

function load(key, fallback){
  try { const v = JSON.parse(localStorage.getItem(key)); return v ?? structuredClone(fallback); }
  catch { return structuredClone(fallback); }
}
function save(){ localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); }
function saveSettings(){ localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); }
function uid(prefix='id'){
  const randomPart = (globalThis.crypto?.randomUUID?.() || Math.random().toString(36).slice(2) + Date.now().toString(36)).replace(/-/g,'').slice(0,16);
  return `${prefix}_${Date.now().toString(36)}_${randomPart}`;
}
function slug(s=''){ return s.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,''); }
function deterministicSessionKey(s){ return [s.date,s.winery,s.location].map(slug).join('__'); }
function deterministicWineKey(s,w){ return [deterministicSessionKey(s),w.name,w.vintage].map(slug).join('__'); }
function esc(s=''){ return String(s).replace(/[&<>'"]/g,c=>({ '&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;' }[c])); }
function today(){ return new Date().toISOString().slice(0,10); }
function showToast(msg){ const t=document.getElementById('toast'); t.textContent=msg; t.classList.add('show'); setTimeout(()=>t.classList.remove('show'),1800); }
function currentSession(){ return state.sessions.find(s=>s.id===state.currentSessionId); }
function currentWine(){ const s=currentSession(); return s?.wines.find(w=>w.id===state.currentWineId); }
function savedWines(s){ return (s?.wines||[]).filter(w=>Boolean(w.savedAt)); }
function pendingWinesForSession(s){ return savedWines(s).filter(w=>!w.synced); }
function allPendingWines(){ return state.sessions.flatMap(s=>pendingWinesForSession(s).map(w=>({session:s,wine:w}))); }

function newWine(){ return {
  id: uid('wine'), name:'', vintage:'', grapes:'', region:'', style:'Still', color:'White',
  look:{ clarity:'Clear', hue:'', depth:null, bubbleIntensity:null, bubbleFineness:null },
  nose:{ intensity:null, development:'', descriptors:[], custom:[] },
  palate:{ sweetness:null, acidity:null, tannin:null, alcohol:null, body:null, intensity:null, finish:null, descriptors:[], custom:[], mousseTexture:'', moussePersistence:null },
  character:{ freshRipe:null, leanRich:null, simpleComplex:null, youngDeveloped:null, oak:null, delicatePowerful:null },
  conclusion:{ quality:'', personal:'', drinkAgain:'', wouldBuy:'', favorite:false, price:'', bottles:0, remember:'' },
  synced:false, savedAt:null, lastEditedAt:new Date().toISOString()
}; }

function route(name, opts={}){ state.route=name; Object.assign(state,opts); save(); render(); window.scrollTo({top:0,behavior:'instant'}); }
function updateWine(mutator){
  const s=currentSession();
  if(!s || !state.currentWineId) return;
  const i=s.wines.findIndex(w=>w.id===state.currentWineId);
  if(i<0) return;
  mutator(s.wines[i]);
  s.wines[i].lastEditedAt=new Date().toISOString();
  s.wines[i].synced=false;
  s.updatedAt=new Date().toISOString();
  save();
}

function persistCurrentWine(){
  const w=currentWine();
  if(!w) return false;
  const price=document.getElementById('price');
  const bottles=document.getElementById('bottles');
  const remember=document.getElementById('remember');
  if(price) w.conclusion.price=price.value;
  if(bottles) w.conclusion.bottles=Math.max(0,Number(bottles.value)||0);
  if(remember) w.conclusion.remember=remember.value.trim();
  w.savedAt=new Date().toISOString();
  w.lastEditedAt=w.savedAt;
  w.synced=false;
  s.updatedAt=w.savedAt;
  save();
  return true;
}

function addFreshWine(){
  const s=currentSession();
  if(!s) return null;
  const nw=newWine();
  s.wines.push(nw);
  s.updatedAt=new Date().toISOString();
  state.currentWineId=nw.id;
  state.step=null;
  save();
  return nw;
}

function icon(name){
  const m={home:'⌂',look:'◉',nose:'⌁',palate:'◒',character:'≋',conclusion:'♡',wine:'◇',settings:'⚙',history:'↺',plus:'＋',star:'★'}; return m[name]||'•';
}

function render(){
  const app=document.getElementById('app');
  const routes={home:renderHome,newSession:renderNewSession,wineBasics:renderWineBasics,taste:renderTaste,summary:renderSummary,history:renderHistory,sessionView:renderSessionView,settings:renderSettings};
  app.innerHTML=(routes[state.route]||renderHome)();
  bind();
}

function topbar({title='',sub='',back=null,right=''}){ return `<div class="topbar">
  <div class="left">${back?`<button class="icon-btn" data-route="${back}">‹ Back</button>`:''}</div>
  <div class="center"><div class="topbar-title">${esc(title)}</div>${sub?`<div class="topbar-sub">${esc(sub)}</div>`:''}</div>
  <div class="right">${right}</div>
</div>`; }

function renderHome(){
  const last=[...state.sessions].sort((a,b)=>(b.updatedAt||b.createdAt||b.date).localeCompare(a.updatedAt||a.createdAt||a.date))[0];
  const pending=allPendingWines().length;
  const savedCount=state.sessions.reduce((n,s)=>n+savedWines(s).length,0);
  return `<main class="shell">
    ${topbar({title:'Tasting Companion',right:`<button class="icon-btn" data-route="settings">${icon('settings')}</button>`})}
    <section class="hero"><div class="eyebrow">Wine all the Way</div><h1>Taste. Notice. Remember.</h1><p class="muted">A light, personal tasting companion for winery visits and tastings at home.</p></section>
    <div class="card">
      <h3>Start a tasting</h3><p class="muted">Each new tasting is stored as a separate session on this device. Starting another tasting never replaces an earlier one.</p>
      <button class="primary" data-route="newSession">New Tasting</button>
    </div>
    ${state.sessions.length?`<div class="card soft"><div class="section-kicker">Saved on this device</div><div class="stat-grid"><div class="stat"><strong>${state.sessions.length}</strong>tastings</div><div class="stat"><strong>${savedCount}</strong>wines</div><div class="stat"><strong>${pending}</strong>pending</div></div><p class="small muted">You can visit several wineries offline and export everything to Google Sheets later.</p><div class="action-row"><button class="ghost" data-route="history">Saved Tastings</button>${pending?`<button class="primary" id="sync-all-pending">Export all ${pending} pending</button>`:''}</div></div>`:''}
    <div class="grid-2">
      <button class="ghost" data-route="history">${icon('history')} Saved Tastings</button>
      <button class="ghost" data-route="settings">${icon('settings')} Settings & Google Sheets</button>
    </div>
    ${last?`<div class="card soft"><div class="eyebrow">Most recent</div><h3>${esc(last.winery||last.name||'Tasting')}</h3><p class="muted">${esc(last.date)} · ${savedWines(last).length} saved wine${savedWines(last).length===1?'':'s'} · ${esc(last.taster)}</p><button class="ghost" data-open-session="${last.id}">Open tasting</button></div>`:''}
  </main>`;
}

function renderNewSession(){ return `<main class="shell">
  ${topbar({title:'New Tasting',back:'home'})}
  <div class="card">
    <label class="field"><span class="field-label">Date</span><input id="session-date" type="date" value="${today()}"></label>
    <label class="field"><span class="field-label">Winery / Tasting name</span><input id="session-winery" type="text" placeholder="e.g. Weingut Müller"></label>
    <label class="field"><span class="field-label">Location</span><input id="session-location" type="text" placeholder="e.g. Forst, Pfalz"></label>
    <label class="field"><span class="field-label">Taster</span><select id="session-taster"><option ${settings.taster==='Birgit'?'selected':''}>Birgit</option><option ${settings.taster==='Thomas'?'selected':''}>Thomas</option><option ${!['Birgit','Thomas'].includes(settings.taster)?'selected':''}>${!['Birgit','Thomas'].includes(settings.taster)?esc(settings.taster):'Other'}</option></select></label>
    <div class="field-label" style="margin-top:18px">Tasting mode</div>
    <div class="choice-grid"><button class="choice active" data-mode="Guided">Guided</button><button class="choice" data-mode="Quick">Quick</button></div>
    <p class="small muted">Guided includes Look, Nose, Palate, Character and Conclusion. Quick skips Look and keeps the essentials.</p>
    <div class="action-row"><button class="primary" id="create-session">Start Tasting</button></div>
  </div>
</main>`; }

function renderWineBasics(){ const s=currentSession(); const w=currentWine(); if(!s||!w) return renderHome();
  return `<main class="shell">
  ${topbar({title:`Wine ${s.wines.findIndex(x=>x.id===w.id)+1}`,sub:s.winery,back:'summary'})}
  <div class="card">
    <div class="section-kicker">Wine</div>
    <label class="field"><span class="field-label">Wine name</span><input id="wine-name" type="text" value="${esc(w.name)}" placeholder="e.g. Riesling Ungeheuer GG"></label>
    <div class="grid-2">
      <label class="field"><span class="field-label">Vintage</span><input id="wine-vintage" type="number" min="1900" max="2100" value="${esc(w.vintage)}" placeholder="2024"></label>
      <label class="field"><span class="field-label">Grape(s)</span><input id="wine-grapes" type="text" value="${esc(w.grapes)}" placeholder="Riesling"></label>
    </div>
    <label class="field"><span class="field-label">Region / Appellation</span><input id="wine-region" type="text" value="${esc(w.region)}" placeholder="e.g. Forst, Pfalz"></label>
    <div class="field-label">Style</div>
    <div class="choice-grid">${['Still','Sparkling','Fortified'].map(x=>`<button class="choice ${w.style===x?'active':''}" data-wine-style="${x}">${x}</button>`).join('')}</div>
    <div class="field-label" style="margin-top:16px">Color</div>
    <div class="choice-grid">${['White','Rosé','Red'].map(x=>`<button class="choice ${w.color===x?'active':''}" data-wine-color="${x}">${x}</button>`).join('')}</div>
    <div class="action-row"><button class="primary" id="start-wine">${s.mode==='Quick'?'Start Quick Taste':'Start Guided Taste'}</button></div>
  </div>
</main>`; }

function stepsFor(s){ return s.mode==='Quick'?['nose','palate','character','conclusion']:['look','nose','palate','character','conclusion']; }
function stepLabel(st){ return ({look:'Look',nose:'Nose',palate:'Palate',character:'Character',conclusion:'Conclusion'})[st]; }
function stepIcon(st){ return ({look:'◉',nose:'⌁',palate:'◒',character:'≋',conclusion:'♡'})[st]; }
function tasteNav(s,w,step){ const steps=stepsFor(s); return `<div class="steps">${steps.map(x=>`<button class="step ${x===step?'active':''}" data-step="${x}"><span class="step-dot">${stepIcon(x)}</span>${stepLabel(x)}</button>`).join('')}</div>`; }
function bottomNav(s,step){ const steps=stepsFor(s); return `<nav class="bottom-nav"><div class="bottom-nav-inner">${steps.map(x=>`<button class="nav-item ${x===step?'active':''}" data-step="${x}"><span class="ico">${stepIcon(x)}</span>${stepLabel(x)}</button>`).join('')}</div></nav>`; }

function renderTaste(){ const s=currentSession(), w=currentWine(), step=state.step||stepsFor(s)[0]; if(!s||!w) return renderHome();
  let body=''; if(step==='look')body=renderLook(w); if(step==='nose')body=renderNose(w); if(step==='palate')body=renderPalate(w); if(step==='character')body=renderCharacter(w); if(step==='conclusion')body=renderConclusion(w);
  return `<main class="shell">${topbar({title:w.name||`Wine ${s.wines.findIndex(x=>x.id===w.id)+1}`,sub:`${w.vintage||'Vintage'} · ${s.winery}`,back:'wineBasics',right:`<button class="text-btn" id="save-step">Save</button>`})}${tasteNav(s,w,step)}${body}${bottomNav(s,step)}</main>`;
}

function scale(title,key,val,left,right,extra=''){ return `<div class="scale-wrap"><div class="scale-head"><span class="scale-title">${title}</span>${extra?`<span class="scale-help">${extra}</span>`:''}</div><div class="scale" data-scale="${key}">${[1,2,3,4,5].map(n=>`<button class="${Number(val)===n?'active':''}" data-value="${n}">${n}</button>`).join('')}</div><div class="scale-labels"><span>${left}</span><span>${right}</span></div></div>`; }
function choices(title,key,val,opts){ return `<div class="field-label" style="margin-top:16px">${title}</div><div class="choice-grid" data-choice-key="${key}">${opts.map(o=>`<button class="choice ${val===o?'active':''}" data-choice="${o}">${o}</button>`).join('')}</div>`; }

function renderLook(w){ const hues=COLOR_OPTIONS[w.color]||[]; return `<section>
  <div class="hero"><div class="eyebrow">Guided tasting</div><h2>Look</h2><p class="muted">Color and visual impression.</p></div>
  <div class="card"><div class="section-kicker">Appearance</div>
    ${choices('Clarity','look.clarity',w.look.clarity,['Clear','Slight haze','Hazy'])}
    ${choices(`${w.color} hue`,'look.hue',w.look.hue,hues)}
    ${scale('Color depth','look.depth',w.look.depth,'Pale','Deep')}
  </div>
  ${w.style==='Sparkling'?`<div class="card"><div class="section-kicker">Sparkling</div>${scale('Bubble intensity','look.bubbleIntensity',w.look.bubbleIntensity,'Few','Abundant')}${scale('Bubble fineness','look.bubbleFineness',w.look.bubbleFineness,'Coarse','Very fine')}</div>`:''}
  ${nextButton('look')}
</section>`; }

function descriptorBlock(kind,obj){ const selected=obj.descriptors||[]; const custom=obj.custom||[]; return `<div class="card"><div class="section-kicker">${kind==='nose'?'Aromas':'Flavors'}</div>
  ${Object.entries(TAXONOMY).map(([group,items])=>{const key=`${kind}:${slug(group)}`;const isOpen=openDescriptorGroups.has(key);return `<div class="accordion"><button class="accordion-head ${isOpen?'active':''}" data-accordion="${key}" aria-expanded="${isOpen}"><span>${group}</span><span>${isOpen?'−':'＋'}</span></button><div class="accordion-body" data-accordion-body="${key}" ${isOpen?'':'hidden'}><div class="chips">${items.map(it=>`<button class="chip ${selected.includes(it)?'active':''}" data-descriptor-kind="${kind}" data-descriptor="${esc(it)}">${esc(it)}</button>`).join('')}</div></div></div>`;}).join('')}
  <div class="divider"></div><div class="grid-2"><input id="custom-${kind}" type="text" placeholder="Add own descriptor"><button class="ghost" data-add-custom="${kind}">+ Add descriptor</button></div>
  <div class="selected-summary"><strong>Selected:</strong> ${[...selected,...custom].length?[...selected,...custom].map(esc).join(' · '):'None yet'}</div>
</div>`; }

function renderNose(w){ return `<section><div class="hero"><div class="eyebrow">Taste & notice</div><h2>Nose</h2><p class="muted">Start broad. Add detail only when it matters.</p></div>
  <div class="card"><div class="section-kicker">Structure</div>${scale('Nose intensity','nose.intensity',w.nose.intensity,'Light','Pronounced')}${choices('Development','nose.development',w.nose.development,['Youthful','Developing','Developed'])}</div>
  ${descriptorBlock('nose',w.nose)}${nextButton('nose')}</section>`; }

function noseToPalateBlock(w){
  const noseDescriptors=w.nose.descriptors||[];
  const noseCustom=w.nose.custom||[];
  const items=[...noseDescriptors,...noseCustom];
  if(!items.length) return '';
  const palateItems=[...(w.palate.descriptors||[]),...(w.palate.custom||[])];
  const inUseCount=items.filter(item=>palateItems.includes(item)).length;
  const allInUse=inUseCount===items.length;
  const status=allInUse?'✓ All Nose aromas in use':inUseCount?`${inUseCount} of ${items.length} in use`:'Use all Nose aromas';
  return `<div class="nose-transfer">
    <div class="nose-transfer-top"><div><strong>From Nose</strong><div class="muted small">Tap an aroma to include or remove it from Palate.</div></div>
    <button class="ghost compact ${allInUse?'is-done':''}" id="copy-nose" ${allInUse?'disabled':''}>${status}</button></div>
    <div class="nose-transfer-list">${items.map(it=>{const active=palateItems.includes(it);const source=noseCustom.includes(it)?'custom':'descriptor';return `<button class="pill nose-pill ${active?'active':''}" data-nose-palate="${source}" data-nose-item="${esc(it)}" aria-pressed="${active}">${esc(it)}</button>`;}).join('')}</div>
  </div>`;
}

function renderPalate(w){ return `<section><div class="hero"><div class="eyebrow">Taste & flavor</div><h2>Palate</h2></div>
  <div class="card"><div class="section-kicker">Structure</div>
    ${scale('Sweetness','palate.sweetness',w.palate.sweetness,'Dry','Sweet')}${scale('Acidity','palate.acidity',w.palate.acidity,'Low','High')}
    ${w.color==='Red'?scale('Tannin','palate.tannin',w.palate.tannin,'Low','High'):''}
    ${scale('Alcohol impression','palate.alcohol',w.palate.alcohol,'Low','High')}${scale('Body','palate.body',w.palate.body,'Light','Full')}${scale('Flavor intensity','palate.intensity',w.palate.intensity,'Light','Pronounced')}${scale('Finish','palate.finish',w.palate.finish,'Short','Long')}
  </div>
  ${w.style==='Sparkling'?`<div class="card"><div class="section-kicker">Mousse</div>${choices('Mousse texture','palate.mousseTexture',w.palate.mousseTexture,['Coarse','Lively','Fine','Creamy','Silky'])}${scale('Mousse persistence','palate.moussePersistence',w.palate.moussePersistence,'Short','Persistent')}</div>`:''}
  <div class="card"><div class="section-kicker">Flavors</div>${noseToPalateBlock(w)}
  ${Object.entries(TAXONOMY).map(([group,items])=>{const key=`palate:${slug(group)}`;const isOpen=openDescriptorGroups.has(key);return `<div class="accordion"><button class="accordion-head ${isOpen?'active':''}" data-accordion="${key}" aria-expanded="${isOpen}"><span>${group}</span><span>${isOpen?'−':'＋'}</span></button><div class="accordion-body" data-accordion-body="${key}" ${isOpen?'':'hidden'}><div class="chips">${items.map(it=>`<button class="chip ${w.palate.descriptors.includes(it)?'active':''}" data-descriptor-kind="palate" data-descriptor="${esc(it)}">${esc(it)}</button>`).join('')}</div></div></div>`;}).join('')}
  <div class="divider"></div><div class="grid-2"><input id="custom-palate" type="text" placeholder="Add own descriptor"><button class="ghost" data-add-custom="palate">+ Add descriptor</button></div>
  <div class="selected-summary"><strong>Selected:</strong> ${[...(w.palate.descriptors||[]),...(w.palate.custom||[])].length?[...(w.palate.descriptors||[]),...(w.palate.custom||[])].map(esc).join(' · '):'None yet'}</div>
  </div>${nextButton('palate')}</section>`; }

function renderCharacter(w){ return `<section><div class="hero"><div class="eyebrow">Overall profile</div><h2>Character</h2><p class="muted">Capture the wine's overall style.</p></div>
  <div class="card"><div class="section-kicker">Character</div>
    ${scale('Fresh ↔ Ripe','character.freshRipe',w.character.freshRipe,'Fresh','Ripe')}
    ${scale('Lean ↔ Rich','character.leanRich',w.character.leanRich,'Lean','Rich')}
    ${scale('Simple ↔ Complex','character.simpleComplex',w.character.simpleComplex,'Simple','Very complex')}
    ${scale('Young ↔ Developed','character.youngDeveloped',w.character.youngDeveloped,'Very young','Fully developed')}
    ${scale('Oak influence','character.oak',w.character.oak,'None','Dominant')}
    ${scale('Delicate ↔ Powerful','character.delicatePowerful',w.character.delicatePowerful,'Delicate','Powerful')}
  </div>${nextButton('character')}</section>`; }

function renderConclusion(w){ const c=w.conclusion; return `<section><div class="hero"><div class="eyebrow">Your verdict</div><h2>Conclusion</h2><p class="muted">Keep quality and personal preference separate.</p></div>
  <div class="card"><div class="section-kicker">Assessment</div>
    ${choices('Quality impression','conclusion.quality',c.quality,['Simple','Good','Very good','Outstanding'])}
    ${choices('Personal impression','conclusion.personal',c.personal,['Love it','Like it','Okay','Not for me'])}
    ${choices('Would drink again?','conclusion.drinkAgain',c.drinkAgain,['Yes','Maybe','No'])}
    ${choices('Would buy?','conclusion.wouldBuy',c.wouldBuy,['Yes','Maybe','No'])}
    <div class="grid-2"><label class="field"><span class="field-label">Price (€)</span><input id="price" type="number" min="0" step="0.01" value="${esc(c.price)}" placeholder="29.00"></label><label class="field"><span class="field-label">Bottles bought</span><input id="bottles" type="number" min="0" step="1" value="${Number(c.bottles)||0}"></label></div>
    <button class="ghost inline-check" id="favorite"><span class="favorite-star ${c.favorite?'active':''}">★</span><span>${c.favorite?'Favorite':'Mark as favorite'}</span></button>
    <label class="field"><span class="field-label">One thing to remember</span><textarea id="remember" placeholder="e.g. Extremely saline finish.">${esc(c.remember)}</textarea></label>
  </div>
  <div class="action-row"><button class="primary" id="save-wine-next">Save & Add Next Wine</button><button class="ghost" id="save-wine">Save & Finish</button></div></section>`; }

function nextButton(step){ return `<div class="action-row"><button class="primary" data-next-step="${step}">Next</button></div>`; }

function renderSummary(){ const s=currentSession(); if(!s) return renderHome(); const fav=s.wines.filter(w=>w.conclusion.favorite).length; const bought=s.wines.reduce((n,w)=>n+(Number(w.conclusion.bottles)||0),0); const spent=s.wines.reduce((n,w)=>n+(Number(w.conclusion.bottles)||0)*(Number(w.conclusion.price)||0),0); const pending=pendingWinesForSession(s).length;
 return `<main class="shell">${topbar({title:s.winery||'Tasting',sub:`${s.date} · ${s.location}`,back:'home',right:`<button class="icon-btn" data-route="settings">${icon('settings')}</button>`})}
  <div class="stat-grid"><div class="stat"><strong>${s.wines.length}</strong>wines</div><div class="stat"><strong>${fav}</strong>favorites</div><div class="stat"><strong>${bought}</strong>bottles</div></div>
  <div class="action-row"><button class="primary" id="add-wine">+ Add Wine</button>${pending?`<button class="ghost" id="sync-session">Export ${pending} pending</button>`:`<button class="ghost" disabled>All saved wines exported</button>`}</div>
  ${spent?`<p class="small muted">Purchase total: €${spent.toFixed(2)}</p>`:''}
  <div class="list">${s.wines.length?s.wines.map((w,i)=>wineListItem(w,i)).join(''):`<div class="empty"><div class="big">◇</div>No wines yet.</div>`}</div>
  <div class="card soft"><div class="section-kicker">Session</div><p><strong>Taster:</strong> ${esc(s.taster)}<br><strong>Mode:</strong> ${esc(s.mode)}<br><strong>Session key:</strong> <span class="small muted">${esc(deterministicSessionKey(s))}</span></p></div>
 </main>`; }
function wineListItem(w,i){ return `<div class="list-item" data-edit-wine="${w.id}"><div class="list-item-top"><div><strong>${i+1}. ${esc(w.name||'Untitled wine')}</strong><div class="small muted">${esc(w.vintage)} ${w.grapes?`· ${esc(w.grapes)}`:''}</div></div><div class="favorite-star ${w.conclusion.favorite?'active':''}">★</div></div><div>${w.conclusion.personal?`<span class="pill burgundy">${esc(w.conclusion.personal)}</span>`:''}${w.conclusion.wouldBuy?`<span class="pill">Buy: ${esc(w.conclusion.wouldBuy)}</span>`:''}${Number(w.conclusion.bottles)>0?`<span class="pill gold">${w.conclusion.bottles} bottle${Number(w.conclusion.bottles)===1?'':'s'}</span>`:''}<span class="pill"><span class="sync-dot ${w.synced?'ok':''}"></span>${w.synced?'Sent':(w.savedAt?'Saved locally':'Draft')}</span></div></div>`; }

function renderHistory(){ const pending=allPendingWines().length; return `<main class="shell">${topbar({title:'Saved Tastings',back:'home'})}${state.sessions.length?`<div class="card soft"><div class="section-kicker">Travel buffer</div><p class="muted">All tastings stay on this device until you delete browser data. Starting a new tasting does not replace earlier sessions.</p><div class="action-row">${pending?`<button class="primary" id="sync-all-pending">Export all ${pending} pending wines</button>`:`<button class="ghost" disabled>Nothing pending</button>`}</div></div>`:''}<div class="list">${state.sessions.length?[...state.sessions].sort((a,b)=>(b.updatedAt||b.createdAt||b.date).localeCompare(a.updatedAt||a.createdAt||a.date)).map(sess=>{const saved=savedWines(sess).length;const p=pendingWinesForSession(sess).length;return `<div class="list-item" data-open-session="${sess.id}"><div class="list-item-top"><div><strong>${esc(sess.winery||'Tasting')}</strong><div class="small muted">${esc(sess.date)} · ${esc(sess.location)} · ${esc(sess.taster)}</div></div><span class="pill">${saved} saved</span></div><div style="margin-top:7px">${p?`<span class="pill gold">${p} pending export</span>`:`<span class="pill"><span class="sync-dot ok"></span>Exported</span>`}</div></div>`;}).join(''):`<div class="empty"><div class="big">↺</div>No tastings yet.</div>`}</div></main>`; }
function renderSessionView(){ return renderSummary(); }

function renderSettings(){ const connected=Boolean(settings.googleScriptUrl && settings.googleExportKey); return `<main class="shell">${topbar({title:'Settings',back:'home'})}
  <div class="card"><div class="section-kicker">Taster</div><label class="field"><span class="field-label">Default taster name</span><input id="default-taster" type="text" value="${esc(settings.taster)}"></label></div>
  <div class="card"><div class="section-kicker">Google Sheets export</div>
    <div class="notice"><strong>${connected?'Connected on this device':'Not connected'}</strong><br>The Apps Script URL and export key are saved only in this browser's local storage. They are not written into the GitHub repository or sent to other app users.</div>
    <label class="field"><span class="field-label">Apps Script Web App URL</span><input id="script-url" type="url" inputmode="url" autocomplete="off" autocapitalize="none" spellcheck="false" value="${esc(settings.googleScriptUrl)}" placeholder="https://script.google.com/macros/s/.../exec"></label>
    <label class="field"><span class="field-label">Private export key</span><input id="export-key" type="password" autocomplete="off" autocapitalize="none" spellcheck="false" value="${esc(settings.googleExportKey||'')}" placeholder="Your private export key"></label>
    <p class="small muted">Keep the real URL and key out of public GitHub files. For this personal prototype they remain on the device where you enter them.</p>
    <div class="action-row"><button class="primary" id="save-settings">Save on This Device</button>${connected?'<button class="ghost" id="clear-google-settings">Remove Google Sheets Connection</button>':''}</div>
  </div>
  <div class="card soft"><div class="section-kicker">About</div><p>WATW Tasting Companion v${APP_VERSION}</p><p class="small muted">Tastings and personal settings are stored locally in this browser. Google Sheets export is optional.</p></div>
</main>`; }

function getPath(obj,path){ return path.split('.').reduce((o,k)=>o?.[k],obj); }
function setPath(obj,path,value){ const ks=path.split('.'); let o=obj; ks.slice(0,-1).forEach(k=>o=o[k]); o[ks.at(-1)]=value; }

function bind(){
  document.querySelectorAll('[data-route]').forEach(el=>el.onclick=()=>route(el.dataset.route));
  document.querySelectorAll('[data-open-session]').forEach(el=>el.onclick=()=>{state.currentSessionId=el.dataset.openSession; state.currentWineId=null; route('summary');});
  document.querySelectorAll('[data-edit-wine]').forEach(el=>el.onclick=()=>{state.currentWineId=el.dataset.editWine; route('wineBasics');});

  document.querySelectorAll('[data-mode]').forEach(el=>el.onclick=()=>{document.querySelectorAll('[data-mode]').forEach(x=>x.classList.remove('active'));el.classList.add('active');});
  const cs=document.getElementById('create-session'); if(cs) cs.onclick=()=>{
    const now=new Date().toISOString();
    const s={id:uid('session'),date:document.getElementById('session-date').value||today(),winery:document.getElementById('session-winery').value.trim(),location:document.getElementById('session-location').value.trim(),taster:document.getElementById('session-taster').value,mode:document.querySelector('[data-mode].active')?.dataset.mode||'Guided',createdAt:now,updatedAt:now,wines:[]};
    settings.taster=s.taster; saveSettings();
    const w=newWine(); s.wines.push(w);
    // Always append a brand-new session. Existing tastings remain untouched in local storage.
    state.sessions=[...state.sessions,s];
    state.currentSessionId=s.id; state.currentWineId=w.id; save(); route('wineBasics');
  };

  const w=currentWine(); const s=currentSession();
  if(w){
    ['name','vintage','grapes','region'].forEach(k=>{const el=document.getElementById(`wine-${k}`); if(el)el.onchange=()=>updateWine(x=>x[k]=el.value);});
    document.querySelectorAll('[data-wine-style]').forEach(el=>el.onclick=()=>{updateWine(x=>x.style=el.dataset.wineStyle);render();});
    document.querySelectorAll('[data-wine-color]').forEach(el=>el.onclick=()=>{updateWine(x=>x.color=el.dataset.wineColor);render();});
    const sw=document.getElementById('start-wine'); if(sw)sw.onclick=()=>{['name','vintage','grapes','region'].forEach(k=>{const el=document.getElementById(`wine-${k}`);if(el)w[k]=el.value.trim();});save();route('taste',{step:stepsFor(s)[0]});};
  }

  document.querySelectorAll('[data-step]').forEach(el=>el.onclick=()=>route('taste',{step:el.dataset.step}));
  document.querySelectorAll('[data-next-step]').forEach(el=>el.onclick=()=>{const steps=stepsFor(s);const i=steps.indexOf(el.dataset.nextStep);route('taste',{step:steps[Math.min(i+1,steps.length-1)]});});
  const saveStep=document.getElementById('save-step');if(saveStep)saveStep.onclick=()=>{save();showToast('Saved locally');};

  document.querySelectorAll('[data-scale]').forEach(group=>group.querySelectorAll('button').forEach(btn=>btn.onclick=()=>{updateWine(x=>setPath(x,group.dataset.scale,Number(btn.dataset.value)));render();}));
  document.querySelectorAll('[data-choice-key]').forEach(group=>group.querySelectorAll('[data-choice]').forEach(btn=>btn.onclick=()=>{updateWine(x=>setPath(x,group.dataset.choiceKey,btn.dataset.choice));render();}));
  document.querySelectorAll('[data-accordion]').forEach(head=>head.onclick=()=>{const key=head.dataset.accordion;const body=document.querySelector(`[data-accordion-body="${key}"]`);if(!body)return;const opening=body.hidden;body.hidden=!opening;head.classList.toggle('active',opening);head.setAttribute('aria-expanded',String(opening));head.querySelector('span:last-child').textContent=opening?'−':'＋';opening?openDescriptorGroups.add(key):openDescriptorGroups.delete(key);});
  document.querySelectorAll('[data-descriptor-kind]').forEach(btn=>btn.onclick=()=>{const kind=btn.dataset.descriptorKind,val=btn.dataset.descriptor;updateWine(x=>{const arr=x[kind].descriptors;const i=arr.indexOf(val);i>=0?arr.splice(i,1):arr.push(val);});render();});
  document.querySelectorAll('[data-add-custom]').forEach(btn=>btn.onclick=()=>{const kind=btn.dataset.addCustom,input=document.getElementById(`custom-${kind}`);const val=input.value.trim();if(!val)return;updateWine(x=>{if(!x[kind].custom.includes(val))x[kind].custom.push(val)});render();});
  document.querySelectorAll('[data-nose-palate]').forEach(btn=>btn.onclick=()=>{const source=btn.dataset.nosePalate,val=btn.dataset.noseItem;updateWine(x=>{const arr=source==='custom'?x.palate.custom:x.palate.descriptors;const i=arr.indexOf(val);i>=0?arr.splice(i,1):arr.push(val);});render();});
  const copy=document.getElementById('copy-nose');if(copy)copy.onclick=()=>{updateWine(x=>{x.palate.descriptors=[...new Set([...(x.palate.descriptors||[]),...(x.nose.descriptors||[])])];x.palate.custom=[...new Set([...(x.palate.custom||[]),...(x.nose.custom||[])])]});render();showToast('All Nose aromas added to flavors');};
  const fav=document.getElementById('favorite');if(fav)fav.onclick=()=>{updateWine(x=>x.conclusion.favorite=!x.conclusion.favorite);render();};
  const price=document.getElementById('price');if(price)price.onchange=()=>updateWine(x=>x.conclusion.price=price.value);
  const bottles=document.getElementById('bottles');if(bottles)bottles.onchange=()=>updateWine(x=>x.conclusion.bottles=Math.max(0,Number(bottles.value)||0));
  const remember=document.getElementById('remember');if(remember)remember.onchange=()=>updateWine(x=>x.conclusion.remember=remember.value.trim());
  const saveWine=document.getElementById('save-wine');if(saveWine)saveWine.onclick=()=>{persistCurrentWine();if(s){s.updatedAt=new Date().toISOString();save();}showToast('Wine saved');setTimeout(()=>route('summary'),250);};
  const saveWineNext=document.getElementById('save-wine-next');if(saveWineNext)saveWineNext.onclick=()=>{persistCurrentWine();addFreshWine();showToast('Wine saved — next wine ready');setTimeout(()=>route('wineBasics'),180);};
  const addWine=document.getElementById('add-wine');if(addWine)addWine.onclick=()=>{addFreshWine();route('wineBasics');};
  const sync=document.getElementById('sync-session');if(sync)sync.onclick=()=>syncSession(s);
  document.querySelectorAll('#sync-all-pending').forEach(btn=>btn.onclick=()=>syncAllPendingSessions());

  const ss=document.getElementById('save-settings');if(ss)ss.onclick=()=>{settings.taster=document.getElementById('default-taster').value.trim()||'Taster';settings.googleScriptUrl=document.getElementById('script-url').value.trim();settings.googleExportKey=document.getElementById('export-key').value.trim();saveSettings();showToast('Saved on this device');setTimeout(()=>render(),250);};
  const clearGoogle=document.getElementById('clear-google-settings');if(clearGoogle)clearGoogle.onclick=()=>{settings.googleScriptUrl='';settings.googleExportKey='';saveSettings();render();showToast('Google Sheets connection removed from this device');};
}

function flattenRecord(s,w){
  const c=w.conclusion;
  return {
    'Record ID': slug(`${deterministicWineKey(s,w)}__${s.taster}`),
    'Session ID': deterministicSessionKey(s),
    'Wine ID': deterministicWineKey(s,w),
    'Date': s.date,'Winery / Tasting':s.winery,'Location':s.location,'Taster':s.taster,'Mode':s.mode,
    'Wine':w.name,'Vintage':w.vintage,'Grape(s)':w.grapes,'Region / Appellation':w.region,'Style':w.style,'Color':w.color,
    'Clarity':w.look.clarity,'Hue':w.look.hue,'Color Depth':w.look.depth,'Bubble Intensity':w.look.bubbleIntensity,'Bubble Fineness':w.look.bubbleFineness,
    'Nose Intensity':w.nose.intensity,'Nose Development':w.nose.development,'Aromas':[...w.nose.descriptors,...w.nose.custom].join(' | '),
    'Sweetness':w.palate.sweetness,'Acidity':w.palate.acidity,'Tannin':w.palate.tannin,'Alcohol Impression':w.palate.alcohol,'Body':w.palate.body,'Flavor Intensity':w.palate.intensity,'Finish':w.palate.finish,'Flavors':[...w.palate.descriptors,...w.palate.custom].join(' | '),'Mousse Texture':w.palate.mousseTexture,'Mousse Persistence':w.palate.moussePersistence,
    'Fresh-Ripe':w.character.freshRipe,'Lean-Rich':w.character.leanRich,'Simple-Complex':w.character.simpleComplex,'Young-Developed':w.character.youngDeveloped,'Oak Influence':w.character.oak,'Delicate-Powerful':w.character.delicatePowerful,
    'Quality':c.quality,'Personal Impression':c.personal,'Would Drink Again':c.drinkAgain,'Would Buy':c.wouldBuy,'Favorite':c.favorite?'Yes':'No','Price EUR':c.price,'Bottles Bought':c.bottles,'One Thing to Remember':c.remember,'Last Edited At':w.lastEditedAt
  };
}

async function postWineToGoogle(s,w){
  const payload=flattenRecord(s,w);
  const body=new URLSearchParams(); body.set('payload',JSON.stringify(payload)); body.set('key',settings.googleExportKey);
  await fetch(settings.googleScriptUrl,{method:'POST',mode:'no-cors',headers:{'Content-Type':'application/x-www-form-urlencoded;charset=UTF-8'},body});
  w.synced=true;
  w.syncedAt=new Date().toISOString();
}

async function syncSession(s){
  if(!settings.googleScriptUrl || !settings.googleExportKey){ showToast('Add your Google Sheets URL and export key in Settings'); return; }
  if(!navigator.onLine){ showToast('Offline — everything stays saved locally'); return; }
  const target=pendingWinesForSession(s);
  if(!target.length){ showToast('Nothing pending in this tasting'); return; }
  try{
    for(const w of target) await postWineToGoogle(s,w);
    s.updatedAt=new Date().toISOString(); save(); render(); showToast(`Sent ${target.length} pending wine${target.length===1?'':'s'} to Google Sheets`);
  }catch(e){ console.error(e); save(); showToast('Export stopped — unsent local data is safe'); }
}

async function syncAllPendingSessions(){
  if(!settings.googleScriptUrl || !settings.googleExportKey){ showToast('Add your Google Sheets URL and export key in Settings'); return; }
  if(!navigator.onLine){ showToast('Offline — everything stays saved locally'); return; }
  const queue=allPendingWines();
  if(!queue.length){ showToast('Nothing pending'); return; }
  let sent=0;
  try{
    for(const item of queue){ await postWineToGoogle(item.session,item.wine); sent++; }
    save(); render(); showToast(`Sent all ${sent} pending wine${sent===1?'':'s'} to Google Sheets`);
  }catch(e){ console.error(e); save(); render(); showToast(`Sent ${sent}; remaining wines stay saved locally`); }
}


if('serviceWorker' in navigator){ window.addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(console.warn)); }
render();
