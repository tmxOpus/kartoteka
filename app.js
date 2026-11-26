(() => {
 const R=TrainerRules,$=id=>document.getElementById(id),lessons=window.LESSONS;
 const glyph={k:'♚',q:'♛',r:'♜',b:'♝',n:'♞',p:'♟'},names={k:'король',q:'ферзь',r:'ладья',b:'слон',n:'конь',p:'пешка'};
 let pos,player,flipped,history,selected,best,worker,profile='magnus',lesson=null,step=0,finished,legal;
 const workerURL=URL.createObjectURL(new Blob([$('rulesSource').textContent,'\n',$('engineSource').textContent,'\nonmessage=e=>postMessage(MasterEngine.search(e.data.pos,e.data.profile,1200));'],{type:'text/javascript'}));
 function stop(){if(worker)worker.terminate();worker=null;}
 function start(fen,side,study=null){
   stop();$('solution').hidden=true;lesson=study;step=0;history=[];pos=R.fromFen(fen);player=side;flipped=side==='b';$('side').value=side;selected=-1;best=null;
   $('tutor').textContent=study?study.title:'Подсказка тренера';$('advice').textContent=study?study.question:'Выберите фигуру. Светлые точки покажут доступные поля.';$('variation').textContent='';render();
   if(!lesson&&pos.turn!==player&&!finished) search(false);
 }
 function render(){
   legal=R.moves(pos);let repeat=history.filter(s=>R.fen(s.pos).split(' ').slice(0,4).join(' ')===R.fen(pos).split(' ').slice(0,4).join(' ')).length;
   finished=!legal.length?(R.check(pos)?'Мат. Победа '+(pos.turn==='w'?'чёрных':'белых'):'Пат. Ничья'):R.insufficient(pos)?'Ничья. Недостаточно материала':pos.half>=100?'Ничья по правилу 50 ходов':repeat>=2?'Ничья при повторении позиции':'';
   $('status').textContent=finished||(lesson?'Упражнение · ':'')+(pos.turn==='w'?'Ход белых':'Ход чёрных')+(R.check(pos)?' · шах':'');
   $('undo').disabled=!history.length;$('hint').disabled=!!finished||!!worker;
   $('history').textContent=history.map((s,i)=>(s.pos.turn==='w'?s.pos.full+'. ':!i?s.pos.full+'… ':'')+s.san).join(' ')||'Первые ходы появятся здесь.';
   $('board').replaceChildren();const last=history.at(-1)?.move;
   for(let j=0;j<64;j++){
     let i=flipped?63-j:j,p=pos.board[i],s=R.name(i),el=document.createElement('button');
     el.className='sq '+((i%8+(i>>3))%2?'dark':'light');if(last&&[last.from,last.to].includes(i))el.classList.add('last');
     if(i===selected)el.classList.add('active');if(best&&[best.from,best.to].includes(i))el.classList.add('recommend');
     if(legal.some(m=>m.from===selected&&m.to===i))el.classList.add('legal');
     el.setAttribute('aria-label',s+(p?' '+names[p.toLowerCase()]:''));
     if(p){let fig=document.createElement('span');fig.className='pc '+(R.color(p)==='w'?'white':'black');fig.textContent=glyph[p.toLowerCase()]+'\uFE0E';el.append(fig);}
     for(const [show,cl,t] of [[j%8===0,'rank',s[1]],[j>=56,'file',s[0]]])if(show){let tag=document.createElement('span');tag.className=cl;tag.textContent=t;el.append(tag);}
     el.onclick=()=>click(i);$('board').append(el);
   }
 }
 function take(m){history.push({pos,move:m,san:R.san(pos,m,legal)});pos=R.apply(pos,m);selected=-1;best=null;render();}
 function variation(tokens){let p=pos,out=[];for(const t of tokens){let l=R.moves(p),m=l.find(x=>R.uci(x)===t);if(!m)break;out.push((p.turn==='w'?p.full+'. ':!out.length?p.full+'… ':'')+R.san(p,m,l));p=R.apply(p,m);}return out.join(' ');}
 function search(hint){
   if(finished)return;stop();const w=new Worker(workerURL);worker=w;render();$('advice').textContent='Движок рассчитывает варианты…';
   w.onerror=()=>{if(worker!==w)return;stop();$('advice').textContent='Расчёт прервался. Нажмите «Показать ход», чтобы повторить.';render();};
   w.onmessage=e=>{if(w!==worker)return;stop();let r=e.data,m=legal.find(x=>r.move&&R.uci(x)===R.uci(r.move));if(!m){render();return;}
    let line=variation(r.pv);if(hint){best=m;$('advice').textContent='Предложение движка: '+names[pos.board[m.from].toLowerCase()]+' с '+R.name(m.from)+' на '+R.name(m.to)+'.';}
    else{let notation=R.san(pos,m,legal);take(m);$('advice').textContent='Движок сыграл '+notation+'. '+(finished||'Ваш ход.');}
    $('variation').textContent='Расчёт: '+line+' · глубина '+r.depth;render();};
   w.postMessage({pos,profile});
 }
 function click(i){
   if(finished||pos.turn!==player)return;let options=legal.filter(m=>m.from===selected&&m.to===i);
   if(!options.length){selected=selected!==i&&R.color(pos.board[i])===player?i:-1;render();return;}
   let m=options[0];if(options.length>1){let prom=prompt('Выберите фигуру: Q, R, B или N','Q');m=options.find(x=>x.promo===prom?.toLowerCase());if(!m)return;}
   if(lesson){
     if(R.uci(m)!==lesson.line[step]){$('advice').textContent='Это допустимый ход. В авторском разборе рассматривается другая идея. '+lesson.hint;selected=-1;best=null;render();return;}
     let note=lesson.explanation;take(m);step++;if(step<lesson.line.length){let reply=legal.find(x=>R.uci(x)===lesson.line[step]);if(reply){take(reply);step++;}}
     if(step>=lesson.line.length){lesson=null;$('solution').textContent=note;$('solution').hidden=false;$('tutor').textContent='Вариант разобран';$('advice').textContent=note;$('variation').textContent=finished||'Продолжите партию из получившейся позиции.';if(!finished&&pos.turn!==player)search(false);}
     else{$('advice').textContent='Верно. Ответ соперника уже на доске. Найдите продолжение.';$('variation').textContent='';}render();return;
   }
   stop();take(m);$('variation').textContent='';if(!finished)search(false);else $('advice').textContent=finished;
 }
 function drill(l){view(false);start(l.fen,R.fromFen(l.fen).turn,l);window.scrollTo(0,0);}
 function view(read){$('lab').hidden=read;$('guide').hidden=!read;document.querySelectorAll('nav button').forEach((b,i)=>b.setAttribute('aria-pressed',String(i===Number(read))));}
 function changeProfile(b){profile=b.dataset.profile;document.querySelectorAll('[data-profile]').forEach(x=>x.setAttribute('aria-pressed',String(b===x)));$('styletext').textContent=profile==='magnus'?'Выше ценит активность короля в эндшпиле и продвижение проходных пешек.':'Выше ценит подвижность фигур и давление на поля у короля соперника.';if(worker){stop();render();if(!lesson&&player!==pos.turn)search(false);}}
 document.querySelectorAll('[data-profile]').forEach(b=>b.onclick=()=>changeProfile(b));changeProfile(document.querySelector('[data-profile]'));
 $('hint').onclick=()=>{if(lesson){best=legal.find(m=>R.uci(m)===lesson.line[step]);$('advice').textContent=step===0?lesson.hint:'Найдите ход между выделенными полями.';render();}else search(player===pos.turn);};
 $('new').onclick=()=>start(R.start,$('side').value);$('side').onchange=$('new').onclick;$('flip').onclick=()=>{flipped=!flipped;render();};
 $('undo').onclick=()=>{if(lesson){drill(lesson);return;}stop();do{let s=history.pop();if(s)pos=s.pos;}while(history.length&&pos.turn!==player);selected=-1;best=null;$('variation').textContent='';$('advice').textContent='Попробуйте другой ход.';render();if(pos.turn!==player&&!finished)search(false);};
 $('photo').onclick=()=>window.openPhoto(f=>{let p=R.fromFen(f);start(f,p.turn);if(!finished)search(true);return true;});
 document.querySelectorAll('nav button').forEach((b,i)=>b.onclick=()=>view(!!i));$('print').onclick=()=>window.print();
 $('reading').innerHTML=window.GUIDE;
 for(const l of lessons){let b=document.createElement('button'),small=document.createElement('small');b.textContent=l.title;small.textContent=l.game;b.append(small);b.onclick=()=>drill(l);$('drills').append(b);}
 const heading=document.createElement('h2');heading.textContent='Практикум на доске';$('reading').append(heading);
 for(const l of lessons){let h=document.createElement('h3'),q=document.createElement('p'),p=document.createElement('p'),det=document.createElement('details'),sum=document.createElement('summary'),sol=document.createElement('p'),b=document.createElement('button'),link=document.createElement('a');h.textContent=l.game;q.textContent=l.question;p.textContent=l.practice;sum.textContent='Проверить решение';sol.textContent=l.explanation;det.append(sum,sol);b.textContent='Решить на доске';b.onclick=()=>drill(l);link.href=l.url;link.textContent=l.source;link.target='_blank';link.rel='noopener';let refs=document.createElement('p');refs.append(link);$('reading').append(h,q,p,det,b,refs);}
 let draft,orientation,tool,origin;
 const dialog=$('editor'),palette=$('palette');
 function chooseTool(value){
   tool=value;origin=-1;
   for(const b of palette.children)b.setAttribute('aria-pressed',String(b.value===tool));
   paintEditor();
 }
 for(const value of [...'KQRBNPkqrbnp','move','erase']){
   const b=document.createElement('button');b.value=value;
   if(value.length===1){
     b.className='token';b.textContent='♔♕♖♗♘♙♚♛♜♝♞♟'['KQRBNPkqrbnp'.indexOf(value)]+'\uFE0E';
     b.title=(R.color(value)==='w'?'Белые: ':'Чёрные: ')+names[value.toLowerCase()];b.setAttribute('aria-label',b.title);
   }else b.textContent=value==='move'?'Переместить':'Убрать';
   b.onclick=()=>chooseTool(value);palette.append(b);
 }
 function paintEditor(){
   $('editboard').replaceChildren();
   for(let j=0;j<64;j++){
     const i=orientation?63-j:j,p=draft.board[i],coord=R.name(i),b=document.createElement('button');
     b.className='sq '+((i%8+(i>>3))%2?'dark':'light')+(origin===i?' active':'');
     b.setAttribute('aria-label',coord+' '+(p?names[p.toLowerCase()]:'пусто'));
     if(p){const icon=document.createElement('span');icon.className='pc '+(R.color(p)==='w'?'white':'black');icon.textContent=glyph[p.toLowerCase()]+'\uFE0E';b.append(icon);}
     for(const [show,cl,t] of [[j%8===0,'rank',coord[1]],[j>=56,'file',coord[0]]])if(show){const tag=document.createElement('span');tag.className=cl;tag.textContent=t;b.append(tag);}
     b.onclick=()=>{
       $('editerror').textContent='';
       if(tool==='move'){
         if(origin<0){if(p)origin=i;}
         else{if(origin!==i){draft.board[i]=draft.board[origin];draft.board[origin]='';}origin=-1;}
       }else draft.board[i]=tool==='erase'?'':tool;
       paintEditor();
     };$('editboard').append(b);
   }
 }
 $('edit').onclick=()=>{
   stop();draft={...pos,board:[...pos.board]};orientation=flipped;$('turnEdit').value=pos.turn;$('editerror').textContent='';chooseTool('move');dialog.showModal();
 };
 dialog.addEventListener('close',()=>{if(!lesson&&!finished&&player!==pos.turn&&!worker)search(false);else render();});
 $('rotateEdit').onclick=()=>{orientation=!orientation;paintEditor();};
 $('clearEdit').onclick=()=>{draft.board.fill('');origin=-1;$('editerror').textContent='';paintEditor();};
 $('applyEdit').onclick=()=>{
   draft.turn=$('turnEdit').value;
   if(draft.board.join('|')!==pos.board.join('|')||draft.turn!==pos.turn){draft.rights='';draft.ep=-1;draft.half=0;draft.full=1;}
   try{const fen=R.fen(draft);R.fromFen(fen);start(fen,draft.turn);flipped=orientation;render();dialog.close();}
   catch(err){$('editerror').textContent=err.message;}
 };

 start(R.start,'w');
})();
