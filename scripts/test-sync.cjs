const {chromium}=require('playwright-core'),assert=require('node:assert/strict');
(async()=>{
 const browser=await chromium.launch({channel:'chrome',args:['--mute-audio']});
 const p=await browser.newPage({viewport:{width:1280,height:816}});
 try{
 p.setDefaultTimeout(12000);
 const errors=[];
 p.on('pageerror',e=>errors.push(e.message));
 let allow=false,auth=0,pulls=0,writes=0;
 const user={name:'Local test',username:'tester',avatar:1,isOfficial:false};
 const library={playlists:[{id:'aa',name:'Recovery test',slugs:['mock-six-stems'],visibility:'public'}],history:[],favourites:[],trash:[]};
 await p.route('**/api/**',async r=>{
   const url=new URL(r.request().url());
   if(url.pathname==='/api/auth'){auth++;return allow?r.fulfill({json:{user}}):r.fulfill({status:503,json:{error:'Temporary failure'}})}
   if(url.pathname==='/api/library'){
      if(r.request().method()==='PUT'){writes++;return r.fulfill({json:library})}
      if(++pulls===1)await new Promise(res=>setTimeout(res,4600));
      return r.fulfill({json:library})
   }
   return r.fulfill({json:{}})
 });
 await p.route('https://**/*',r=>r.abort());
 await p.goto((process.env.APP_URL??'http://127.0.0.1:5173')+'/playlists',{waitUntil:'domcontentloaded'});
 const retry=p.getByRole('button',{name:'Retry sync'});
 await retry.waitFor();
 console.log('Before retry:',auth,pulls,await p.locator('.sync-note').textContent());
 allow=true;
 await retry.click();
 await p.waitForTimeout(550);
 console.log('After retry:',auth,pulls);
 assert(pulls>0,'retry failed to contact library');
 await p.getByText('Recovery test',{exact:true}).first().waitFor();
 assert.equal(await p.locator('.sync-note').count(),0);
 assert.equal(writes,0);
 assert.deepEqual(errors,[]);
 console.log('PASS retry after failed startup, slow library, no unintended writes');
 }finally{await browser.close()}
})().catch(e=>{console.error(e.message.slice(0,320));process.exitCode=1})
