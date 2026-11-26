/* Experimental classical engine. All evaluation terms are in centipawns. */
globalThis.MasterEngine = (() => {
  const R = TrainerRules;
  const value = {p:100,n:315,b:330,r:505,q:930,k:0};
  const axes = [[1,0],[-1,0],[0,1],[0,-1]];
  const diagonals = [[1,1],[1,-1],[-1,1],[-1,-1]];
  const steps = {
    n:[[2,1],[2,-1],[-2,1],[-2,-1],[1,2],[1,-2],[-1,2],[-1,-2]],
    r:axes,b:diagonals,q:[...axes,...diagonals]
  };
  const rays = {};
  for (const [kind,directions] of Object.entries(steps)) {
    rays[kind] = Array.from({length:64}, (_,square) => directions.map(([dx,dy]) => {
      const result = [];
      let x = square%8+dx, y = (square>>3)+dy;
      while (x>=0 && x<8 && y>=0 && y<8) {
        result.push(8*y+x);
        if (kind==='n') break;
        x+=dx; y+=dy;
      }
      return result;
    }));
  }
  const centrality = Array.from({length:64}, (_,s) => 7-Math.abs(s%8-3.5)-Math.abs((s>>3)-3.5));
  function near(a,b) { return Math.max(Math.abs((a>>3)-(b>>3)), Math.abs(a%8-b%8))<=1; }
  function evaluate(pos,profile) {
    const b=pos.board, tactical=profile==='hikaru';
    const kings=[b.indexOf('K'),b.indexOf('k')], pawns=[[],[]];
    let phase=0, whiteScore=0;
    for(let i=0;i<64;i++) {
      const piece=b[i]; if(!piece) continue;
      const side=piece===piece.toUpperCase()?0:1, type=piece.toLowerCase();
      if(type==='p') pawns[side].push(i);
      if(type==='n'||type==='b') phase++;
      if(type==='r') phase+=2;
      if(type==='q') phase+=4;
    }
    const endgame=1-Math.min(24,phase)/24;
    for(let i=0;i<64;i++) {
      const piece=b[i]; if(!piece) continue;
      const side=piece===piece.toUpperCase()?0:1, type=piece.toLowerCase();
      const row=i>>3, file=i%8, advance=side?row:7-row;
      let score=value[type];
      if(type==='k') {
        score+=centrality[i]*(endgame*(tactical?6:11)-(1-endgame)*7);
        if(advance===0 && [2,6].includes(file)) score+=29*(1-endgame);
      } else if(type==='p') {
        score+=advance*3+centrality[i]*2;
        let passed=true;
        for(const opponent of pawns[1-side]) {
          if(Math.abs(opponent%8-file)<=1 && (side?(opponent>>3)>row:(opponent>>3)<row)) {passed=false; break;}
        }
        if(passed) score+=advance*advance*(tactical?1.35:2.6)*(0.5+endgame);
        if(pawns[side].some(j=>j!==i && j%8===file)) score-=12;
      } else {
        if(type==='n'||type==='b') score+=centrality[i]*(type==='n'?7:4)+(advance>0?12:0);
        if(type==='r' && !pawns[side].some(j=>j%8===file)) score+=17;
        let mobility=0, pressure=0;
        for(const ray of rays[type][i]) {
          for(const j of ray) {
            if(near(j,kings[1-side])) pressure++;
            if(!b[j] || (b[j]===b[j].toUpperCase())!==(!side)) mobility++;
            if(b[j]) break;
          }
        }
        score+=mobility*(tactical?2.8:1.5)+pressure*(tactical?11:3)*(1-endgame*0.7);
      }
      whiteScore+=side?-score:score;
    }
    return Math.round((pos.turn==='w'?whiteScore:-whiteScore)+5);
  }
  const mate=30000;
  function search(pos,profile='magnus',ms=1000) {
    const now=()=>performance.now();
    const deadline=now()+Math.max(25,Math.min(Number(ms)||1000,30000));
    const expired={}, table=new Map();
    let nodes=0;
    const pkey=p=>p.board.map(s=>s||'.').join('')+p.turn+p.rights+':'+p.ep+':'+p.half;
    const tactical=(p,m)=>Boolean(p.board[m.to]||m.ep||m.promo);
    function ordered(p,moves,preferred='') {
      return moves.map(m=>{
        const victim=m.ep?'p':p.board[m.to].toLowerCase(), attacker=p.board[m.from].toLowerCase();
        const priority=(R.uci(m)===preferred?1e6:0)+(m.promo?2e4+value[m.promo]:0)
          +(victim?1e4+12*value[victim]-value[attacker]:0)+(m.castle?300:0)
          +centrality[m.to]-centrality[m.from];
        return {m,priority};
      }).sort((a,b)=>b.priority-a.priority).map(x=>x.m);
    }
    function visit(p,depth,alpha,beta,ply,quietDepth) {
      if((++nodes&31)===0 && now()>=deadline) throw expired;
      const qsearch=depth<=0;
      const key=qsearch?'':pkey(p);
      const entry=table.get(key);
      if(entry && entry.depth>=depth && Math.abs(entry.score)<mate-128) {
        if(entry.flag==='exact' || (entry.flag==='lower' && entry.score>=beta) || (entry.flag==='upper' && entry.score<=alpha)) return entry;
      }
      const checked=R.check(p);
      let candidates=R.moves(p);
      if(!candidates.length) return {score:checked?-mate+ply:0,pv:[]};
      if(p.half>=100 || R.insufficient(p)) return {score:0,pv:[]};
      let best=-Infinity, pv=[];
      if(qsearch) {
        if(!checked || quietDepth>=7) {
          best=evaluate(p,profile);
          if(quietDepth>=7 || best>=beta) return {score:best,pv};
          alpha=Math.max(alpha,best);
        }
        if(!checked) candidates=candidates.filter(m=>tactical(p,m));
      }
      const originalAlpha=alpha;
      for(const m of ordered(p,candidates,entry?.pv[0])) {
        const child=visit(R.apply(p,m),depth-1,-beta,-alpha,ply+1,qsearch?quietDepth+1:0);
        const score=-child.score;
        if(score>best) {best=score; pv=[R.uci(m),...child.pv];}
        alpha=Math.max(alpha,best);
        if(alpha>=beta) break;
      }
      const result={score:best,pv};
      if(!qsearch) table.set(key,{...result,depth,flag:best<=originalAlpha?'upper':best>=beta?'lower':'exact'});
      return result;
    }
    const legal=R.moves(pos);
    if(!legal.length || pos.half>=100 || R.insufficient(pos)) return {move:null,pv:[],depth:0,score:!legal.length && R.check(pos)?-mate:0,nodes};
    let move=ordered(pos,legal)[0], pv=[R.uci(move)], score=evaluate(pos,profile), depth=0;
    for(let target=1;target<=20;target++) {
      try {
        const iteration=visit(pos,target,-Infinity,Infinity,0,0);
        pv=iteration.pv; score=iteration.score; depth=target;
        move=legal.find(m=>R.uci(m)===pv[0]);
        if(Math.abs(score)>=mate-128 || now()>=deadline) break;
      } catch(error) {if(error!==expired) throw error;break;}
    }
    return {move,pv,depth,score,nodes};
  }
  return {search,evaluate};
})();
