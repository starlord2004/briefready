import {cp, mkdir, readdir} from 'node:fs/promises';
import {spawnSync} from 'node:child_process';
const destination = new URL('../dist/', import.meta.url);
const root = new URL('../', import.meta.url);
const files = ['server.ts','public/app.js','public/home.js','public/revision.js',...(await readdir(new URL('lib/',root))).filter(name=>name.endsWith('.ts')).map(name=>'lib/'+name)];
for (const file of files) {
  const check = spawnSync(process.execPath,['--check',file],{cwd:root,stdio:'inherit'});
  if (check.status !== 0) process.exit(1);
}
await mkdir(destination,{recursive:true});
for (const path of ['server.ts','lib','public','package.json','.env.example']) {
  await cp(new URL(path, root),new URL(path,destination),{recursive:true});
}
console.log('Built dist/. Run node server.ts from that directory with Node 24.12 or newer.');
