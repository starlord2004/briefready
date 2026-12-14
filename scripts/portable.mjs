import { build, transform } from 'esbuild';
import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const root = new URL('../', import.meta.url);
const read = name => readFile(new URL(name,root),'utf8');
const peer=await build({stdin:{contents:"export {Peer} from 'peerjs'",resolveDir:fileURLToPath(root)},bundle:true,platform:'browser',format:'esm',minify:true,write:false});
const notices=await Promise.all(['peerjs','@msgpack/msgpack','eventemitter3','peerjs-js-binarypack','webrtc-adapter','sdp'].map(async name=>
  name+'\n'+await read('node_modules/'+name+'/LICENSE'+(name==='webrtc-adapter'?'.md':''))));
for(const dir of ['public/vendor','docs/vendor']){
  await mkdir(new URL(dir+'/',root),{recursive:true});
  await writeFile(new URL(dir+'/peer.js',root),'/*! '+notices.join('\n').replaceAll('*/','* /')+' */\n'+peer.outputFiles[0].text);
}
const bundle = await build({
  absWorkingDir:fileURLToPath(root),
  stdin:{resolveDir:fileURLToPath(root),contents:`
    import {analyze} from './lib/engine.ts';
    const limit = 12000;
    window.briefReadyRequest = async (route, options) => {
      if (route === '/api/config') return Response.json({maxLength:limit,providerAvailable:false});
      if (route !== '/api/analyze') throw new Error('Unknown local operation.');
      const {originalRequest} = JSON.parse(options.body);
      if (typeof originalRequest !== 'string' || !originalRequest.trim() || originalRequest.length > limit) {
        return Response.json({error:'Enter a request between 1 and 12,000 characters.'},{status:400});
      }
      const start = performance.now();
      const analysis = analyze(originalRequest);
      return Response.json({...analysis,elapsedMs:Math.round(performance.now()-start),modeReason:'This edition analyzes the request entirely in your browser.'});
    };
  `},
  alias:{'node:crypto':'./scripts/browser-crypto.mjs'},
  bundle:true,platform:'browser',format:'iife',target:'es2022',write:false
});
const app = await build({entryPoints:['public/app.js'],bundle:true,platform:'browser',format:'esm',target:'es2022',write:false});
const script = bundle.outputFiles[0].text + '\n' + app.outputFiles[0].text;
const css = await read('public/style.css');
const license = await read('node_modules/@noble/hashes/LICENSE');
let branding = await read('public/brand.css');
for (const face of ['dm-sans','fraunces','italic','caveat']) {
  const font = await readFile(new URL('public/fonts/'+face+'.woff2',root));
  branding = branding.replace('/fonts/'+face+'.woff2','data:font/woff2;base64,'+font.toString('base64'));
}
const licenses = await Promise.all(['dm-sans','fraunces','caveat'].map(face=>read('public/fonts/'+face+'-LICENSE.txt')));
const embedBrand = source => source.replace('<link rel="stylesheet" href="/brand.css">',
  () => '<style>'+branding+'</style>\n<!-- '+licenses.join('\n')+' -->');
const template = embedBrand(await read('public/index.html'));
if (!template.includes('id="privacy-notice"') || !script.includes('briefReadyRequest')) throw Error('Offline interface contract changed.');
const html = template.replace('<link rel="stylesheet" href="/style.css">',()=>'<style>'+css+'</style>')
  .replace('<script type="module" src="/app.js"></script>','')
  .replace('href="/" class="brand"','href="Start.html" class="brand"')
  .replace(/(<p[^>]*id="privacy-notice"[^>]*>)[\s\S]*?<\/p>/,'$1This edition processes the request on your device. Guest clarification drafts stay in this browser until you start a new request.</p>')
  .replace('</body>',()=>'<script type="module">\n'+script.replace(/<\/script/gi,'<\\/script')+'\n</script>\n<!-- SHA-256 library license\n'+license+'\n-->\n</body>');
await writeFile(new URL('BriefReady.html',root),html);
console.log('Built standalone BriefReady.html.');
const homeCss = await read('public/home.css');
const homeScript = await read('public/home.js');
const homepage = embedBrand(await read('public/home.html'))
  .replace('<script defer src="/home.js"></script>','')
  .replace('</body>',()=>'<script>'+homeScript+'</script></body>')
  .replace('<link rel="stylesheet" href="/home.css">',()=>'<style>'+homeCss+'</style>')
  .replace('This request is analyzed on the app server.', 'This request is analyzed in your browser.')
  .replaceAll('href="/workspace','href="BriefReady.html')
  .replace('href="/"','href="Start.html"');
await writeFile(new URL('Start.html',root),homepage);

// Pages shares font files across routes. The offline editions keep embedded fonts.
await mkdir(new URL('docs/fonts/',root),{recursive:true});
for(const face of ['dm-sans','fraunces','italic','caveat']){
  const file='fonts/'+face+'.woff2';
  await writeFile(new URL('docs/'+file,root),await readFile(new URL('public/'+file,root)));
}
await writeFile(new URL('docs/fonts/LICENSE.txt',root),licenses.join('\n'));
const webBrand=(await read('public/brand.css')).replaceAll('/fonts/','./fonts/');
async function publishPage(name,page){
  const compact=page.replace(branding,()=>webBrand)
    .replace('<!-- '+licenses.join('\n')+' -->','<!-- Font licenses: ./fonts/LICENSE.txt -->')
    .replaceAll('href="Start.html"','href="./"');
  const tag=compact.match(/<script(?: type="module")?>([\s\S]*?)<\/script>/);
  if(!tag)throw Error('Missing inline entry point: '+name);
  const output=await transform(tag[1],{minify:true,target:'es2022',legalComments:'inline'});
  const ready=compact.replace(tag[0],()=>tag[0].replace(tag[1],()=>output.code));
  if(ready.includes('data:font/'))throw Error('Unexpected embedded font in '+name);
  await writeFile(new URL('docs/'+name,root),ready);
}
await publishPage('BriefReady.html',html);
await publishPage('index.html',homepage.replace('</head>','<link rel="prefetch" href="BriefReady.html?demo=approval&amp;estimate=1" as="document"></head>'));
const clientBundle=await build({entryPoints:['public/client.js'],bundle:true,platform:'browser',format:'iife',target:'es2022',write:false});
const client=embedBrand(await read('public/client.html'))
  .replace('<link rel="stylesheet" href="/style.css">',()=>'<style>'+css+'</style>')
  .replace('<script type="module" src="/client.js"></script>',()=>'<script>'+clientBundle.outputFiles[0].text+'</script>');
await writeFile(new URL('client.html',root),client);
await publishPage('client.html',client);
