import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { friendService } from './friend-rooms.mjs';

// Only mounted by vite --mode duel on this computer. No production credentials.
export function friendServer() {
    return { name:'local-friend-duels', configureServer(server) {
        const dir='node_modules/.cache/english-quest';
        const file=dir+'/friend-results.json';
        const memoryOnly=process.env.DUEL_FRIEND_TEST==='1';
        const history=(!memoryOnly && existsSync(file)) ? JSON.parse(readFileSync(file,'utf8')) : [];
        const handle=friendService(history, rows=>{
            if(memoryOnly) return;
            mkdirSync(dir,{recursive:true});
            writeFileSync(file+'.tmp',JSON.stringify(rows));
            renameSync(file+'.tmp',file);
        });
        server.middlewares.use('/__friends',async (req,res)=>{
            res.setHeader('Content-Type','application/json; charset=utf-8');
            res.setHeader('Cache-Control','no-store');
            const host=req.headers.host;
            if(req.method!=='POST'||!/^127\.0\.0\.1:\d+$/.test(host)||
                req.headers.origin!=='http://'+host || req.headers['content-type']!=='application/json') {
                res.statusCode=403;
                return res.end(JSON.stringify({error:'請從本機試玩頁面進入。'}));
            }
            try {
                let raw='';
                for await(const chunk of req) {
                    raw+=chunk;
                    if(raw.length>2048) throw Error('請求過長');
                }
                res.end(JSON.stringify(handle(JSON.parse(raw))));
            } catch(e) {
                res.statusCode=e.code?500:400;
                res.end(JSON.stringify({error:e.code?'無法儲存，正在重試。':e.message}));
            }
        });
    }};
}
