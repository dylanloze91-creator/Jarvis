// Le vrai traducteur de Jarvis (strataFetch), servi sur le port 11500 pour le banc.
import http from 'node:http'; import {strataFetch} from 'file:///C:/dev/jarvis-repare/packages/core/dist/strata/traducteur.js';
const O='http://127.0.0.1:11449'; let n=0;
const f=strataFetch(fetch,{enter:async()=>({base:'http://127.0.0.1:8099'}),failed:async w=>{console.log('ECHEC',w);return false}});
http.createServer(async(q,r)=>{const c=[];for await(const x of q)c.push(x);const body=Buffer.concat(c).toString();const a=new AbortController();r.on('close',()=>{if(!r.writableEnded)a.abort()});
 if(/chat/.test(q.url)&&n++<3)console.log(q.url,JSON.stringify((({messages,tools,...z})=>z)(JSON.parse(body))));
 try{const y=await f(O+q.url,{method:q.method,headers:{'content-type':'application/json'},signal:a.signal,...(body?{body}:{})});r.writeHead(y.status,{'content-type':y.headers.get('content-type')??'application/json'});if(y.body)for await(const m of y.body)r.write(m);r.end()}
 catch(e){if(!r.headersSent)r.writeHead(500);r.end(JSON.stringify({error:String(e.message)}))}}).listen(11501,'127.0.0.1',()=>console.log('prêt'));
