// Run with node check.cjs [--media]. Every external interface is an in-memory fake.
const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict');
const src=fs.readFileSync(__dirname+'/Code.gs','utf8');
const channel='UC'+'x'.repeat(22), duration=3600000;
const fmt=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles'});
const ctx=vm.createContext({console,Utilities:{formatDate:date=>fmt.format(date)}});
vm.runInContext(src,ctx);
const start=Date.UTC(2026,11,13,14);
const bytes=new Uint8Array(1200).fill(28);
let completed=0;
function test(name,fn){fn(); completed++;console.log('OK',name);}

function demo(){
  const props=new Map(), receive=[];
  const store={
    getProperty:k=>props.get(k)||null,
    setProperty(k,v){
      if(s.conflict){s.conflict=false;throw Error('Simulated write failure');}
      props.set(k,v);
    }
  };
  const s={store,props,channel,count:0,sends:0,processed:true,mode:'public',docs:[],offset:0,receive,
      data:bytes,read:()=>JSON.parse(props.get('proof-v1'))};
  ctx.persist(store,ctx.initial(channel,'public'));
  ctx.ScriptApp={getOAuthToken:()=>'mock'};
  ctx.UrlFetchApp={fetch(url,opts){
    const reply=(status,data={},headers={})=>({
      getResponseCode:()=>status,getContentText:()=>JSON.stringify(data),getHeaders:()=>headers
    });
    assert.equal(opts.headers.Authorization,'Bearer mock');
    assert.equal(opts.followRedirects,false);
    if(url.includes('/channels?'))return reply(200,{items:[{id:s.channel,snippet:{title:"Simulated"}}]});
    if(url.includes('uploadType=resumable')){
      if(s.block){
        const reason=s.block;s.block=null;
        return reply(reason==='uploadLimitExceeded'?400:403,{error:{errors:[{reason}]}});
      }
      s.count++; s.offset=0;
      const meta=JSON.parse(opts.payload);
      s.docs.push(meta);
      assert.equal(opts.headers['X-Upload-Content-Length'],String(s.data.length));
      assert.ok(meta.snippet.title.length<=100);
      return reply(200,{}, {Location:s.redirect||'https://www.googleapis.com/upload/youtube/v3/videos?upload_id=mock'});
    }
    if(url.includes('upload_id=')){
      const range=opts.headers['Content-Range'];
      if(s.expired)return reply(410);
      if(!range.includes('*')){
        s.sends++;
        assert.equal(opts.method,'put');
        const b=Buffer.from(opts.payload);
        assert.equal(range,'bytes '+s.offset+'-'+(s.offset+b.length-1)+'/'+s.data.length);
        assert.deepEqual(b,Buffer.from(s.data.subarray(s.offset,s.offset+b.length)));
        s.offset+=b.length;
        if(s.breakAt===s.sends)throw Error('dropped');
      }
      if(s.offset===s.data.length)return reply(201,{id:'item_'+s.count});
      return reply(308,{},s.offset?{Range:'bytes=0-'+(s.offset-1)}:{});
    }
    if(url.includes('/videos?part=snippet,status&id=')){
      return reply(200,{items:[{id:'item_'+s.count,snippet:{channelId:s.channel},
        status:{privacyStatus:s.force||s.docs.at(-1).status.privacyStatus,
        uploadStatus:s.reject?'rejected':s.processed?'processed':'uploaded'}}]});
    }
    throw Error('Unexpected route');
  }};
  s.run=(n=0)=>ctx.cycle(store,start+n*duration,channel,s.mode,()=>s.data);
  return s;
}

