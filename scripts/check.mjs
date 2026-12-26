import { launch } from "./browser.mjs";
import { verifySource } from "./assemble.mjs";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
import { preview } from "vite";

verifySource();
const documentHtml = readFileSync("dist/landing-pages/kibori.html", "utf8");
assert.doesNotMatch(documentHtml, /study\.jpg|data-model|THREE\.|unpkg\.com|@designcodeio|from ['"]three['"]/);
assert.doesNotMatch(documentHtml, /<(?:script|link)\b[^>]*\b(?:src|href)=["'](?:https?:)?\/\//i);
assert.match(documentHtml, /GSAP 3\./);
assert.match(documentHtml, /\bgsap\.timeline\(/);
console.log("Verified 3 source files, 17 assets and local GSAP.");
const server = await preview({configFile:false, preview:{host:"127.0.0.1", port:4213, strictPort:false}});
const origin = server.resolvedUrls.local[0];
let b;
try {
  b = await launch();
  let {on,send} = b;
  let frame;
  const errors = [], issues = [];
  const watchBrowser = () => {
    on("Runtime.exceptionThrown",({exceptionDetails:d})=>errors.push(d.exception?.description || d.text));
    on("Log.entryAdded",({entry:e})=>{ if (e.level === "error") errors.push(e.text.slice(0,300)); });
    on("Network.requestWillBeSent",({request:{url}})=>{
      if (url.startsWith("http") && !url.startsWith(origin)) errors.push("Unexpected network request " + url);
    });
  };
  watchBrowser();
  const evaluate = async (expression) => {
    const r = await send("Runtime.evaluate", {expression, returnByValue:true, awaitPromise:true}, frame);
    if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
    return r.result.value;
  };
  const waitFor = async (expression) => {
    for (let attempt=0; attempt < 90; attempt++) {
      if (await evaluate(expression)) return;
      await delay(65);
    }
    const info = await evaluate("[document.title,document.body.dataset.active,scrollY,innerHeight,document.activeElement.id]");
    await shot("timeout");
    throw Error("Timeout waiting for " + expression + " at " + JSON.stringify(info) + " " + errors);
  };
  const size = (width,height) => send("Emulation.setDeviceMetricsOverride",{
    width,height,mobile:width<=820,deviceScaleFactor:1,
  });
  const shot = async name => {
    const {data} = await send("Page.captureScreenshot",{format:"jpeg",quality:90});
    writeFileSync("test-results/"+name+".jpg",Buffer.from(data,"base64"));
  };
  const click = async selector => {
    const point = await evaluate(`(()=>{const el=document.querySelector('${selector}'),r=el.getBoundingClientRect();
      const x=r.left+r.width/2,y=r.top+r.height/2,top=document.elementFromPoint(x,y);
      return {x,y,ok:el.contains(top),top:top?.outerHTML.slice(0,120)}})()`);
    assert.ok(point.ok, selector+" not reachable "+JSON.stringify(point));
    const {x,y} = point;
    await send("Input.dispatchMouseEvent",{type:"mouseMoved",x,y});
    await delay(65);
    for (const type of ["mousePressed","mouseReleased"])
      await send("Input.dispatchMouseEvent",{type,x,y,button:"left",clickCount:1});
  };
  const press = async key => {
    for (const type of ["keyDown","keyUp"])
      await send("Input.dispatchKeyEvent",{type,key,code:key,windowsVirtualKeyCode:({Escape:27,Enter:13,Tab:9,ArrowRight:39,ArrowLeft:37,End:35,Home:36})[key]});
  };
  const at = async (n,id) => {
    await waitFor(`+document.body.dataset.active === ${n} && document.activeElement.id === '${id}'`);
    await delay(230);
    assert.equal(await evaluate("+document.body.dataset.active"),n);
  };
  const motion = async value => {
    const params={features:[{name:"prefers-reduced-motion",value}]};
    await send("Emulation.setEmulatedMedia",params);
    if (frame) await send("Emulation.setEmulatedMedia",params,frame);
    await delay(100);
  };
  const sculpture = "document.querySelector('#stage canvas#code-sculpture')";
  const checkHero = async mode => {
    await waitFor(`(() => {
      const art = ${sculpture};
      return art?.dataset.rendered === 'true' && art.dataset.motion === '${mode}' &&
        getComputedStyle(art).opacity > 0 && getComputedStyle(art).visibility === 'visible';
    })()`);
    const report = await evaluate(`(() => {
      const art = ${sculpture};
      const r = art.getBoundingClientRect();
      const problems = [];
      if (!art.closest('[aria-hidden="true"]')) problems.push('decorative canvas exposed');
      if (!art.width || !art.height || Math.min(r.width, r.height) < Math.min(innerWidth, innerHeight) * .25)
        problems.push('sculpture too small');
      if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1)
        problems.push('sculpture outside viewport');
      for (const selector of ['.lk-word', '.lk-seal', '.byline', '.lk-line', '.cta']) {
        const t = document.querySelector(selector).getBoundingClientRect();
        const dx = Math.min(r.right, t.right) - Math.max(r.left, t.left);
        const dy = Math.min(r.bottom, t.bottom) - Math.max(r.top, t.top);
        if (dx > 5 && dy > 5) problems.push(selector + ' overlap ' + [dx, dy].map(Math.round));
      }
      // The projected key has transparent corners. Only the painted pixels
      // need clearance from the index, including the chapter numbers.
      const index = document.querySelector('#index').getBoundingClientRect();
      if (index.width && index.left < r.right && index.top < r.bottom) {
        const x = Math.max(0, Math.floor((index.left-r.left)*art.width/r.width));
        const y = Math.max(0, Math.floor((index.top-r.top)*art.height/r.height));
        const data = art.getContext('2d').getImageData(x,y,art.width-x,art.height-y).data;
        for (let i=3; i<data.length; i+=4) {
          if (data[i]>128) { problems.push('sculpture overlaps chapter index'); break; }
        }
      }
      return { viewport: [innerWidth, innerHeight], bounds: [r.x,r.y,r.width,r.height], problems };
    })()`);
    if (report.problems.length) issues.push({mode,...report});
  };
  const checkHidden = () => waitFor(`${sculpture}?.style.opacity === '0' && +getComputedStyle(${sculpture}).opacity === 0`);
  mkdirSync("test-results",{recursive:true});
  for (const api of ["Page","Runtime","Log","Network"]) await send(api+".enable");
  await size(1440,900);
  await send("Page.navigate",{url:origin});
  await waitFor("document.querySelector('.kibori-landing-page')?.dataset.state === 'ready'");
  const {targetInfos} = await send("Target.getTargets");
  const embedded = targetInfos.find(t => t.type === "iframe" && t.url === origin+"landing-pages/kibori.html");
  if (embedded) {
    frame = (await send("Target.attachToTarget",{targetId:embedded.targetId,flatten:true})).sessionId;
    for (const api of ["Runtime","Log","Network"]) await send(api+".enable",{},frame);
  } else {
    await send("Page.navigate",{url:origin+"landing-pages/kibori.html"});
  }
  await waitFor("document.body?.dataset.ready === 'true'");
  await waitFor("document.fonts.status === 'loaded' && !gsap.isTweening('.lk-mark, .cta, #code-sculpture') && !document.querySelector('.lk-mark').style.clipPath");
  await delay(150);
  assert.equal(await evaluate("typeof window.gsap?.timeline"), "function");
  await checkHero("active");
  assert.equal(await evaluate("document.querySelector('h1').textContent"), "Yash Divate");
  const copy = await evaluate("document.querySelector('.chrome').textContent");
  assert.doesNotMatch(copy + readFileSync("dist/index.html","utf8"), /seeking|looking for|software internship|project link|pending/i);
  assert.equal(await evaluate("document.querySelector('.intro').textContent"), "I build with Python, Django and Next.js.");
  const meta = await evaluate(`Array.from(document.querySelectorAll('.chapter .meta'),
    row=>Array.from(row.children,el=>[el.firstChild.textContent,el.querySelector('b').textContent]))`);
  assert.deepEqual([meta[0],...meta.slice(2,6)], [
    [["Class of", "2028"]],
    [["Graph Hacks", "Solo project"], ["Technology", "FalkorDB"]],
    [["Built during", "Full-stack training"], ["Framework", "Django"]],
    [["Technologies", "Next.js, Node.js, MongoDB"]],
    [["Technologies", "Next.js, Supabase, Groq, Tailwind, Vercel"]],
  ]);
  console.log("Verified the hero, About, Contact, metadata and all four project chapters.");
  assert.deepEqual(await evaluate("Array.from(document.querySelectorAll('.networks a'),a=>a.href)"),
    ["https://linkedin.com/in/yash-divate","https://github.com/yashsejuro"]);
  await shot("desktop");
  // Sample the cap near the very top, where depressing the key exposes
  // transparent pixels. This verifies actual movement on the canvas.
  const keyCoverage = `(() => {
    const art = ${sculpture};
    const data = art.getContext("2d").getImageData(0,0,art.width,Math.round(art.height*.15)).data;
    let count = 0;
    for (let i=3; i<data.length; i+=4) if(data[i]) count++;
    return count;
  })()`;
  const hoverKey = async () => {
    const pos = await evaluate(`(()=>{const r=${sculpture}.getBoundingClientRect();
      return {x:r.left+.48*r.width,y:r.top+.3*r.height}})()`);
    await send("Input.dispatchMouseEvent",{type:"mouseMoved",...pos});
  };
  const rest = await evaluate(keyCoverage);
  assert.ok(rest > 0, "Expected keycap to be painted");
  await hoverKey();
  await waitFor(keyCoverage+" < "+rest*.8);
  await send("Input.dispatchMouseEvent",{type:"mouseMoved",x:10,y:10});
  await waitFor(keyCoverage+" === "+rest);
  await click(".cta");
  // Opening or closing mobile browser bars also resizes during a glide.
  await size(1440,825);
  await at(2,"projects");
  await size(1440,900);
  await delay(400);
  await checkHidden();
  assert.equal(await evaluate("document.body.dataset.active"),"2");
  await shot("project");
  await press("ArrowRight");
  await at(3,"clubevents");
  await shot("clubevents");
  const relief = "document.querySelector('#relief')";
  const renderer = await evaluate(relief+".dataset.renderer");
  assert.ok(["webgl","canvas"].includes(renderer));
  assert.ok(await evaluate("!" + relief + ".hidden && " + relief + ".style.clipPath==='none'"));
  console.log("Carved relief rendered with "+renderer);
  await click(".pill");
  await at(8,"contact");
  await delay(900);
  await shot("contact");
  await click("a.up");
  await at(-1,"name");
  await checkHero("active");
  await click("#index a[data-go=\"4\"]");
  await at(4,"hygenious");
  await press("Home");
  await at(-1,"name");
  console.log("Passed desktop CTA, navigation, keyboard, contact and return to top.");
  await size(390,844);
  await delay(550);
  await checkHero("active");
  await shot("phone");
  await send("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:1});
  const touch = async (type,y) => {
    await send("Input.dispatchTouchEvent",{type, touchPoints:y ? [{x:170,y}] : []});
    await delay(45);
  };
  await touch("touchStart",560);
  for (let y=545;y>=365;y-=20) await touch("touchMove",y);
  await delay(120);
  await touch("touchEnd");
  await waitFor("document.body.dataset.active === '0'");
  await delay(720);
  assert.equal(await evaluate("document.body.dataset.active"),"0","Swipe should settle at About");
  await send("Emulation.setTouchEmulationEnabled",{enabled:false});
  await click(".brand");
  await at(-1,"name");
  await click(".menu");
  await waitFor("document.activeElement.textContent === 'About'");
  await press("Escape");
  await waitFor("document.activeElement === document.querySelector('.menu')");
  await click(".cta");
  await at(2,"projects");
  await checkHidden();
  await shot("phone-project");
  await click("#next");
  await at(3,"clubevents");
  await click("#prev");
  await at(2,"projects");
  await press("Home");
  await at(-1,"name");
  await checkHero("active");
  console.log("Passed touchscreen swipe, mobile menu, projects, next, previous and Home.");
  await motion("reduce");
  assert.ok(await evaluate("matchMedia('(prefers-reduced-motion:reduce)').matches"));
  await checkHero("still");
  const reducedRest = await evaluate(keyCoverage);
  await hoverKey();
  await delay(440);
  assert.equal(await evaluate(keyCoverage),reducedRest,"Reduced motion leaves the key at rest");
  await motion("no-preference");
  await checkHero("active");
  await motion("reduce");
  await checkHero("still");
  await click(".menu");
  await click(".nav a");
  await at(0,"about");
  await press("End");
  await at(8,"contact");
  await shot("phone-contact");
  await size(375,568);
  await delay(400);
  const sheet = "document.querySelector('.paper-scroll')";
  assert.ok(await evaluate(sheet+".scrollHeight > "+sheet+".clientHeight"),"Expected a scrollable Contact sheet");
  await press("End");
  await press("ArrowRight");
  await delay(120);
  assert.ok(await evaluate(sheet+".scrollTop + "+sheet+".clientHeight >= "+sheet+".scrollHeight - 1"), "End reaches the last contact row");
  await press("Tab");
  await waitFor("document.activeElement === document.querySelector('.networks a')");
  assert.equal(await evaluate("getComputedStyle(document.activeElement).outlineColor"), "rgb(112, 41, 30)");
  console.log("Passed mid-transition resize, nested Contact navigation and visible keyboard focus.");
  await press("Home");
  await at(-1,"name");
  const sizes = [[320,568],[360,640],[375,667],[390,844],[430,932],[667,375],[768,1024],[821,560],[844,390],[1024,768],[1152,721],[1280,720],[1366,768],[1920,1080]];
  for (const [width,height] of sizes) {
    await size(width,height);
    await delay(320);
    await checkHero("still");
    const report = await evaluate(`(()=>{
      const problems=[];
      const rect = s=>document.querySelector(s).getBoundingClientRect();
      const within = (r,name)=>{if (r.top < -2 || r.left < -2 || r.right>innerWidth+2 || r.bottom>innerHeight+2)
        problems.push(name+' clipped '+[r.left,r.top,r.right,r.bottom].map(Math.round))};
      for(const sel of ['.brand','.pill','h1','.lk-line','.intro','.cta']) within(rect(sel),sel);
      document.querySelectorAll('#index a').forEach((link,i)=>{
        link.click();
        const el = document.querySelector('#ch'+i);
        if (+document.body.dataset.active!==i || el.inert || el.style.visibility!=='visible') problems.push('inactive '+i);
        const num=rect('#ch'+i+' .num'), meta=rect('#ch'+i+' .meta'), title=rect('#ch'+i+' .big .w');
        within(title,'heading '+i);within(num,'num '+i);within(meta,'meta '+i);
        if(num.top<rect('#bar').bottom-2)problems.push('header overlap '+i+' '+Math.round(num.top));
        if(meta.bottom>rect('.steps').top+2)problems.push('controls overlap '+i);
        if(!document.querySelector('#gl').hidden)problems.push('reduced motion fire visible');
        if(document.querySelector('#relief').hidden !== (i%2===0))problems.push('incorrect background '+i);
      });
      document.querySelector('.brand').click();
      return problems;
    })()`);
    if(report.length) issues.push([width,height,report]);
    if([320,667,768,821,844,1024,1152,1280,1366].includes(width))await shot("home-"+width);
    if(width===320 || width===1366) {
      for (const [index, name] of ["about", "skills", "keystone", "clubevents", "hygenious", "careerly"].entries()) {
        await evaluate("document.querySelectorAll('#index a')["+index+"].click()");
        await shot(name+"-"+width);
      }
      await evaluate("document.querySelector('.brand').click()");
    }
    console.log(width+"x"+height+" checked all eight chapters",report);
  }
  await send("Input.dispatchMouseEvent",{type:"mouseWheel",x:300,y:300,deltaY:170,deltaX:0});
  await delay(680);
  assert.equal(await evaluate("document.body.dataset.active"),"0","Wheel should settle at About");
  assert.deepEqual(errors,[]);
  assert.deepEqual(issues,[]);
  console.log("Passed hero sculpture, reduced motion, layout bounds, scrolling and runtime checks. No external software requests.");
  await b.close();
  b = await launch({disableWebGL:true});
  ({on,send} = b);
  frame = undefined;
  watchBrowser();
  for (const api of ["Page","Runtime","Log","Network"]) await send(api+".enable");
  await size(390,844);
  await motion("reduce");
  await send("Page.navigate",{url:origin+"landing-pages/kibori.html"});
  await waitFor("document.body?.dataset.ready === 'true' && document.fonts.status === 'loaded'");
  await evaluate("document.querySelectorAll('#index a')[3].click()");
  assert.equal(await evaluate("document.querySelector('#relief').dataset.renderer"),"canvas");
  assert.equal(await evaluate("document.body.dataset.active"),"3");
  await shot("without-webgl");
  await send("Emulation.setScriptExecutionDisabled",{value:true});
  await send("Page.navigate",{url:origin});
  await waitFor("document.querySelectorAll('.reading .chapter').length===8");
  assert.equal(await evaluate("document.querySelectorAll('.reading .networks a').length"),2);
  assert.ok(await evaluate("document.querySelector('.reading h1').getBoundingClientRect().top < innerHeight/2"));
  assert.ok(await evaluate("document.documentElement.scrollWidth <= innerWidth"));
  await shot("without-js");
  assert.deepEqual(errors,[]);
  console.log("Passed WebGL-disabled rendering and complete JavaScript-disabled reading view.");
} finally {
  await b?.close();
  await server.close();
}
