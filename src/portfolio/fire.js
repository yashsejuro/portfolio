function quadProgram(gl, fragment) {
  const program = gl.createProgram()
  function attach(type, source) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    gl.attachShader(program, shader)
    gl.deleteShader(shader)
  }
  attach(gl.VERTEX_SHADER, 'attribute vec2 a;void main(){gl_Position=vec4(a,0.0,1.0);}')
  attach(gl.FRAGMENT_SHADER, fragment)
  gl.bindAttribLocation(program, 0, 'a')
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program)
    return null
  }
  gl.useProgram(program)
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 3,-1, -1,3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  return program
}

// Kibori's loader supplies the shared edge shader. Composite just its line
// over the DOM, so the text and artwork stay sharp at any render resolution.
export function createFire(canvas) {
  function fallback(front, direction) {
    const x = `${front * 100}%`
    canvas.style.background = `linear-gradient(to ${direction > 0 ? 'right' : 'left'},
      transparent calc(${x} - 75px), #351507a6 calc(${x} - 42px),
      #a43810b8 calc(${x} - 12px), #ff882be0 calc(${x} - 3px),
      #ffe2a6 ${x}, #ee631e42 calc(${x} + 4px), transparent calc(${x} + 16px))`
  }

  if (!window.__kbEdge) return fallback
  const gl = canvas.getContext('webgl', {
    antialias: false, alpha: true, depth: false, stencil: false,
    premultipliedAlpha: true, failIfMajorPerformanceCaveat: true, powerPreference: 'low-power',
  })
  if (!gl) return fallback

  // Noise and tone mapping from the original #kindle fragment shader.
  const fragment = `
    #define KB_NO_DERIV
    precision highp float;
    uniform vec2 uRes;
    uniform float uFront, uDir, uTime, uAspect, uPxS;
    vec2 hash2(vec2 p){ p=vec2(dot(p,vec2(127.1,311.7)),dot(p,vec2(269.5,183.3)));
      return fract(sin(p)*43758.5453123)*2.0-1.0; }
    float gnoise(vec2 x){ vec2 p=floor(x), w=fract(x); vec2 u=w*w*w*(w*(w*6.0-15.0)+10.0);
      float a=dot(hash2(p),w), b=dot(hash2(p+vec2(1,0)),w-vec2(1,0));
      float c=dot(hash2(p+vec2(0,1)),w-vec2(0,1)), d=dot(hash2(p+vec2(1,1)),w-vec2(1,1));
      return mix(mix(a,b,u.x),mix(c,d,u.x),u.y)*0.7+0.5; }
    float fbm(vec2 p,int oct){ float s=0.0,a=0.5,n=0.0;
      for(int i=0;i<8;i++){ if(i>=oct) break; s+=a*gnoise(p); n+=a; p=p*2.03+11.7; a*=0.5; }
      return s/max(n,1e-4); }
    float ridged(vec2 p,int oct){ float s=0.0,a=0.5,n=0.0;
      for(int i=0;i<8;i++){ if(i>=oct) break; s+=a*(1.0-abs(gnoise(p)*2.0-1.0)); n+=a; p=p*2.11+5.3; a*=0.5; }
      return s/max(n,1e-4); }
    vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14),0.0,1.0); }
    vec3 srgb(vec3 c){ return mix(c*12.92,1.055*pow(max(c,vec3(1e-5)),vec3(1.0/2.4))-0.055,step(0.0031308,c)); }
    ${window.__kbEdge}

    // Horizontal branch of the char dissolve, with the loader's procedural
    // noise in place of the scene's baked render targets.
    const float uSeed = 5.3;
    float broad(vec2 q, float seedY){
      return (fbm(q*1.10 + uSeed, 3) - 0.50)*mix(0.055, 0.115, seedY)
           + (fbm(mat2(0.96, 0.28, -0.28, 0.96)*q*2.60 + uSeed*3.1 + 21.0, 3) - 0.50)*mix(0.050, 0.030, seedY);
    }
    void main(){
      vec2 uv = gl_FragCoord.xy/uRes;
      vec2 p = (uv - 0.5)*vec2(uAspect, 1.0);
      float hx = uDir > 0.0 ? uv.x : 1.0 - uv.x;
      float cpx = uRes.y/uPxS, aaC = 1.0/uPxS;
      vec2 sv = fract(vec2(0.6180, 0.7549)*uSeed + vec2(0.13, 0.41));
      vec2 qs = vec2(0.9, mix(2.0, 3.6, sv.x)), q = p*qs;
      float fS0 = broad(q, sv.y);
      float fieldS = hx + fS0 + p.y*(sv.x - 0.5)*0.07;
      float xBpx = (fieldS - uFront)*uAspect*cpx;
      if (xBpx < -200.0 || xBpx > 62.0 + 0.026*uAspect*cpx) discard;

      float hStep = 4.0/cpx;
      vec2 dq = qs*hStep;
      float fSx = broad(q + vec2(dq.x, 0.0), sv.y);
      float fSy = broad(q + vec2(0.0, dq.y), sv.y);
      float gradL = length(vec2(uDir/uAspect + (fSx - fS0)/hStep, (sv.x - 0.5)*0.07 + (fSy - fS0)/hStep));
      float grad = clamp(gradL, 0.35/uAspect, 3.0/uAspect);
      float crys = ridged(mat2(0.87, 0.49, -0.49, 0.87)*q*6.40 + uSeed*7.7 + 5.0, 3);
      float lace = ridged(mat2(0.62, -0.78, 0.78, 0.62)*q*15.00 + uSeed*2.3 + 13.0, 2);
      float field = fieldS + (crys-0.62)*0.014 + (lace-0.62)*0.006
        + (ridged(mat2(0.39, 0.92, -0.92, 0.39)*q*34.0 + uSeed + 3.0, 2) - 0.62)*0.0025;
      field += (gnoise(vec2(q.x*4.0 + uSeed, q.y*6.0 - uTime*1.1)) - 0.5)*0.022
             + (gnoise(vec2(q.x*11.0 + 3.0, q.y*16.0 - uTime*2.8) + uSeed) - 0.5)*0.010;
      float xc = (field - uFront)/grad*cpx;
      vec2 g = p*cpx;
      vec2 gp = g + uSeed*vec2(31.0, 17.0);
      vec4 wh = kbEdgeWHT(vec2(uSeed*0.37 + 3.0, p.y*1.9 + uSeed), uTime);
      float bed = kbBed(xc, xBpx, 12.0, kbEdgeNLine(gp.y), kbZoneW(wh), 26.0, aaC, gp);
      float po = kbPores(gp, clamp((-xc - 1.05*kbZoneW(wh))/40.0, 0.0, 1.0), uTime, aaC);
      vec4 crust = kbCrust(xc, gp.y, wh, gp, aaC);
      vec3 col = mix(kbCharCol(gp, 1.0)*bed*po, crust.rgb, crust.a);
      col += kbFlame(xc, xBpx, gp.y, wh, gp, uTime, aaC) + kbCharGlow(xc, gp, wh, aaC, uTime, 0.0);
      vec4 smoke = kbLineSmoke(vec2((hx-uFront)*uAspect*cpx, g.y), xBpx, uTime, 0.5*cpx);
      vec3 rgb = srgb(aces(col));
      float alpha = max(max(bed*po, crust.a), max(rgb.r, max(rgb.g, rgb.b)));
      gl_FragColor = mix(vec4(rgb, alpha), vec4(srgb(aces(smoke.rgb)), 1.0), smoke.a);
    }`

  function compile() {
    const program = quadProgram(gl, fragment)
    if (!program) return fallback
    const uniform = name => gl.getUniformLocation(program, name)
    const res = uniform('uRes'), aspect = uniform('uAspect'), scale = uniform('uPxS')
    const position = uniform('uFront'), dir = uniform('uDir'), time = uniform('uTime')
    canvas.style.background = ''

    return (front, direction, seconds) => {
      const w = canvas.clientWidth || innerWidth, h = canvas.clientHeight || innerHeight
      const ratio = Math.min(1.25, 1440 / Math.max(w, h), Math.sqrt(680000 / (w*h)))
      const width = Math.max(1, Math.round(w*ratio)), height = Math.max(1, Math.round(h*ratio))
      if (canvas.width !== width || canvas.height !== height) {
        canvas.width = width
        canvas.height = height
      }
      gl.viewport(0, 0, width, height)
      gl.uniform2f(res, width, height)
      gl.uniform1f(aspect, w/h)
      gl.uniform1f(scale, height/h)
      gl.uniform1f(position, front)
      gl.uniform1f(dir, direction)
      gl.uniform1f(time, seconds)

      // Shade only the narrow strip that can contain the edge and its smoke.
      const x = direction > 0 ? front : 1 - front
      const left = Math.floor((x - 0.12)*width - (direction > 0 ? 200 : 62)*ratio)
      const right = Math.ceil((x + 0.12)*width + (direction > 0 ? 62 : 200)*ratio)
      gl.clear(gl.COLOR_BUFFER_BIT)
      gl.enable(gl.SCISSOR_TEST)
      gl.scissor(left, 0, right - left, height)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      gl.disable(gl.SCISSOR_TEST)
    }
  }

  let render = compile()
  canvas.addEventListener('webglcontextlost', event => {
    event.preventDefault()
    render = fallback
  })
  canvas.addEventListener('webglcontextrestored', () => { render = compile() })
  return (front, direction, seconds) => render(front, direction, seconds)
}
