// Kibori 5c. The Seigaiha height field repeats after one fan and two
// staggered rows. Shade that small patch once and keep a flat copy.
const relief = document.querySelector("#relief");
let waveTile;
function carveWaves() {
  const tile = document.createElement("canvas");
  const patch = document.createElement("canvas");
  patch.width = tile.width = 700;
  patch.height = tile.height = 364;
  const ctx = tile.getContext("2d");
  const gl = patch.getContext("webgl", {
    antialias:false, depth:false, stencil:false, powerPreference:"low-power",
  });
  const program = gl && quadProgram(gl,`
    precision highp float;
    ${RELIEF_GLSL}
    void main(){
      float px = 0.628/700.0;
      vec2 p = gl_FragCoord.xy*px;
      float h = reliefH(p);
      vec2 slope = vec2(reliefH(p+vec2(px,0.0)),reliefH(p+vec2(0.0,px))) - h;
      vec3 normal = normalize(vec3(-slope*0.038/px,1.0));
      vec3 light = normalize(vec3(-0.6,0.95,0.56));
      float lambert = max(0.0,dot(normal,light));
      float reflection = pow(max(0.0,dot(normal,normalize(light+vec3(0,0,1)))),18.0);
      vec3 cedar = vec3(0.89,0.49,0.22)*(0.15+lambert)*(1.0+0.96*h);
      gl_FragColor = vec4(cedar+reflection*vec3(0.37,0.29,0.19),1.0);
    }`);
  if (program) {
    gl.viewport(0,0,tile.width,tile.height);
    gl.drawArrays(gl.TRIANGLES,0,3);
    ctx.drawImage(patch,0,0);
    gl.deleteProgram(program);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    relief.dataset.renderer = "webgl";
  } else {
    // Preserve the pitch, arc spacing and seven flutes on non-WebGL devices.
    ctx.scale(tile.width/.628,tile.width/.628);
    for (let row=-1;row<=4;row++) for (let column=-1;column<=1;column++) {
      const x = (column*2 + Math.abs(row%2)) * .314, y = row*.314*.52;
      ctx.fillStyle = "#89481f";
      ctx.beginPath();
      ctx.arc(x,y,.314,Math.PI,2*Math.PI);
      ctx.fill();
      for (let i=0;i<7;i++) {
        for (const [dr,w,color] of [[.003,.019,"#dd8643"],[0,.015,"#371809"],[-.004,.006,"#58250c"]]) {
          ctx.beginPath();
          ctx.arc(x,y,.04+i*.041+dr,Math.PI,2*Math.PI);
          ctx.strokeStyle = color;
          ctx.lineWidth = w;
          ctx.stroke();
        }
      }
    }
    relief.dataset.renderer = "canvas";
  }
  return tile;
}
function projectRelief() {
  waveTile ??= carveWaves();
  const size = Math.min(devicePixelRatio,2,Math.sqrt(2400000/(innerWidth*innerHeight)));
  const w = relief.width = Math.round(innerWidth*size);
  const h = relief.height = Math.round(innerHeight*size);
  const ctx = relief.getContext("2d");
  const mobile = innerWidth<=820 && innerHeight>540;
  const pitch = (mobile ? w*.52 : Math.max(w*.29,h*.43))/waveTile.width;
  ctx.save();
  ctx.transform(pitch,-.078*pitch,.035*pitch,.95*pitch,.12*w,0);
  ctx.fillStyle = ctx.createPattern(waveTile,"repeat");
  ctx.fillRect(-w/pitch,-h/pitch,3*w/pitch,3*h/pitch);
  ctx.restore();
  ctx.globalCompositeOperation = "overlay";
  ctx.globalAlpha = .79;
  ctx.drawImage(woodGrain,0,0,w,h);
  ctx.globalAlpha = 1;
  const light = ctx.createRadialGradient(.26*w,.3*h,0,.3*w,.4*h,.67*w);
  light.addColorStop(0,"#f8c280");
  light.addColorStop(.45,"#bf8b60");
  light.addColorStop(1,"#27130a");
  ctx.fillStyle = light;
  ctx.fillRect(0,0,w,h);
}
function revealRelief(tv, front, reduced) {
  // The original flame sweeps in from the text side of the next chapter.
  // On either pass, the carved panel stays on the right of the seam.
  const left = reduced ? 1-tv.live%2 : (tv.i%2 ? clamp01(front) : 1-clamp01(front));
  relief.hidden = left === 1;
  if (relief.hidden) return;
  if (!waveTile) projectRelief();
  relief.style.clipPath = left ? "inset(0 0 0 "+(left*100).toFixed(2)+"%)" : "none";
}
