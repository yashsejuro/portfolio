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
  // Hold the portrait and first project independently to exercise slow loads.
  await size(390,844,3);
  await motion('no-preference');
  const {identifier}=await send("Page.addScriptToEvaluateOnNewDocument",{source:`
    const decode = Image.prototype.decode;
    window.release = {};
    Image.prototype.decode = async function() {
      const file = this.src.split('/').pop();
      if (file === 'yash-sketch.webp' || file === 'clubevents-sketch.webp') {
        await new Promise(resolve => window.release[file] = resolve);
      }
      return decode.call(this);
    };
  `});
  await send('Page.navigate',{url:origin+'?speed=4#home'});
  await wait('Boolean(window.release?.["yash-sketch.webp"])');
  assert.equal(await ev('getComputedStyle(document.querySelector("#paint")).visibility'), 'hidden');
  await shot('loading');
  await ev('release["yash-sketch.webp"]()');
  await wait('window.Studio && Crew.progress()[0] > 0');
  assert.equal(await ev('getComputedStyle(document.querySelector("#paint")).visibility'), 'visible');
  assert.deepEqual(await ev('["paint","brushes"].map(id => document.getElementById(id).width)'),[585,585]);
  await shot('phone-live');
  await jump('#story');
  await wait('Boolean(window.release["clubevents-sketch.webp"])');
  assert.equal(await ev('Studio.finished.has("clubevents-pencil0")'),false);
  await ev('release["clubevents-sketch.webp"]()');
  await wait('Studio.finished.has("clubevents-fine2")');
  await send("Page.removeScriptToEvaluateOnNewDocument",{identifier});

  await size(1440,900); await motion('reduce'); await goto('');
  assert.equal(await ev('Boolean(window.Enhance)'), false);
  await shot("home");
  console.log(await ev("[...document.querySelectorAll('.hero h1 span,.portrait,.sun')].map(el=>el.getBoundingClientRect().toJSON())"));
  for(const sel of ['#work','.wall','#story','#paint-me','#hello']){
    await jump(sel); await shot('desktop-'+sel.slice(1));
  }
  await size(390,844);await goto('?mobile');await shot('phone');
  for(const sel of ['#work','#story','#paint-me','#hello']){
    await jump(sel);await shot('phone-'+sel.slice(1));
  }
  await size(1280,800);await motion("no-preference");await goto('?speed=2');await delay(1200);await shot("live");
  console.log(await ev("window.Crew?.progress()"));
  await delay(3800);await shot("live-later");console.log(await ev("window.Crew?.progress()"));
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
