const vm=require('node:vm'),fs=require('node:fs'),assert=require('node:assert/strict'),{webcrypto:crypto}=require('node:crypto')
const src=fs.readFileSync("app.js","utf8"),html=fs.readFileSync("index.html","utf8")
const actual=src.slice(src.indexOf('const formMessages='),src.indexOf('// 2026-10-07 compact FAQ'))
const labels=vm.runInNewContext(src.slice(0,src.indexOf('const langMeta='))+src.slice(src.indexOf('Object.assign(translations.fr,{mobileRouteDetail:'),src.indexOf('function applyLang('))+'\ntranslations;')
const languages=[...html.matchAll(/<button data-lang="(\w+)"/g)].map(m=>m[1])
const usedKeys=[...html.slice(html.indexOf('<form'),html.indexOf('</form>')).matchAll(/data-i18n="([^"]+)"/g)].map(m=>m[1])
function mk(obj={}){return Object.assign({handlers:{},value:'',addEventListener(key,fn){this.handlers[key]=fn},setCustomValidity(v){this.invalid=v},append(el){this.child=el},hasAttribute(){return false},setAttribute(){},removeAttribute(){}},obj)}
function fixture(lang){
 const fields={nom_complet:'Test Client',email:'user+test@example.org',telephone:'+32',message:'Été & 30° ? 🧺',sujet:'Facture',_honey:'',_subject:'Site',_template:'table'}
 const elements=Object.fromEntries(Object.entries(fields).map(([k,value])=>[k,mk({value})]))
 const subj=elements.sujet
 subj.selectedOptions=[{dataset:{i18n:'subjectInvoice'},textContent:labels[lang].subjectInvoice,value:subj.value}]
 const span=mk(),btn=mk({querySelector:()=>span}),form=mk({elements,querySelector:()=>btn,reportValidity(){return !(elements.nom_complet.invalid||elements.message.invalid)},reset(){this.didReset=true;for(let key in elements)elements[key].value=''}})
 const targets={contactForm:form,formStatus:mk(),contactExtras:mk({open:true}),directMail:mk(),proContactButton:mk(),urgentLabel:mk(),extrasLabel:mk(),contactCall:mk(),contactInvoice:mk()}
 form.action='https://script.google.com/macros/s/TEST/exec'
 const document=mk({getElementById:name=>targets[name],createElement:()=>mk(),head:mk()})
 const timers=new Map(),posts=[]
 const fetch=(url,options)=>new Promise((resolve,reject)=>{
  posts.push({url,options,resolve,reject})
  options.signal.addEventListener('abort',()=>reject(Error('aborted')))
 })
 const context={window:{},currentLang:lang,translations:labels,document,URL,URLSearchParams,crypto,FormData:class extends Map{constructor(form){super(Object.entries(form.elements).map(([k,x])=>[k,x.value]))}},AbortController,navigator:{onLine:true},fetch,location:{},setTimeout(fn,ms){timers.set(ms,fn);return ms},clearTimeout(ms){timers.delete(ms)}}
 vm.runInNewContext(actual,context)
 return {context,document,subj,btn,span,form,elements,targets,timers,posts,status:targets.formStatus,mail:targets.directMail,send:()=>form.handlers.submit({preventDefault(){}})}
}
;(async()=>{
assert.equal(languages.length,11)
for(const [i,l] of languages.entries()){
 for(const k of usedKeys)assert(labels[l][k],l+' '+k)
 const x=fixture(l)
 assert.equal(x.targets.contactInvoice.hidden,false)
 assert.equal(x.targets.contactCall.hidden,true)
 assert(x.mail.textContent)
 x.mail.handlers.click()
 assert(x.context.location.href.startsWith('mailto:ahb.lavoir@gmail.com?subject='))
 assert(decodeURIComponent(x.context.location.href).includes(x.elements.message.value))
 x.form.handlers.focusin()
 assert.equal(x.document.head.child.href,'https://script.google.com')
 x.elements.message.value='   ';await x.send();assert.equal(x.posts.length,0)
 x.elements.message.value='Été & 30° ? 🧺'
 const done=x.send()
 await x.send()
 assert.equal(x.posts.length,1)
 const {url,options,resolve}=x.posts[0]
 assert.equal(url,'https://script.google.com/macros/s/TEST/exec')
 assert.equal(options.keepalive,true)
 const f=options.body
 assert.equal(f.get('email'),x.elements.email.value)
 assert.equal(f.get('message'),x.elements.message.value)
 assert.equal(f.get('sujet'),labels[l].subjectInvoice)
 assert.equal(f.get('langue'),l)
 assert.match(f.get('reference'),/^PNW-[A-F0-9]{32}$/)
 assert(f.get('heure_bruxelles').includes(':'))
 assert.equal(f.get('topic'),'subjectInvoice');assert.equal(f.get('nom_complet'),'Test Client')
 if(i%2===0){
   assert.equal(x.status.className,'form-status');assert.equal(x.btn.disabled,true)
   assert.equal(x.status.textContent,'')
   x.context.currentLang=l==='fr'?'nl':'fr';x.document.handlers['pnw:language']()
   await x.send();assert.equal(x.posts.length,1)
 }
 resolve(new Response(JSON.stringify({success:true,reference:f.get('reference')})))
 await done
 assert.equal(x.timers.size,0)
 assert(x.form.didReset)
 assert.equal(x.status.className,'form-status success')
 assert.equal(x.status.lang,l)
 assert(x.status.textContent.length>20)
 assert.equal(x.status.child.textContent,f.get('reference').slice(0,12))
 await x.send()
 assert.equal(x.posts.length,1)
 console.log('ok',l,x.status.textContent.slice(0,21))
}
for(const type of ['null','{}','{"success":false}','{"success":"false"}','{"success":true,"message":"Activate your form"}','<html>','badHTTP','offline','network','timeout','edit']){
 const x=fixture('fr')
 x.subj.selectedOptions[0].dataset.i18n='subjectProblem'
 x.subj.handlers.change()
 assert(!x.targets.contactCall.hidden && x.targets.contactInvoice.hidden)
 assert(x.elements.message.placeholder.includes('machine'))
 x.elements.telephone.value=''
 const task=x.send()
 const post=x.posts[0]
 assert(!post.options.body.has('nom') && !post.options.body.has('telephone'))
 if(type==='timeout')x.timers.get(20000)()
 else if(type==='offline'||type==='network'){x.context.navigator.onLine=type!=='offline';post.reject(Error('endpoint'))}
 else if(type==='edit'){x.elements.message.value='edited';post.resolve(new Response(JSON.stringify({success:true,reference:post.options.body.get('reference')})))}
 else post.resolve(new Response(type,{status:type==='badHTTP'?429:200}))
 await task
 assert(!x.form.didReset)
 const state=['offline','{"success":false}','badHTTP'].includes(type)?'error':type==='edit'?'success':'uncertain'
 assert.equal(x.status.className,'form-status '+state)
 assert.equal(x.btn.hidden,state==='uncertain')
 assert(!x.btn.disabled)
 assert.equal(x.posts.length,1)
 assert.equal(x.timers.size,0)
 x.form.handlers.input({target:x.elements.message})
 assert(!x.btn.hidden && x.mail.hidden)
 console.log('ok',type,state)
}
})()
