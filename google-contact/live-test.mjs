import {webkit, chromium} from 'playwright';
import assert from 'node:assert/strict';
for (const [engine,width,lang] of [[webkit,375,'fr'],[chromium,320,'nl']]){
  const browser=await engine.launch();
  try{
    const page=await browser.newPage({viewport:{width,height:812},isMobile:true,hasTouch:true,locale:'fr-BE',reducedMotion:'reduce'});
    await page.addInitScript(lang=>localStorage.setItem('popnwash-lang',lang),lang);
    const posts=[];
    await page.route('**/*',route=>{
      const req=route.request(),u=new URL(req.url());
      if(u.origin==='http://127.0.0.1:4173') return route.continue();
      if(u.hostname==='script.google.com'||u.hostname==='script.googleusercontent.com'){
        if(req.method()==='POST') posts.push(new URLSearchParams(req.postData()));
        return route.continue();
      }
      return route.abort();
    });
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
    const responsePromise=page.waitForResponse(r=>r.url().includes('script.googleusercontent.com/macros/echo'),{timeout:25000});
    await form.locator('[type=submit]').tap();
    const response=await responsePromise;
    const result=await response.json();
    assert.equal(result.success,true,JSON.stringify(result));
    await form.locator('#formStatus.success').waitFor({timeout:22000});
    const elapsed=Date.now()-start;
    assert.equal(posts.length,1);
    assert.equal(result.reference,posts[0].get('reference'));
    assert.equal(posts[0].get('langue'),lang);
    assert.equal(await form.locator('#formStatus').getAttribute('lang'),lang);
    assert.equal(await form.locator('textarea').inputValue(),'');
    console.log(JSON.stringify({browser:engine.name(),lang,elapsed_ms:elapsed,server_ms:result.elapsed_ms,reference:result.reference,confirmation:await form.locator('#formStatus').innerText()}));
  }finally{await browser.close()}
}