test('Generate and validate 10,440 distinct puzzles',()=>{
  const histories=Array.from({length:6},()=>[]);
  const used=new Set(), histogram=[0,0,0,0,0,0], buckets=new Map();
  let highest=0;
  for(let n=1;n<=10440;n++){
    const history=histories[(n-1)%6];
    const p=ctx.puzzle(n,(id,key)=>used.has(id)||ctx.similar(history,key));
    assert.ok(!ctx.similar(history,p.signature));
    history.unshift(p.signature);history.length=Math.min(18,history.length);
    assert.ok(!used.has(p.id)); used.add(p.id);
    const k=ctx.bucket(p.id);
    buckets.set(k,(buckets.get(k)||0)+17);
    highest=Math.max(highest,p.attempt);
    assert.ok(p.title.length<=100 && p.description.length<5000);
    assert.ok(!/[<>]/.test(p.title+p.description));
    assert.ok(p.answer>0);
    if(n%401===0)assert.equal(p.id,ctx.puzzle(n,null,p.attempt).id);
    for(const msg of [p.question,p.rule,...p.steps]){
      assert.ok(!/[^a-z0-9 .,+!?#=:/-]/i.test(msg),msg);
      const words=msg.split(' ');let len=0,lines=1;
      for(const w of words){if(len+w.length>23){lines++;len=0;}len+=w.length+1;}
      assert.ok(lines<=2,msg);
    }
    histogram[p.type]++;
  }
  assert.ok([...buckets.values()].reduce((a,b)=>a+b)<480000);
  assert.ok(Math.max(...buckets.values())<8700);
  console.log({unique:used.size,histogram,maxCandidateIndex:highest,largestBucket:Math.max(...buckets.values())});
});
test('Rotated and reflected boards share a key',()=>{
  const a=ctx.canonical([0,1,0,0],2);
  assert.equal(a,ctx.canonical([1,0,0,0],2));
  assert.equal(a,ctx.canonical([0,0,0,1],2));
});
test('Six known answers with all explanation stages',()=>{
  [37,26,13,21,16,28].forEach((value,i)=>{
    const p=ctx.puzzle(i+1);
    assert.equal(p.answer,value);
    for(const t of [0,7,11,16,19])assert.equal(ctx.paint(p,t).length,720*1280);
  });
});
test('Private start, repeat calls and verified public schedule',()=>{
  const s=demo();
  assert.equal(s.run(),'VERIFIED private #1');
  assert.equal(s.run(),'IDLE');
  assert.equal(s.run(0.1),'IDLE');
  assert.equal(s.run(72),'VERIFIED public #2');
  assert.equal(s.run(72.1),'IDLE');
  assert.equal(s.run(168),'VERIFIED public #3');
  assert.equal(s.count,3);
});
test('Owner mismatch',()=>{
  const s=demo();s.channel='wrong';
  assert.throws(()=>s.run(),/Channel mismatch/);
  assert.equal(s.count,0);
});
test('Lost response after the last byte',()=>{
  const s=demo();s.breakAt=1;
  assert.throws(()=>s.run(),/interrupted/);
  assert.equal(s.run(1),'VERIFIED private #1');
  assert.equal(s.sends,1);assert.equal(s.count,1);
});
test('Midstream retry uses confirmed byte range',()=>{
  const s=demo();s.data=new Uint8Array(4194324).fill(220);s.breakAt=1;
  assert.throws(()=>s.run(),/interrupted/);
  assert.equal(s.run(1),'VERIFIED private #1');assert.equal(s.sends,3);
  assert.equal(s.count,1);
});
test('Expired attempt is never reinserted',()=>{
  const s=demo();s.breakAt=1;
  assert.throws(()=>s.run());s.expired=true;
  assert.equal(s.run(1),'QUARANTINED');s.expired=false;
  assert.equal(s.run(2),'VERIFIED private #2');
  assert.equal(s.read().skipped,1);
});
test('Delayed processing checks the ID without resending',()=>{
  const s=demo();s.processed=false;
  assert.equal(s.run(),'PROCESSING'); s.processed=true;
  assert.equal(s.run(1),'VERIFIED private #1');assert.equal(s.sends,1);
});
test('Unexpected visibility stops the next upload',()=>{
  const s=demo(); s.force='public';
  assert.throws(()=>s.run(),/Visibility/);
  assert.throws(()=>s.run(72),/Visibility/);assert.equal(s.count,1);
});
test('A rejected upload is never retried as new',()=>{
  const s=demo();s.reject=true;
  assert.throws(()=>s.run(),/rejected/);assert.throws(()=>s.run(144),/rejected/);
  assert.equal(s.count,1);
});
test('External redirect refused',()=>{
  const s=demo();s.redirect='https://example.org/upload/youtube/v3/videos';
  assert.throws(()=>s.run(),/destination/);assert.equal(s.sends,0);
});
test('Storage failure prevents transfer',()=>{
  const s=demo();s.conflict=true;
  assert.throws(()=>s.run(),/write failure/);assert.equal(s.sends,0);
});
test('Off mode and dormant state',()=>{
  const s=demo();s.mode='off';assert.equal(s.run(),'OFF');
  s.mode='public';ctx.persist(s.store,{active:false});
  assert.equal(s.run(),'OFF');assert.equal(s.sends,0);
});
test('Default daily pacing and duplicate triggers',()=>{
  const s=demo();
  const totals=[];
  for(let day=0;day<4;day++){
    const count=s.count;
    for(let j=0;j<288;j++){
      const n=day*24+j/12;
      s.run(n);assert.equal(s.run(n),'IDLE');
    }
    totals.push(s.count-count);
  }
  console.log('Four rolling days',totals);
  assert.ok(totals.every(n=>n<=100 && n>=98));
  assert.equal(s.count,s.read().verified);
  assert.equal(new Set(s.docs.map(x=>x.snippet.title)).size,s.count);
});
test('Channel limit backs off for 24h then paces at the observed level',()=>{
  const s=demo();
  for(let i=0;i<5;i++)s.run(i);
  s.block='uploadLimitExceeded';
  assert.equal(s.run(5),'CHANNEL_LIMIT');
  assert.equal(s.read().target,5);
  assert.equal(s.run(28.99),'COOLDOWN');
  assert.equal(s.run(29),'VERIFIED public #6');
  assert.equal(s.run(30),'IDLE');
  assert.equal(s.count,6);
});
test('Project quota waits for midnight PT, independently of channel',()=>{
  const s=demo();s.block='quotaExceeded';
  assert.equal(s.run(),'PROJECT_LIMIT');
  assert.equal(s.run(17.99),'COOLDOWN');
  assert.equal(s.run(18.05),'VERIFIED private #1');
  assert.equal(s.read().requests,1);
  assert.equal(s.read().target,100);
});
test('Pacific resets handle daylight saving changes',()=>{
  for(const [from,to] of [['2026-03-08T08:00Z','2026-03-09T07:00Z'],['2026-11-01T07:00Z','2026-11-02T08:00Z']]){
    const ms=ctx.quotaReset(Date.parse(from))-Date.parse(to);
    assert.ok(ms>=0 && ms<60000);
  }
});
test('Budget recovery and bounded history',()=>{
  const s=demo();
  s.store.setProperty('run-meter',JSON.stringify([[Math.floor(start/duration),85*60000]]));
  assert.equal(ctx.metered(s.store,start,()=>true),'RUNTIME_BUDGET');
  assert.equal(ctx.metered(s.store,start+26*duration,()=>true),true);
  for(let i=0;i<50000;i++)ctx.remember(s.store,ctx.digest(String(i)));
  const size=[...s.props].reduce((a,[k,v])=>a+k.length+v.length,0);
  console.log('Property bytes after 50,000 signatures',size);
  assert.ok(size<400000);
  assert.ok(ctx.seenBefore(s.store,ctx.digest('49999')));
});
test('Consent, single trigger, idempotent install and pause',()=>{
  const s=demo();
  const triggers=[];
  ctx.PropertiesService={getScriptProperties:()=>s.store};
  ctx.LockService={getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})};
  ctx.ScriptApp.getProjectTriggers=()=>triggers.slice();
  ctx.ScriptApp.deleteTrigger=t=>triggers.splice(triggers.indexOf(t),1);
  ctx.ScriptApp.newTrigger=name=>({timeBased(){return this;},everyMinutes(n){assert.equal(n,5);return this;},
    create(){const t={getHandlerFunction:()=>name};triggers.push(t);return t;}});
  const render=ctx.movie;
  ctx.movie=()=>bytes;
  assert.throws(()=>ctx.startPublic(),/authorizeChannel/);
  assert.equal(ctx.authorizeChannel(),channel);
  assert.equal(s.count,0);
  assert.equal(ctx.startPublic(),'VERIFIED private #1');
  assert.equal(ctx.startPublic(),'IDLE');
  assert.equal(triggers.length,1);
  assert.equal(ctx.stop(),'STOPPED');assert.equal(ctx.tick(),'OFF');
  assert.equal(triggers.length,0);
  ctx.movie=render;
});
if(process.argv.includes('--media'))test('All six real encoded videos via simulated resumable transfer',()=>{
  const s=demo();
  for(let i=0;i<6;i++){
    s.data=fs.readFileSync('out/proof-'+(i+1)+'.avi');
    assert.ok(s.data.length<18000000);
    assert.equal(s.data.subarray(0,4).toString(),'RIFF');
    assert.equal(s.data.readUInt32LE(4),s.data.length-8);
    assert.match(s.run(Math.floor(i/2)*168+(i%2)*72),/^VERIFIED/);
  }
  assert.equal(s.count,6);
  console.log('Simulated PUTs',s.sends);
});
console.log(completed,'checks passed. No live HTTP calls.');
