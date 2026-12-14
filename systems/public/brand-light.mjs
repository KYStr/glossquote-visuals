// Transparent light passes. All positions are in the plane of the photograph.
// No texture warping: the subject, printed type and architecture stay still.
const program = /* wgsl */ `
struct Frame { size: vec2f, time: f32, scale: f32, crop: vec4f, room: f32 }
@group(0) @binding(0) var<uniform> f: Frame;

@vertex fn vertex(@builtin(vertex_index) index: u32) -> @builtin(position) vec4f {
  let p = vec2f(f32((index << 1u) & 2u), f32(index & 2u));
  return vec4f(p*2.0-1.0, 0.0, 1.0);
}
fn hash(p: vec2f) -> f32 {
  var v = fract(p.xyx * vec3f(.1031,.1030,.0973));
  v += dot(v, v.yzx + 33.33);
  return fract((v.x+v.y)*v.z);
}
fn tint(color: vec3f, opacity: f32) -> vec4f {
  return vec4f(color,1.) * clamp(opacity,0.,1.);
}
fn over(front: vec4f, rear: vec4f) -> vec4f {
  return front + (1. - front.a)*rear;
}
fn spot(d: f32, radius: f32, softness: f32) -> f32 {
  return 1. - smoothstep(radius-softness,radius+softness,abs(d));
}
`;

