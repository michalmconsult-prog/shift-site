/* פאנל מנהלת נסתר: 4 לחיצות רצופות על הלוגו בתחתית הדף.
   ההזדהות היא בטוקן GitHub אישי של מיכל, שמאפשר רק להפעיל את עדכון המאמרים במאגר הזה.
   האתר עצמו לא שומר שום סוד: בלי הטוקן אי אפשר לעשות כלום. */
(function(){
  var OWNER='michalmconsult-prog', REPO='shift-site', WF='update-articles.yml', ADMIN_LOGIN=OWNER;
  var API='https://api.github.com/repos/'+OWNER+'/'+REPO;
  var KEY='shift-admin-token';
  var logo=document.querySelector('footer img'); if(!logo) return;

  var clicks=0, timer=null;
  logo.addEventListener('click',function(){
    clicks++; clearTimeout(timer);
    timer=setTimeout(function(){clicks=0;},1500);
    if(clicks>=4){clicks=0; open();}
  });

  var token=null, dlg=null, body=null, busy=false, poll=null;
  function gh(path,opt){
    opt=opt||{};
    opt.headers={'Accept':'application/vnd.github+json','Authorization':'Bearer '+token,'X-GitHub-Api-Version':'2022-11-28'};
    return fetch(path.indexOf('http')===0?path:API+path,opt).then(function(r){
      if(r.status===204) return null;
      return r.json().then(function(j){ if(!r.ok){var e=new Error(j&&j.message||r.status); e.status=r.status; throw e;} return j; });
    });
  }
  function el(tag,attrs,text){var e=document.createElement(tag); for(var k in attrs||{}) e.setAttribute(k,attrs[k]); if(text!=null) e.textContent=text; return e;}
  var btnCss='min-height:44px;padding:0 22px;border:0;border-radius:22px;font:inherit;font-weight:700;cursor:pointer;';
  function button(text,primary){return el('button',{type:'button',style:btnCss+(primary?'background:#8CEB45;color:#091D3F':'background:#E8F0F3;color:#091D3F')},text);}

  function open(){
    if(!dlg){
      dlg=el('dialog',{dir:'rtl',style:'max-width:460px;width:calc(100% - 32px);border:0;border-radius:16px;padding:24px;font-family:inherit;color:#091D3F;box-shadow:0 12px 40px rgba(9,29,63,.25)'});
      var head=el('div',{style:'display:flex;justify-content:space-between;align-items:center;margin-bottom:12px'});
      head.appendChild(el('strong',{style:'font-size:20px'},'ניהול מאמרים'));
      var x=el('button',{type:'button','aria-label':'סגירה',style:'border:0;background:none;font-size:24px;cursor:pointer;color:#43536C'},'×');
      x.onclick=function(){dlg.close();};
      head.appendChild(x); dlg.appendChild(head);
      body=el('div',{style:'display:flex;flex-direction:column;gap:12px;font-size:16px'});
      dlg.appendChild(body);
      dlg.addEventListener('close',function(){clearInterval(poll);});
      document.body.appendChild(dlg);
    }
    token=token||localStorage.getItem(KEY)||sessionStorage.getItem(KEY);
    if(token) showPanel(); else showLogin();
    dlg.showModal();
  }

  function showLogin(msg){
    body.innerHTML='';
    body.appendChild(el('p',{style:'margin:0'},'הזדהות מנהלת: הדביקי את הטוקן האישי שלך מ-GitHub.'));
    var input=el('input',{type:'password',autocomplete:'off',placeholder:'github_pat_…',style:'padding:12px 14px;border:1px solid #8FA7B8;border-radius:12px;font:inherit;direction:ltr'});
    var rememberLbl=el('label',{style:'display:flex;gap:8px;align-items:center'});
    var remember=el('input',{type:'checkbox'}); rememberLbl.appendChild(remember); rememberLbl.appendChild(document.createTextNode('לזכור במכשיר הזה'));
    var status=el('p',{role:'status',style:'margin:0;min-height:1.4em;color:#B42318'},msg||'');
    var go=button('כניסה',true);
    go.onclick=function(){
      if(busy) return;
      var t=input.value.trim(); if(!t){status.textContent='נא להדביק טוקן.';return;}
      busy=true; go.disabled=true; go.textContent='בודקת…'; status.textContent='';
      token=t;
      gh('https://api.github.com/user').then(function(u){
        if(!u||u.login!==ADMIN_LOGIN) throw new Error('not-admin');
        return gh('/actions/workflows/'+WF);
      }).then(function(){
        (remember.checked?localStorage:sessionStorage).setItem(KEY,t);
        busy=false; showPanel();
      }).catch(function(e){
        token=null; busy=false; go.disabled=false; go.textContent='כניסה';
        status.textContent=e.message==='not-admin'?'הטוקן לא שייך לחשבון של מיכל.':'הטוקן לא תקין או שאין לו הרשאה ל-Actions במאגר shift-site.';
      });
    };
    input.addEventListener('keydown',function(e){if(e.key==='Enter')go.click();});
    body.appendChild(input); body.appendChild(rememberLbl); body.appendChild(go); body.appendChild(status);
    setTimeout(function(){input.focus();},0);
  }

  var STATUS={queued:'ממתין',in_progress:'רץ עכשיו',completed:'הסתיים',waiting:'ממתין',pending:'ממתין',requested:'ממתין'};
  var CONCL={success:'הצליח',failure:'נכשל',cancelled:'בוטל',skipped:'דולג',timed_out:'נכשל (זמן)'};
  function fmt(d){d=new Date(d);return d.toLocaleDateString('he-IL')+' '+d.toLocaleTimeString('he-IL',{hour:'2-digit',minute:'2-digit'});}

  function showPanel(){
    body.innerHTML='';
    body.appendChild(el('p',{style:'margin:0;color:#43536C'},'העדכון רץ אוטומטית כל יום בבוקר. כאן אפשר להריץ אותו מיד ולראות את הריצות האחרונות.'));
    var run=button('עדכון עכשיו',true);
    var status=el('p',{role:'status',style:'margin:0;min-height:1.4em;font-weight:500'});
    var list=el('ul',{style:'margin:0;padding:0 18px 0 0;color:#43536C;font-size:15px'});
    var out=button('יציאה',false);
    out.onclick=function(){localStorage.removeItem(KEY);sessionStorage.removeItem(KEY);token=null;clearInterval(poll);showLogin();};
    var row=el('div',{style:'display:flex;gap:10px;flex-wrap:wrap'}); row.appendChild(run); row.appendChild(out);
    body.appendChild(row); body.appendChild(status);
    body.appendChild(el('strong',{},'ריצות אחרונות')); body.appendChild(list);

    function load(){
      return gh('/actions/workflows/'+WF+'/runs?per_page=5').then(function(j){
        list.innerHTML='';
        var runs=(j&&j.workflow_runs)||[];
        if(!runs.length) list.appendChild(el('li',{},'עדיין אין ריצות.'));
        runs.forEach(function(r){
          var s=r.status==='completed'?(CONCL[r.conclusion]||r.conclusion):(STATUS[r.status]||r.status);
          var who=r.event==='schedule'?'אוטומטי':'ידני';
          var li=el('li',{}); var a=el('a',{href:r.html_url,target:'_blank',rel:'noopener'},fmt(r.created_at)+' · '+who+' · '+s);
          li.appendChild(a); list.appendChild(li);
        });
        return runs;
      }).catch(function(e){
        if(e.status===401){localStorage.removeItem(KEY);sessionStorage.removeItem(KEY);token=null;showLogin('הטוקן פג או בוטל. נא להזדהות מחדש.');}
        else status.textContent='לא הצלחתי לטעון את הריצות.';
        return [];
      });
    }
    load();

    run.onclick=function(){
      if(busy) return;
      busy=true; run.disabled=true; run.textContent='מפעילה…'; status.textContent='';
      var started=Date.now()-5000;
      gh('/actions/workflows/'+WF+'/dispatches',{method:'POST',body:JSON.stringify({ref:'main'})}).then(function(){
        status.textContent='העדכון התחיל. זה לוקח בערך דקה.';
        var tries=0; clearInterval(poll);
        poll=setInterval(function(){
          tries++;
          load().then(function(runs){
            var r=runs.filter(function(x){return new Date(x.created_at).getTime()>=started;})[0];
            if(r&&r.status==='completed'){
              clearInterval(poll); busy=false; run.disabled=false; run.textContent='עדכון עכשיו';
              status.textContent=r.conclusion==='success'?'העדכון הסתיים. מאמרים חדשים יופיעו באתר תוך כמה דקות.':'העדכון נכשל. אפשר ללחוץ על הריצה ברשימה כדי לראות למה.';
            } else if(tries>=36){
              clearInterval(poll); busy=false; run.disabled=false; run.textContent='עדכון עכשיו';
              status.textContent='העדכון עדיין רץ. אפשר לבדוק שוב מאוחר יותר.';
            }
          });
        },5000);
      }).catch(function(){
        busy=false; run.disabled=false; run.textContent='עדכון עכשיו';
        status.textContent='ההפעלה נכשלה. ייתכן שלטוקן אין הרשאת כתיבה ל-Actions.';
      });
    };
  }
})();
