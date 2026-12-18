import {createServer} from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import handler from '../worker/index.js'
const db=new DatabaseSync('local.sqlite')
db.exec('CREATE TABLE IF NOT EXISTS workspace (owner TEXT PRIMARY KEY,data TEXT NOT NULL,rev INTEGER NOT NULL)')
db.exec("CREATE TABLE IF NOT EXISTS feedback (id INTEGER PRIMARY KEY, owner TEXT NOT NULL, rating INTEGER NOT NULL, message TEXT NOT NULL, submitted TEXT DEFAULT CURRENT_TIMESTAMP)")
db.exec('CREATE TABLE IF NOT EXISTS accounts(owner TEXT PRIMARY KEY, username TEXT UNIQUE NOT NULL, email TEXT UNIQUE NOT NULL, salt TEXT NOT NULL, verifier TEXT NOT NULL, token TEXT, expires INTEGER DEFAULT 0, attempts INTEGER DEFAULT 0, until_ms INTEGER DEFAULT 0);')
const DB={prepare:sql=>({bind:(...args)=>({first:()=>db.prepare(sql).get(...args)})})}
createServer(async(req,res)=>{
 try{
 let body=[];for await(const c of req)body.push(c)
 const incoming=new URL(req.url,'http://'+req.headers.host)
 const path=incoming.pathname.replace(/^\/api(?=\/|$)/,'')||'/'
 const r=await handler.fetch(new Request('http://'+req.headers.host+path+incoming.search,{method:req.method,headers:{...req.headers,'oai-authenticated-user-id':'local'},body:req.method==='POST'?Buffer.concat(body):undefined}),{DB,localMode:true})
 res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()))
 }catch{res.writeHead(500);res.end()}
}).listen(Number(process.env.PORT)||8000,'127.0.0.1',()=>console.log('http://localhost:'+(Number(process.env.PORT)||8000)))
