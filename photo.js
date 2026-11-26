// Board photos stay on the device. The user confirms the reconstructed position.
(() => {
  const letters = 'KQRBNPkqrbnp';
  const glyphs = '♔♕♖♗♘♙♚♛♜♝♞♟';
  const names = ['Король','Ферзь','Ладья','Слон','Конь','Пешка'];
  const glyph = p => glyphs[letters.indexOf(p)] || '';
  const canvas = (w,h=w) => { const c=document.createElement('canvas'); c.width=w; c.height=h; return c };
  const distance=(a,b)=>Math.hypot(a[0]-b[0],a[1]-b[1],a[2]-b[2]);
  // Convert a cell into a centered silhouette, second channel and brightness.
  function signature(data,n) {
    const corners=[];
    for(const y of [2,3,n-4,n-3]) for(const x of [3,4,n-5,n-4]) {
      const k=(y*n+x)*4; corners.push([...data.slice(k,k+3)]);
    }
    const bg=[0,1,2].map(c=>corners.map(v=>v[c]).sort((a,b)=>a-b)[8]);
    const lum=(r,g,b)=>r*.299+g*.587+b*.114;
    const pix=new Uint8Array(n*n), light=new Float32Array(n*n);
    let x0=n,y0=n,x1=0,y1=0,count=0,total=0;
    for(let y=2;y<n-2;y++) for(let x=2;x<n-2;x++) {
      const i=y*n+x,k=4*i, r=data[k],g=data[k+1],b=data[k+2];
      if(distance([r,g,b],bg)<47) continue;
      pix[i]=1; light[i]=lum(r,g,b)/255; count++;total+=light[i];
      x0=Math.min(x0,x);y0=Math.min(y0,y);x1=Math.max(x1,x);y1=Math.max(y1,y);
    }
    const shape=[],tones=[];
    for(let j=0;j<18;j++)for(let i=0;i<18;i++){
      const x=x0+Math.floor((i+.5)*(x1-x0+1)/18),y=y0+Math.floor((j+.5)*(y1-y0+1)/18);
      shape.push(pix[y*n+x]||0);tones.push(light[y*n+x]||0);
    }
    return {shape,tones,coverage:count/(n*n),height:(y1-y0+1)/n,width:(x1-x0+1)/n,brightness:count?total/count:0};
  }
  let refs;
  function templates(){
    if(refs)return refs;
    refs=[];
    const c=canvas(48),ctx=c.getContext('2d',{willReadFrequently:true});
    for(const font of ['Georgia','DejaVu Sans','Arial Unicode MS','serif']) for(const p of letters){
      const upper=p===p.toUpperCase();
      for (const solid of [true,false]){
        ctx.fillStyle='#a2ae93';ctx.fillRect(0,0,48,48);
        ctx.font='43px '+font;ctx.textAlign='center';ctx.textBaseline='middle';
        const symbol=glyph(solid?p.toLowerCase():p);
        ctx.lineWidth=1.8;ctx.strokeStyle='#262823';ctx.strokeText(symbol,24,25);
        ctx.fillStyle=upper?'#f4f0df':'#252822';ctx.fillText(symbol,24,25);
        refs.push([p,signature(ctx.getImageData(0,0,48,48).data,48)]);
      }
    }
    return refs;
  }
  function classify(s){
    if(s.coverage<.046)return '';
    let best=Infinity,result='';
    for(const [piece,r] of templates()){
      let sum=0;
      for(let i=0;i<s.shape.length;i++)sum+=Math.abs(s.shape[i]-r.shape[i])+.30*Math.abs(s.tones[i]-r.tones[i]);
      const score=sum/s.shape.length+.36*Math.abs(s.height-r.height)+.24*Math.abs(s.width-r.width)+.38*Math.abs(s.brightness-r.brightness);
      if(score<best){best=score;result=piece;}
    }
    return result;
  }
  // Estimate an axis-aligned board by testing the alternating colours near cell corners.
  function guess(c){
    const ctx=c.getContext('2d',{willReadFrequently:true}),{data}=ctx.getImageData(0,0,c.width,c.height);
    const w=c.width,h=c.height,m=Math.min(w,h);
    const at=(x,y,k)=>data[4*(Math.min(h-1,Math.floor(y))*w+Math.min(w-1,Math.floor(x)))+k];
    let best=-1,box=[0,0,m];
    function test(x,y,size){
      const cell=size/8, cols=[[],[]];
      for(let row=0;row<8;row++)for(let col=0;col<8;col++){
        for(const offset of [.115,.885]){
          const xx=x+(col+offset)*cell, yy=y+(row+offset)*cell;
          cols[(row+col)%2].push([at(xx,yy,0),at(xx,yy,1),at(xx,yy,2)]);
        }
      }
      const med=cols.map(g=>[0,1,2].map(k=>g.map(v=>v[k]).sort((a,b)=>a-b)[32]));
      const contrast=distance(...med);
      const error=cols.reduce((a,g,i)=>a+g.reduce((b,v)=>b+Math.min(contrast, distance(v,med[i])),0),0)/128;
      const score=(contrast-2.8*error)*(.7+.3*size/m);
      if(score>best){best=score;box=[x,y,size];}
    }
    for(let f=1;f>=.35;f-=.045){
      const s=m*f,step=Math.max(4,s/12);
      for(let y=0;y<h-s+step;y+=step) for(let x=0;x<w-s+step;x+=step)test(Math.min(x,w-s),Math.min(y,h-s),s);
    }
    const [px,py,ps]=box;
    for(let ds=-.055;ds<=.055;ds+=.012)for(let ox=-.07;ox<=.07;ox+=.02)for(let oy=-.07;oy<=.07;oy+=.02){
      const size=Math.min(m,ps*(1+ds));
      test(Math.min(w-size,Math.max(0,px+ox*ps)),Math.min(h-size,Math.max(0,py+oy*ps)),size);
    }
    const [x,y,s]=box;
    return [[x,y],[x+s,y],[x+s,y+s],[x,y+s]];
  }
  function scan(source,pts){
    const [a,b,c,d]=pts,dx=b[0]-c[0],dy=b[1]-c[1],ex=d[0]-c[0],ey=d[1]-c[1];
    const fx=a[0]-b[0]+c[0]-d[0],fy=a[1]-b[1]+c[1]-d[1],det=dx*ey-ex*dy;
    if(Math.abs(det)<1)throw Error('Проверь углы доски.');
    const g=(fx*ey-ex*fy)/det,h=(dx*fy-fx*dy)/det;
    const data=source.getContext('2d').getImageData(0,0,source.width,source.height).data;
    const result=[],n=40;
    for(let row=0;row<8;row++)for(let col=0;col<8;col++){
      const patch=new Uint8ClampedArray(n*n*4);
      for(let j=0;j<n;j++)for(let i=0;i<n;i++){
        const u=(col+(i+.5)/n)/8,v=(row+(j+.5)/n)/8,z=g*u+h*v+1;
        const x=Math.round(((b[0]-a[0]+g*b[0])*u+(d[0]-a[0]+h*d[0])*v+a[0])/z);
        const y=Math.round(((b[1]-a[1]+g*b[1])*u+(d[1]-a[1]+h*d[1])*v+a[1])/z);
        const k=4*(Math.max(0,Math.min(source.height-1,y))*source.width+Math.max(0,Math.min(source.width-1,x)));
        const t=4*(j*n+i); patch[t]=data[k];patch[t+1]=data[k+1];patch[t+2]=data[k+2];
      }
      result.push(classify(signature(patch,n)));
    }
    return result;
  }
  window.openPhoto=function(onFen){
    const dialog=document.createElement('dialog');
    dialog.style.cssText='width:min(900px,94vw);max-height:90dvh;box-sizing:border-box;padding:clamp(16px,3vw,30px);border:1px solid #66776b;border-radius:18px;background:#18231e;color:#f5f5e9;font:16px system-ui;color-scheme:dark';
    dialog.innerHTML=`<style>
    .pc-header,.pc-actions,.pc-line,.pc-tools{display:flex;gap:9px;flex-wrap:wrap;align-items:center}.pc-header{justify-content:space-between}.pc-header h2{margin:0;font:600 28px Georgia,serif}.pc-meta{color:#c6d0c6;line-height:1.5}.pc-body{display:grid;grid-template-columns:1fr 1fr;gap:20px;align-items:start}.pc-photo{width:100%;height:auto;max-height:330px;object-fit:contain;background:#101713;cursor:crosshair}.pc-grid{display:grid;grid-template-columns:repeat(8,1fr);aspect-ratio:1}.pc-grid button{width:100%;height:100%;font:clamp(16px,4vw,38px)/1 Georgia,serif;color:#18221d;border:0;border-radius:0;padding:0}.pc-tools{margin:9px 0;gap:4px}.pc-tools button{font:23px/1 Georgia;padding:4px;min-width:29px}.pc-dialog button:not(.pc-square),.pc-dialog select,.pc-dialog input[type=file]{font-family:inherit;background:#2c3c32;color:#f1f2e4;border:1px solid #5b6d60;border-radius:7px;padding:7px 10px;cursor:pointer}.pc-actions{margin-top:16px}.pc-dialog .pc-go{background:#cfeb9b!important;color:#1b2920!important}.pc-dialog [aria-pressed=true]{outline:2px solid #d6edab}.pc-dialog [hidden]{display:none!important}.pc-close{font-size:19px}.pc-err{color:#ffce9e}@media(max-width:620px){.pc-body{grid-template-columns:1fr}.pc-photo{max-height:230px}.pc-grid{max-width:330px}.pc-grid button{font-size:28px}}
    </style><div class="pc-dialog"><div class="pc-header"><h2>Позиция с фото</h2><button class="pc-close" aria-label="Закрыть">×</button></div><p class="pc-meta">Выбери снимок доски или скриншот партии. После распознавания можно исправить любую клетку.</p><input type="file" accept="image/*" aria-label="Загрузить фото доски"><p role="status" class="pc-status"></p><section hidden><div class="pc-body"><div><canvas class="pc-photo"></canvas><p class="pc-meta pc-instr"></p><button class="pc-corners">Указать углы</button></div><div><div class="pc-grid"></div><div class="pc-tools"></div><p class="pc-meta">Для исправления выбери фигуру и нажми на клетку.</p></div></div><div class="pc-line"><label>Снизу <select class="pc-orient"><option value="w">Белые</option><option value="b">Чёрные</option></select></label><label>Ход <select class="pc-turn"><option value="w">Белых</option><option value="b">Чёрных</option></select></label></div><details><summary>Рокировка и взятие на проходе</summary><div class="pc-line pc-rights"></div><label>Поле взятия на проходе <input class="pc-ep" maxlength="2" size="3" placeholder="—"></label></details><div class="pc-actions"><button class="pc-go">Разобрать позицию</button></div><p class="pc-err" role="alert"></p></section></div>`;
    document.body.append(dialog);dialog.showModal();
    const q=s=>dialog.querySelector(s);
    dialog.addEventListener('close',()=>dialog.remove(),{once:true});q('.pc-close').onclick=()=>dialog.close();
    let src,pts=[],mark=false,pieces=[],brush='P',loadId=0;
    const photo=q('.pc-photo'),section=q('section'),status=q('.pc-status'),err=q('.pc-err');
    const draw=()=>{photo.width=src.width;photo.height=src.height;const ctx=photo.getContext('2d');ctx.drawImage(src,0,0);
      if(!pts.length)return;ctx.strokeStyle='#ffbd40';ctx.fillStyle='#ffbd40';ctx.lineWidth=Math.max(2,src.width/210);ctx.beginPath();pts.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));if(pts.length===4)ctx.closePath();ctx.stroke();for(const [x,y] of pts){ctx.beginPath();ctx.arc(x,y,ctx.lineWidth*1.65,0,7);ctx.fill();}};
    const label=p=>p?(p===p.toUpperCase()?'Белые':'Чёрные')+' · '+names[letters.indexOf(p)%6]:'Очистить клетку';
    const render=()=>{const grid=q('.pc-grid');grid.replaceChildren();pieces.forEach((p,i)=>{const b=document.createElement('button'),n=q('.pc-orient').value==='w'?i:63-i;
      b.className='pc-square';b.style.background=((i%8+Math.floor(i/8))%2)?'#839a83':'#e4e9d3';b.textContent=glyph(p);b.title='abcdefgh'[n%8]+(8-Math.floor(n/8))+' · '+(p?label(p):'Пусто');b.setAttribute('aria-label',b.title);b.onclick=()=>{pieces[i]=brush;err.textContent='';render()};grid.append(b);});};
    for(const p of [...letters,'']){const b=document.createElement('button');b.textContent=glyph(p)||'×';b.title=label(p);b.setAttribute('aria-label',b.title);b.setAttribute('aria-pressed',p===brush);b.onclick=()=>{brush=p;q('.pc-tools').querySelectorAll('button').forEach(x=>x.setAttribute('aria-pressed',x===b))};q('.pc-tools').append(b);}
    for(const [i,k] of [...'KQkq'].entries()){const l=document.createElement('label'),cb=document.createElement('input');cb.type='checkbox';cb.value=k;l.append(cb,['Белые O-O','Белые O-O-O','Чёрные O-O','Чёрные O-O-O'][i]);q('.pc-rights').append(l);}
    const recognize=()=>{try{pieces=scan(src,pts);render();status.textContent='Проверь расстановку и укажи, чей ход.';q('.pc-instr').textContent='Рамка должна проходить по четырём углам игрового поля.';}catch(e){status.textContent=e.message}};
    q('input[type=file]').onchange=async e=>{const f=e.target.files[0];if(!f)return;const id=++loadId;section.hidden=true;status.textContent='Распознаю позицию…';err.textContent='';const url=URL.createObjectURL(f);try{const img=new Image();img.src=url;await img.decode();if(id!==loadId||!dialog.open)return;const k=Math.min(1,850/Math.max(img.width,img.height));src=canvas(Math.max(1,Math.round(img.width*k)),Math.max(1,Math.round(img.height*k)));src.getContext('2d',{willReadFrequently:true}).drawImage(img,0,0,src.width,src.height);
      const factor=Math.min(1,280/Math.max(src.width,src.height)),thumb=canvas(Math.max(1,Math.round(src.width*factor)),Math.max(1,Math.round(src.height*factor)));thumb.getContext('2d').drawImage(src,0,0,thumb.width,thumb.height);
      pts=guess(thumb).map(([x,y])=>[x*src.width/thumb.width,y*src.height/thumb.height]);mark=false;section.hidden=false;draw();recognize();
    }catch{status.textContent='Не удалось открыть фото. Попробуй PNG или JPEG.'}finally{URL.revokeObjectURL(url)}};
    q('.pc-corners').onclick=()=>{mark=true;pts=[];draw();q('.pc-instr').textContent='Нажми углы по порядку: верхний левый, верхний правый, нижний правый, нижний левый.';};
    photo.onclick=e=>{if(!mark)return;const r=photo.getBoundingClientRect(),scale=Math.min(r.width/src.width,r.height/src.height);const x=(e.clientX-r.left-(r.width-src.width*scale)/2)/scale,y=(e.clientY-r.top-(r.height-src.height*scale)/2)/scale;if(x<0||y<0||x>src.width||y>src.height)return;pts.push([x,y]);draw();if(pts.length===4){mark=false;recognize();}};
    q('.pc-orient').onchange=render;
    q('.pc-go').onclick=()=>{const arr=q('.pc-orient').value==='w'?[...pieces]:[...pieces].reverse();
      if(mark||arr.length!==64){err.textContent='Сначала укажи все четыре угла доски.';return;}
      if(['K','k'].some(k=>arr.filter(p=>p===k).length!==1)){err.textContent='На доске должен быть один белый и один чёрный король. Исправь расстановку.';return;}
      if([...arr.slice(0,8),...arr.slice(56)].some(p=>p.toLowerCase()==='p')){err.textContent='Пешка не может стоять на первой или восьмой горизонтали.';return;}
      const wk=arr.indexOf('K'),bk=arr.indexOf('k');if(Math.abs(wk%8-bk%8)<=1&&Math.abs((wk>>3)-(bk>>3))<=1){err.textContent='Короли не могут стоять на соседних клетках.';return;}
      const rows=Array.from({length:8},(_,r)=>arr.slice(8*r,8*r+8).map(p=>p||'1').join('').replace(/1+/g,m=>m.length));
      const turn=q('.pc-turn').value,rights=[...q('.pc-rights').querySelectorAll(':checked')].map(c=>c.value).join('')||'-',ep=q('.pc-ep').value.trim().toLowerCase()||'-';
      if(ep!=='-'&&!new RegExp('^[a-h]'+(turn==='w'?'6':'3')+'$').test(ep)){err.textContent='Проверь поле для взятия на проходе.';return;}
      try{const result=onFen([rows.join('/'),turn,rights,ep,'0','1'].join(' '));if(result===false)throw Error();dialog.close();}catch{err.textContent='Позиция недопустима. Проверь фигуры, рокировку и очередь хода.';}
    };
  };
})();
