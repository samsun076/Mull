// Scripted design study. Hash routes make every screen reviewable from a local file.
;(() => {
const $ = selector => document.querySelector(selector)
const escapeText = s => s.replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;')
const app = $('#app')
const ico = {
  gear:'<path d="m10 2-.7 2.4-2.1 1.2-2.5-.4-2 3.6 1.7 1.8v2.8l-1.7 1.8 2 3.6 2.5-.4 2.1 1.2L10 22h4l.7-2.4 2.1-1.2 2.5.4 2-3.6-1.7-1.8v-2.8l1.7-1.8-2-3.6-2.5.4-2.1-1.2L14 2z"/><circle cx="12" cy="12" r="3"/>',
  send:'<path d="M12 20V4m-7 7 7-7 7 7"/>',
  back:'<path d="M21 12H3m7-7-7 7 7 7"/>',
  next:'<path d="M3 12h18m-7-7 7 7-7 7"/>',
  check:'<path d="m4 12 5 5L20 6"/>',
  play:'<path fill="currentColor" d="M6 4v16l13-8z"/>',
  star:'<path fill="currentColor" d="m12 2 3 6.5 7 1-5 5 1 7-6-3.3-6 3.3 1-7-5-5 7-1z"/>',
  chat:'<path d="M6 18a8 8 0 0 1-3-6.5C3 6.8 7.2 3 12 3s9 3.8 9 8.5-4.2 8.4-9 8.4q-1.5 0-3-.5L4 21z"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  link:'<path d="m10 13 4-4m-3-2 3-3a5 5 0 0 1 7 7l-3 3m-5 3-3 3a5 5 0 0 1-7-7l3-3"/>',
  lock:'<rect width="14" height="11" x="5" y="10" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/>',
  undo:'<path d="M4 4v7h7M4 11c4-6 14-6 16 2q1 4-3 7"/>',
  find:'<circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/>',
}
const icon = name => `<svg width="18" height="18" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.8" aria-hidden="true">${ico[name]}</svg>`
const action = (id,label,cls='') => `<button class="${cls}" data-action="${id}">${label}</button>`
const times = {
  full:[['13:33','22:21','How the agents organized'],['48:45','52:39','The gap in monitoring'],['2:54:54','3:03:44','Objections to Plan A']],
  parts:[['15:14','20:46','Where the Basecamp build went wrong'],['1:32:36','1:40:37','A setup for 16 parallel tasks'],['2:30:12','2:40:06','One Rust port, different models']],
  unknown:[['2:42','22:21','How the swarm formed'],['52:39','1:00:29','Why he left OpenAI'],['2:00:21','2:14:06','Plans A through D']],
  tools:[['10:52','17:37','The first voice message'],['1:04:45','1:13:19','Inside the agent’s workflow'],['2:38:55','2:42:37','Why he prefers command line tools']],
  pass:[]
}
const media = {
  full:{n:506, name:'Daniel Kokotajlo', title:'The threat of superintelligent AI', length:'3:40:00',
    why:'The forecast gets stronger pushback as they go. You’d miss the case against his plan if you stopped at the swarm story.',
    short:'The objections are worth staying for.',
    gist:'Kokotajlo uses an incident with AI agents to explain his timeline for automated research and why he wants a verified slowdown.',
    audience:'Anyone following AI forecasts and the case for slowing down.',
    prompts:['What changed his timeline?', 'What’s the strongest objection to Plan A?', 'Where does Lex disagree with him?']},
  parts:{n:501, name:'DHH', title:'The future of programming', length:'5:15:15',
    why:'You get the failed build, his setup and the cost of a real port. The rest wanders into politics and life away from work.',
    short:'Three hands-on exchanges about coding agents.',
    condition:'Worth it in full if you’re also curious about his views on work and politics.',
    gist:'DHH now lets agents choose how to solve a problem. He describes where the approach broke down at Basecamp.',
    audience:'Developers trying coding agents on a team.',
    prompts:['What went wrong at Basecamp?', 'How does he keep parallel tasks separate?', 'Which model handled the Rust port best?']},
  pass:{n:505, name:'Larry Lawton', title:'Life in prison and starting over', length:'3:20:47',
    why:'Most of the time goes to personal stories. The gist covers his ideas for prison reform.',
    short:'The gist covers the reforms he proposes.',
    condition:'Worth it if you want a firsthand account of life in prison and the years after release.',
    gist:'Lawton describes his time in prison and the youth program he started after his release.',
    audience:'People interested in prison reform and memoirs.',
    prompts:['How did his youth program begin?', 'What would he change about inspections?', 'How does he describe life after prison?']},
  tools:{n:491, name:'Peter Steinberger', title:'Building OpenClaw', length:'3:15:17',
    why:'His first prototype and the choices behind it are easier to follow in his own words.',
    short:'Hear the first prototype take shape.',
    condition:'Worth it in full if you want the story of a project going viral.',
    gist:'A small prototype grew into a personal agent. Steinberger explains what shaped the way he builds with it.',
    audience:'Developers building with agents.',
    prompts:['How did he get started?', 'Why does he like command line tools?', 'How have his code reviews changed?']}
}
media.unknown = {...media.full, why:'The account of the swarm and the plans for slowing AI down are the clearest places to start.',
  condition:'Worth it in full if you like long debates about AI timelines and how to test them.'}
const script = {
  a:[
    ['What’s the last conversation you didn’t want to end?', 'A debate about AI forecasts. I took the long way home to hear the end.'],
    ['What kept you there? The predictions, or hearing someone push back?', 'The pushback. I know the headlines, but I haven’t read the reports.'],
    ['And what would you happily skip?', 'Most personal stories. I build AI tools, so I’d stay for what broke and how they fixed it.'],
    ['How do you usually listen?', 'On walks. If it’s good I’ll pick it up tomorrow.']
  ],
  b:[
    ['Picture your next listen. Where are you headed?', 'Out for a walk. I’ve got about 15 minutes.'],
    ['What would make you take the long way home?', 'A real debate about AI forecasts, or a builder talking through a failure.'],
    ['If it runs long, would you come back tomorrow?', 'For a good debate, yes. I’d skip the life story.']
  ]
}
const original = {
  a:'I’ll stay for a long debate about AI forecasts. I know the headlines but haven’t read the reports. I want to hear the objections.\n\nI build AI tools. Show me what broke and how they fixed it. I’m usually happy with the gist of personal stories.\n\nI listen on walks and can pick up a good conversation tomorrow.',
  b:'I like AI forecasts that get challenged and builders walking through failures. I usually skip life stories.\n\nOn a walk I have about 15 minutes. For a good debate I’ll come back tomorrow.'
}
const edits = {...original}
const previous = {}
const cleared = {}
const reviewed = {}
const sections = [...$('#scene').options].map(o => o.value)
let direction, page, turn, answers, source, paused=false, limited=true, active='', vote='', messageTimer
let ack='', selection='', mark='parts', feedbackVideo='parts', why=''
if (location.search.includes('still')) $('.review').hidden=true
const go = key => {
  const hash = '#' + direction + '/' + key
  if(location.hash === hash) render()
  else location.hash = hash
}
function announce(msg) {
  clearTimeout(messageTimer)
  $('#status').textContent=msg
  messageTimer=setTimeout(()=>$('#status').textContent='',2800)
}
function top(end, middle='') {
  return `<header>
    <div class="brand"><img src="../../../web/src/assets/mark.svg" alt="" width="20" height="20">Mull</div>
    ${middle}<div class="end">${end}</div>
  </header>`
}
const gear=`<button aria-label="Settings" data-action="notes" class="icon">${icon('gear')}</button>`
const home=action('home',icon('back')+' Home','subtle')
const frame = body => `<div class="glow">${top((page==='setup'?'':action('home','Go to Home','quiet'))+gear)}
  <main class="center"><div class="sheet">${body}</div></main></div>`
function setup(){
  return frame(`<h1>Let’s get you set up.</h1>
    <p class="lead">You can start right away. These finish on their own.</p>
    ${['Tools','Models','AI'].map((item,i)=>`<div class="ready">
      <span>${i===1?icon('clock'):icon('check')}</span>
      <div><b>${item}</b><small>${['Ready to make Transcripts.','Speech-to-text and speaker labels','Claude is signed in.'][i]}</small>
      ${i===1?'<div class="progress"><i></i></div>':''}</div>
      <small>${i===1?'62%':'Done'}</small></div>`).join('')}
    <button class="invite" data-action="start">${icon('chat')}<span><strong>Make Worth it? personal</strong>
      <small>Talk with Claude for 2 minutes.</small></span>${icon('next')}</button>
    <div class="row">${action('home','Go to Home','primary')}<small>You can do this later in Settings.</small></div>`)
}
function talk(){
  const flow=script[direction]
  const turns = flow.slice(0,turn+1).map(([question],i)=>`<p>${question}</p>
    ${answers[i]?`<p class="bubble">${escapeText(answers[i])}</p>`:''}`).join('')
  return frame(`<div class="kicker">${icon('chat')} Claude <span>·</span> Default AI</div>
    <h1>${direction==='a'?'What’s worth your time?':'When do you listen?'}</h1>
    <div class="conversation" role="log">${turns}</div>
    <form id="respond" class="compose">
      <textarea rows="2" id="answer" aria-label="Your reply" placeholder="Reply to Claude…"></textarea>
      <button aria-label="Send reply" class="primary icon">${icon('send')}</button>
    </form>
    <div class="between suggestions">${action('skip','Skip this question','quiet')}
      ${$('.review').hidden?'':action('example','Sample reply','quiet')}
      ${action('draft',turn?'Review notes '+icon('next'):'Write my own','link')}</div>
    <div class="fine">${icon('lock')}<small>Claude sees your replies. You choose what Mull saves.</small></div>`)
}
function draft(){
  return frame(`<div class="kicker">${icon('chat')} Claude <span>·</span> Draft</div>
    <h1>Does this sound like you?</h1>
    <p class="lead">Change anything you like. Claude will see these notes with the Transcript when it writes Worth it?</p>
    <textarea class="paper" id="draft" aria-label="Draft taste notes">${escapeText(draftText())}</textarea>
    <div class="row">${action('save','Use these notes','primary')}${action(source==='settings'?'notes':'home','Discard','quiet')}</div>
    <div class="fine">${icon('lock')}<small>If you save, the notes stay in Settings → Taste on this Mac.</small></div>`)
}
function draftText(){
  if(!answers) return original[direction]
  if(answers.length===script[direction].length && answers.every((s,i)=>s===script[direction][i][1])) return original[direction]
  return answers.filter(Boolean).join('\n\n')
}
const seconds = time => time.split(':').reduce((a,x)=>a*60+Number(x),0)
const total = parts => parts.reduce((sum,[a,b])=>sum+seconds(b)-seconds(a),0)
const length = parts => Math.round(total(parts)/60)+' min'
// These are the two confirmed durations in the sample conversation and edit.
const windowMinutes = () => edits.b.includes('20 minutes') ? 20 : 15
function walk(parts){
  const picks=[]
  for(const p of parts) if(total([...picks,p])<=windowMinutes()*60) picks.push(p)
  return picks
}
const visual = key => `<canvas aria-hidden="true" data-art="${key==='unknown'?'full':key}"></canvas>`
function library(){
  const cards=['full','pass','parts','tools']
  const shelf=cards.filter(key=>!selection || key!=='pass').map(key=>{
    const v=media[key], full=key==='full', pass=key==='pass'
    const stamp=full?icon('star')+'Full listen':pass?'TL;DR':icon('play')+length(times[key])
    const title=`${v.name} · ${v.title}`
    return `<article>
      <div class="cover">
        <button data-action="${key}" aria-label="Open ${title}">${visual(key)}</button>
        <button class="stamp ${key}" aria-label="${full?'Worth the full listen':pass?'TL;DR is enough':'Listen to the best '+length(times[key])+' from '+times[key][0][0]} for you"
          aria-describedby="tip-${key}" data-action="${pass||full?key:'play-'+key}">${stamp}</button>
        <aside role="tooltip" id="tip-${key}"><strong>For you</strong> ${v.short}<p>${v.condition||''}</p><p><b>TL;DR</b> ${v.gist}</p></aside>
      </div>
      <h3>${title}</h3>
      <small>#${v.n} &nbsp;·&nbsp; ${v.length}</small>
      <p class="blurb"><strong>For you</strong> · ${direction==='b'&&!pass?length(walk(times[key]))+' for your walk.':v.short}</p>
    </article>`
  }).join('')
  return `<div class="library">${top(icon('find')+gear)}
    <main class="shelf">
      <section class="hero"><h1>What are we talking about tonight?</h1>
        <div class="paste">${icon('link')} Paste a video link <span>${icon('next')}</span></div>
      </section>
      <div class="filters">
        ${action('all','All &nbsp;4',!selection?'chosen':'subtle')}
        ${action('worth','Worth watching &nbsp;3',selection?'chosen':'subtle')}
        ${action('all','Lex Fridman &nbsp;4','subtle')}
      </div>
      <div class="between"><h2>Lex Fridman</h2>${action('notes','Taste notes '+icon('next'),'quiet')}</div>
      <div class="cards">${shelf}</div>
    </main></div>`
}
function response(key){
  const isWalk=direction==='b' && limited && key!=='unknown' && times[key].length
  const choices=isWalk?['Too short','Just right','Too long']:['All of it','Just parts','TL;DR']
  return `<div class="response">
    ${vote?`<div class="row"><b>${icon('check')} ${vote}</b>${action('undo-vote',icon('undo')+' Undo','quiet')}</div>
      <small>Saved on this Mac. Your notes haven’t changed.</small>
      <div class="between">${action('why','Add why','quiet')}
        ${action('review','Review 3 replies '+icon('next'),'link')}</div>
      <textarea class="paper" aria-label="Why?" id="why" placeholder="What made the difference?" hidden>${escapeText(why)}</textarea>`:
      `<b>${isWalk?'How did that fit your walk?':'How much was worth it?'}</b>
        <div class="row">${choices.map(c=>action('vote-'+c,c,'subtle')).join('')}</div>`}
    </div>`
}
function worth(key){
  const v=media[key], full=key==='full', pass=key==='pass'
  const budget=direction==='b' && !pass && key!=='unknown'
  const short=budget && limited
  const parts=short?walk(times[key]):times[key]
  const verdict=full?'Worth the full listen · 3 h 40':pass?'TL;DR is enough':'Listen to the best '+length(times[key])
  const call=short?length(parts)+' for this walk':verdict
  const list=parts.map(([a,b,why])=>`<button data-action="at-${a}" class="part ${active===a?'playing':''}">
    <span>${icon('play')} ${a}–${b}</span> ${why}</button>`).join('')
  const progress=parts.map(([a,b])=>`<i style="left:${100*seconds(a)/seconds(v.length)}%;width:${100*(seconds(b)-seconds(a))/seconds(v.length)}%"></i>`).join('')
  return `<div class="between worth-head"><h2>Worth it?</h2>
    ${key==='unknown'?action('start','Add taste notes','link'):action('notes','For you','link')}</div>
    <section class="worth">
      ${budget?`<div class="tabs budget">${action('short',icon('clock')+' Walk · '+windowMinutes()+' min',short?'chosen':'')}
        ${action('long','Any time',!short?'chosen':'')}</div>`:''}
      <h3 class="call ${short?'':key}">${full&&!short?icon('star'):pass?'':icon('play')}${call}</h3>
      <p>${short?`<b>${full?'Worth coming back for all 3 h 40.':length(times[key])+' in all.'}</b> `:''}${v.why}</p>
      ${v.condition?`<p class="condition"><b>${v.condition.split(' if ')[0]} if</b> ${v.condition.split(' if ')[1]}</p>`:''}
      ${parts.length?`<div class="between label"><span>${full&&!short?'If you’re short on time':parts.length===1?'Best part':'Best parts'}</span>
        <span>${parts.length} ${parts.length===1?'part':'parts'} · ${length(parts)}</span></div>
        <div class="rail" aria-hidden="true">${progress}</div>${list}`:''}
      <div class="facts"><p><b>TL;DR</b> ${v.gist}</p><p><b>Who it’s for</b> ${v.audience}</p></div>
      ${response(key)}
    </section>`
}
function hub(key){
  const v=media[key]
  return `${top(gear,home+'<span class="crumb">'+v.name+' · '+v.title+'</span>')}
    <main class="hub">
      <div class="left">
        <div class="player">${visual(key)}<span>${icon('play')}</span>
          ${active?`<small>${active} / ${v.length}</small>`:''}</div>
        <div class="reading">
          <h1>${v.name} · ${v.title}</h1>
          <small>Lex Fridman &nbsp;·&nbsp; #${v.n} &nbsp;·&nbsp; ${v.length}</small>
          <div class="tabs"><b class="chosen">Summary</b><span>Transcript</span><span>Kept</span><span class="phone">Chat</span></div>
          ${worth(key)}
        </div>
      </div>
      <section class="chat">
        <div class="between"><strong>New Chat ﹀</strong><small>Claude &nbsp;◯</small></div>
        <div class="starters">
          <h2>Ask anything about this Video.</h2>
          <p>Start with a question or try one of these.</p>
          ${v.prompts.map(p=>`<div>${icon('next')} ${p}</div>`).join('')}
        </div>
        <div class="compose">Ask a question…<span>${icon('send')}</span></div>
      </section>
    </main>`
}
function recent(){
  const a=direction==='a'
  if(cleared[direction])return '<small>No feedback saved.</small>'
  if(page==='review')return `<b>Review 3 replies</b>
    <p class="reply">${a?media[feedbackVideo].name+' · '+(vote||'Just parts'):'Walk · '+(vote||'Too short')}<br>${escapeText(why)}<small>Today</small></p>
    <p class="reply">${a?'Building OpenClaw · All of it<br>“I liked the long debugging story.”':'Walk · Too short<br>“Usually closer to twenty minutes.”'}<small>4 days ago</small></p>
    <p class="reply">${a?'Fixing a slow app · Just parts<br>“Show me how they debugged it.”':'Walk · Just right'}<small>12 days ago</small></p>
    <small>Claude will see these replies and your notes to suggest an edit.</small>
    <div class="row">${action('change','Ask Claude','primary')}${action('notes','Cancel','quiet')}</div>`
  if(page==='change'){
    const suggestion=a?'When builders talk about failures, give me the debugging steps even if they take a while.':'On a walk I have about 20 minutes.'
    return `<small>Claude suggests one change after 3 replies.</small>
      ${a?'':'<p class="removed">− On a walk I have about 15 minutes.</p>'}
      <p class="diff"><span>+</span> ${suggestion}</p>
      <small>${a?'You mentioned debugging in two of your last three replies.':'You said the last two picks were too short for your walk.'}</small>
      <div class="row">${action('accept','Use change','primary')}${action('dismiss','Dismiss','quiet')}</div>`
  }
  const video=media[feedbackVideo]
  return `<div class="between"><div><strong>${a?video.name+' · '+video.title:'Walk · 15 min'}</strong>
    <small>${vote||(a?'Just parts':'Too short')} · Today</small></div>
    ${reviewed[direction]?'<small>Reviewed</small>':action('review','Review 3 replies '+icon('next'),'link')}</div>`
}
function settings(){
  const note=edits[direction]
  return `${top(home)}
    <main class="settings">
      <nav>${['AI','Taste','Transcript','Summary prompt','Storage','Look','About'].map(n=>`<span class="${n==='Taste'?'subtle':''}">${n}</span>`).join('')}</nav>
      <section>
        <h1>Settings</h1><p class="lead">Changes save by themselves.</p>
        <div class="between"><h2>Taste</h2>${action('start',icon('chat')+(note?' Talk to Claude again':' Talk to Claude'),'subtle')}</div>
        <div class="group">
          <div class="between">
            <div><strong>Personalize Worth it?</strong>
              <small>${paused?'Paused. Claude won’t receive these notes.':'Claude gets these notes with each new Transcript and Rewrite.'}</small></div>
            <button role="switch" aria-checked="${!paused}" aria-label="Personalize Worth it?" data-action="toggle"><i></i></button>
          </div>
          <label for="notes">Taste notes</label>
          <textarea id="notes" class="paper" placeholder="What makes a Video worth your time?">${escapeText(note)}</textarea>
          <div class="between"><small>${ack||'Saved on this Mac · Only you can change these notes.'}</small>
            ${previous[direction]!==undefined?action('restore',icon('undo')+' Undo','quiet'):''}</div>
        </div>
        <h2>Recent feedback</h2>
        <div class="group" id="recent">${recent()}</div>
        <details><summary>Privacy and deletion</summary><p>No learning from opens or plays. Pausing keeps local notes. Erasing removes notes, feedback and change history. Existing Summaries and copies sent to your AI remain.</p>
        ${action('erase','Erase taste data…','danger')}</details>
      </section>
    </main>`
}
function render(){
  const [d,s]=location.hash.slice(1).split('/')
  direction=d==='b'?'b':'a'
  page=sections.includes(s)||s==='tools'?s:'talk'
  $('#scene').value=page==='tools'?'parts':page
  $('#direction').value=direction
  if(page==='talk' && turn==null) {
    turn=direction==='a'?2:1
    answers=script[direction].slice(0,turn).map(pair=>pair[1])
  }
  if(page==='feedback') vote=direction==='a'?'Just parts':'Too short'
  const screens={setup,talk,draft,home:library,notes:settings,review:settings,change:settings}
  mark=page==='feedback'?'parts':page
  app.innerHTML=(screens[page]||(()=>hub(mark)))()
  document.querySelectorAll('canvas').forEach(paint)
  document.querySelectorAll('textarea.paper').forEach(el=>{
    el.style.height='auto'
    el.style.height=(el.scrollHeight+4)+'px'
  })
  document.title='Taste · '+$('#scene').selectedOptions[0].text+' · Mull'
  window.scrollTo(0,0)
  if(['feedback','change','review'].includes(page)) $('.response, #recent')?.scrollIntoView({block:'nearest'})
  if(page==='talk') $('.conversation').scrollTop=$('.conversation').scrollHeight
}
function reset(){
  turn=null
  feedbackVideo='parts'
  why=''
  answers=null
  source=null
  vote=active=ack=''
  limited=true
}
function reply(text){
  answers.push(text)
  if(++turn===script[direction].length) {
    turn=null
    go('draft')
  } else {
    render()
    $('#answer').focus()
  }
}
function update(text){
  previous[direction]=edits[direction]
  edits[direction]=text
  ack='Saved on this Mac · Applies to new Summaries and Rewrites.'
}
function refreshFeedback(){
  if(page==='feedback' && !vote) return go('parts')
  const y=scrollY
  $('.response').outerHTML=response(mark)
  window.scrollTo(0,y)
  $('.response').scrollIntoView({block:'nearest'})
  $('.response button')?.focus({preventScroll:true})
}
window.addEventListener('hashchange', render)
$('#direction').onchange=e=>{ reset(); direction=e.target.value; go(page) }
$('#scene').onchange=e=>{ reset(); go(e.target.value) }
$('#look').onchange=e=>{
  const html=document.documentElement
  html.classList.toggle('dark',e.target.value==='dark')
  html.dataset.light=e.target.value
}
app.addEventListener('submit', e=>{
  e.preventDefault()
  const text=$('#answer').value.trim()
  if(text) reply(text)
  else $('#answer').focus()
})
app.addEventListener('keydown', e=>{
  if(e.target.id==='answer' && e.key==='Enter' && !e.shiftKey && !e.isComposing){
    e.preventDefault()
    $('#respond').requestSubmit()
  }
})
app.addEventListener('change',e=>{
  if(e.target.id==='why') why=e.target.value.trim()
  if(e.target.id==='notes') {
    update(e.target.value)
    announce('Notes saved in this demo.')
    const bar=$('#notes').nextElementSibling
    if(!bar.querySelector('button')) bar.insertAdjacentHTML('beforeend',action('restore',icon('undo')+' Undo','quiet'))
  }
})
document.addEventListener('click',e=>{
  const id=e.target.closest('[data-action]')?.dataset.action
  if(!id)return
  if(id==='next') {
    const next=sections[(sections.indexOf(page)+1)%sections.length]
    reset()
    go(next)
  } else if(id==='start') {
    source=page==='setup'?'setup':'settings'
    answers=[]
    turn=0
    go('talk')
  } else if(id==='example')reply(script[direction][turn][1])
  else if(id==='skip')reply('')
  else if(id==='save') {
    update($('#draft').value)
    paused=false
    go(source==='settings'?'notes':'home')
    announce('Taste notes saved in this demo.')
  } else if(id==='all'||id==='worth') {
    selection=id==='all'?'':'worth'
    render()
  } else if(id==='toggle') {
    paused=!paused
    render()
  } else if(id==='short'||id==='long'){
    limited=id==='short'
    vote=''
    render()
  } else if(id.startsWith('play-')){
    const key=id.slice(5)
    active=times[key][0][0]
    go(key)
  } else if(id.startsWith('at-')){
    active=id.slice(3)
    const y=scrollY
    render()
    window.scrollTo(0,y)
    announce(active+' · Preview only')
  } else if(id.startsWith('vote-')||id==='undo-vote'){
    feedbackVideo=mark
    why=''
    vote=id==='undo-vote'?'':id.slice(5)
    refreshFeedback()
  } else if(id==='why'){
    $('#why').hidden=false
    $('#why').focus()
  } else if(id==='review'){
    go('review')
  } else if(id==='accept'){
    reviewed[direction]=true
    const add=$('.diff').lastChild.textContent.trim()
    update(direction==='a'?edits.a+'\n\n'+add:edits.b.replace('15 minutes','20 minutes'))
    go('notes')
  } else if(id==='restore'){
    edits[direction]=previous[direction]
    delete previous[direction]
    ack='Previous notes restored.'
    render()
  } else if(id==='dismiss'){
    reviewed[direction]=true
    ack='Suggestion dismissed. Your notes stayed the same.'
    go('notes')
  } else if(id==='erase') {
    if(!confirm('Erase the notes and feedback in this demo? This can’t be undone.')) return
    edits[direction]=''
    cleared[direction]=true
    why=''
    answers=null
    delete previous[direction]
    vote=''
    paused=true
    ack='Notes and feedback erased.'
    render()
  } else {
    reset()
    go(id)
  }
})
render()
})()
