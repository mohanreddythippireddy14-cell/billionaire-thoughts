// Pocket Proof | private standalone Apps Script, V8 runtime.
// Run authorizeChannel() and check the displayed channel before starting.
// startPublic() uploads one private trial and authorizes recurring public videos.
// startPrivate() and startUnlisted() select other visibilities. stop() pauses delivery.
// Read https://www.youtube.com/t/terms and confirm content rights before enabling.
// The two strings below allow optional custom title and description prefixes.
const TITLE_PREFIX = '';
const DESCRIPTION_PREFIX = '';
const API_ALLOWANCE = 100; // Default project videos.insert bucket per Pacific date.
const DAY_MS = 86400000;
const RUN_BUDGET_MS = 85 * 60000; // leave room for idle triggers and account overhead
const BRAND = 'POCKET PROOF';
const TOPICS = ['Squares','Routes','Islands','Balance','Maze','Fence'];
const WIDTH = 720, HEIGHT = 1280, FPS = 4, SECONDS = 20;

function requireOK(ok, message) {
  if (!ok) throw new Error(message);
}

function stream(seed) {
  let x = seed >>> 0 || 12345;
  return n => {
    x ^= x << 13; x ^= x >>> 17; x ^= x << 5;
    return Math.floor((x >>> 0) / 4294967296 * n);
  };
}

function digest(s) {
  let a = 2166136261, b = 123456789;
  for (let i = 0; i < s.length; i++) {
    a = Math.imul(a ^ s.charCodeAt(i), 16777619);
    b = Math.imul(b ^ s.charCodeAt(i), 2246822519);
  }
  return [a,b].map(x => ('00000000' + (x >>> 0).toString(16)).slice(-8)).join('');
}

function canonical(cells,n) {
  const variants = [];
  for (let k=0; k<4; k++) {
    variants.push(cells.join(''));
    variants.push(cells.map((_,i) => cells[Math.floor(i/n)*n+n-1-i%n]).join(''));
    cells = cells.map((_,i) => cells[(n-1-i%n)*n+Math.floor(i/n)]);
  }
  return variants.sort()[0];
}

function neighbors(i,n) {
  return [i>=n?i-n:-1,i%n?i-1:-1,i%n<n-1?i+1:-1,i<n*n-n?i+n:-1].filter(j=>j>=0);
}

function solve(type,g,n) {
  const L=n*n, on=g.reduce((a,b)=>a+b,0);
  const result=(answer,check,question,rule,steps,frames,title,detail) => {
    requireOK(answer===check && Number.isInteger(answer) && answer>0, 'Inconsistent solution');
    return {answer, question, rule, steps, frames, title, detail};
  };
  if (type===0) {
    const boxes=[], dp=Array(L).fill(0);
    for(let i=0;i<L;i++) if(g[i]){
      dp[i]=1+(i>=n && i%n ? Math.min(dp[i-1],dp[i-n],dp[i-n-1]):0);
      for(let s=2;s<=Math.min(n-i%n,n-Math.floor(i/n));s++){
        let full=true;
        for(let a=0;a<s;a++) for(let b=0;b<s;b++) if(!g[i+a*n+b]) full=false;
        if(full) boxes.push([i,s]);
      }
    }
    boxes.sort((a,b)=>a[1]-b[1]);
    const twos=boxes.filter(x=>x[1]===2).length, big=boxes.length-twos;
    if(twos<2 || !big || boxes.length>13) return;
    return result(on+boxes.length, dp.reduce((a,b)=>a+b,0),
      'How many squares?', 'Only solid, grid-aligned squares.',
      [on+' single tiles.',twos+' squares of size 2.',on+' + '+twos+' + '+big+' = '+(on+boxes.length)+'.'],
      boxes, 'Count every solid square in this mosaic',
      'Count by side length. There are '+on+' single tiles, '+twos+' two-by-two squares and '+big+(big===1?' larger square.':' larger squares.'));
  }
  if(type===1) {
    const ways=Array(L).fill(0), paths=[];
    for(let i=0;i<L;i++) if(g[i]) ways[i]=i===0 ? 1 :
        (i%n ? ways[i-1]:0)+(i>=n ? ways[i-n]:0);
    if(ways[L-1]<3 || ways[L-1]>48) return;
    function walk(i,path) {
      if(!g[i]) return;
      path=path.concat(i);
      if(i===L-1) paths.push(path);
      if(i%n<n-1) walk(i+1,path);
      if(i<L-n) walk(i+n,path);
    }
    walk(0,[]);
    return result(ways[L-1],paths.length,'How many routes?', 'A to B. Right or down. Avoid X.',
      ['Start with one way into A.','Add the counts above and left.','Blocked cells contribute zero.'],
      [ways,paths], 'How many ways can you reach B?',
      'Add the counts from above and from the left. Blocked cells add zero. The last cell collects every valid route.');
  }
  if(type===2) {
    const groups=[], seen=new Set(), parent=g.map((_,i)=>i);
    function root(i){ while(parent[i]!==i)i=parent[i]; return i; }
    for(let i=0;i<L;i++) if(g[i]){
      if(i%n && g[i-1]) parent[root(i)]=root(i-1);
      if(i>=n && g[i-n]) parent[root(i)]=root(i-n);
      if(seen.has(i)) continue;
      const group=[i]; seen.add(i);
      for(let j=0;j<group.length;j++)
        for(const k of neighbors(group[j],n)) if(g[k]&&!seen.has(k)){seen.add(k);group.push(k);}
      groups.push(group);
    }
    groups.sort((a,b)=>b.length-a.length);
    if(groups.length<3 || groups.length>7 || groups[0].length===groups[1].length) return;
    const sizes=Array(L).fill(0);
    g.forEach((v,i)=>{if(v) sizes[root(i)]++;});
    return result(groups[0].length,Math.max(...sizes),'Biggest island?', 'Count tiles. Corners do not join.',
      ['Follow edges to join land.',groups.length+' separate islands.','Compare their tile counts.'],
      groups,'Can you spot the largest island?',
      'Group tiles that share an edge. The island sizes in descending order are '+groups.map(x=>x.length).join(', ')+'.');
  }
  if(type===3) {
    const [a,b,c,d,x,y,e,f]=g, u=a*x+b*y, v=c*x+d*y, det=a*d-b*c;
    if(!det || x===y || b===d || a===c || a+b>5 || c+d>5 || e+f>5 ||
       (a===e && b===f) || (c===e && d===f)) return;
    const solutions=[];
    for(let r=1;r<=72;r++) for(let s=1;s<=72;s++)
      if(a*r+b*s===u && c*r+d*s===v) solutions.push(e*r+f*s);
    requireOK(solutions.length===1,'Ambiguous puzzle');
    const m=Math.abs(det), z=Math.abs(u*d-v*b);
    return result(e*x+f*y,solutions[0],'What is the total?', 'Each shape has a fixed value.',
      ['Match circles: rows x'+d+' and x'+b+'.','Subtract: '+m+(m===1?' square = ':' squares = ')+z+'.','Use row one to find the circle.'],
      [u,v,m,z], 'Find the hidden values of both shapes',
      'Multiply the first row by '+d+' and the second by '+b+'. Subtract the smaller total from the larger. That gives '+m+(m===1?' square worth ':' squares worth ')+z+'. A square is '+x+' and a circle is '+y+'.');
  }
  if(type===4) {
    const prev=Array(L).fill(-1), dist=Array(L).fill(Infinity), q=[0];
    dist[0]=0;
    for(let j=0;j<q.length;j++) for(const k of neighbors(q[j],n)){
      if(g[k] && !Number.isFinite(dist[k])) {
        dist[k]=dist[q[j]]+1; prev[k]=q[j]; q.push(k);
      }
    }
    const steps=dist[L-1];
    if(!Number.isFinite(steps) || steps<2*n) return;
    const path=[];
    for(let i=L-1;i!==-1;i=prev[i])path.unshift(i);
    // Independent shortest distance by repeated edge relaxation from B.
    const alt=Array(L).fill(Infinity); alt[L-1]=0;
    for(let r=0;r<L;r++) for(let i=0;i<L;i++) if(g[i])
      for(const k of neighbors(i,n)) alt[i]=Math.min(alt[i],alt[k]+1);
    return result(steps,alt[0],'Fewest moves?', 'A to B. No diagonals. Avoid X.',
      ['Start a wave from A.','Each wave adds one move.','Trace the first path to B.'],
      [dist.map(x=>Number.isFinite(x)?x:-1),path],'Find the shortest path through this maze',
      'Expand one move at a time. The first wave to reach B gives the minimum. This maze takes '+(steps-2*n+2)+' moves beyond a straight right-and-down trip.');
  }
  const sides=[], shared=[];
  for(let i=0;i<L;i++) if(g[i]) {
    const around=[i<n?-1:i-n,i%n===n-1?-1:i+1,i>=L-n?-1:i+n,i%n===0?-1:i-1];
    around.forEach((k,j)=>{if(!g[k])sides.push([i,j]);else if(i<k)shared.push([i,j]);});
  }
  let pairs=0;
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=y*n+x;
    if(g[i])pairs+= (x?g[i-1]:0)+(y?g[i-n]:0);
  }
  if(pairs<6 || sides.length>48) return;
  return result(sides.length,4*on-2*pairs,'How much fence?', 'Count all open edges, even holes.',
    [on+' tiles x 4 = '+4*on+' sides.',pairs+' shared edges. Remove two each.',4*on+' - '+2*pairs+' = '+sides.length+'.'],
    [shared,sides],'How many unit edges need a fence?',
    'Start with four sides per tile. Each of the '+pairs+' shared edges hides two sides, leaving '+(4*on-2*pairs)+' exposed edges.');
}

