const TrainerRules = (() => {
  const start = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';
  const files = 'abcdefgh';
  const names = 'pnbrqkPNBRQK';
  const knight = [[-2,-1],[-2,1],[-1,-2],[-1,2],[1,-2],[1,2],[2,-1],[2,1]];
  const diag = [[1,1],[-1,-1],[1,-1],[-1,1]];
  const axes = [[1,0],[0,1],[-1,0],[0,-1]];
  const around = [...axes,...diag];
  const color = piece => !piece ? '' : piece === piece.toUpperCase() ? 'w' : 'b';
  const other = c => c === 'w' ? 'b' : 'w';
  const sq = (x,y) => x >= 0 && x < 8 && y >= 0 && y < 8 ? 8*y+x : -1;
  const name = i => files[i%8]+(8-Math.floor(i/8));
  const idx = s => s && /^[a-h][1-8]$/.test(s) ? 8*(8-Number(s[1]))+files.indexOf(s[0]) : -1;
  const shift = (i,dx,dy) => sq(i%8+dx,Math.floor(i/8)+dy);
  function fromFen(fen) {
    const [placement,turn,rights='-',ep='-',half='0',full='1'] = fen.trim().split(/\s+/);
    const rows = placement.split('/').map(row=>row.replace(/[1-8]/g,n=>'.'.repeat(Number(n))));
    if(rows.length!==8 || rows.some(row=>row.length!==8 || /[^.prnbqkPRNBQK]/.test(row)) || !['w','b'].includes(turn)) throw Error('Проверьте расстановку и очередь хода.');
    const board = rows.join('').split('').map(p=>p==='.'?'':p);
    if(['K','k'].some(k=>board.filter(p=>p===k).length!==1)) throw Error('На доске нужен один король каждого цвета.');
    if(/[pP]/.test(rows[0]+rows[7])) throw Error('Пешка на крайней горизонтали должна превратиться в фигуру.');
    const pos = {board,turn,rights:rights.replace('-',''),ep:idx(ep),half:Number(half)||0,full:Number(full)||1};
    if(attacked(pos,board.indexOf(turn==='w'?'k':'K'),turn)) throw Error('Проверьте очередь хода: король другой стороны уже под шахом.');
    return pos;
  }
  function fen(p) {
    const rows = Array.from({length:8},(_,y)=>p.board.slice(y*8,y*8+8).map(v=>v||'.').join('').replace(/\.+/g,d=>String(d.length)));
    return [rows.join('/'),p.turn,p.rights||'-',p.ep<0?'-':name(p.ep),p.half,p.full].join(' ');
  }
  function attacked(p,target,by) {
    const expected = s => by==='w'?s.toUpperCase():s;
    for(const dx of [-1,1]) if(p.board[shift(target,dx,by==='w'?1:-1)]===expected('p')) return true;
    for(const [dx,dy] of knight) if(p.board[shift(target,dx,dy)]===expected('n')) return true;
    for(const [dx,dy] of around) {
      let i=shift(target,dx,dy);
      if(p.board[i]===expected('k')) return true;
      while(i>=0) {
        const piece=p.board[i];
        if(piece){if(piece===expected('q') || piece===expected(dx*dy?'b':'r')) return true;break;}
        i=shift(i,dx,dy);
      }
    }
    return false;
  }
  function pseudo(p) {
    const result=[];
    for(let from=0;from<64;from++){
      const piece=p.board[from]; if(color(piece)!==p.turn) continue;
      const type=piece.toLowerCase();
      function add(to,extra={}) {
        if(type==='p' && (to<8 || to>=56)) for(const promo of 'qrbn') result.push({from,to,promo,...extra});
        else result.push({from,to,...extra});
      }
      if(type==='p'){
        const dir=p.turn==='w'?-1:1;
        const one=shift(from,0,dir),two=shift(from,0,2*dir);
        if(one>=0 && !p.board[one]){
          add(one);
          if(Math.floor(from/8)===(p.turn==='w'?6:1) && !p.board[two]) add(two);
        }
        for(const dx of [-1,1]){
          const to=shift(from,dx,dir);
          if(to<0) continue;
          if(color(p.board[to])===other(p.turn)) add(to);
          else if(to===p.ep && !p.board[to] && p.board[to-dir*8]===(p.turn==='w'?'p':'P')) add(to,{ep:true});
        }
        continue;
      }
      const dirs=type==='n'?knight:type==='b'?diag:type==='r'?axes:around;
      for(const [dx,dy] of dirs) {
        let to=shift(from,dx,dy);
        while(to>=0 && color(p.board[to])!==p.turn) {
          add(to);
          if(p.board[to] || type==='n' || type==='k') break;
          to=shift(to,dx,dy);
        }
      }
      if(type==='k' && from===(p.turn==='w'?60:4) && !attacked(p,from,other(p.turn))){
        for(const direction of [1,-1]){
          const right=direction===1?'k':'q',rook=from+(direction===1?3:-4);
          if(!p.rights.includes(p.turn==='w'?right.toUpperCase():right) || p.board[rook] !== (p.turn==='w'?'R':'r')) continue;
          let clear=true;
          for(let i=from+direction;i!==rook;i+=direction) if(p.board[i]) clear=false;
          if(clear && !attacked(p,from+direction,other(p.turn))) add(from+2*direction,{castle:direction});
        }
      }
    }
    return result;
  }
  function apply(p,m) {
    const board=p.board.slice(),piece=board[m.from],victim=board[m.to];
    board[m.from]=''; board[m.to]=m.promo?(p.turn==='w'?m.promo.toUpperCase():m.promo):piece;
    if(m.ep) board[m.to+(p.turn==='w'?8:-8)]='';
    if(m.castle) {const r=m.from+(m.castle===1?3:-4);board[m.from+m.castle]=board[r];board[r]='';}
    let rights=p.rights;
    if(piece==='K') rights=rights.replace(/[KQ]/g,''); if(piece==='k') rights=rights.replace(/[kq]/g,'');
    for(const [i,c] of [[0,'q'],[7,'k'],[56,'Q'],[63,'K']]) if(m.from===i || m.to===i) rights=rights.replace(c,'');
    return {board,turn:other(p.turn),rights,ep:piece.toLowerCase()==='p' && Math.abs(m.from-m.to)===16?(m.from+m.to)/2:-1,half:piece.toLowerCase()==='p'||victim?0:p.half+1,full:p.full+(p.turn==='b'?1:0)};
  }
  const check=p=>attacked(p,p.board.indexOf(p.turn==='w'?'K':'k'),other(p.turn));
  const moves=p=>pseudo(p).filter(m=>{const n=apply(p,m);return !attacked(n,n.board.indexOf(p.turn==='w'?'K':'k'),n.turn);});
  const uci=m=>name(m.from)+name(m.to)+(m.promo||'');
  function san(p,m,legal=moves(p)){
    const type=p.board[m.from].toUpperCase(),capture=!!p.board[m.to] || m.ep;
    let text='';
    if(m.castle) text=m.castle===1?'O-O':'O-O-O';
    else {
      if(type!=='P'){
        text=type;
        const others=legal.filter(x=>x.from!==m.from && x.to===m.to && p.board[x.from]===p.board[m.from]);
        if(others.length) text+=others.every(x=>x.from%8!==m.from%8)?name(m.from)[0]:others.every(x=>Math.floor(x.from/8)!==Math.floor(m.from/8))?name(m.from)[1]:name(m.from);
      }else if(capture) text=name(m.from)[0];
      text+=(capture?'x':'')+name(m.to)+(m.promo?'='+m.promo.toUpperCase():'');
    }
    const next=apply(p,m);
    return text+(check(next)?moves(next).length?'+':'#':'');
  }
  function insufficient(p){
    const pieces=p.board.map((v,i)=>({t:v.toLowerCase(),i})).filter(x=>x.t && x.t!=='k');
    if(pieces.length===0 || pieces.length===1 && 'bn'.includes(pieces[0].t)) return true;
    return pieces.every(x=>x.t==='b') && new Set(pieces.map(x=>(x.i%8+Math.floor(x.i/8))%2)).size===1;
  }
  return {start,fromFen,fen,moves,apply,san,uci,check,insufficient,color,name,idx,other};
})();
