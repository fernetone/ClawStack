const {spawnSync}=require('node:child_process');
const tests=[
['git',['remote','get-url','origin']],
['gh',['--version']],
['gh',['api','user','--jq','.login']],
['gh',['search','prs','--review-requested','@me','--state','open','--limit','25','--json','number,title,url,author,repository,updatedAt,isDraft,labels']],
['gh',['search','prs','--author','@me','--state','open','--limit','25','--json','number,title,url,author,repository,updatedAt,isDraft,labels']]
];
for(const [cmd,args] of tests){
 const t=Date.now();
 const r=spawnSync(cmd,args,{cwd:'/root/clawstack/Claw3D-main',encoding:'utf8',timeout:15000,maxBuffer:8*1024*1024});
 console.log(JSON.stringify({cmd:[cmd,...args.slice(0,4)].join(' '),ms:Date.now()-t,status:r.status,error:r.error?.message||null,stdout:(r.stdout||'').slice(0,200),stderr:(r.stderr||'').slice(0,200)}));
}