function puzzle(number,used,from=0) {
  const type=(number-1)%6;
  for(let attempt=from;attempt<1000;attempt++) {
    const rng=stream(Math.imul(number,0x9e3779b1)^Math.imul(attempt+1,0x85ebca6b));
    const n=[5+rng(2),5+rng(2),6+rng(2),0,7+rng(2),5+rng(2)][type];
    const density=[74,74,46,0,66,57][type];
    const bound=number<=6?12:72;
    const g=type===3 ? [3,3,3,3,bound,bound,3,3].map(k=>1+rng(k)) :
      Array.from({length:n*n},()=>Number(rng(100)<density));
    if(type===1||type===4)g[0]=g[n*n-1]=1;
    const data=solve(type,g,n);
    if(!data) continue;
    // Ignore row swaps and relabeling of the two shapes when identifying repeats.
    const eq=(a,b,c,d,x,y,e,f)=>[[a,b],[c,d]].sort().flat().concat(x,y,e,f).join(',');
    const [a,b,c,d,x,y,e,f]=g;
    const key=type===3 ? [eq(...g),eq(b,a,d,c,y,x,f,e)].sort()[0] : canonical(g,n);
    const id=digest(type+'|'+key);
    if(used && used(id,key))continue;
    const num=String(number).padStart(3,'0');
    return {...data,type,g,n,id,number,attempt,signature:key,
      title:TITLE_PREFIX+data.title+' / '+(n?n+' by '+n+' board':(a+b+c+d)+' shapes in two rows')+' #'+num,
      description:DESCRIPTION_PREFIX+data.rule+'\n\n'+data.detail+' Answer: '+data.answer+'.\n\n'+BRAND+' / '+num+' #LogicPuzzles #Shorts'};
  }
  throw new Error('No verified new puzzle within the search budget.');
}

