// Anisotropic fibres, growth rings and pores in the plane of the cut.
function timber() {
  const tile = document.createElement("canvas");
  const size = tile.width = tile.height = 896;
  const ctx = tile.getContext("2d");
  const pixels = ctx.createImageData(size,size);
  let seed = 84;
  const rand = () => {
    seed = (Math.imul(seed,1664525) + 1013904223) >>> 0;
    return seed / 4294967296 - .5;
  };
  const values = Float32Array.from({length:65536},rand);
  function noise(x,y) {
    const i = Math.floor(x), j = Math.floor(y), a = i + 256*j;
    x -= i; y -= j;
    x *= x*(3-2*x);
    y *= y*(3-2*y);
    return (1-y)*((1-x)*values[a&65535]+x*values[(a+1)&65535])
      + y*((1-x)*values[(a+256)&65535]+x*values[(a+257)&65535]);
  }
  for (let j=0, k=0; j<size; j++) {
    for (let i=0; i<size; i++) {
      const v = j + 48*noise(i/460,j/225) + 8*noise(i/136,j/74) + 1.5*noise(i/38,j/12);
      const u = Math.hypot((i-180)*.22, v-115);
      const ring = u*.32 + 2.4*noise(i/330,u/38);
      const line = .5 + .5*Math.cos(ring);
      const pore = noise(i/14, v*.91);
      const tone = 135 + 32*noise(i/590,u/92) + 34*noise(i/260,v/9) + 44*noise(i/94,v/2.3)
        + 54*pore - 27*line**6 - (pore < -.36 ? 38 : 0) + 54*rand();
      pixels.data[k++] = tone;
      pixels.data[k++] = tone;
      pixels.data[k++] = tone;
      pixels.data[k++] = 255;
    }
  }
  ctx.putImageData(pixels,0,0);
  return tile;
}
const woodGrain = timber();