const passes = {
  morrow: /* wgsl */ `
  // Two planes of motes suspended in moving, oblique light.
  fn pollen(p: vec2f, t: f32, seed: f32) -> f32 {
    var q = p + vec2f(t*.083, t*.135);
    q.x += .09*sin(t+q.y*2.+seed);
    let cell = floor(q);
    let rnd = vec2f(hash(cell+seed),hash(cell-seed));
    let d = length(fract(q) - .19 - .62*rnd);
    let r = .006+.013*rnd.y;
    let glow = .78*spot(d,r,.009) + .12*spot(d,.018,.025);
    return glow*(.5+.45*sin(6.283*rnd.x+t*1.75));
  }
  fn leaves(p: vec2f, t: f32, seed: f32) -> f32 {
    let id = floor(p);
    let n = hash(id+seed);
    let q = fract(p)-.5-vec2f(.12*cos(n*6.+t),.13*sin(n*8.+t*1.34));
    let angle = n*3.14+.45*sin(t*1.2+6.*n);
    let axis = vec2f(cos(angle),sin(angle));
    let leaf = vec2f(dot(q,axis),dot(q,vec2f(-axis.y,axis.x)));
    return spot(length(leaf*vec2f(1.,2.3)),.25,.21)*(.55+.45*n);
  }
  @fragment fn fragment(@builtin(position) xy: vec4f) -> @location(0) vec4f {
    let uv = xy.xy/f.size;
    let t = f.time;
    let p = xy.xy/max(f.size.x,f.size.y);
    let drift = vec2f(.066*sin(t*.94),.042*cos(t*.71));
    let cut = leaves((p+drift)*4.3,t,.32)+.7*leaves((p-drift)*6.3,t*.72,9.15);
    let beam = dot(p,vec2f(.83,.55))+.13*sin(t*.84-.6);
    let rays = .76*spot(beam-.85,.09,.09)+.42*spot(beam-.68,.026,.034);
    let focus = smoothstep(.12,.52,uv.x)*(1.-smoothstep(.62,1.1,uv.y));
    let light = tint(vec3f(1.,.74,.42),focus*rays*max(.0,1.-cut)*.17);
    let shade = tint(vec3f(.057,.005,.018),focus*cut*.23);
    let dust = pollen(p*9.,t,6.1)+.85*pollen(p*15.,t*.91,12.4);
    return over(tint(vec3f(1.,.86,.56),dust*(.5+.83*focus)),over(shade,light));
  }`,
  pogo: /* wgsl */ `
  // Each vertical current has its own velocity. A bubble has a shaded rim,
  // a bright crescent on the opposite side and two softbox reflections.
  fn bubbles(p: vec2f, t: f32, seed: f32, edge: f32) -> vec4f {
    let speed = .55+.54*hash(vec2f(floor(p.x),seed));
    let q = p + vec2f(0., t*speed);
    let cell = floor(q);
    let n = hash(cell+seed);
    let wobble = .072*sin(3.8*t+n*44.);
    let centre = vec2f(.31+.38*n+wobble,.23+.54*hash(cell-seed));
    let radius = .031 + .106*pow(n,2.2);
    let z = (fract(q)-centre)/radius;
    let d = length(z);
    let aa = max(.035,edge/radius);
    let rim = spot(d-1.,.045,aa);
    let side = dot(z,vec2f(-.58,-.82));
    let dark = tint(vec3f(.09,.09,.15),.29*rim + .08*spot(d-.82,.12,.19));
    let shine = (.37+.4*abs(side))*spot(d-.91,.058,aa)
              + .58*spot(d-.70,.072,aa+.06)*smoothstep(.2,.7,-side)
              + .98*spot(length((z+vec2f(.39,.52))*vec2f(1.,1.7)),.20,aa)
              + .90*spot(length(z+vec2f(.03,.68)),.078,aa);
    return over(tint(vec3f(1.,.99,.93),shine),dark);
  }
  @fragment fn fragment(@builtin(position) xy: vec4f) -> @location(0) vec4f {
    let uv = xy.xy/f.size;
    let p = xy.xy / f.scale;
    let margin = smoothstep(.08,.245,abs(uv.x-.5+.28*(uv.y-.5)));
    let near = bubbles(p*5.,f.time,4.3,4./f.scale);
    let far = bubbles(p*9.+.5,f.time*.86,8.25,7./f.scale);
    return over(near,far*.85)*margin;
  }`,
  sill: /* wgsl */ `
  fn pane(v: f32, w: f32, blur: f32) -> f32 {
    return smoothstep(0.,blur,v)*(1.-smoothstep(w,w+blur,v));
  }
  @fragment fn fragment(@builtin(position) xy: vec4f) -> @location(0) vec4f {
    let uv = xy.xy/f.size;
    let image = uv*f.crop.xy + f.crop.zw;
    var p = vec2f(image.x*2.34,image.y);
    var receiving = 1.;
    // Matte the unlit parts of each room. Align with object-fit:cover in
    // the actual picture, including the tighter portrait art direction.
    if (f.room == 0.) {
      let alcove = pane(image.x-.406,.198,.012)*(1.-smoothstep(.54,.63,p.y))*smoothstep(.15,.2,p.y);
      let garden = smoothstep(.726,.78,image.x)*(1.-smoothstep(.57,.82,p.y));
      receiving = (1.-alcove)*(1.-garden);
    } else if (f.room == 1.) {
      p.x = 2.34-p.x;
      receiving = smoothstep(.10,.18,image.x)*(1.-smoothstep(.41,.96,image.x))*smoothstep(.23,.66,p.y);
    } else if (f.room == 2.) {
      let glass = pane(image.x-.237,.512,.05)*(1.-smoothstep(.5,.61,p.y));
      receiving = 1.-glass;
    } else {
      // The square compositions include the ceiling and more foreground.
      p = image;
      if (f.room == 3.) {
        let dining = pane(p.x-.394,.202,.012)*pane(p.y-.38,.203,.012);
        let courtyard = smoothstep(.724,.78,p.x)*(1.-smoothstep(.6,.73,p.y));
        receiving = (1.-dining)*(1.-courtyard)*smoothstep(.26,.36,p.y);
      } else if (f.room == 4.) {
        receiving = smoothstep(.43,.64,p.y)*smoothstep(.095,.18,p.x)*(1.-smoothstep(.4,.95,p.x));
        p.x = 1.-p.x;
      } else {
        let ocean = pane(p.x-.167,.571,.066)*(1.-smoothstep(.48,.58,p.y));
        receiving = (1.-ocean)*smoothstep(.21,.39,p.y);
      }
    }
    let t = f.time;
    let y = select(min(p.y,.74)+max(.0,p.y-.74)*.38,p.y,f.room >= 3.);
    let h = y+p.x*.44 + .124*sin(t*.74-.6)+.023*sin(t*1.35);
    let blur = mix(.041,.012,smoothstep(.1,1.,p.x));
    let transom = pane(h-.46,.24,blur)+pane(h-.737,.49,blur)+pane(h-1.28,.23,blur);
    let x = p.x-.052*sin(t*.74-.6)+max(.0,p.y-.74)*.32;
    let sash = 1.-spot(fract(x*1.87+.37)-.5,.024,blur);
    let sun = transom*sash;
    let ambient = 1.-smoothstep(.4,.74,abs(h-1.));
    let rays = tint(vec3f(1.,.812,.558),sun*.134*receiving);
    let shade = tint(vec3f(.095,.065,.038),ambient*(1.-sun)*.222*receiving);
    return over(rays,shade);
  }`
};

