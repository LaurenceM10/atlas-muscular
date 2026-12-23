/* Screenshots and measurements of the atlas in a private headless Chrome (own profile, own port). No dependencies.
   node tools/shoot.mjs [--root DIR] [--out DIR] [--ex all|key,key] [--t 0,0.3,0.5] [--yaw 2.2] [--pitch 0.1] [--zoom 1]
                        [--size 1280x800] [--mobile] [--dark] [--contact] [--measure] [--play SECONDS] [--eval "js"]
   --t       moments of the loop (0..1), one PNG each; --contact renders the 4-phase × 2-view sheet instead
   --measure prints JSON per exercise: cpuMs (one frame of JS), frameMs (JS + waiting for the GPU), draw calls, triangles
   --play    lets it play and prints frames drawn per second and JS busy time per second
   --eval    runs an expression in the page after posing and prints its value
   Console errors and page exceptions are always printed and make the exit code 1. */
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'; import os from 'node:os';
import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url';
const A = {}; const av = process.argv.slice(2);
for (let i = 0; i < av.length; i++) if (av[i].startsWith('--')) A[av[i].slice(2)] = av[i + 1] == null || (av[i + 1].startsWith('--')) ? true : av[++i];
const root = path.resolve(A.root || path.dirname(path.dirname(fileURLToPath(import.meta.url)))), out = path.resolve(A.out || path.join(os.tmpdir(), 'atlas-shots'));
fs.mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const TYPES = { '.js': 'text/javascript', '.html': 'text/html', '.css': 'text/css', '.png': 'image/png', '.json': 'application/json' };
const server = http.createServer((q, s) => {
  const p = decodeURIComponent(q.url.split('?')[0]);
  if (p === '/' ) { s.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' });
    return s.end('<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{margin:0}[hidden]{display:none!important}</style></head><body>' + fs.readFileSync(path.join(root, 'atlas-muscular.html'), 'utf8') + '</body></html>'); }
  const f = path.join(root, p); if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { s.writeHead(p === '/favicon.ico' ? 204 : 404); return s.end(); }
  s.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); s.end(fs.readFileSync(f));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r)); const port = server.address().port;
const prof = fs.mkdtempSync(path.join(os.tmpdir(), 'atlas-chrome-'));
const chrome = spawn(process.env.CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', ['--headless=new', '--remote-debugging-port=0', '--user-data-dir=' + prof,
  '--no-first-run', '--no-default-browser-check', '--use-angle=metal', '--ignore-gpu-blocklist', '--mute-audio', '--disable-extensions', 'about:blank'], { stdio: 'ignore' });