// Indexed pixel graphics. No browser canvas, font files, image API or external audio.
const PALETTE=['101126','1b1d39','343657','f9f4e8','81f6ba','ae95ff','ff906e','ffdb68','7ddafd','aaaac7','5b498a','35606c','ff6092','27294e','0a0b1a','e2fc87'];
const GLYPHS={
 A:'0e11111f111111',B:'1e11111e11111e',C:'0f10101010100f',D:'1e11111111111e',
 E:'1f10101e10101f',F:'1f10101e101010',G:'0f10101711110f',H:'1111111f111111',
 I:'1f04040404041f',J:'0702020212120c',K:'11121418141211',L:'1010101010101f',
 M:'111b1515111111',N:'11191513111111',O:'0e11111111110e',P:'1e11111e101010',
 Q:'0e11111115120d',R:'1e11111e141211',S:'0f10100e01011e',T:'1f040404040404',
 U:'1111111111110e',V:'11111111110a04',W:'11111115151b11',X:'11110a040a1111',
 Y:'11110a04040404',Z:'1f01020408101f','0':'0e11131519110e','1':'040c040404040e',
 '2':'1e01010e10101f','3':'1e01010e01011e','4':'02060a121f0202','5':'1f101e0101011e',
 '6':'0e10101e11110e','7':'1f010102040808','8':'0e11110e11110e','9':'0e11110f01010e',
 '?':'0e110102040004','!':'04040404040004','+':'0004041f040400','-':'0000001f000000',
 '=':'00001f001f0000',':':'00040000040000','.':'00000000000606',',':'00000000060408',
 '/':'01010204081010',' ':'00000000000000','#':'0a0a1f0a1f0a0a'
};
const LETTERS={};
for(const ch of Object.keys(GLYPHS)) {
  LETTERS[ch]=[];
  for(let y=0;y<7;y++){
    const bits=parseInt(GLYPHS[ch].slice(2*y,2*y+2),16);
    for(let x=0;x<5;x++) if(bits&(16>>x)) LETTERS[ch].push([x,y]);
  }
}

function paint(p,t) {
  const pixels=new Uint8Array(WIDTH*HEIGHT);
  const accent=[4,8,15,7,5,6][p.type], center=342;
  function rect(x,y,w,h,c){
    x=Math.round(x);y=Math.round(y); w=Math.round(w);h=Math.round(h);
    const l=Math.max(x,0), r=Math.min(WIDTH,x+w);
    if(r<=l)return;
    for(let j=Math.max(0,y);j<Math.min(HEIGHT,y+h);j++)pixels.fill(c,j*WIDTH+l,j*WIDTH+r);
  }
  function panel(x,y,w,h,c,r=8){
    rect(x+r,y,w-2*r,h,c);rect(x,y+r,w,h-2*r,c);
    rect(x+r/2,y+r/2,w-r,h-r,c);
  }
  function dot(x,y,r,c){
    for(let j=-r;j<=r;j++){
      const w=Math.floor(Math.sqrt(r*r-j*j));
      rect(x-w,y+j,2*w+1,1,c);
    }
  }
  function text(str,x,y,s,c,max=600){
    const msg=String(str).toUpperCase();
    s=Math.min(s,Math.floor(max/(msg.length*6-1)));
    requireOK(s>=2,'Unreadable text: '+msg);
    x=Math.round(x-(msg.length*6-1)*s/2);
    for(const ch of msg){
      requireOK(LETTERS[ch],'Unknown glyph: '+ch);
      for(const pt of LETTERS[ch])rect(x+pt[0]*s,y+pt[1]*s,s,s,c);
      x+=6*s;
    }
  }
  function phrase(msg,y,color){
    const words=msg.toUpperCase().split(' ');
    let line='',lines=[];
    for(const s of words){
      if((line+' '+s).trim().length>23){lines.push(line);line='';}
      line=(line+' '+s).trim();
    }
    lines.push(line);
    requireOK(lines.length<=2,'Caption overflow: '+msg);
    lines.forEach((s,i)=>text(s,center,y+i*45-(lines.length-1)*22,4,color,594));
  }
  const stage=t<6?0:t<10?1:t<13.5?2:t<17?3:4;
  const z=Math.min(1,(t-[0,6,10,13.5,17][stage])/[6,4,3.5,3.5,3][stage]);
  const {type,g,n,frames:f}=p;
  for(let y=16;y<HEIGHT;y+=32)for(let x=8;x<WIDTH;x+=32)rect(x,y,2,2,1);
  for(const [x,y] of [[68,143],[629,98],[648,1038],[39,870],[571,1176],[84,1116]]){
    const m=Math.round(6+4*Math.sin(2*t+x));
    rect(x-m,y,2*m+3,3,2);rect(x,y-m,3,m*2+3,2);
  }
  // Tiny original pixel owl with blinking eyes.
  const oy=71+Math.round(4*Math.cos(t*3));
  rect(58,oy,48,32,accent); rect(58,oy-8,9,9,accent);rect(97,oy-8,9,9,accent);
  for(const x of [63,86]){
    rect(x,oy+5,15,15,0);rect(x+4,oy+8,6,t%2.8<.18?1:8,3);
  }
  rect(78,oy+20,8,7,6);
  text(BRAND,245,77,3,3);
  text('#'+String(p.number).padStart(3,'0'),567,77,3,accent,190);
  const titleScale=Math.min(8,Math.floor(600/(6*p.question.length-1)));
  text(p.question,center,154,titleScale,2);
  text(p.question,center,148,titleScale,3);
  phrase(p.rule,258,accent);
  panel(42,346,600,576,14,24);
  panel(42,336,600,576,2,24);
  panel(46,340,592,568,1,20);
  if(type===3) {
    const [a,b,c,d,x,y,e,h]=g,[u,v,m,val]=f;
    const rows=[[a,b,u],[c,d,v],[e,h,stage===4?p.answer:'?']];
    rows.forEach(([s,r,v],i)=>{
      const cy=456+154*i, count=s+r;
      panel(75,cy-62,534,126,i===2?2:13,12);
      for(let k=0;k<count;k++){
        const cx=257+(k-(count-1)/2)*65;
        if(k<s) {
          panel(cx-26,cy-26,52,52,5,6);
          rect(cx-16,cy-19,31,5,stage>=2?5:3);
          if(stage>=2)text(x,cx,cy-10,3,0);
        } else {
          dot(cx,cy,27,7);
          if(stage>=3)text(y,cx,cy-10,3,0);
          else rect(cx-12,cy-16,11,6,3);
        }
      }
      text('=',459,cy-14,4,9);
      text(v,539,cy-18,5,i===2?4:3);
      if(stage===1 && i<2)text('X'+[d,b][i],537,cy+29,3,4);
    });
    if(stage>=2)text(m+' X '+x+' = '+val,center,847,3,4);
  } else {
    const cell=Math.floor(512/n), size=cell*n, left=center-size/2, top=624-size/2;
    const pos=i=>[left+(i%n)*cell,top+Math.floor(i/n)*cell];
    function rim(x,y,w,h,c,k=5){
      rect(x,y,w,k,c);rect(x,y+h-k,w,k,c);rect(x,y,k,h,c);rect(x+w-k,y,k,h,c);
    }
    const groups=type===2?f:[];
    for(let i=0;i<g.length;i++){
      const [x,y]=pos(i), cx=x+cell/2, cy=y+cell/2;
      let color=g[i]?accent:13, s='', ink=0;
      if(type===1 || type===4) {
        color=g[i]?2:14;
        if(!g[i]){s='X';ink=6;}
        else if(type===1){
          const count=f[0][i], wave=i%n+Math.floor(i/n);
          if((stage===1 && i===0) || (stage===2 && wave<=z*2*n) || stage>=3){
            s=String(count);color=count?8:9;
          } else if(stage===0 || stage===1){
            const path=f[1][Math.floor(t/2)%f[1].length];
            if(stage===1 && i!==g.length-1 && path.indexOf(i)>=0 && path.indexOf(i)<z*path.length)color=11;
          }
        } else {
          const dist=f[0][i],path=f[1];
          if(dist>=0 && ((stage===1 && dist<=z*4) || (stage===2 && dist<=4+z*(p.answer-4)) || stage>=3)){
            s=String(dist); color=10; ink=3;
          }
          if(stage>=3 && path.includes(i) && (stage===4 || path.indexOf(i)<=z*path.length)){
            color=4;ink=0;
          }
        }
        if((i===0 || i===g.length-1)&&!s){s=i===0?'A':'B';color=i===0?4:7;ink=0;}
      } else if(type===2 && g[i]) {
        const j=groups.findIndex(arr=>arr.includes(i));
        if((stage===1 && j<=z*groups.length) || stage>=2)color=[4,7,5,6,8,12,3][j];
        if(stage>=2 && groups[j][0]===i)s=groups[j].length;
        if(stage>=3 && j!==0)color=9;
      } else if(type===0 && g[i]){
        if(stage===1 && i<=z*g.length)color=7;
        if(stage>=2)color=11;
      } else if(type===5 && g[i]) color=stage?10:6;
      const pad=type===5?1:4;
      panel(x+pad,y+pad,cell-2*pad,cell-2*pad,color,type===5?2:8);
      if(s!=='')text(s,cx,cy-14,4,ink,cell-12);
      else if(g[i] && type!==5 && type!==1 && type!==4)rect(x+12,y+11,cell*.27,4,stage>=2?1:3);
    }
    if(type===0 && stage>=2) {
      const boxes=f.filter(box=>stage===2?box[1]===2:box[1]>2);
      const [i,w]=boxes[Math.floor((stage===4?t*.9:z)*boxes.length)%boxes.length];
      const [x,y]=pos(i);
      rim(x+1,y+1,w*cell-2,w*cell-2,7,7);
      text(w+'X'+w,x+w*cell/2,y+w*cell/2-14,4,3);
    }
    if(type===5 && stage) {
      const edges=stage===2?f[0]:f[1];
      edges.forEach(([i,j],k)=>{
        if(stage!==4 && k/edges.length>z*1.3)return;
        const [x,y]=pos(i), color=stage===2?7:4;
        rect(x+(j===1?cell-3:-3),y+(j===2?cell-3:-3),j%2?6:cell+6,j%2?cell+6:6,color);
      });
    }
  }
  if(!stage) {
    text('YOUR TURN',265,971,4,3);
    text(Math.ceil(6-t)+'s',556,969,5,accent);
    for(let i=0;i<24;i++)rect(69+i*23,1043,18,15,i<Math.ceil((6-t)*4)?accent:2);
  } else if(stage<4) {
    text('STEP 0'+stage+' / 03',center,947,3,accent);
    phrase(p.steps[stage-1],1028,3);
    rect(69,1100,546,5,2);rect(69,1100,546*z,5,accent);
  } else {
    panel(67,955,550,120,accent,16);
    text('ANSWER',238,997,5,0);
    text(p.answer,522,982,9,0,145);
  }
  return pixels;
}

