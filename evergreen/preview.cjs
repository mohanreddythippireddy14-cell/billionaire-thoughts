const fs=require('node:fs');
const vm=require('node:vm');
const ctx=vm.createContext({});
vm.runInContext(fs.readFileSync(__dirname+'/Code.gs','utf8'),ctx);
fs.mkdirSync('out',{recursive:true});
for(const s of process.argv.slice(2)) {
  const n=Number(s);
  if(!Number.isSafeInteger(n)||n<1)throw Error('Expected a positive episode number');
  const p=ctx.puzzle(n);
  console.time(s);
  const data=ctx.movie(p);
  fs.writeFileSync('out/proof-'+n+'.avi',data);
  fs.writeFileSync('out/proof-'+n+'.json',JSON.stringify(p,null,2));
  console.log(p.title,p.answer,data.length);
  console.timeEnd(s);
}
