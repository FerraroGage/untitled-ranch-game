// Icon and share picture, taken from the game itself.
import { chromium } from 'playwright';
const b = await chromium.launch({ channel: 'msedge', args: ['--use-angle=d3d11', '--ignore-gpu-blocklist', '--mute-audio'] });
const p = await (await b.newContext({ viewport: { width: 1200, height: 630 }, deviceScaleFactor: 1 })).newPage(); await p.goto('http://localhost:5177/?debug=1&nofilm&q=high&seed=7'); await p.waitForSelector('.nav.main', { timeout: 60000 }); await p.waitForTimeout(2500);
await p.evaluate(() => { document.querySelector('#ui').innerHTML = '<div style="position:absolute;left:60px;bottom:52px;font:400 84px/1 Type;color:#d8cdb2;max-width:6em">Untitled Ranch Game</div>'; }); await p.waitForTimeout(400); await p.screenshot({ path: 'public/share.jpg', type: 'jpeg', quality: 82 }); await p.evaluate(() => { document.querySelector('#ui').innerHTML = ''; }); await p.screenshot({ path: 'shots/icon_src.png' }); await b.close();