// Baseline 4:4:4 JPEG. Reuse identical 8x8 blocks between motion frames.
// A compact canonical Huffman table gives short codes to flat pixel-art runs.
function jpegEncoder() {
  const w=WIDTH,h=HEIGHT, nc=w*h/64, prev=new Uint8Array(w*h).fill(255);
  const cache=new Array(nc), colors=PALETTE.map(hex=>{
    const v=parseInt(hex,16), r=v>>16,g=(v>>8)&255,b=v&255;
    return [.299*r+.587*g+.114*b-128,-.168736*r-.331264*g+.5*b,.5*r-.418688*g-.081312*b];
  });
  const basis=Array.from({length:8},(_,u)=>Array.from({length:8},(_,x)=>
    .5*(u?1:Math.SQRT1_2)*Math.cos((2*x+1)*u*Math.PI/16)));
  const zig=[0,1,8,16,9,2,3,10,17,24,32,25,18,11,4,5,12,19,26,33,40,48,
    41,34,27,20,13,6,7,14,21,28,35,42,49,56,57,50,43,36,29,22,15,23,30,37,
    44,51,58,59,52,45,38,31,39,46,53,60,61,54,47,55,62,63];
  const q=zig.map((i,k)=>k===0?8:Math.round(8+1.4*((i>>3)+i%8)));
  const head=[255,216,255,224,0,16,74,70,73,70,0,1,1,0,0,1,0,1,0,0,
    255,219,0,67,0,...q,255,192,0,17,8,h>>8,h&255,w>>8,w&255,3,1,17,0,2,17,0,3,17,0];
  function codes(id,groups){
    const table=[],counts=[],values=[];
    let v=0;
    for(let n=1;n<=16;n++){
      const group=groups[n]||[];
      counts.push(group.length);
      for(const key of group){table[key]=[v++,n];values.push(key);}
      requireOK(v<(1<<n),'JPEG table overflow');
      v*=2;
    }
    head.push(255,196,0,19+values.length,id,...counts,...values);
    return table;
  }
  const dc=codes(0,{1:[0],5:[1,2,3,4,5,6,7,8,9,10,11]});
  const tail=[240];
  for(let i=1;i<16;i++)for(let j=1;j<=10;j++)tail.push(i*16+j);
  const ac=codes(16,{1:[0],4:[1,2,3,4],6:[5,6,7,8,9,10],11:tail});
  head.push(255,218,0,12,3,1,0,2,0,3,0,0,63,0);
  const tmp=new Float64Array(64), inputs=new Uint8Array(64);
  const flat=colors.map(ch=>ch.map(x=>[Math.round(x),[0,1]]));
  function block(channel){
    for(let y=0;y<64;y+=8)for(let u=0;u<8;u++){
      let v=0;
      for(let x=0;x<8;x++)v+=colors[inputs[y+x]][channel]*basis[u][x];
      tmp[y+u]=v;
    }
    let first=0,run=0;
    const pieces=[];
    for(let j=0;j<64;j++){
      const z=zig[j];
      let v=0;
      for(let y=0;y<8;y++)v+=tmp[y*8+z%8]*basis[z>>3][y];
      const a=Math.round(v/q[j]);
      if(j===0){first=a;continue;}
      if(!a){run++; continue;}
      while(run>=16){pieces.push(...ac[240]);run-=16;}
      const n=32-Math.clz32(Math.abs(a)), code=ac[run*16+n];
      pieces.push((code[0]<<n)+(a>0?a:a+(1<<n)-1),code[1]+n);
      run=0;
    }
    if(run)pieces.push(0,1);
    return [first,pieces];
  }
  return pixels=>{
    const out=new Uint8Array(900000);
    out.set(head);
    let length=head.length, bitcount=0, bits=0;
    function put(value,n){
      bits=(bits<<n)|value;bitcount+=n;
      while(bitcount>=8){
        bitcount-=8;
        const octet=(bits>>>bitcount)&255;
        out[length++]=octet;
        if(octet===255)out[length++]=0;
      }
    }
    let k=0;
    const last=[0,0,0];
    for(let y=0;y<h;y+=8)for(let x=0;x<w;x+=8,k++){
      let same=true, solid=true, idx=0;
      const start=y*w+x, pixel=pixels[start];
      for(let v=0;v<8;v++)for(let i=start+v*w;i<start+v*w+8;i++){
        if(pixels[i]!==prev[i])same=false;
        if(pixels[i]!==pixel)solid=false;
        inputs[idx++]=pixels[i];
      }
      if(!same)cache[k]=solid?flat[pixel]:[block(0),block(1),block(2)];
      for(let c=0;c<3;c++){
        const b=cache[k][c], delta=b[0]-last[c];last[c]=b[0];
        const n=32-Math.clz32(Math.abs(delta));
        put(dc[n][0],dc[n][1]);
        if(n)put(delta>0?delta:delta+(1<<n)-1,n);
        const seq=b[1];
        for(let j=0;j<seq.length;j+=2)put(seq[j],seq[j+1]);
      }
    }
    prev.set(pixels);
    if(bitcount)put(255>>bitcount,8-bitcount);
    requireOK(length<out.length-2,'JPEG buffer exceeded');
    out[length++]=255;out[length++]=217;
    return out.slice(0,length);
  };
}

