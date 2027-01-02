import { launch } from "./browser.mjs";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { setTimeout as delay } from "node:timers/promises";
import { preview } from "vite";
import assert from "node:assert/strict";

mkdirSync("test-results", {recursive: true});
const server = await preview({ configFile: false, preview: { host: "127.0.0.1", port: 4213, strictPort: false } });
const origin = server.resolvedUrls.local[0];
let b;
try {
  b=await launch();
  const {on,send}=b;
  const errors=[];
  on("Runtime.exceptionThrown", ({exceptionDetails:d})=>{errors.push(d.exception?.description || d.text);console.log('Exception',errors.at(-1))});
  on("Runtime.consoleAPICalled", ({type,args})=>{ if(type==='warning'||type==='error')console.log(type,args.map(a=>a.value || a.description).join(' ').slice(0,300)) });
  on("Log.entryAdded",({entry:e})=>{ if(e.level==='error') {errors.push(e.text);console.log('Error',e.text)} });
  on("Network.responseReceived",({response:r})=>{ if(r.status>=400)errors.push([r.status,r.url]) });
  await Promise.all(["Runtime","Log","Network","Page"].map(domain=>send(domain+".enable")));
  const ev=async(expression)=>{
    const r=await send("Runtime.evaluate",{expression,returnByValue:true,awaitPromise:true});
    if(r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const shot=async name=>{
    await delay(170);
    const {data}=await send("Page.captureScreenshot",{format:"jpeg",quality:91});
    writeFileSync("test-results/"+name+".jpg",Buffer.from(data,"base64"));
  };
  const wait=async expression=>{
    for(let i=0;i<120;i++){
      if(await ev(expression))return;
      await delay(100);
    }
    await shot("timeout");
    throw Error("Timed out on "+expression+" "+JSON.stringify(errors));
  };
  const size=(width,height,deviceScaleFactor=1)=>send("Emulation.setDeviceMetricsOverride",{width,height,deviceScaleFactor,mobile:width<=820});
  const motion=value=>send("Emulation.setEmulatedMedia",{features:[{name:"prefers-reduced-motion",value}]});
  const goto=async path=>{
    await send('Page.navigate',{url:origin+path});
    await delay(300);
    await wait('document.readyState==="complete" && !document.documentElement.classList.contains("loading")');
    await ev('document.fonts.ready.then(()=>true)');
    console.log(path,await ev('[document.documentElement.className,innerWidth,innerHeight,document.documentElement.scrollWidth,window.Studio?.finished.size]'));
  };
  const jump=async sel=>{
    await ev("document.querySelector('"+sel+"').scrollIntoView({behavior:'instant'})");
    await delay(390);
  };
  const tap=async (sel,hover=false)=>{
    const pt=await ev(`(()=>{const el=document.querySelector('${sel}'),r=el.getBoundingClientRect(), x=r.x+r.width/2, y=r.y+r.height/2;
      const top=document.elementFromPoint(x,y);return {x,y,ok:el.contains(top), top:top?.outerHTML.slice(0,90)}})()`);
    assert.ok(pt.ok,sel+JSON.stringify(pt));
    await send("Input.dispatchMouseEvent",{type:"mouseMoved",x:pt.x,y:pt.y});
    if(!hover) for(const type of ['mousePressed','mouseReleased'])await send("Input.dispatchMouseEvent",{type,x:pt.x,y:pt.y,button:"left",clickCount:1});
  };
  // On mobile the introduction, actions and project cards must not wait for WebGL textures.
  await size(390,844,3);
  await motion('no-preference');
  const {identifier}=await send("Page.addScriptToEvaluateOnNewDocument",{source:`
    const decode = Image.prototype.decode;
    window.release = {};
    Image.prototype.decode = async function() {
      const file = this.src.split('/').pop();
      if (file === 'yash.webp' || file === 'front-sketch.webp') {
        await new Promise(resolve => window.release[file] = resolve);
      }
      return decode.call(this);
    };
  `});
  await send('Page.navigate',{url:origin+'#home'});
  await wait('Boolean(window.release?.["yash.webp"])');
  assert.equal(await ev('getComputedStyle(document.querySelector("#paint")).visibility'), 'hidden');
  assert.equal(await ev(`[...document.querySelectorAll('.hero-left p, .hero-right p, .cap, .shot img:first-child, .hello-foot > *')].every(el => {
    const css = getComputedStyle(el);
    return css.maskImage === 'none' && css.visibility === 'visible' && css.opacity === '1';
  })`),true);
  await shot('loading');
  await ev('release["yash.webp"]()');
  await wait('window.Studio && Crew.agents.some(a => a.task)');
  assert.equal(await ev('Crew.agents.length'),2);
  assert.deepEqual(await ev('["paint","brushes"].map(id => document.getElementById(id).width)'),[585,585]);
  const checkHero = async () => {
    const {overlap, overflow, reachable} = await ev(`(() => {
      const tray = document.querySelector('.tray').getBoundingClientRect();
      const overlap = [...document.querySelectorAll('.hero-left, .hero-right')].some(el => {
        const r = el.getBoundingClientRect();
        return r.top < tray.bottom && r.bottom > tray.top;
      });
      return {overlap, overflow: document.documentElement.scrollWidth - innerWidth, reachable: tray.bottom <= innerHeight};
    })()`);
    assert.equal(overlap, false, 'Controls cover the intro');
    assert.equal(reachable, true, 'Skip should be on the first screen');
    assert.equal(overflow, 0);
  };
  await checkHero();
  await shot('phone-live');
  await tap('#skip-animation');
  await wait('Crew.state.still && !Crew.agents.some(a => a.task)');
  assert.equal(await ev('Crew.tasks.filter(t => t.pg.el.id === "home").every(t => t.done)'), true);
  await jump('#paint-me');
  await wait('Boolean(window.release["front-sketch.webp"])');
  assert.equal(await ev('document.querySelector("#save").disabled'),true);
  await ev('release["front-sketch.webp"]()');
  await wait('!document.querySelector("#save").disabled');
  await tap('.easel');
  await jump('.play-acts');
  await tap('#wipe');
  await wait('Studio.finished.has("easel-pencil1")');
  await jump('#paint-me');
  await tap('.easel');
  await ev('window.painted = Paint.paintings.find(p => p.el.id === "paint-me").fbo; true');
  await tap('#again');
  await wait('!Crew.state.still && scrollY === 0 && Crew.agents.some(a => a.task)');
  assert.equal(await ev('painted === Paint.paintings.find(p => p.el.id === "paint-me").fbo'),true);
  assert.equal(await ev('performance.getEntriesByType("resource").some(r => r.name.endsWith("-sketch.webp") && !r.name.endsWith("front-sketch.webp"))'), false);
  await send("Page.removeScriptToEvaluateOnNewDocument",{identifier});

  await size(1440,900); await motion('reduce'); await goto('');
  assert.equal(await ev('Boolean(window.Enhance)'), false);
  await shot("home");
  assert.equal(await ev('getComputedStyle(document.querySelector(".tray")).display'), 'none');
  for(const sel of ['#work','.wall','#story','#paint-me','#hello']){
    await jump(sel); await shot('desktop-'+sel.slice(1));
  }
  await size(390,844);await goto('?mobile');await shot('phone');
  for(const sel of ['#work','#story','#paint-me','#hello']){
    await jump(sel);await shot('phone-'+sel.slice(1));
  }
  await size(1280,800); await motion("no-preference"); await goto('');
  const tools = () => ev('["wide","pencil","brush"].map(kind => Crew.agents.filter(a => a.want === kind).length)');
  assert.deepEqual(await tools(), [1,3,11]);
  assert.equal(await ev('Crew.tasks.filter(t => t.key.startsWith("p-fine")).length'),9);
  await wait('Crew.agents.some(a => a.task?.key.startsWith("home-h"))');
  await shot('desktop-letters');
  await wait('Crew.agents.some(a => a.task?.key.startsWith("p-line"))');
  await shot('desktop-sketch');
  const elapsed = await ev(`new Promise(resolve => {
    function check() {
      if (Crew.tasks.filter(t => t.pg.el.id === "home").every(t => t.done)) resolve(performance.now());
      else requestAnimationFrame(check);
    }
    check();
  })`);
  console.log('Desktop portrait completed at', Math.round(elapsed), 'ms since navigation');
  assert.ok(elapsed > 2450, 'Desktop portrait should complete every layer without the mobile cutoff');
  assert.equal(await ev('document.querySelectorAll("#home .wash").length'), 0);
  await wait('Crew.agents.every(a => a.parked)');
  await shot('live-later');
  await tap('#again');
  await delay(750);
  await shot('live');
  await jump('[data-id="keystone"] .shot');
  await wait('Crew.agents.some(a => a.task?.key.startsWith("keystone-pencil"))');
  await shot('desktop-project-sketch');
  await wait('Studio.finished.has("keystone-fine2")');
  await tap('[data-id="keystone"] .shot',true);
  await wait('document.querySelector("[data-id=keystone]").classList.contains("playing")');
  await shot('hover');
  await jump('#story');
  await wait('Crew.agents.some(a => a.task?.key.startsWith("story-band"))');
  assert.equal(await ev('Crew.agents.filter(a => a.task?.key.startsWith("story-band")).length'),1);
  await shot('story-live');
  await tap('#skip-animation');
  await wait('!Crew.agents.some(a => a.task) && Studio.finished.has("story-band0")');
  await jump('#hello');
  await wait('Studio.finished.has("sunset-highlights")');
  assert.equal(await ev('Crew.agents.some(a => a.task)'),false);
  await tap('#again');
  await jump('#hello');
  await wait('Studio.finished.has("sunset-highlights")');
  assert.deepEqual(await tools(),[1,3,11]);
  assert.deepEqual(await ev('Crew.tasks.filter(t => t.pg.el.id === "hello" && t.animate).map(t => t.key)'), ['sunset-highlights']);
  assert.equal(await ev('document.querySelectorAll("#hello .wash").length'),0);
  await shot('hello-live');
  // Switching across the breakpoint must release hidden desktop content.
  await tap('#again');
  await size(820,850);
  await wait('Crew.agents.length === 2');
  assert.equal(await ev('document.querySelectorAll(".wash").length'),0);
  assert.equal(await ev('getComputedStyle(document.querySelector(".shot img")).visibility'), 'visible');
  await size(1200,800);
  await wait('Crew.agents.length === 15');
  await tap('#skip-animation');
  await wait('Studio.finished.has("p-fine8")');
  assert.equal(await ev('document.querySelectorAll("#home .wash").length'),0);
  await size(375,667);
  await goto('');
  await checkHero();
  await shot('small-phone');
  await size(320,568); await goto(''); await checkHero();
  await shot('compact-phone');
  await size(1280,800);
  await goto('?flat');await delay(550);await shot("flat");
  assert.equal(await ev('Boolean(window.Enhance)'), true);
  await jump('[data-id="keystone"] .shot');
  await tap('[data-id="keystone"] .shot');
  await wait('document.querySelector("#viewer").open === true');
  await delay(350);
  await tap('#viewer .preview .link');
  await wait('document.querySelector("#viewer .preview img")?.alt.endsWith("detail")');
  await delay(300);
  await tap('#close');
  await wait('document.querySelector("#viewer").open === false');
  await jump('#paint-me');
  await tap('.tubes button:nth-child(2)');
  assert.equal(await ev('document.querySelector(".tubes button:nth-child(2)").getAttribute("aria-pressed")'), 'true');
  assert.deepEqual(errors,[]);
} finally {
  await b?.close();
  await server.close();
}
