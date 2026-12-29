// Run after Jekyll build. Integrate circuit evolution and check graph/energy interpretations.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const close = (a,b,tol=1e-8) => assert(Math.abs(a-b)<=tol*Math.max(Math.abs(a),Math.abs(b),1e-300),`${a} != ${b}`);
const round = (x,s) => assert.equal(x.toPrecision(2),s);
// Numerical circuit model: resistor voltage sets current, independent of exponential formula.
for(const [R,C,Vs] of [[1e5,1e-4,8],[47e3,220e-6,6],[10e3,470e-6,12]]) {
  for(const charging of [false,true]) {
    const duration=5*R*C, n=20000, dt=duration/n;
    let V=charging?0:Vs, moved=0, heat=0;
    const rate=v=>(charging?Vs-v:-v)/(R*C);
    for(let j=0;j<n;j++) {
      const k1=rate(V),k2=rate(V+k1*dt/2),k3=rate(V+k2*dt/2),k4=rate(V+k3*dt);
      const next=V+dt*(k1+2*k2+2*k3+k4)/6;
      const mid=(V+next)/2, I=(charging?Vs-mid:mid)/R;
      moved+=Math.abs(C*(next-V)); heat+=I*I*R*dt; V=next;
    }
    const target=Vs*(charging?1-Math.exp(-5):Math.exp(-5));
    close(V,target); close(moved,C*Vs*(1-Math.exp(-5)));
    const stored=.5*C*V*V;
    close(charging?Vs*moved:.5*C*Vs*Vs,stored+heat,1e-7);
  }
  const tau=R*C, half=tau*Math.log(2);
  close(Math.exp(-half/tau),.5); close(Math.exp(-2*half/tau),.25);
  close(Math.exp(-2*(half/2)/tau),.5);
  const h=tau*1e-5;
  close((Vs*Math.exp(-h/tau)-Vs*Math.exp(h/tau))/(2*h),-Vs/tau,1e-7);
}
const discharge=(V,t,tau)=>V*Math.exp(-t/tau);
round(discharge(8,15,10),'1.8'); round(1e-4*discharge(8,15,10)*1e6,'1.8e+2');
round(discharge(8,15,10)/1e5*1e6,'18');
round(6*(1-Math.exp(-1)),'3.8');round(6*Math.exp(-1),'2.2');round(6*Math.exp(-1)/47e3*1e6,'47');
round(10*Math.log(4),'14');close(1-Math.exp(-Math.log(4)),.75);
round(800*Math.exp(-1),'2.9e+2');round(800*(1-Math.exp(-1)),'5.1e+2');
round(3.2*Math.exp(-3),'0.16');round(3.2*(1-Math.exp(-3)),'3.0');
close(-1/-.1,10);close(10/1e5,100e-6);close((.105-.095)/2/.1+.02,.07);
close(10e3*470e-6,4.7);round(12*(1-Math.exp(-1)),'7.6');round(1.2*Math.exp(-1),'0.44');
round(20e3*68e-6*Math.log(2),'0.94');round(20e3*68e-6*Math.log(4),'1.9');close((2.25/9)**2,1/16);
// Q3's plotted charge model: outward current is minus the derivative.
const graphQ=t=>100e-6*Math.exp(-t/10),h=.001;
const graphI=t=>-(graphQ(t+h)-graphQ(t-h))/(2*h);
round(graphQ(10)/20e-6,'1.8');round(graphI(10)*1e6,'3.7');
close(graphQ(0)/20e-6,5);close(graphI(0),10e-6,1e-7);
let area=0;
for(let i=0;i<2000;i++) area+=graphI((i+.5)*.01)*.01;
close(area,graphQ(0)-graphQ(20),1e-7);
round(area*1e6,'86');round((graphQ(0)-area)*1e6,'14');
round(2.2*Math.log(10),'5.1');round((5-4.5)/2200*1e3,'0.23');close(.001*4.5,.0045);
const Reff=1/(1/1e6+1/1e7);close(Reff/1e6,10/11);close(1-Reff/1e6,1/11);
// Supplied log data replace the original graph: propagate unrounded values.
const Q0=Math.exp(-7.4),C=Q0/5,tau=1/.0127,R=tau/C,R2=1/(1/R-1/3.2e6);
round(Q0,'0.00061');round(C*1e6,'1.2e+2');round(tau,'79');round(R2/1e6,'0.81');
assert(R2>R);assert(5/3.2e6<5/R);
const I0=28.5e-6,Rj=220e3,V0=I0*Rj,tauj=1.83/Math.log(2),Cj=tauj/Rj;
round(V0,'6.3');round(Cj*1e6,'12');round(Cj*V0*Math.exp(-6/tauj)*1e6,'7.8');
// Constant parallel loading changes slope; resetting the time coordinate changes intercept only.
const logSlope=(dt,offset,tau)=>(Math.log(8*Math.exp(-(dt+offset)/tau))-Math.log(8*Math.exp(-offset/tau)))/dt;
close(logSlope(20,3,10),-.1);close(-1/(10*Math.LN10),Math.log10(Math.exp(-2))/20);
const source=fs.readFileSync('alevel/a2-physics/capacitor-charge-and-discharge.md','utf8');
// Fit the published time series without using the solution's supplied gradient.
const recordSection=source.split('{#data-rc-records}')[1].split('<details')[0];
const readings=[...recordSection.matchAll(/^\| ([\d.]+) \| ([\d.]+) \|$/gm)].map(m=>[Number(m[1]),Number(m[2])]);
assert.equal(readings.length,13);
const usable=readings.filter(([t])=>t<=30).map(([t,v])=>[t,Math.log(v)]);
const meanT=usable.reduce((s,p)=>s+p[0],0)/usable.length,meanY=usable.reduce((s,p)=>s+p[1],0)/usable.length;
const slope=usable.reduce((s,p)=>s+(p[0]-meanT)*(p[1]-meanY),0)/usable.reduce((s,p)=>s+(p[0]-meanT)**2,0);
close(slope,-.0998453283307354);
const fittedIntercept=meanY-slope*meanT;
for(const [t,y] of usable) assert(Math.abs(Math.exp(fittedIntercept+slope*t)-Math.exp(y))<.02);
const residuals=usable.map(([t,y])=>y-(fittedIntercept+slope*t));
assert(residuals.some(r=>r>0)&&residuals.some(r=>r<0));
// Missing early samples leaves an ideal line unchanged; only t'=t-3 shifts its intercept.
const fit=points=>{
  const mx=points.reduce((s,p)=>s+p[0],0)/points.length,my=points.reduce((s,p)=>s+p[1],0)/points.length;
  const m=points.reduce((s,p)=>s+(p[0]-mx)*(p[1]-my),0)/points.reduce((s,p)=>s+(p[0]-mx)**2,0);
  return [m,my-m*mx];
};
const ideal=readings.map(([t])=>[t,Math.log(8)-t/10]);
const later=ideal.filter(([t])=>t>=3);
for(const points of [ideal,later]) { const [m,b]=fit(points);close(m,-.1);close(b,Math.log(8)); }
const [resetSlope,resetIntercept]=fit(later.map(([t,y])=>[t-3,y]));
close(resetSlope,-.1);close(resetIntercept,Math.log(8)-.3);
assert(Math.abs((-1/slope)/100e3-100e-6)<1e-6);
assert.equal(.02/readings.at(-1)[1],1);
const html=fs.readFileSync('_site/alevel/a2-physics/capacitor-charge-and-discharge/index.html','utf8');
assert(!/[\u3400-\u9fff]/u.test(source));
assert.equal((source.match(/^#{3,4} Example /gm)||[]).length,6);
assert.equal((source.match(/### Question /g)||[]).length,8);
// Keep the original twenty learning disclosures. Check the new controls
// separately so a missing worked explanation cannot be masked by a new menu.
assert.equal((html.match(/<details\b(?![^>]*class="ph-(?:start|paper-group)")/g)||[]).length,20);
const zhHtml=fs.readFileSync('_site/zh/alevel/a2-physics/capacitor-charge-and-discharge/index.html','utf8');
const papers=JSON.parse(fs.readFileSync('_data/ph03_practice.json','utf8'));
assert.deepEqual(papers.map(g=>g.items.length),[7,20]);
const refs=papers.flatMap(group=>group.items.map(q=>q.ref));
assert.equal(new Set(refs).size,27);
for(const [page,lang] of [[html,'en'],[zhHtml,'zh']]){
  assert.equal((page.match(/<details class="ph-start"/g)||[]).length,1);
  assert.equal((page.match(/<details class="ph-paper-group"/g)||[]).length,2);
  assert.equal((page.match(/<aside class="ph-practice"/g)||[]).length,7);
  const links=Array.from(page.matchAll(/data-ph03-ref="([^"]+)" href="([^"]+)"/g));
  assert.equal(links.length,42);
  for(const ref of refs)assert(links.some(m=>m[1]===ref),ref);
  for(const [,ref,url] of links){
    const u=new URL(url.replaceAll('&amp;','&'));
    assert.equal(u.origin+u.pathname,'https://paperpick.app/physics/');
    assert.equal(u.searchParams.get('utm_source'),'academic');
    assert.equal(u.searchParams.get('utm_content'),'ph03');
    assert.equal(u.searchParams.get('utm_medium'),'referral');
    assert.equal(u.searchParams.get('lesson_lang'),lang);
    assert.equal(u.searchParams.get('chapters'),'U3:3.9.1');
    assert.equal(u.searchParams.get('study')+'.'+u.searchParams.get('part'),ref);
  }
}
assert.equal((html.match(/<img[^>]*data-lazy-ignore="true"/g)||[]).length,4);
for(const id of ['the-circuit','discharging','charging','time-constant-and-time-to-halve','reading-graphs','energy-during-discharge','required-practical-6','practice','quick-reference']) assert(html.includes(`id="${id}"`),id);
console.log('Capacitor charge/discharge passed: numerical circuit integration, charge and energy conservation, graph units, log fitting, meter loading, adapted answers and lesson structure.');