// Synthesized electric piano, bass and a short cadence at the reveal.
function soundtrack(p,rate){
  const mix=new Float32Array(rate*SECONDS), rng=stream(p.number*7483);
  function play(second,key,duration,level) {
    const w=2*Math.PI*440*Math.pow(2,(key-69)/12)/rate;
    const start=Math.floor(second*rate), length=Math.min(rate*duration,mix.length-start);
    for(let i=0;i<length;i++){
      const envelope=Math.min(1,i/180,(length-i)/350)*Math.exp(-4*i/length);
      mix[start+i]+=level*envelope*(Math.sin(i*w)+.16*Math.sin(2*i*w)+.07*Math.sin(3*i*w));
    }
  }
  const base=45+rng(7), line=[0,4,7,12,14], chords=[[0,5,-3,7],[0,-3,5,7],[0,7,-3,5]][rng(3)];
  for(let i=0;i<40;i++){
    const key=base+chords[Math.floor(i/4)%4];
    if(!(i%4)){play(i/2,key-12,1.9,.24);play(i/2,key+7,1.3,.10);}
    play(i/2,key+12+line[rng(5)],.48,.105);
  }
  for(const t of [6,10,13.5,17])for(let i=0;i<(t===17?4:2);i++)
    play(t+.12*i,base+12+line[i],.74,.19);
  const data=new Uint8Array(mix.length*2);
  for(let i=0;i<mix.length;i++){
    const v=Math.round(mix[i]*29000);
    requireOK(Math.abs(v)<32768,'Audio clipped');
    data[2*i]=v&255;data[2*i+1]=(v>>8)&255;
  }
  return data;
}