let bad = 0, ws;
const done = async (code) => { try { ws && ws.close(); } catch (e) {} chrome.kill(); server.close(); await sleep(300); try { fs.rmSync(prof, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch (e) {} process.exit(code); };
const guard = setTimeout(() => { console.error('TIMEOUT'); done(2); }, 150000);
try {
  const pf = path.join(prof, 'DevToolsActivePort'); for (let i = 0; i < 100 && !fs.existsSync(pf); i++) await sleep(100); await sleep(100);
  const dp = fs.readFileSync(pf, 'utf8').split('\n')[0], tab = (await (await fetch(`http://127.0.0.1:${dp}/json`)).json()).find((x) => x.type === 'page');
  ws = new WebSocket(tab.webSocketDebuggerUrl); await new Promise((r) => { ws.onopen = r; });
  let id = 0; const wait = new Map();
  ws.onmessage = (m) => { const d = JSON.parse(m.data);
    if (d.id) { wait.get(d.id)(d); wait.delete(d.id); }
    else if (d.method === 'Runtime.exceptionThrown') { bad++; console.error('EXCEPTION', d.params.exceptionDetails.exception?.description || d.params.exceptionDetails.text); }
    else if (d.method === 'Runtime.consoleAPICalled' && (d.params.type === 'error' || d.params.type === 'warning')) { if (d.params.type === 'error') bad++; console.error(d.params.type.toUpperCase(), d.params.args.map((a) => a.value || a.description).join(' ').slice(0, 1500)); } };
  const send = (method, params) => new Promise((r) => { const i = ++id; wait.set(i, r); ws.send(JSON.stringify({ id: i, method, params: params || {} })); });
  const ev = async (e) => { const r = (await send('Runtime.evaluate', { expression: e, awaitPromise: true, returnByValue: true })).result; if (r.exceptionDetails) { bad++; console.error('EVAL', r.exceptionDetails.exception?.description); return null; } return r.result.value; };
  await send('Runtime.enable'); await send('Page.enable');
  const [w, h] = A.mobile ? [390, 844] : (A.size || '1280x800').split('x').map(Number);
  await send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: A.mobile ? 2 : 1, mobile: !!A.mobile });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-color-scheme', value: A.dark ? 'dark' : 'light' }] });
  const open = async (hash) => { const t0 = Date.now(); await send('Page.navigate', { url: `http://127.0.0.1:${port}/?r=${++id}#${hash}` });
    for (let i = 0; i < 300; i++) { await sleep(50); if (await ev('!!(window.__atlas && window.__atlas.drawn() > 0) || (window.__atlas && /^#contact/.test(location.hash)) || false')) return Date.now() - t0; }
    bad++; console.error('did not start: ' + hash); return -1; };
  const first = await open(''), all = await ev('Object.keys(ATLAS_DATA.exercises)'), keys = !A.ex || A.ex === 'all' ? all : A.ex.split(',');
  const res = {}; if (A.measure) res.startMs = first;
  const shot = async (name) => { const r = await send('Page.captureScreenshot', { format: 'png' }), f = path.join(out, name + '.png'); fs.writeFileSync(f, Buffer.from(r.result.data, 'base64')); console.log(f); };
  for (const k of keys) {
    if (A.contact) { await open('contact-' + k); await sleep(700); await shot('contact-' + k); continue; }
    await open(k); await sleep(250);
    if (A.play) { const d = await ev(`(async()=>{const a=__atlas,n=a.drawn();const raf=window.requestAnimationFrame;let busy=0;window.requestAnimationFrame=(f)=>raf((t)=>{const s=performance.now();f(t);busy+=performance.now()-s});await new Promise(r=>setTimeout(r,${+A.play * 1000}));window.requestAnimationFrame=raf;return{fps:+((a.drawn()-n)/${+A.play}).toFixed(1),jsMsPerSec:+(busy/${+A.play}).toFixed(1)}})()`); res[k] = Object.assign(res[k] || {}, d); }
    if (A.measure) { const d = await ev(`(async()=>{const a=__atlas;a.state.playing=false;a.bench(30);const med=(f)=>{const x=[];for(let i=0;i<5;i++)x.push(f());return +x.sort((p,q)=>p-q)[2].toFixed(3)};const cpu=med(()=>a.bench(60));const gl=a.renderer.getContext(),px=new Uint8Array(4),R=a.renderer.render;a.renderer.render=function(){R.apply(a.renderer,arguments);gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px)};const fr=med(()=>a.bench(30));a.renderer.render=R;const i=a.renderer.info;return{cpuMs:cpu,frameMs:fr,calls:i.render.calls,tris:i.render.triangles,programs:i.programs.length,geoms:i.memory.geometries,textures:i.memory.textures}})()`); res[k] = Object.assign(res[k] || {}, d); }
    if (A.eval && !A.t) console.log(k, JSON.stringify(await ev(A.eval)));
    if (A.t || (!A.measure && !A.play && !A.eval)) for (const t of String(A.t && A.t !== true ? A.t : '0.3').split(',')) {
      await ev(`(()=>{const s=__atlas.state;s.playing=false;s.t=${+t};${A.yaw ? `s.yaw=s.yawTo=${+A.yaw};` : ''}${A.pitch ? `s.pitch=s.pitchTo=${+A.pitch};` : ''}${A.zoom ? `s.zoom=${+A.zoom};` : ''}__atlas.kick()})()`);
      await sleep(450); if (A.eval) console.log(k, t, JSON.stringify(await ev(A.eval))); await sleep(50);
      await shot([k, 't' + t, A.yaw ? 'y' + A.yaw : '', A.mobile ? 'mobile' : '', A.dark ? 'dark' : ''].filter(Boolean).join('-'));
    }
  }
  if (A.measure || A.play) console.log(JSON.stringify(res, null, 1));
} catch (e) { bad++; console.error(e); }
clearTimeout(guard); await done(bad ? 1 : 0);
