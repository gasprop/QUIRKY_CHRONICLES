const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
 const p=await browser.newPage({viewport:{width:1280,height:816}});
 try{
 p.setDefaultTimeout(14000);
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 await p.route('**/api/**',r=>r.fulfill({json:{user:null}}));
 await p.route('https://**/*',r=>r.abort());
 await p.addInitScript(()=>{
   window.locks=0;
   Object.defineProperty(navigator,'wakeLock',{value:{
     async request(type){
       if(type!=='screen')throw Error();
       window.locks++;
       const lock=new EventTarget();
       lock.release=async()=>{if(!lock.released){window.locks--;lock.released=true;lock.dispatchEvent(new Event('release'))}};
       return lock;
     }
   }});
 });
 await p.goto((process.env.APP_URL??'http://127.0.0.1:5173')+'/song/mock-six-stems',{waitUntil:'domcontentloaded'});
 const btn=name=>p.getByRole('button',{name,exact:true});
 const check=async count=>{await p.waitForTimeout(220);assert.equal(await p.evaluate(()=>window.locks),count)};
 await btn('Settings').click();await btn('Playback').click();
 const toggle=p.getByRole('switch',{name:'Keep display awake in full screen'});
 assert.equal(await toggle.isChecked(),false);
 await toggle.click();
 await p.keyboard.press('Escape');await check(0);
 await btn('Full screen').click();await check(1);
 await p.evaluate(()=>{Object.defineProperty(document,'hidden',{value:true,configurable:true});document.dispatchEvent(new Event('visibilitychange'))});await check(0);
 await p.evaluate(()=>{delete document.hidden;document.dispatchEvent(new Event('visibilitychange'))});await check(1);
 await btn('Leave full screen').click();await check(0);
 await p.reload({waitUntil:'domcontentloaded'});
 await btn('Full screen').click();await check(1);
 await btn('Leave full screen').click();await check(0);
 assert.deepEqual(errors,[]);
 console.log('PASS display lock default off, entry while paused, hide, return, exit, reload');
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,380));process.exitCode=1})