function movie(p) {
  const rate=24000, samples=rate/FPS, count=SECONDS*FPS, audio=soundtrack(p,rate);
  const bytes=new Uint8Array(18*1024*1024), view=new DataView(bytes.buffer);
  let pos=0;
  function chars(s){for(let i=0;i<s.length;i++)bytes[pos++]=s.charCodeAt(i);}
  function u32(v){view.setUint32(pos,v,true);pos+=4;}
  function u16(v){view.setUint16(pos,v,true);pos+=2;}
  function begin(tag,sub){chars(tag);const mark=pos;u32(0);if(sub)chars(sub);return mark;}
  function end(mark){view.setUint32(mark,pos-mark-4,true);if(pos%2)bytes[pos++]=0;}
  const riff=begin('RIFF','AVI '), hdrl=begin('LIST','hdrl'), avih=begin('avih');
  [1000000/FPS,2000000,0,16,count,0,2,900000,WIDTH,HEIGHT,0,0,0,0].forEach(u32);
  end(avih);
  for(let i=0;i<2;i++){
    const list=begin('LIST','strl'), hdr=begin('strh');
    if(i){chars('auds');u32(0);}else chars('vidsMJPG');
    [0,0,0,1,i?rate:FPS,0,i?rate*SECONDS:count,i?2*samples:900000,0xffffffff,i?2:0].forEach(u32);
    [0,0,i?0:WIDTH,i?0:HEIGHT].forEach(u16);
    end(hdr);
    const fmt=begin('strf');
    if(i){u16(1);u16(1);u32(rate);u32(rate*2);u16(2);u16(16);}
    else{
      u32(40);u32(WIDTH);u32(HEIGHT);u16(1);u16(24);chars('MJPG');
      [WIDTH*HEIGHT*3,0,0,0,0].forEach(u32);
    }
    end(fmt);end(list);
  }
  end(hdrl);
  const movi=begin('LIST','movi'), index=[], jpeg=jpegEncoder();
  function push(tag,buf){
    index.push([tag,pos-movi-4,buf.length]);
    const chunk=begin(tag);
    bytes.set(buf,pos);pos+=buf.length;end(chunk);
  }
  let last, changes=0;
  for(let i=0;i<count;i++){
    const px=paint(p,i/FPS);
    if(last && px.some((v,j)=>v!==last[j]))changes++;
    last=px;
    push('00dc',jpeg(px));
    push('01wb',audio.subarray(2*i*samples,2*(i+1)*samples));
  }
  requireOK(changes>=18,'Too little visual change');
  end(movi);
  const idx=begin('idx1');
  for(const entry of index){chars(entry[0]);u32(16);u32(entry[1]);u32(entry[2]);}
  end(idx);end(riff);
  return bytes.subarray(0,pos);
}

// Private, owner-only Apps Script installation. No web app or shared editor required.
const BASE='https://www.googleapis.com/youtube/v3/';
const BEGIN='https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status&notifySubscribers=false';
const MIME='video/x-msvideo';
const CHUNK=2*1024*1024;
const HOUR=3600000;

