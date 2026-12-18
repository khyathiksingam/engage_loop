import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import test from 'node:test'
import assert from 'node:assert/strict'
import handler from './worker/index.js'
import {createPostgresDatabase,parameterize} from './api/_lib/postgres-db.js'
const db=new DatabaseSync(':memory:')
db.exec(readFileSync('drizzle/0000_workspace.sql','utf8'))
const DB={prepare:sql=>({bind:(...args)=>({first:()=>db.prepare(sql).get(...args)})})}
db.exec(readFileSync('drizzle/0002_accounts.sql','utf8'))
const tokens={}
const call=(user,path,body,token='')=>handler.fetch(new Request('https://test.example/'+path,{method:body?'POST':'GET',headers:{'oai-authenticated-user-id':user,'content-type':'application/json','x-loop-session':token},body:JSON.stringify(body)}),{DB})
const fixtures=new Map()
test('Vercel PostgreSQL adapter binds positional parameters and returns the first row',async()=>{
 const calls=[]
 const db=createPostgresDatabase({query:async(sql,values)=>{calls.push({sql,values});return {rows:[{owner:'user-1'}]}}})
 assert.deepEqual(await db.prepare('SELECT owner FROM accounts WHERE username=? AND ?=1').bind('loop',1).first(),{owner:'user-1'})
 assert.deepEqual(calls,[{sql:'SELECT owner FROM accounts WHERE username=$1 AND $2=1',values:['loop',1]}])
 assert.equal(parameterize('SELECT owner FROM accounts').includes('?'),false)
})
function creds(user){
 if(!fixtures.has(user))fixtures.set(user,{username:'name'+user,email:user+'@example.org',password:crypto.randomUUID()})
 return fixtures.get(user)
}
const signup=async user=>{
 const c=creds(user)
 assert.equal((await call(user,'account/signup',c)).status,200)
 tokens[user]=(await (await call(user,'account/login',c)).json()).token
 assert.ok(tokens[user])
}
const api=(user,body)=>call(user,'data',body,tokens[user])
test('empty, save, reload, isolation, stale tab',async()=>{
 await signup('a');await signup('b');assert.equal((await api('')).status,401)
 const data={posts:[{reach:121}],plans:[]}
 assert.equal((await (await api('a')).json()).data,null)
 assert.equal((await api('a',{data,rev:0})).status,200)
 assert.deepEqual((await (await api('a')).json()).data,data)
 assert.equal((await api('a',{data,rev:0})).status,409)
 assert.equal((await (await api('b')).json()).data,null)
})
const js=readFileSync('src/index.html','utf8').split('<script>')[1].split('</script>')[0]
test('front end syntax and matching reach',()=>{
 new vm.Script(js)
 const d={brand:'Loop',platform:'Instagram',format:'Reel'}
 const state={posts:[{...d,time:'19:30',reach:10},{...d,time:'19:00',reach:30},{...d,time:'08:30',reach:15},{...d,format:'Ad',reach:500,time:'10:03'},{...d,brand:'Other',reach:700,time:'07:56'}]}
 const {scope,timing}=vm.runInNewContext(js.slice(js.indexOf('function scope'),js.indexOf('function plan'))+';({scope,timing})',{state})
 assert.equal(scope(d).length,3)
 assert.match(timing(scope(d)),/19:00.*20 average reach/)
 assert.match(timing([]),/starting tests/)
})
test('custom goals and personalized covers survive a saved brief',()=>{
 const api=vm.runInNewContext(js.slice(js.indexOf('const networks'),js.indexOf('const initial'))+js.slice(js.indexOf('const looks'),js.indexOf('function nav'))+';({promptText,plan,coverChoice,goalText})',{})
 const d={brand:'Studio',topic:'Workshop',platform:'Instagram',format:'Reel',style:0,goal:'Custom',customGoal:'Get 30 registrations',direction:'Vintage film with blue shadows'}
 const restored=JSON.parse(JSON.stringify(d))
 assert.match(api.plan(restored,[]),/Get 30 registrations/)
 assert.equal(api.coverChoice(restored).palette,'Ocean')
 assert.equal(api.coverChoice(restored).look,'Vintage')
 const variants=[0,1,2].map(style=>api.promptText({...restored,style}))
 assert.equal(new Set(variants).size,3)
 for(const p of variants){assert.match(p,/Vintage film with blue shadows/);assert.match(p,/30 registrations/)}
 assert.match(api.promptText({...d,look:'Luxury',palette:'Gold'}),/gold palette/)
 assert.doesNotMatch(api.promptText({...d,goal:'Grow reach'}),/registrations/)
 assert.equal(api.goalText({...d,customGoal:'  '}),'')
})
test('YouTube prompts and day/hour grouping',()=>{
 const api=vm.runInNewContext(js.slice(js.indexOf('const networks'),js.indexOf('const initial'))+js.slice(js.indexOf('const looks'),js.indexOf('function studio'))+';({promptText,plan,weekly})',{})
 const d={platform:'YouTube',format:'YouTube video',topic:'Food',goal:'Grow reach',style:1,brand:'Cafe'}
 assert.match(api.promptText(d),/16:9 YouTube video/)
 assert.match(api.plan(d,[]),/chapters/)
 d.format='YouTube Short'
 assert.match(api.promptText(d),/9:16 YouTube Short/)
 assert.match(api.plan(d,[]),/vertically/)
 const data=api.weekly([{date:'2026-12-18',time:'18:24',reach:18500},{date:'2026-12-11',time:'18:01',reach:21000},{date:'2026-12-14',time:'18:00',reach:0}])
 assert.equal(data.daily[0].name,4)
 assert.equal(data.cells[0].name,'4-18')
 assert.equal(data.cells[0].avg,19750)
 assert.equal(data.cells[1].avg,0)
 assert.equal(api.weekly([]).cells.length,0)
})
test('feedback requires authentication and valid fields',async()=>{
 db.exec(readFileSync('drizzle/0001_feedback.sql','utf8'))
 await signup('tester')
 const send=(user,rating)=>call(user,'feedback',{rating,message:'Useful'},tokens[user])
 assert.equal((await send('',5)).status,401)
 assert.equal((await send('tester',6)).status,400)
 assert.equal((await send('tester',4)).status,200)
 assert.equal(db.prepare('SELECT COUNT(*) AS n FROM feedback').get().n,1)
})
test('studio opens, renders charts, switches format and opens profile',async()=>{
 const els={},get=id=>els[id]??={value:'',isConnected:true,clientWidth:400,clientHeight:150,classList:{add(){},remove(){},toggle(){},contains(){return false}},getContext:()=>ctx,querySelectorAll:()=>[],scrollIntoView(){},showModal(){},close(){},querySelector:()=>get('canvas'),dataset:{},setAttribute(){}}
 const ctx=new Proxy({},{get:()=>()=>ctx})
 const doc={getElementById:get,querySelectorAll:s=>s==='[data-style]'?[get('a'),get('b'),get('c')]:s==='[data-format]'?[get('yt')]:[],addEventListener(){},body:get('body')}
 get('yt').dataset.format='YouTube video'
 const context={Image:class{complete=true;naturalWidth=1254;naturalHeight=1254},document:doc,localStorage:{},crypto:global.crypto,window:{scrollTo(){},addEventListener(){}},clearTimeout,setTimeout:()=>1,structuredClone,console,fetch:async()=>Response.json({rev:0,data:null})}
 await vm.runInNewContext(js.trim().slice(0,-7)+';(async()=>{await init();if(!ready)throw Error("failed");$("yt").onclick();$("settings").onclick()})()',context)
 assert.match(get('timing').innerHTML,/Average views by weekday/)
 assert.match(get('prompt').textContent,/16:9/)
 assert.match(get('dialog').innerHTML,/User profile/)
})
test('credential checks, changes, user isolation and logout',async()=>{
 const u='check',c=creds(u)
 await signup(u)
 assert.equal((await call(u,'data')).status,401)
 assert.equal((await call('another','data',undefined,tokens[u])).status,401)
 assert.equal((await call(u,'account/signup',c)).status,409)
 assert.equal((await call(u,'account/login',{...c,password:crypto.randomUUID()})).status,401)
 const next=await (await call(u,'account/change',{current:c.password,password:crypto.randomUUID()},tokens[u])).json()
 assert.ok(next.token)
 assert.equal((await api(u)).status,401)
 assert.equal((await call(u,'account/login',c)).status,401)
 assert.equal((await call(u,'data',undefined,next.token)).status,200)
 assert.equal((await call(u,'account/logout',{},next.token)).status,200)
 assert.equal((await call(u,'data',undefined,next.token)).status,401)
})
test('views and comments can have different peaks and missing is not zero',()=>{
 const {breakdown}=vm.runInNewContext(js.slice(js.indexOf('function rank'),js.indexOf('function plan'))+js.slice(js.indexOf('function weekly'),js.indexOf('function renderReport'))+';({breakdown})')
 const data=[{date:'2026-12-18',time:'18:15',views:500,comments:0},{date:'2026-12-14',time:'11:10',views:50,comments:21},{date:'2026-12-18',time:'18:45',views:null}]
 assert.equal(breakdown(data,'views').cells[0].avg,500)
 assert.equal(breakdown(data,'comments').cells[0].name,'0-11')
 assert.equal(breakdown(data,'comments').cells.length,2)
})
test('hosted signup matches the site email and preserves prior workspace',async()=>{
 const u='existing',c=creds(u)
 db.prepare('INSERT INTO workspace (owner,data,rev) VALUES(?,?,?)').run(u,JSON.stringify({posts:[],plans:[],profile:{name:'Earlier'}}),2)
 const register=email=>handler.fetch(new Request('https://test.example/account/signup',{method:'POST',headers:{'oai-authenticated-user-id':u,'oai-authenticated-user-email':c.email,'content-type':'application/json'},body:JSON.stringify({...c,email})}),{DB})
 assert.equal((await register('other@example.org')).status,400)
 assert.equal((await register(c.email)).status,200)
 const {token}=await (await call(u,'account/login',c)).json()
 assert.equal((await (await call(u,'data',undefined,token)).json()).data.profile.name,'Earlier')
})
test('heatmap detail, missing values, overnight filter and separate examples',()=>{
 const {heatSlot,heatStats,inPeriod,sampleHours}=vm.runInNewContext(js.slice(js.indexOf('const periods='),js.indexOf('function renderReport'))+';({heatSlot,heatStats,inPeriod,sampleHours})',{})
 const rows=[{views:0},{views:null},{views:7},{}]
 const s=heatStats(rows,'views')
 assert.deepEqual([s.n,s.avg,s.min,s.max],[2,3.5,0,7])
 assert.equal(heatStats(rows,'comments'),null)
 assert.equal(heatSlot({date:'2026-06-07',time:'23:59'}),'6-23')
 for(let h=0;h<24;h++)assert.equal(['Morning','Afternoon','Evening','Night'].filter(k=>inPeriod(h,k)).length,1)
 assert.equal(inPeriod(0,'Night'),true)
 assert.ok(sampleHours().every(x=>x.topic.startsWith('Sample')))
 assert.notEqual(sampleHours(),sampleHours())
})
