import {webkit, chromium} from 'playwright';
import assert from 'node:assert/strict';
for (const [engine,width,lang] of [[chromium,390,'nl']]){
  const browser=await engine.launch();
  try{
    const page=await browser.newPage({viewport:{width,height:812},isMobile:true,hasTouch:true,locale:'fr-BE',reducedMotion:'reduce'});
    await page.addInitScript(lang=>localStorage.setItem('popnwash-lang',lang),lang);
    const posts=[];
    page.on('request',req=>{
      const u=new URL(req.url());
      if(u.hostname==='script.google.com'&&req.method()==='POST'){
        posts.push(new URLSearchParams(req.postData()));
        console.log('GOOGLE_POST',posts.at(-1).get('reference'));
      }
    });
    page.on('requestfailed',r=>{if(r.url().includes('script.google'))console.log('GOOGLE_FAILED',r.failure()?.errorText)});
    page.on('response',r=>{if(r.url().includes('script.google'))console.log('GOOGLE_HTTP',r.status(),new URL(r.url()).hostname)});
    page.on('pageerror',e=>console.log('PAGE_ERROR',e.message));
    page.on('console',m=>{if(m.type()==='error' && /cors|script.google/i.test(m.text()))console.log('BROWSER',m.text())});
    await page.goto('http://127.0.0.1:4173/#contact',{waitUntil:'domcontentloaded'});
    const form=page.locator('#contactForm');
    assert.equal(await form.locator('[required]').count(),4);
    assert.equal(await form.locator('[name=nom_complet]').count(),1);
    assert.equal(await form.locator('[name=telephone][required]').count(),0);
    await form.locator('select').selectOption({index:1});
    await form.locator('[name=nom_complet]').fill('Test technique POP’n WASH');
    await form.locator('[name=email]').fill('ahb.lavoir@gmail.com');
    await form.locator('textarea').fill('TEST TECHNIQUE – formulaire Google, à ignorer. Navigateur '+engine.name()+', langue '+lang+'.');
    await form.locator('textarea').blur();
    const start=Date.now();
    await form.locator('[type=submit]').tap();
    try{await form.locator('#formStatus.success').waitFor({timeout:22000})}
    catch(e){console.log('FAILED_STATUS',await form.locator('#formStatus').innerText(),'DISABLED',await form.locator('[type=submit]').isDisabled(),'POSTS',posts.length);throw e;}
    const elapsed=Date.now()-start;
    assert.equal(posts.length,1);
    assert((await form.locator('#formStatus').innerText()).includes(posts[0].get('reference').slice(0,12)));
    assert.equal(posts[0].get('langue'),lang);
    assert.equal(await form.locator('#formStatus').getAttribute('lang'),lang);
    assert.equal(await form.locator('textarea').inputValue(),'');
    console.log(JSON.stringify({browser:engine.name(),lang,elapsed_ms:elapsed,reference:posts[0].get('reference'),confirmation:await form.locator('#formStatus').innerText()}));
  }finally{await browser.close()}
}