function response(url,method,headers,payload,contentType){
  requireOK(/^https:\/\/(www|youtube)\.googleapis\.com\/(upload\/)?youtube\/v3\//.test(url),'Unexpected destination');
  const options={method,headers:Object.assign({},headers,{Authorization:'Bearer '+ScriptApp.getOAuthToken()}),
                 muteHttpExceptions:true,followRedirects:false,escaping:false};
  if(payload!==undefined)options.payload=payload;
  if(contentType)options.contentType=contentType;
  let r;
  try { r=UrlFetchApp.fetch(url,options); }
  catch(_) { throw new Error('Network interrupted. The next trigger will retry.'); }
  const code=r.getResponseCode(), hdr={};
  for(const [key,value] of Object.entries(r.getHeaders()))hdr[key.toLowerCase()]=String(value);
  if (code>=400 && ![404,410].includes(code)) {
    let reason='';
    try {
      const error=JSON.parse(r.getContentText()).error;
      reason=(error.errors||[]).map(x=>x.reason).join(' ');
    } catch (_) {} // Never include tokens, URLs, or a raw response in logs.
    if (/uploadLimitExceeded/i.test(reason)) throw new Error('CHANNEL_LIMIT');
    if (/quotaExceeded|dailyLimitExceeded/i.test(reason)) throw new Error('PROJECT_LIMIT');
    if (code===429 || /rateLimitExceeded/i.test(reason)) throw new Error('SLOW_DOWN');
    if (code===401 || code===403) throw new Error('AUTH_REQUIRED');
  }
  return {code,hdr,json:()=>JSON.parse(r.getContentText())};
}

function fetchJSON(path) {
  const res=response(BASE+path,'get',{});
  requireOK(res.code===200,'YouTube read failed: HTTP '+res.code);
  return res.json();
}

function owner(){
  const rows=fetchJSON('channels?part=id,snippet&mine=true').items||[];
  requireOK(rows.length===1,'Select a single YouTube channel.');
  return rows[0];
}

function authorizeChannel(){
  const ch=owner();
  PropertiesService.getScriptProperties().setProperty('approved-id',ch.id);
  console.log('Authorized channel: '+ch.snippet.title+' / '+ch.id);
  return ch.id;
}

function initiate(p,visibility,size) {
  requireOK(['private','public','unlisted'].includes(visibility),'Invalid visibility');
  const meta={snippet:{title:p.title,description:p.description,categoryId:'27',defaultLanguage:'en'},
              status:{privacyStatus:visibility,selfDeclaredMadeForKids:false}};
  requireOK(meta.snippet.title.length<=100 && p.description.length<=1200 && !/[<>]/.test(p.title+p.description),'Bad metadata');
  const r=response(BEGIN,'post',{'X-Upload-Content-Length':String(size),'X-Upload-Content-Type':MIME},
                   JSON.stringify(meta),'application/json; charset=UTF-8');
  requireOK(r.code===200 && r.hdr.location,'Upload initiation failed: HTTP '+r.code);
  return r.hdr.location;
}

function progress(r,total) {
  if([200,201].includes(r.code)){
    const id=r.json().id;
    requireOK(typeof id==='string' && /^[\w-]{1,64}$/.test(id),'Missing video ID');
    return {id};
  }
  if(r.code===404 || r.code===410)return {expired:true};
  requireOK(r.code===308,'Transfer failed: HTTP '+r.code);
  const m=/^bytes=0-(\d+)$/.exec(r.hdr.range||'');
  requireOK(!r.hdr.range||m,'Unexpected upload offset');
  const offset=m?Number(m[1])+1:0;
  requireOK(offset>=0 && offset<total,'Waiting for the final upload receipt.');
  return {offset};
}

function sendPart(task,data,offset){
  const end=Math.min(data.length,offset+CHUNK);
  // Apps Script accepts signed Java byte[] payloads. Convert one block at a time.
  const part=Array.from(new Int8Array(data.buffer,data.byteOffset+offset,end-offset));
  return progress(response(task.url,'put',{'Content-Range':'bytes '+offset+'-'+(end-1)+'/'+data.length},part,MIME),data.length);
}

function checkVideo(task,channel) {
  const rows=fetchJSON('videos?part=snippet,status&id='+encodeURIComponent(task.video)).items||[];
  if(!rows.length)return false;
  const row=rows[0];
  requireOK(row.id===task.video && row.snippet.channelId===channel,'Wrong video owner');
  const status=row.status;
  requireOK(!['failed','rejected','deleted'].includes(status.uploadStatus),'Upload rejected. Publishing paused.');
  if(status.uploadStatus!=='processed')return false;
  requireOK(status.privacyStatus===task.mode,'Visibility mismatch. Publishing paused.');
  return true;
}

function bucket(id){return 'used-'+id.slice(0,2);}
function seenBefore(store,id){return (store.getProperty(bucket(id))||'').includes('|'+id+'|');}
function similar(history,key){
  // Require a meaningful change from each recent board in this format.
  return history.some(prev=>{
    if(key.includes(',')){
      const left=key.split(','),right=prev.split(',');
      return left.filter((n,i)=>right[i]!==n).length<3;
    }
    if(prev.length!==key.length)return false;
    let different=0;
    for(let i=0;i<key.length;i++)if(prev[i]!==key[i])different++;
    return different<Math.ceil(.20*key.length);
  });
}

function remember(store,id){
  if(seenBefore(store,id))return;
  const k=bucket(id);
  // 256 independent rolling buckets, each at most 80 puzzle signatures.
  // Keeps state bounded as the episode number grows. Never resets the sequence.
  const value=(store.getProperty(k)||'|')+id+'|';
  store.setProperty(k,value.slice(-1361));
}

function pacificDay(ms){
  return Utilities.formatDate(new Date(ms),'America/Los_Angeles','yyyy-MM-dd');
}

function quotaReset(ms){
  const d=pacificDay(ms);
  let lo=ms,hi=ms+26*HOUR;
  while(hi-lo>60000){
    const mid=Math.floor((hi+lo)/2);
    if(pacificDay(mid)===d)lo=mid;else hi=mid;
  }
  return hi;
}

function initial(channel,mode){
  return {version:2,channel,mode,next:1,verified:0,trial:false,skipped:0,active:true,
          target:API_ALLOWANCE,recent:[],after:0,quotaDay:'',requests:0};
}

function due(state,now){
  const day=pacificDay(now);
  if(state.quotaDay!==day){state.quotaDay=day;state.requests=0;}
  state.recent=state.recent.filter(t=>now-t<DAY_MS);
  if(state.resumeAt>now)return false;
  if(state.task)return true;
  if(state.requests>=API_ALLOWANCE || state.recent.length>=state.target)return false;
  return now>=state.after;
}

// Pace evenly. A late tick never causes a batch of posts on one invocation.
function reserve(store,state,now){
  state.requests++;
  const interval=DAY_MS/state.target;
  state.after=Math.max(now-5*60000,state.after||now)+interval;
  persist(store,state);
}

function cooldown(store,now,error) {
  const s=JSON.parse(store.getProperty('proof-v1'));
  if(!s)throw error;
  let delay=0;
  switch(error.message){
    case 'CHANNEL_LIMIT':
      // Only count this project's uploads. Other devices can consume the same limit.
      s.target=Math.max(1,Math.min(s.target,s.recent.filter(t=>now-t<DAY_MS).length));
      delay=DAY_MS;s.after=now+delay;s.raiseAfter=now+8*DAY_MS;
      break;
    case 'PROJECT_LIMIT': delay=quotaReset(now)-now;break;
    case 'SLOW_DOWN': delay=60*60000;break;
    case 'AUTH_REQUIRED':
      s.resumeAt=now+6*HOUR;s.reason=error.message;persist(store,s);
      throw new Error('Google access refused. Check permissions and enabled APIs.');
    default:
      // Retain session checkpoints even on non-quota failures.
      s.failures=(s.failures||0)+1;
      s.resumeAt=now+Math.min(6*HOUR,300000*Math.pow(2,Math.min(7,s.failures-1)));
      s.reason='RETRY';persist(store,s);throw error;
  }
  s.resumeAt=now+delay;s.reason=error.message;persist(store,s);
  return s.reason;
}

function cycle(store,now,channel,mode,encode){
  const state=JSON.parse(store.getProperty('proof-v1')||'null');
  if(!state || !state.active || mode==='off')return 'OFF';
  requireOK(state.version===2 && state.channel===channel && state.mode===mode,'Channel or mode changed.');
  if(state.resumeAt>now)return 'COOLDOWN';
  if(state.raiseAfter && now>=state.raiseAfter && state.target<API_ALLOWANCE){
    state.target++;state.raiseAfter=now+7*DAY_MS;
  }
  if(!due(state,now))return 'IDLE';
  try{
    const result=advance(store,state,now,channel,mode,encode);
    return result;
  }catch(err){return cooldown(store,now,err);}
}

function persist(store,state){
  const text=JSON.stringify(state);
  requireOK(text.length<8700,'State is too large');
  store.setProperty('proof-v1',text);
}

function fingerprint(data){
  let hash=2166136261;
  for(let i=0;i<data.length;i++)hash=Math.imul(hash^data[i],16777619);
  return (hash>>>0).toString(16);
}

// One state transition per saved checkpoint. Simulations use this same code path.
function advance(store,state,now,channel,mode,encode){
  const start=Date.now();
  state.resumeAt=0;state.reason='';
  requireOK(owner().id===channel,'Channel mismatch. Nothing sent.');
  let bytes, receipt;
  if(!state.task){
    const hk='boards-'+((state.next-1)%6);
    const history=JSON.parse(store.getProperty(hk)||'[]');
    const p=puzzle(state.next,(id,key)=>similar(history,key)||seenBefore(store,id));
    const visibility=state.trial?mode:'private';
    bytes=encode(p);
    requireOK(bytes.length>1000 && bytes.length<18000000,'Movie size out of bounds');
    reserve(store,state,now);
    const url=initiate(p,visibility,bytes.length);
    // No data leaves this process before the upload session has been saved.
    state.task={url,number:p.number,key:p.id,attempt:p.attempt,mode:visibility,size:bytes.length,
                created:now,hash:fingerprint(bytes)};
    state.last=now;
    persist(store,state);
    store.setProperty(hk,JSON.stringify([p.signature,...history].slice(0,18)));
    receipt={offset:0};
  }
  const task=state.task;
  if(!task.video){
    if(!receipt)receipt=progress(response(task.url,'put',
      {'Content-Range':'bytes */'+task.size},[],MIME),task.size);
    if(receipt.offset!==undefined && !bytes){
      const p=puzzle(task.number,null,task.attempt);
      requireOK(p.id===task.key,'Saved puzzle differs');
      bytes=encode(p);
      requireOK(task.size===bytes.length && fingerprint(bytes)===task.hash,'Pending media differs');
    }
    while(receipt.offset!==undefined){
      if(Date.now()-start>225000)return 'DEFERRED';
      const prev=receipt.offset;
      receipt=sendPart(task,bytes,prev);
      if(receipt.offset!==undefined && receipt.offset<=prev)return 'DEFERRED';
    }
    if(receipt.expired){
      // A lost acknowledgement may mean the video is already online. Never re-insert it.
      remember(store,task.key);
      state.skipped++;state.next++;state.last=now;
      delete state.task;
      persist(store,state);
      return 'QUARANTINED';
    }
    requireOK(receipt.id,'Missing receipt');
    task.video=receipt.id;
    state.recent.push(now);
    delete task.url;
    persist(store,state);
  }
  if(!checkVideo(task,channel)){
    if(now-task.created<48*HOUR)return 'PROCESSING';
    remember(store,task.key);
    state.skipped++;state.next++;state.last=now;
    delete state.task;
    persist(store,state);
    return 'QUARANTINED';
  }
  remember(store,task.key);
  state.trial=true;state.verified++;state.next++;state.failures=0;
  state.last=now;
  const message='VERIFIED '+task.mode+' #'+task.number;
  delete state.task;
  persist(store,state);
  return message;
}

function locked(fn){
  const lock=LockService.getScriptLock();
  if(!lock.tryLock(1000))return 'BUSY';
  try {return fn(PropertiesService.getScriptProperties());}
  finally {lock.releaseLock();}
}

// Keep a rolling cost estimate separate from the transfer checkpoint. Reserve
// a full execution before work so that even a hard timeout cannot reset the meter.
function metered(store,now,fn){
  const meter=JSON.parse(store.getProperty('run-meter')||'[]');
  const hour=Math.floor(now/HOUR);
  while(meter.length && meter[0][0]<hour-24)meter.shift();
  const total=meter.reduce((sum,row)=>sum+row[1],0);
  if(total>=RUN_BUDGET_MS)return 'RUNTIME_BUDGET';
  if(!meter.length||meter[meter.length-1][0]!==hour)meter.push([hour,0]);
  const bucket=meter[meter.length-1];
  bucket[1]+=360000;
  store.setProperty('run-meter',JSON.stringify(meter));
  const t=Date.now();
  try{return fn();}
  finally{
    bucket[1]+=Math.max(250,Date.now()-t)-360000;
    store.setProperty('run-meter',JSON.stringify(meter));
  }
}

function tick(){
  const result=locked(store=>{
    const state=JSON.parse(store.getProperty('proof-v1')||'null');
    if(!state||!state.active)return 'OFF';
    const now=Date.now();
    return metered(store,now,()=>cycle(store,now,state.channel,state.mode,movie));
  });
  if(!['IDLE','COOLDOWN'].includes(result))console.log(result);
  return result;
}

function ourTriggers(){
  return ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==='tick');
}