// An exploded key switch. The wooden pieces are projected once, then only
// the spring and the distance between the two pieces change during a press.
function createCodeSculpture(canvas) {
  const width = 600, height = 700, pitch = .566, yaw = .55;
  const c = Math.cos(yaw), s = Math.sin(yaw), pi = Math.PI;
  const view = canvas.getContext("2d");
  const layer = () => {
    const sheet = document.createElement("canvas");
    sheet.width = width * 2;
    sheet.height = height * 2;
    const ctx = sheet.getContext("2d");
    ctx.scale(2,2);
    ctx.translate(width / 2,0);
    return ctx;
  };
  const cap = layer(), base = layer();

  function gradient(ctx,x1,y1,x2,y2,stops) {
    const fill = ctx.createLinearGradient(x1,y1,x2,y2);
    for(const [at,color] of stops) fill.addColorStop(at,color);
    return fill;
  }
  function brass(ctx,r) {
    return gradient(ctx,-r,0,r,0,[
      [0,"#4b210e"],[.035,"#bc7841"],[.09,"#ffdab0"],[.17,"#efa65b"],
      [.27,"#864426"],[.43,"#52230e"],[.5,"#ac6534"],[.58,"#ffe9ae"],
      [.62,"#fff7d7"],[.68,"#eaa254"],[.82,"#633515"],[.92,"#351407"],[1,"#d3833a"],
    ]);
  }
  function surface(ctx,y,draw) {
    ctx.save();
    ctx.transform(c,s*pitch,-s,c*pitch,0,y);
    draw();
    ctx.restore();
  }
  function texture(ctx,x,y,w,h,alpha) {
    ctx.save();
    ctx.globalCompositeOperation = "overlay";
    ctx.globalAlpha = alpha;
    ctx.drawImage(woodGrain,x,y,w,h);
    ctx.restore();
  }
  function plate(ctx,y,h,r,fill,wood=false) {
    surface(ctx,y,()=>{
      ctx.beginPath();
      ctx.roundRect(-h,-h,h*2,h*2,r);
      ctx.fillStyle = fill;
      ctx.fill();
      if (wood) {
        ctx.clip();
        ctx.rotate(-.11);
        texture(ctx,-235,-235,470,470,.96);
      }
    });
  }

  // Sweep the three visible corners between the two silhouette tangents.
  // Each profile gives vertical position, half-width and corner radius.
  function rim([y,h,r]) {
    const points = [];
    const corner = (x,z,a,b) => {
      for(let i=0;i<=20;i++) {
        const t = a + (b-a)*i/20;
        points.push([c*x - s*z + r*Math.cos(t), y + pitch*(s*x + c*z + r*Math.sin(t))]);
      }
    };
    const d = h-r;
    corner(-d,d,pi,pi/2+yaw);
    corner(d,d,pi/2+yaw,yaw);
    corner(d,-d,yaw,0);
    return points;
  }
  function band(ctx,top,bottom,paint,wood=false) {
    const a = rim(top), b = rim(bottom);
    const front = (bottom[1]-bottom[2])*(c-s);
    const span = b[b.length-1][0];
    ctx.save();
    ctx.beginPath();
    for(const [x,y] of [...a,...b.reverse()]) ctx.lineTo(x,y);
    ctx.closePath();
    if (Array.isArray(paint)) {
      const edge = (front+span)/(2*span);
      const d = bottom[2]/(span*2);
      paint = gradient(ctx,-span,0,span,0,[
        [0,paint[0]],[.024,paint[1]],[.22,paint[2]],[edge-.86*d,paint[3]],
        [edge-.55*d,paint[4]],[edge,paint[5]],[edge+.88*d,paint[6]],
        [.93,paint[7]],[1,paint[8]],
      ]);
    }
    ctx.fillStyle = ctx.strokeStyle = paint;
    ctx.lineWidth = 1.05;
    ctx.stroke();
    ctx.fill();
    if (wood) {
      ctx.clip();
      for (const left of [true,false]) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(front,0,left?-600:600,height);
        ctx.clip();
        ctx.translate(front,bottom[0]+bottom[1]*(c+s)*pitch);
        ctx.transform(1,left?pitch*s/c:-pitch*c/s,0,1,0,0);
        texture(ctx,left?-440:-20,-219,470,305,.86);
        ctx.restore();
      }
    }
    ctx.restore();
  }
  const endGrain = ["#f8b778","#bc6b38","#9a4923","#56210e","#783615","#411808","#311107","#1a0b07","#9a431b"];
  const bevel = ["#ffc579","#ffdc9c","#ffc086","#d47a3f","#ffbf73","#bc652f","#532207","#69321b","#f9a359"];
  const trim = ["#6d290b","#ffba75","#ffebbf","#a04e21","#fed08b","#c08236","#68361b","#8c4315","#f6b862"];

  function inlay() {
    const mark = new Path2D("M-59 -55 L-112 0 L-59 55 M18 -88 L-18 88 M59 -55 L112 0 L59 55");
    cap.lineJoin = "round";
    const cut = (w,offset,color) => {
      cap.save();
      cap.translate(offset*s,offset*c);
      cap.strokeStyle = color;
      cap.lineWidth = w;
      cap.stroke(mark);
      cap.restore();
    };
    cut(32,2,"#ee9f52");
    cut(31,0,"#361406");
    cut(27,1,"#271106");
    cut(24,3,gradient(cap,-135,-55,125,30,[
      [0,"#c18541"],[.23,"#fff1c9"],[.42,"#e7ad62"],[.65,"#ffe8ab"],[1,"#bd7434"],
    ]));
    cut(21,2,gradient(cap,-88,-130,36,100,[
      [0,"#fffae4"],[.29,"#ffeab9"],[.47,"#fff5d6"],[.8,"#ffdc93"],[1,"#d18f40"],
    ]));
  }
  function keycap() {
    const top = [159,157,29], crown = [169,169,33], lip = [251,198,23];
    const foot = [265,198,23];
    band(cap,foot,[274,189,19],"#160803");
    band(cap,lip,foot,["#783514","#793916","#4c1d08","#301006","#4f2311","#200804","#180804","#100805","#642809"]);
    band(cap,[255,198,23],[258,198,23],trim);
    band(cap,crown,lip,endGrain,true);
    band(cap,[249,197.5,23],lip,"#240d0688");
    band(cap,[168,168,33],[172,170,33],"#ffae5c59");
    plate(cap,...crown,gradient(cap,-220,120,150,314,[[0,"#f8af6c"],[.55,"#cc7639"],[1,"#643218"]]));
    band(cap,top,crown,bevel);
    plate(cap,...top,gradient(cap,-172,60,149,270,[
      [0,"#ffda9d"],[.25,"#d0803d"],[.53,"#a65321"],[.86,"#733210"],[1,"#66270e"],
    ]),true);
    surface(cap,159,()=>{
      cap.beginPath();
      cap.roundRect(-157,-157,314,314,29);
      cap.lineWidth = 1.7;
      cap.strokeStyle = "#ffe2ab9e";
      cap.stroke();
      inlay();
    });
  }

  function ring(ctx,y,r,fill) {
    ctx.beginPath();
    ctx.ellipse(0,y,r,r*pitch,0,0,pi*2);
    ctx.fillStyle = fill;
    ctx.fill();
  }
  function socket() {
    const top = [469,190,17], edge = [473,194,19], bottom = [520,194,19];
    band(base,[525,180,15],[538,177,14],"#130906");
    band(base,bottom,[529,187,16],"#281006");
    band(base,edge,bottom,endGrain,true);
    band(base,[508,194,19],[515,194,19],"#150803");
    band(base,[508,194,19],[510,194,19],trim);
    plate(base,...edge,"#ae5d2e");
    band(base,top,edge,bevel);
    plate(base,...top,gradient(base,-193,505,192,401,[
      [0,"#f6ae61"],[.31,"#b75d25"],[.59,"#703113"],[1,"#381309"],
    ]),true);
    surface(base,469,()=>{
      const shadow = base.createRadialGradient(27,-20,64,27,-20,235);
      shadow.addColorStop(0,"#0e0300fa");
      shadow.addColorStop(1,"#15050000");
      base.fillStyle = shadow;
      base.beginPath();
      base.roundRect(-190,-190,380,380,17);
      base.fill();
      for(const x of [-154,154]) for(const z of [-154,154]) {
        base.save();
        base.translate(x,z);
        for(const [r,fill] of [[14,"#ffad5d66"],[13,"#271008"],[10,brass(base,12)]]) {
          base.beginPath();
          base.arc(0,0,r,0,pi*2);
          base.fillStyle = fill;
          base.fill();
        }
        base.rotate((x+z)/88+.33);
        base.fillStyle = "#331503";
        base.fillRect(-9,-1.8,18,3.6);
        base.restore();
      }
    });
    ring(base,470,137,"#ffba6050");
    ring(base,469,135,"#200b04");
    ring(base,468,129,brass(base,133));
    ring(base,466,121,"#0f0502");
    ring(base,465,104,brass(base,105));
    ring(base,453,104,"#a46130");
    ring(base,451,102,"#f9bf76");
    ring(base,450,100,gradient(base,-90,487,79,435,[[0,"#7f3b12"],[.4,"#361a0a"],[1,"#160905"]]));
    ring(base,450,85,"#140704");
    ring(base,450,81,"#542713");
  }

  // Lay the back turns behind the stem and the front turns across it.
  function spring(ctx,from) {
    const radius = 70, turns = 5, step = (455-from)/turns;
    const gold = brass(ctx,radius);
    const wire = (a,b,back) => {
      const arc = new Path2D();
      for (let i=0; i<=52; i++) {
        const t = a+(b-a)*i/52;
        arc.lineTo(radius*Math.cos(t),from+step*t/(pi*2)+radius*pitch*Math.sin(t));
      }
      const pass = (dy,size,color) => {
        ctx.save();
        ctx.translate(0,dy);
        ctx.lineWidth = size;
        ctx.strokeStyle = color;
        ctx.stroke(arc);
        ctx.restore();
      };
      pass(2,17,"#170802");
      pass(0,16,gold);
      pass(4,8,back?"#180800ce":"#46180099");
      pass(-4,3,back?"#ffad7244":"#fff1b3b8");
      if(back) pass(0,17,"#1706008f");
    };
    ctx.lineCap = "round";
    for(let i=turns-1;i>=0;i--) wire((i*2+1)*pi,(i*2+2)*pi,true);
    ctx.fillStyle = gradient(ctx,-43,0,43,0,[
      [0,"#441007"],[.1,"#d56832"],[.22,"#a72e14"],[.54,"#6e1508"],[.62,"#d35322"],[.68,"#601705"],[1,"#240a04"],
    ]);
    ctx.fillRect(-43,from,86,455-from);
    ring(ctx,455,43,ctx.fillStyle);
    for(let i=turns-1;i>=0;i--) wire(i*2*pi,(i*2+1)*pi,false);
    const shade = ctx.createLinearGradient(0,from+32,0,455);
    shade.addColorStop(0,"#0e0301fa");
    shade.addColorStop(.56,"#16070088");
    shade.addColorStop(1,"#17070000");
    ctx.fillStyle = shade;
    ctx.fillRect(-80,from-8,160,463-from);
  }
  keycap();
  socket();
  const pose = {press:0, hover:0};
  let fade = 0, still = false, over = false, lastOffset = -1;
  function draw() {
    if (fade >= 1 || document.hidden) return;
    const offset = still ? 0 : Math.round(Math.min(1,pose.press + pose.hover + fade*1.45) * 96);
    if (offset === lastOffset) return;
    lastOffset = offset;
    view.save();
    view.setTransform(canvas.width/width,0,0,canvas.height/height,0,0);
    view.clearRect(0,0,width,height);
    view.translate(width/2,height/2);
    view.rotate(-.087);
    view.translate(0,-height/2);
    view.drawImage(base.canvas,0,600,width*2,800,-width/2,300,width,400);
    spring(view,259+offset);
    view.drawImage(cap.canvas,0,0,width*2,870,-width/2,offset,width,435);
    view.restore();
    canvas.dataset.rendered = "true";
  }
  function resize() {
    const stacked = innerWidth <= 820 && (innerHeight > 540 || innerWidth < 530);
    const header = document.querySelector("#bar").offsetHeight;
    const room = document.querySelector("#lockup").offsetTop - header;
    const h = stacked ? Math.max(1,Math.min(innerWidth*1.03,room*.98)) :
      Math.min(innerWidth*.438, innerHeight*(innerHeight<=540 ? .69 : .72));
    const w = h*width/height;
    const top = stacked ? header + room/2 : innerHeight*(innerHeight<=540 ? .5 : .455);
    const left = innerWidth * (stacked ? .5 : .776);
    Object.assign(canvas.style, {
      left:(left-w/2)+"px", top:(top-h/2)+"px", width:w+"px", height:h+"px",
    });
    canvas.width = Math.round(Math.min(width*2, Math.max(w*devicePixelRatio,w*1.5)));
    canvas.height = Math.round(canvas.width*height/width);
    lastOffset = -1;
    draw();
  }
  function update(value,reduced) {
    if (still !== reduced || value===1 && fade!==1) {
      gsap.killTweensOf(pose,"hover");
      over = false;
      pose.hover = 0;
    }
    still = reduced;
    fade = value;
    canvas.dataset.motion = still ? "still" : "active";
    canvas.style.opacity = 1-fade;
    draw();
  }
  // The cap gives a little under the pointer. There is no idle animation.
  function hover(inside) {
    if (inside === over) return;
    over = inside;
    gsap.to(pose,{hover:inside ? .32 : 0, duration:inside ? .35 : .62, ease:"power3.out", overwrite:"auto", onUpdate:draw});
  }
  document.addEventListener("pointermove",e=>{
    if (still || fade || e.pointerType !== "mouse") return;
    const r = canvas.getBoundingClientRect();
    const x = (e.clientX-r.left)/r.width - .48, y = (e.clientY-r.top)/r.height - .31;
    hover(Math.abs(x)*1.6 + Math.abs(y)*2.65 < .72);
  },{passive:true});
  document.documentElement.addEventListener("pointerleave",()=>hover(false));
  return {pose,update,resize,draw};
}
