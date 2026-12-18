const bytes=s=>new TextEncoder().encode(s)
const hex=b=>Array.from(new Uint8Array(b),x=>x.toString(16).padStart(2,'0')).join('')
const random=()=>hex(crypto.getRandomValues(new Uint8Array(32)))
const digest=async s=>hex(await crypto.subtle.digest('SHA-256',bytes(s)))
async function derive(password,salt){
 const key=await crypto.subtle.importKey('raw',bytes(password),'PBKDF2',false,['deriveBits'])
 return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:bytes(salt),iterations:100000},key,256))
}
function equal(a,b){let diff=a.length^b.length;for(let i=0;i<a.length;i++)diff|=a.charCodeAt(i)^b.charCodeAt(i);return diff===0}
async function access(req,db,user,path,local){
 const query=(sql,...args)=>db.prepare(sql).bind(...args).first()
 const now=Date.now(),token=req.headers.get('x-loop-session')||'',id=await digest(token)
 const hostEmail=(req.headers.get('oai-authenticated-user-email')||'').trim().toLowerCase()
 const denied=()=>reply({error:'Log in again to access your workspace.'},401)
 if(path==='/portal')return reply({email:local?'':hostEmail,registered:!local&&!!await query('SELECT owner FROM accounts WHERE owner=?',user)})
 const auth=path.startsWith('/account/')
 let body={}
 if(auth){
 if(req.method!=='POST'||!req.headers.get('content-type')?.startsWith('application/json'))return reply({error:'Invalid request'},400)
 const raw=await req.text();if(raw.length>4096)return reply({error:'Invalid request'},400)
 body=JSON.parse(raw)
 }
 const name=String(body.username||'').trim().toLowerCase(),email=String(body.email||'').trim().toLowerCase(),pw=body.password
 const signup=path==='/account/signup',login=path==='/account/login',change=path==='/account/change'
 if(signup||change){
 if(typeof pw!=='string'||pw.length<12||pw.length>128)return reply({error:'Choose a password of 12–128 characters.'},400)
 }
 if(signup){
 if(!/^[a-z0-9_.-]{3,32}$/.test(name)||!/^\S+@[^@\s]+\.[^@\s]+$/.test(email)||email.length>254)return reply({error:'Check your email and username.'},400)
 if(!local&&hostEmail&&hostEmail!==email)return reply({error:'Use your signed-in site email.'},400)
 const salt=random(),hash=await derive(pw,salt)
 const created=await query('INSERT INTO accounts(owner,username,email,salt,verifier) VALUES(?,?,?,?,?) ON CONFLICT DO NOTHING RETURNING owner',local?random():user,name,email,salt,hash)
 return created?reply({ok:true}):reply({error:'Account already registered or username unavailable. Try logging in.'},409)
 }
 if(!login&&token.length!==64)return denied()
 const row=login?await query('SELECT * FROM accounts WHERE username=? AND (owner=? OR ?=1)',name,user,local?1:0):await query('SELECT * FROM accounts WHERE token=? AND expires>? AND (owner=? OR ?=1)',id,now,user,local?1:0)
 if(!login&&!row)return denied()
 if(path==='/account/logout'){await query('UPDATE accounts SET token=NULL,expires=0 WHERE owner=? AND token=? RETURNING owner',row.owner,id);return reply({ok:true})}
 if(login||change){
 const wrong=()=>reply({error:'Incorrect username or password.'},401)
 if(!row)return wrong()
 const attempt=await query('UPDATE accounts SET attempts=CASE WHEN until_ms<=? THEN 1 ELSE attempts+1 END, until_ms=CASE WHEN until_ms<=? THEN ? ELSE until_ms END WHERE owner=? AND (until_ms<=? OR attempts<8) RETURNING attempts',now,now,now+300000,row.owner,now)
 if(!attempt)return reply({error:'Too many attempts. Try again in five minutes.'},429)
 const check=change?body.current:pw
 if(typeof check!=='string'||!equal(await derive(check,row.salt),row.verifier))return wrong()
 const fresh=random(),salt=change?random():row.salt,hash=change?await derive(pw,salt):row.verifier
 const updated=await query('UPDATE accounts SET salt=?,verifier=?,token=?,expires=?,attempts=0 WHERE owner=? AND verifier=? RETURNING owner',salt,hash,await digest(fresh),now+28800000,row.owner,row.verifier)
 return updated?reply({token:fresh}):denied()
 }
 return {owner:row.owner,email:row.email,username:row.username}
}
function reply(value,status=200){return Response.json(value,{status,headers:{'Cache-Control':'no-store'}})}
export default {async fetch(req,env){
 const url=new URL(req.url);let user=req.headers.get('oai-authenticated-user-id')
 if(url.pathname==='/'&&req.method==='GET')return new Response(PAGE,{headers:{'content-type':'text/html; charset=utf-8','Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Content-Type-Options':'nosniff'}})
 if(!user)return reply({error:'Sign in to access this workspace.'},401)
 if(req.headers.get('origin')&&req.headers.get('origin')!==url.origin)return reply({error:'Invalid origin'},403)
 try{
 const db=env.DB
 const account=await access(req,db,user,url.pathname,env.localMode===true)
 if(account instanceof Response)return account
 user=account.owner
 if(url.pathname==='/data'&&req.method==='GET'){
 const row=await db.prepare('SELECT data, rev FROM workspace WHERE owner=?').bind(user).first()
 return reply({email:account.email,username:account.username,rev:row?.rev||0,data:row?JSON.parse(row.data):null,configured:!!(env.HINDSIGHT_API_KEY&&env.HINDSIGHT_BANK_ID)})
 }
 if(req.method!=='POST'||!req.headers.get('content-type')?.startsWith('application/json'))return reply({error:'Invalid request'},400)
 const raw=await req.text();if(raw.length>450000)return reply({error:'Workspace full. Export and remove old records.'},413)
 const body=JSON.parse(raw)
 if(url.pathname==='/feedback'){
 const {rating,message}=body
 if(!Number.isInteger(rating)||rating<1||rating>5||typeof message!=='string'||!message.trim()||message.length>1200)return reply({error:'Enter a rating and feedback.'},400)
 const result=await db.prepare('INSERT INTO feedback (owner,rating,message) VALUES (?,?,?) RETURNING id').bind(user,rating,message.trim()).first()
 return reply({received:!!result})
 }
 if(url.pathname==='/data'){
 const {rev,data}=body
 if(!Number.isSafeInteger(rev)||!Array.isArray(data?.posts)||!Array.isArray(data?.plans))return reply({error:'Invalid data'},400)
 const saved=await db.prepare('INSERT INTO workspace (owner,data,rev) VALUES (?,?,1) ON CONFLICT(owner) DO UPDATE SET data=excluded.data,rev=workspace.rev+1 WHERE workspace.rev=? RETURNING rev').bind(user,JSON.stringify(data),rev).first()
 return saved?reply(saved):reply({error:'Updated in another tab. Reload before editing.'},409)
 }
 if(url.pathname!=='/memory')return reply({error:'Unknown route'},404)
 const {op,payload}=body,bank=env.HINDSIGHT_BANK_ID||body.bank,key=env.HINDSIGHT_API_KEY||body.key
 const paths={verify:'',retain:'/memories',recall:'/memories/recall',reflect:'/reflect'}
 if(!Object.hasOwn(paths,op)||typeof bank!=='string'||!/^[-a-zA-Z0-9_]{1,100}$/.test(bank)||!key||raw.length>60000)return reply({error:'Check bank ID, key and request size.'},400)
 const response=await fetch('https://api.hindsight.vectorize.io/v1/default/banks/'+bank+paths[op],{method:op==='verify'?'GET':'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:op==='verify'?undefined:JSON.stringify(payload),redirect:'error',signal:AbortSignal.timeout(75000)})
 if(!response.ok)return reply({error:'Hindsight returned '+response.status+'. Check access, credits and bank ID.'},502)
 return reply(op==='verify'?{success:true}:await response.json())
 }catch{return reply({error:url.pathname==='/memory'?'Hindsight unavailable. Try again.':'Storage unavailable. Please retry.'},503)}
}}