// Explicit entry points. Running authorizeChannel alone creates no scheduled work.
function startPublic(){return install_('public');}
function startPrivate(){return install_('private');}
function startUnlisted(){return install_('unlisted');}

function install_(mode){
  requireOK(['public','unlisted','private'].includes(mode),'Invalid visibility.');
  const id=owner().id;
  const installed=locked(store=>{
    requireOK(id===store.getProperty('approved-id'),'Run authorizeChannel and verify the logged ID first.');
    const s=JSON.parse(store.getProperty('proof-v1')||'null')||initial(id,mode);
    requireOK(s.version===2 && s.channel===id,'Existing installation differs.');
    requireOK(!s.task || s.mode===mode,'Resolve the pending upload before switching modes.');
    const old=ourTriggers();
    const trigger=ScriptApp.newTrigger('tick').timeBased().everyMinutes(5).create();
    try {
      s.mode=mode;s.active=true;persist(store,s);
    } catch(err) {
      ScriptApp.deleteTrigger(trigger);throw err;
    }
    old.forEach(t=>ScriptApp.deleteTrigger(t));
    return true;
  });
  requireOK(installed===true,'A run is busy. Retry when it finishes.');
  return tick();
}

function stop(){
  return locked(store=>{
    const state=JSON.parse(store.getProperty('proof-v1')||'null');
    if(state){state.active=false;persist(store,state);}
    ourTriggers().forEach(trigger=>ScriptApp.deleteTrigger(trigger));
    return 'STOPPED';
  });
}

function status(){
  const state=JSON.parse(PropertiesService.getScriptProperties().getProperty('proof-v1')||'null');
  if(!state)return console.log('Unconfigured');
  console.log(JSON.stringify({active:state.active,mode:state.mode,next:state.next,trial:state.trial,
    verified:state.verified,quarantined:state.skipped,pending:!!state.task,
    channel:state.channel,targetPerDay:state.target,localAttemptsPT:state.requests,asOf:state.quotaDay,
    last24h:state.recent.filter(t=>Date.now()-t<DAY_MS).length,
    pause:state.resumeAt>Date.now()?state.reason:'',resume:state.resumeAt>Date.now()?new Date(state.resumeAt).toISOString():null}));
}

function benchmark(){
  const start=Date.now(), data=movie(puzzle(1));
  console.log('No upload. Bytes: '+data.length+' / Render time (ms): '+(Date.now()-start));
}