export async function light(play = false) {
  const canvas = document.querySelector('canvas[data-art]');
  const button = document.querySelector('button[data-motion]');
  if (!canvas || !button || !Object.hasOwn(passes,canvas.dataset.art)) return;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const control = new AbortController();
  const {signal} = control;
  const showState = paused => {
    button.querySelector('[data-pause]').hidden = paused;
    button.querySelector('[data-play]').hidden = !paused;
    if (button.hasAttribute('aria-label')) {
      const en = document.documentElement.lang === 'en';
      button.setAttribute('aria-label', paused ? (en ? 'Play light' : '播放光影') : (en ? 'Pause light' : '暫停光影'));
    }
  };
  let paused = false, away = false, visible = false;
  let device, context, raf = 0, previous = 0, time = 0;
  const stop = () => {
    cancelAnimationFrame(raf);
    raf = previous = 0;
  };
  const fallback = () => {
    if (signal.aborted) return;
    control.abort();
    stop();
    canvas.dataset.status = 'fallback';
    canvas.hidden = button.hidden = true;
    context?.unconfigure();
    device?.destroy();
  };
  try {
    if (!navigator.gpu) return fallback();
    // On a reduced-motion first visit do not even request a device until playback.
    if (reduce.matches && !play) {
      canvas.dataset.status = 'paused';
      showState(true);
      button.hidden = false;
      const begin = () => { control.abort(); light(true); };
      button.addEventListener('click',begin,{signal});
      reduce.addEventListener('change',begin,{signal});
      return;
    }
    const adapter = await navigator.gpu.requestAdapter();
    if (!adapter) return fallback();
    device = await adapter.requestDevice();
    device.lost.then(fallback);
    device.addEventListener('uncapturederror',fallback,{signal});
    const format = navigator.gpu.getPreferredCanvasFormat();
    const module = device.createShaderModule({code:program + passes[canvas.dataset.art]});
    const pipeline = await device.createRenderPipelineAsync({
      layout:'auto', vertex:{module,entryPoint:'vertex'},
      fragment:{module,entryPoint:'fragment',targets:[{format}]}
    });
    if (signal.aborted) return;
    context = canvas.getContext('webgpu');
    if (!context) return fallback();
    context.configure({device,format,alphaMode:'premultiplied'});
    const values = new Float32Array(12);
    const photo = document.getElementById('panorama');
    function artDirection() {
      if (!photo?.naturalWidth) return;
      const aspect = photo.naturalWidth / photo.naturalHeight;
      const ratio = (canvas.width / canvas.height)/aspect;
      const [x,y] = getComputedStyle(photo).objectPosition.split(' ').map(v => parseFloat(v)/100);
      const w = Math.min(1,ratio), h = Math.min(1,1/ratio);
      const project = photo.currentSrc.split('/').pop();
      const room = (aspect < 1.85 ? 3 : 0) + (project.startsWith('kiln') ? 1 : project.startsWith('tide') ? 2 : 0);
      values.set([w,h,x*(1-w),y*(1-h),room],4);
    }
    photo?.addEventListener('load',() => { artDirection(); refresh(); },{signal});
    const buffer = device.createBuffer({size:values.byteLength,usage:GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST});
    const uniforms = device.createBindGroup({
      layout:pipeline.getBindGroupLayout(0),entries:[{binding:0,resource:{buffer}}]
    });
    const drawable = () => visible && !document.hidden && !away && !signal.aborted;
    const frame = now => {
      raf = 0;
      if (!drawable()) return;
      try {
        if (previous && !paused) time += Math.max(0,Math.min(now-previous,64))*.001;
        previous = now;
        values.set([canvas.width,canvas.height,time,Math.min(canvas.width,canvas.height)]);
        device.queue.writeBuffer(buffer,0,values);
        const encoder = device.createCommandEncoder();
        const pass = encoder.beginRenderPass({colorAttachments:[{
          view:context.getCurrentTexture().createView(),loadOp:'clear',
          clearValue:[0,0,0,0],storeOp:'store'
        }]});
        pass.setPipeline(pipeline);
        pass.setBindGroup(0,uniforms);
        pass.draw(3);
        pass.end();
        device.queue.submit([encoder.finish()]);
        if (!paused) raf = requestAnimationFrame(frame);
      } catch { fallback(); }
    };
    function refresh() {
      stop();
      showState(paused);
      canvas.dataset.status = paused ? 'paused' : drawable() ? 'active' : 'idle';
      if (drawable()) raf = requestAnimationFrame(frame);
    }
    function resize() {
      const w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      const scale = Math.min(devicePixelRatio,1.65,Math.sqrt(1150000/(w*h)),device.limits.maxTextureDimension2D/Math.max(w,h));
      const x = Math.max(1,Math.round(w*scale)), y = Math.max(1,Math.round(h*scale));
      if (canvas.width === x && canvas.height === y) return;
      canvas.width = x;
      canvas.height = y;
      artDirection();
      refresh();
    }
    const intersection = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting && entry.intersectionRatio > 0;
      refresh();
    },{threshold:[0,.001]});
    const size = new ResizeObserver(resize);
    signal.addEventListener('abort',() => { intersection.disconnect(); size.disconnect(); });
    intersection.observe(canvas);
    size.observe(canvas);
    resize();
    button.hidden = false;
    button.addEventListener('click',() => { paused = !paused; refresh(); },{signal});
    reduce.addEventListener('change',() => { paused = reduce.matches; refresh(); },{signal});
    document.addEventListener('visibilitychange',refresh,{signal});
    window.addEventListener('pagehide',event => {
      away = true;
      stop();
      if (!event.persisted) fallback();
    },{signal});
    window.addEventListener('pageshow',() => { away = false; refresh(); },{signal});
    refresh();
  } catch { fallback(); }
}
