// POP'n WASH: public contact receiver, running under the owner's Google account.
// Only MailApp's send-mail permission is needed. No inbox data is read.
const RECIPIENT = 'ahb.lavoir@gmail.com';
const TOPICS = {
  subjectInfo: "Demande d'information",
  subjectProblem: 'Problème à la laverie',
  subjectInvoice: 'Facture',
  subjectLoyalty: 'Carte fidélité',
  subjectPro: 'Professionnel / tarifs',
  subjectSuggestion: 'Suggestion',
  subjectOther: 'Autre'
};
const LANGUAGES = ['fr','nl','en','de','it','es','pt','ro','pl','uk','ru'];
function json_(value) {
  return ContentService.createTextOutput(JSON.stringify(value)).setMimeType(ContentService.MimeType.JSON);
}
function doGet() {
  return json_({service:'popnwash-contact',version:1});
}
function doPost(e) {
  const started = Date.now();
  const p = e && e.parameter;
  if (!p || !e.postData || e.postData.length > 30000 || p._honey) return json_({success:false,code:'invalid'});
  const name = String(p.nom_complet || '').trim();
  const email = String(p.email || '').trim();
  const phone = String(p.telephone || '').trim();
  const message = String(p.message || '').trim();
  const topic = String(p.topic || '');
  const lang = String(p.langue || '');
  const ref = String(p.reference || '');
  if (!name || name.length>160 || /[\r\n]/.test(name) ||
      !/^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email) || email.length>254 ||
      phone.length>40 || !message || message.length>4000 ||
      !Object.prototype.hasOwnProperty.call(TOPICS,topic) ||
      !LANGUAGES.includes(lang) || !/^PNW-[A-F0-9]{32}$/.test(ref)) {
    return json_({success:false,code:'invalid'});
  }
  const lock=LockService.getScriptLock();
  if (!lock.tryLock(1500)) return json_({success:false,code:'busy'});
  try {
    const properties=PropertiesService.getScriptProperties();
    const cache=CacheService.getScriptCache();
    const day=Utilities.formatDate(new Date(),'Europe/Brussels','yyyy-MM-dd');
    const fingerprint=Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, JSON.stringify([name,email,phone,message,topic,lang])));
    let stats=JSON.parse(properties.getProperty('contact-usage') || '{}');
    if(stats.day!==day) stats={day:day,total:0,refs:{}};
    if(stats.refs[ref]) {
      return json_(stats.refs[ref]===fingerprint ? {success:true,reference:ref,duplicate:true} : {success:false,code:'invalid'});
    }
    const senderKey='sender-'+Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,email.toLowerCase()));
    const senderCount=Number(cache.get(senderKey)||0);
    if(stats.total>=60 || senderCount>=3 || MailApp.getRemainingDailyQuota()<1) return json_({success:false,code:'limit'});
    const shortRef=ref.slice(0,12);
    MailApp.sendEmail({
      to:RECIPIENT, replyTo:email, name:"POP'n WASH – Site internet",
      subject:'POP’n WASH – '+TOPICS[topic]+' ['+shortRef+']',
      body:['Nouvelle demande via popnwash.be','Sujet : '+TOPICS[topic],'Nom et prénom : '+name,'E-mail : '+email,'Téléphone : '+(phone||'Non renseigné'),'Langue : '+lang,'Date : '+Utilities.formatDate(new Date(),'Europe/Brussels','dd/MM/yyyy HH:mm:ss'),'Référence : '+ref,'','Message :',message].join('\n')
    });
    stats.total++;
    stats.refs[ref]=fingerprint;
    try {
      properties.setProperty('contact-usage',JSON.stringify(stats));
      cache.put(senderKey,String(senderCount+1),600);
    } catch (ignored) {
      // Google already accepted the email, so preserve the truthful response.
    }
    return json_({success:true,reference:ref,elapsed_ms:Date.now()-started});
  } catch (err) {
    return json_({success:false,code:'send_failed'});
  } finally {
    lock.releaseLock();
  }
}
// Run once from the editor to trigger the initial send-mail permission only.
function autoriserEnvoi() {
  console.log('Quota mail disponible : '+MailApp.getRemainingDailyQuota());
}
