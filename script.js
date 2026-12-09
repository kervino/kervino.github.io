(function () {
  'use strict';
  const root = document.documentElement;
  const header = document.querySelector('.site-header');
  const toggle = document.querySelector('[data-theme-toggle]');
  const stored = (() => { try { return localStorage.getItem('ko-theme'); } catch { return null; } })();
  // Light-first design, but honor an explicit choice from a previous visit.
  root.dataset.theme = stored === 'dark' ? 'dark' : 'light';
  const syncTheme = () => {
    const isDark = root.dataset.theme === 'dark';
    toggle?.setAttribute('aria-label', isDark ? 'Switch to light mode' : 'Switch to dark mode');
    toggle?.setAttribute('title', isDark ? 'Switch to light mode' : 'Switch to dark mode');
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', isDark ? '#1E1E1D' : '#FAF8F5');
  };
  syncTheme();
  toggle?.addEventListener('click', () => {
    root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem('ko-theme', root.dataset.theme); } catch { /* no storage is fine */ }
    syncTheme();
  });

  // Subtle scroll-responsive navigation, with no navigation delay.
  const updateHeader = () => header?.classList.toggle('is-scrolled', window.scrollY > 18);
  updateHeader();
  window.addEventListener('scroll', updateHeader, { passive: true });

  // The content starts visible if JS is unavailable or motion is reduced.
  const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const reveals = document.querySelectorAll('.reveal');
  if ('IntersectionObserver' in window && !prefersReducedMotion) {
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          observer.unobserve(entry.target);
        }
      }
    }, { threshold: .07, rootMargin: '0px 0px -25px 0px' });
    reveals.forEach((element) => observer.observe(element));
    root.classList.add('js-ready');
  }

  // Project categories: default shows all projects, and no content requires filtering.
  const filterButtons = [...document.querySelectorAll('[data-filter]')];
  const cards = [...document.querySelectorAll('[data-category]')];
  const emptyNotice = document.querySelector('.no-results');
  filterButtons.forEach((button) => button.addEventListener('click', () => {
    const selected = button.dataset.filter;
    filterButtons.forEach((item) => {
      const active = item === button;
      item.classList.toggle('is-active', active);
      item.setAttribute('aria-pressed', String(active));
    });
    let shown = 0;
    cards.forEach((card) => {
      const matches = selected === 'all' || card.dataset.category.split(' ').includes(selected);
      card.classList.toggle('is-filtered-out', !matches);
      card.hidden = !matches;
      if (matches) shown++;
    });
    document.querySelectorAll('[data-project-group]').forEach(group => {
      group.hidden = ![...group.querySelectorAll('[data-category]')].some(card => !card.hidden);
    });
    if (emptyNotice) emptyNotice.hidden = shown > 0;
  }));

  // Pointer ripples are purely decorative: no custom cursor, no moving links.
  // Limit updates to actual hover-capable pointer devices, and respect reduced motion.
  const canHoverAnimate = window.matchMedia('(hover: hover) and (pointer: fine)').matches
    && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (canHoverAnimate) {
    document.querySelectorAll('.reactive-surface').forEach((surface) => {
      let lastWave = 0;
      let lastX = -1000;
      let lastY = -1000;
      let queuedFrame = 0;
      let pendingPosition = null;
      const updateGlow = () => {
        queuedFrame = 0;
        if (!pendingPosition) return;
        const { x, y, width, height } = pendingPosition;
        surface.style.setProperty('--spot-x', `${(100 * x / width).toFixed(2)}%`);
        surface.style.setProperty('--spot-y', `${(100 * y / height).toFixed(2)}%`);
      };
      const makeWave = (x, y) => {
        const ripple = document.createElement('span');
        ripple.className = 'hover-ripple';
        ripple.setAttribute('aria-hidden', 'true');
        ripple.style.setProperty('--ripple-x', `${x}px`);
        ripple.style.setProperty('--ripple-y', `${y}px`);
        ripple.addEventListener('animationend', () => ripple.remove(), { once: true });
        surface.appendChild(ripple);
      };
      surface.addEventListener('pointerenter', (event) => {
        if (event.pointerType !== 'mouse') return;
        surface.classList.add('is-pointer-active');
        // Let the first move create the first ripple, so the interaction feels gentle.
        lastWave = 0;
        lastX = -1000;
        lastY = -1000;
      });
      surface.addEventListener('pointermove', (event) => {
        if (event.pointerType !== 'mouse') return;
        const rect = surface.getBoundingClientRect();
        const x = event.clientX - rect.left;
        const y = event.clientY - rect.top;
        pendingPosition = { x, y, width: rect.width, height: rect.height };
        if (!queuedFrame) queuedFrame = requestAnimationFrame(updateGlow);
        const now = performance.now();
        const traveled = Math.hypot(x - lastX, y - lastY);
        // Throttle decorative DOM nodes; no continuous physics loop is needed.
        if (traveled > 48 && now - lastWave > 270) {
          makeWave(x, y);
          lastWave = now;
          lastX = x;
          lastY = y;
        }
      }, { passive: true });
      surface.addEventListener('pointerleave', () => {
        surface.classList.remove('is-pointer-active');
        pendingPosition = null;
        if (queuedFrame) cancelAnimationFrame(queuedFrame);
        queuedFrame = 0;
      });
    });
  }

  // Give navigation links a quiet active-state cue while scrolling.
  const sectionLinks = [...document.querySelectorAll('.nav-links a[href^="#"]')];
  if ('IntersectionObserver' in window && sectionLinks.length) {
    const targets = sectionLinks.map(a => document.querySelector(a.getAttribute('href'))).filter(Boolean);
    const sectionObserver = new IntersectionObserver((entries) => {
      const matches = entries.filter(e => e.isIntersecting).sort((a,b)=> b.intersectionRatio-a.intersectionRatio);
      if (!matches.length) return;
      sectionLinks.forEach(link => {
        link.classList.toggle('is-current', link.getAttribute('href') === '#' + matches[0].target.id);
      });
    }, { rootMargin: '-24% 0px -55% 0px' });
    targets.forEach(node => sectionObserver.observe(node));
  }
})();
/* Workbench Buddy: small, dependency-free fixed-step physics playground. */
(function () {
  'use strict';
  const canvas = document.getElementById('workbench-playground');
  if (!canvas) return; // Shared script also runs on project pages.
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const $ = id => document.getElementById('buddy-' + id);
  const stage = canvas.parentElement;
  const spawnHint = $('spawn-hint');
  let emptyPress = null;
  // A short click adds one toy; holding starts a rate-limited stream.
  const HOLD_DELAY = 250, HOLD_INTERVAL = 140;
  let holdTimer = 0;
  function cancelEmptyPress() {
    clearTimeout(holdTimer); holdTimer = 0;
    const press = emptyPress; emptyPress = null;
    if (press && canvas.hasPointerCapture(press.id)) canvas.releasePointerCapture(press.id);
  }
  // A fixed, one-time hint. Start its timer when the play area is visible.
  const HINT_DURATION = 10000, HINT_DISMISS_DELAY = 450;
  let hintTimer = 0, hintShown = false, hintDismissed = false;
  function hideSpawnHint() {
    clearTimeout(hintTimer);
    hintDismissed = true;
    spawnHint?.classList.remove('is-visible');
  }
  function showSpawnHint() {
    if (!spawnHint || hintShown || hintDismissed || document.hidden) return;
    hintShown = true;
    spawnHint.classList.add('is-visible');
    hintTimer = setTimeout(hideSpawnHint, HINT_DURATION);
  }
  function dismissSpawnHint() {
    if (hintDismissed) return;
    hintDismissed = true;
    clearTimeout(hintTimer);
    hintTimer = setTimeout(hideSpawnHint, HINT_DISMISS_DELAY);
  }
  const world = canvas.closest('.hero-world');
  let obstacles = [];
  // Protected DOM regions are solid obstacles in desktop hero coordinates.
  function measureObstacles() {
    if (!world || matchMedia('(max-width:820px)').matches) { obstacles = []; return; }
    const box = canvas.getBoundingClientRect();
    obstacles = [...world.querySelectorAll('.hero-copy-column')].map(el => {
      const r = el.getBoundingClientRect(), p = 13;
      return {l:r.left-box.left-p, t:r.top-box.top-p, r:r.right-box.left+p, b:r.bottom-box.top+p};
    });
  }
  function protect(o) {
    for (const a of obstacles) {
      const l=a.l-o.r, r=a.r+o.r, t=a.t-o.r, b=a.b+o.r;
      if(o.x<=l||o.x>=r||o.y<=t||o.y>=b)continue;
      const distances=[l>=o.r+4?o.x-l:Infinity,r<=w-o.r-4?r-o.x:Infinity,t>=o.r+2?o.y-t:Infinity,b<=h-13-o.r?b-o.y:Infinity];
      const side=distances.indexOf(Math.min(...distances));
      if(side===0){o.x=l;if(o.vx>0)o.vx*=-.66;}
      else if(side===1){o.x=r;if(o.vx<0)o.vx*=-.66;}
      else if(side===2){o.y=t;if(o.vy>0)o.vy*=-.66;}
      else{o.y=b;if(o.vy<0)o.vy*=-.66;}
    }
  }
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
  const colors = ['#c38e72', '#99a88e', '#d0b78b', '#8da6b0', '#b5a1bd'];
  const STEP = 1 / 120;
  const compactDevice = matchMedia('(max-width:820px), (pointer:coarse)');
  const objectLimit = () => compactDevice.matches ? 40 : 100; // excludes Buddy
  const CELL_SIZE = 80, SLEEP_AFTER = .85;
  function wake(o) { o.sleeping = false; o.quietTime = 0; }
  function wakeAll() { objects.forEach(wake); }
  // Uniform spatial hash: insert each body's conservative bounds into every
  // covered cell, then emit each nearby pair only once, in stable index order.
  function nearbyPairs(bodies) {
    const cells = new Map(), pairs = [];
    for (let i = 0; i < bodies.length; i++) {
      const o = bodies[i];
      const x0 = Math.floor((o.x-o.r)/CELL_SIZE), x1 = Math.floor((o.x+o.r)/CELL_SIZE);
      const y0 = Math.floor((o.y-o.r)/CELL_SIZE), y1 = Math.floor((o.y+o.r)/CELL_SIZE);
      const seen = new Set();
      for (let y=y0; y<=y1; y++) for (let x=x0; x<=x1; x++) {
        const key = `${x},${y}`;
        let bucket = cells.get(key);
        if (!bucket) cells.set(key, bucket=[]);
        for (const j of bucket) if (!seen.has(j)) {
          seen.add(j);
          if (!(o.sleeping && bodies[j].sleeping)) pairs.push([j,i]);
        }
        bucket.push(i);
      }
    }
    pairs.sort((a,b)=>a[0]-b[0] || a[1]-b[1]);
    return pairs;
  }
  // Recycle only regular objects, never Buddy or the currently grabbed body.
  function recycleOldest() {
    const index = objects.findIndex(o=>o!==buddy && o!==held?.object);
    if (index < 0) return false;
    const removed = objects[index];
    if (play?.target===removed) stopPlay();
    objects.splice(index,1);
    return true;
  }
  function trimToLimit() {
    while (objects.length-1 > objectLimit()) if (!recycleOldest()) break;
    updateControls();
  }
  const materials = {
    rubber: {density: .78, bounce: .82, friction: .32},
    wood: {density: 1.05, bounce: .30, friction: .65},
    metal: {density: 2.1, bounce: .43, friction: .42},
    foam: {density: .38, bounce: .16, friction: .78},
    buddy: {density: 1, bounce: .48, friction: .5}
  };
  const shapeWeights = [['ball',35],['block',25],['triangle',15],['rectangle',15],['hexagon',8],['star',2]];
  const sizes = [9,15,22,32];
  function pickWeighted(entries) {
    let roll = Math.random()*entries.reduce((n,e)=>n+e[1],0);
    for(const [value,weight] of entries){roll-=weight;if(roll<0)return value;}
    return entries[entries.length-1][0];
  }
  // Convex polygon hulls; the decorative star uses its outer pentagon hull.
  function regular(n,r,phase=-Math.PI/2){return Array.from({length:n},(_,i)=>({x:r*Math.cos(phase+i*2*Math.PI/n),y:r*Math.sin(phase+i*2*Math.PI/n)}));}
  function localHull(kind,r){
    if(kind==='block'||kind==='rectangle'){
      const a=kind==='block'?r/Math.SQRT2:r*.92,b=kind==='block'?a:r*Math.sqrt(1-.92*.92);
      return [{x:-a,y:-b},{x:a,y:-b},{x:a,y:b},{x:-a,y:b}];
    }
    if(kind==='triangle')return regular(3,r);
    if(kind==='hexagon')return regular(6,r,0);
    if(kind==='star')return regular(5,r);
    return null;
  }
  function vertices(o){
    if(!o.hull)return null;
    const c=Math.cos(o.angle),s=Math.sin(o.angle);
    return o.hull.map(p=>({x:o.x+p.x*c-p.y*s,y:o.y+p.x*s+p.y*c}));
  }
  function support(o,v,nx,ny){
    if(!v)return {x:o.x+nx*o.r,y:o.y+ny*o.r};
    const max=Math.max(...v.map(p=>p.x*nx+p.y*ny));
    const face=v.filter(p=>max-(p.x*nx+p.y*ny)<.6);
    return {x:face.reduce((sum,p)=>sum+p.x,0)/face.length,y:face.reduce((sum,p)=>sum+p.y,0)/face.length};
  }
  function projection(o,v,x,y){
    if(!v){const mid=o.x*x+o.y*y;return [mid-o.r,mid+o.r];}
    const points=v.map(p=>p.x*x+p.y*y);return [Math.min(...points),Math.max(...points)];
  }
  function collision(a,b){
    const dx=b.x-a.x,dy=b.y-a.y,d=Math.hypot(dx,dy);
    if(d>=a.r+b.r)return null;
    const av=vertices(a),bv=vertices(b);
    if(!av&&!bv){const nx=d>1e-6?dx/d:1,ny=d>1e-6?dy/d:0;return {nx,ny,depth:a.r+b.r-d,x:a.x+nx*(a.r-(a.r+b.r-d)/2),y:a.y+ny*(a.r-(a.r+b.r-d)/2)};}
    const axes=[];
    for(const v of [av,bv])if(v)for(let i=0;i<v.length;i++){
      const p=v[i],q=v[(i+1)%v.length],ex=q.x-p.x,ey=q.y-p.y,len=Math.hypot(ex,ey);
      axes.push({x:-ey/len,y:ex/len});
    }
    if(!av||!bv){const c=av?b:a,v=av||bv;const p=v.reduce((best,p)=>Math.hypot(p.x-c.x,p.y-c.y)<Math.hypot(best.x-c.x,best.y-c.y)?p:best);const ex=p.x-c.x,ey=p.y-c.y,len=Math.hypot(ex,ey);if(len>1e-6)axes.push({x:ex/len,y:ey/len});}
    let best=null;
    for(const axis of axes){let nx=axis.x,ny=axis.y;
      const [al,ah]=projection(a,av,nx,ny),[bl,bh]=projection(b,bv,nx,ny);
      const forward=ah-bl,backward=bh-al;
      if(forward<=0||backward<=0)return null;
      let depth=forward;if(backward<forward){depth=backward;nx=-nx;ny=-ny;}
      if(!best||depth<best.depth)best={nx,ny,depth};
    }
    const p=support(a,av,best.nx,best.ny),q=support(b,bv,-best.nx,-best.ny);
    return {...best,x:(p.x+q.x)/2,y:(p.y+q.y)/2};
  }
  function invInertia(o){return o===buddy||held?.object===o?0:1/o.inertia;}
  function invMass(o){return held?.object===o?0:1/o.mass;}
  function impulseAt(o,ix,iy,rx,ry){o.vx+=ix*invMass(o);o.vy+=iy*invMass(o);o.spin=clamp(o.spin+(rx*iy-ry*ix)*invInertia(o),-12,12);}
  function wall(o,nx,ny,p){
    if(held?.object===o)return;
    const rx=p.x-o.x,ry=p.y-o.y,ii=invInertia(o),im=invMass(o),cross=rx*ny-ry*nx;
    const vn=(o.vx-o.spin*ry)*nx+(o.vy+o.spin*rx)*ny;
    if(vn>=0)return;
    const bounce=Math.abs(vn)<32?0:o.material.bounce;
    const j=-(1+bounce)*vn/(im+cross*cross*ii);
    impulseAt(o,j*nx,j*ny,rx,ry);
    const tx=-ny,ty=nx,ct=rx*ty-ry*tx;
    const vt=(o.vx-o.spin*ry)*tx+(o.vy+o.spin*rx)*ty;
    const f=clamp(-vt/(im+ct*ct*ii),-j*o.material.friction,j*o.material.friction);
    impulseAt(o,f*tx,f*ty,rx,ry);
    if(ny===-1&&gravity){o.vx*=o===buddy?.89:.985;o.spin*=.985;}
  }
  let w = 320, h = 260, objects = [], buddy, held = null, pointer = null;
  let gravity = true, paused = motion.matches, visible = true, raf = 0;
  let previous = 0, accumulator = 0, lastActive = performance.now(), expressionUntil = 0;
  let expression = 'curious', palette, lastMessage = '';
  // Personality layer: separate from physics, with quiet defaults and bounded actions.
  let nextAction = 0, nearSince = 0, greeted = false, pets = 0, lastPet = 0;
  let greeting = 0;
  let speech = '', speechUntil = 0, welcomed = false;
  const speechLines = {wave:'Hi there!', wake:'Oh, hello again!', fetch:'Let’s play fetch!', kick:'Your turn!', pet:'Hehe!', love:'Aww, thank you!', surprised:'Whoa!', happy:'Wheee!', shy:'Hello, friend.'};
  function speak(text, duration = 1900) { speech = text; speechUntil = performance.now() + duration; }
  // A deliberate toss starts one bounded play session. No unsolicited chasing.
  let play = null;
  function stopPlay() { play = null; }
  function startPlay(target, origin, now) {
    if (motion.matches || target === buddy) return;
    play = {target, origin, deadline: now + 8500, begin: now + 220};
    react('fetch', 'Buddy is going after it!', 1000);
  }
  function playStep(dt, now) {
    if (!play || held || motion.matches) return;
    if (now > play.deadline) {
      stopPlay(); react('curious', 'Buddy is ready for another toss.', 1200);
      nextAction = now + 3000; return;
    }
    if (now < play.begin) return;
    const {target, origin} = play;
    const dx = target.x - buddy.x, dy = target.y - buddy.y;
    const distance = Math.hypot(dx, dy);
    // Approach the object; gravity mode uses the floor as a navigation lane.
    const speed = gravity ? 215 : 155;
    const approach = Math.min(1, dt * 9);
    if (gravity) {
      if (grounded()) buddy.vx += (Math.sign(dx) * speed - buddy.vx) * approach;
    } else {
      buddy.vx += (dx / Math.max(distance, 1) * speed - buddy.vx) * approach;
      buddy.vy += (dy / Math.max(distance, 1) * speed - buddy.vy) * approach;
    }
    // A close encounter triggers a controlled return kick, not a teleport.
    if (distance > buddy.r + target.r + 14) return;
    wake(target);
    const ball = target.kind === 'ball';
    const power = clamp(Math.sqrt(2 / target.mass), .42, 1.2);
    let aimX = origin.x - target.x, aimY = origin.y - target.y;
    if (gravity) {
      const direction = Math.abs(aimX) > 22 ? Math.sign(aimX) : (target.x < w / 2 ? 1 : -1);
      // Floor friction is strong: a small upward kick lets the ball travel.
      target.vx = direction * (ball ? 375 : 240) * power;
      target.vy = (ball ? -245 : -125) * power;
      buddy.vx = -direction * 55;
    } else {
      const length = Math.hypot(aimX, aimY);
      if (length < 20) { aimX = target.x < w / 2 ? 1 : -1; aimY = 0; }
      const norm = Math.hypot(aimX, aimY) || 1;
      target.vx = aimX / norm * (ball ? 310 : 210) * power;
      target.vy = aimY / norm * (ball ? 310 : 210) * power;
      buddy.vx *= -.2; buddy.vy *= -.2;
    }
    target.spin = clamp(target.spin + (origin.x < target.x ? -1 : 1)*3*power,-12,12);
    stopPlay();
    react('kick', ball ? 'Your turn! Buddy kicks it back.' : 'Buddy nudges it back!', 2000);
    nextAction = now + 4500;
  }
  function nearby(q) { return q && Math.hypot(q.x-buddy.x,q.y-buddy.y)<240 && !obstacles.some(a=>q.x>a.l&&q.x<a.r&&q.y>a.t&&q.y<a.b); }
  function notice(q, now) {
    pointer=q;
    if(!buddy || !nearby(q)) { nearSince=0; greeted=false; return; }
    if(!nearSince) nearSince=now;
    const wasAsleep=now-lastActive>14000;
    lastActive=now;
    if(wasAsleep&&!paused&&!held){react('wake','Oh! You are back.',1500);nextAction=now+2600;}
  }
  function grounded(){return gravity && buddy.y >= h-13-buddy.r-3 && Math.abs(buddy.vy)<30;}
  function hop(direction=0, strength=190) {
    if(!grounded())return false;
    // Avoid intentional jumps into the protected text area or through walls.
    const target=buddy.x+direction*55;
    if(target<buddy.r+6||target>w-buddy.r-6 || obstacles.some(a=>target>a.l-buddy.r&&target<a.r+buddy.r&&buddy.y-65<a.b+buddy.r&&buddy.y>a.t-buddy.r))direction=0;
    buddy.vx=direction*110;buddy.vy=-strength;return true;
  }
  function personality(now) {
    if(play||held||now<expressionUntil||now<nextAction||paused||motion.matches)return;
    if(now-lastActive>14000){nearSince=0;greeted=false;return;}
    if(!nearby(pointer)||!nearSince||now-nearSince<850)return;
    const distance=Math.hypot(pointer.x-buddy.x,pointer.y-buddy.y);
    if(!greeted){greeted=true;react('wave','Buddy waves hello!',1700);nextAction=now+4000;return;}
    if(gravity&&distance>75&&distance<225&&Math.abs(pointer.y-buddy.y)<130&&grounded()){
      if(hop(Math.sign(pointer.x-buddy.x),155)){react('follow','Buddy is coming to investigate.',1100);nextAction=now+3500;}
    }else if(distance<=75){react('shy','Buddy likes your company.',1300);nextAction=now+5500;}
  }
  function pet(now) {
    pets=now-lastPet<3500?pets+1:1;lastPet=now;
    if(pets>=3){pets=0;hop(0,235);react('love','You made Buddy’s day!',2200);}
    else react('pet','Buddy likes that. Tap again!',1700);
    nextAction=now+3500;
  }
  const controls = ['add','gravity','nudge','reset'];
  function message(text) {
    if (text !== lastMessage) { $('status').textContent = text; lastMessage = text; }
  }
  function react(kind, text, time = 1300) {
    lastActive = performance.now();
    expression = kind; expressionUntil = lastActive + time; message(text);
    const line = kind === 'happy' ? (text === 'Pick me up or tap me!' ? 'Psst… drag me!' : text === 'Give it a toss.' ? 'Give it a toss!' : text === 'A new thing to play with!' ? 'A new friend!' : speechLines.happy) : kind === 'surprised' && text === 'Look, no gravity!' ? 'Look, zero gravity!' : speechLines[kind];
    if (line) speak(line, Math.min(2500, Math.max(1400, time)));
  }
  function body(x, y, radius, color, kind, materialName = kind==='buddy'?'buddy':kind==='ball'?'rubber':'wood') {
    const material=materials[materialName],hull=localHull(kind,radius);
    const mass=kind==='buddy'?4:Math.max(.23,radius*radius/170*material.density*(hull?.length===3?.58:kind==='rectangle'?.72:1));
    return {x,y,r:radius,color,kind,materialName,material,hull,vx:0,vy:0,angle:0,spin:0,mass,inertia:mass*radius*radius*(hull?.length===3?.25:.5),sleeping:false,quietTime:0};
  }
  function updateControls() {
    $('gravity').textContent = 'Gravity: ' + (gravity ? 'on' : 'off');
    $('gravity').setAttribute('aria-pressed', String(gravity));
    $('add').disabled = false;
  }
  function reset() {
    held = null; cancelEmptyPress(); pointer = null; gravity = true; stopPlay();
    buddy = body(w*(obstacles.length ? .73 : .50), h-55, 42, '#d1bd9e', 'buddy');
    objects = [buddy,
      body(w*.16,h-29,15,colors[0],'ball'),
      body(w*.30,h-27,15,colors[1],'triangle','foam'),
      body(w*.61,h-38,23,colors[2],'ball','rubber'),
      body(w*.88,h-31,20,colors[3],'rectangle','wood')];
    for(const o of objects) bounds(o);
    lastActive = performance.now(); expressionUntil = 0; nextAction=lastActive+4000; nearSince=0; greeted=false; pets=0; lastPet=0; greeting=0;
    message(paused ? 'Tap an object to start.' : 'Buddy is curious.');
    speech = ''; speechUntil = 0;
    if (!welcomed && !motion.matches) { welcomed = true; speak('Hi, I’m Buddy!', 3500); }
    updateControls(); draw(performance.now());
  }
  function readPalette() {
    const style = getComputedStyle(stage);
    palette = ['--buddy-bg','--buddy-grid','--buddy-floor','--buddy-sage','--surface','--line','--ink'].map(k => style.getPropertyValue(k).trim());
  }
  function bounds(o) {
    protect(o); // Conservative bounding circle keeps the introduction safe at every angle.
    const floor=h-13;
    // Actual shape support points prevent polygons from floating above the floor.
    for(const [nx,ny,limit] of [[1,0,4],[-1,0,-w+4],[0,1,2],[0,-1,-floor]]){
      const p=support(o,vertices(o),-nx,-ny),depth=limit-(p.x*nx+p.y*ny);
      if(depth>0){o.x+=nx*depth;o.y+=ny*depth;wall(o,nx,ny,{x:p.x+nx*depth,y:p.y+ny*depth});}
    }
  }
  function resize() {
    const rect = canvas.getBoundingClientRect(), dpr = Math.min(devicePixelRatio || 1, 2);
    if (rect.width < 1 || rect.height < 1) return;
    const oldW=w, oldH=h;
    w=rect.width; h=rect.height;
    canvas.width=Math.round(w*dpr); canvas.height=Math.round(h*dpr);
    ctx.setTransform(canvas.width/w,0,0,canvas.height/h,0,0);
    readPalette();
    measureObstacles();
    if (!objects.length) reset();
    else {wakeAll();trimToLimit();for(const o of objects){o.x*=w/oldW;o.y*=h/oldH;bounds(o);}draw(performance.now());}
  }
  function step(dt, now) {
    playStep(dt, now);
    for(const o of objects) {
      if (held?.object === o || o.sleeping) continue;
      if(gravity)o.vy+=680*dt;
      const drag=Math.exp(-.30*dt);
      o.vx*=drag; o.vy*=drag;
      o.x+=o.vx*dt; o.y+=o.vy*dt;
      if(o!==buddy){o.spin*=Math.exp(-.85*dt);o.angle=(o.angle+o.spin*dt)%(Math.PI*2);}
      bounds(o);
    }
    // Two passes reduce overlap when objects rest against each other.
    for(let pass=0;pass<2;pass++){
      // Rebuild each solver pass because positions change during resolution.
      for(const [i,j] of nearbyPairs(objects)){
        const a=objects[i], b=objects[j];
        if(a.sleeping && b.sleeping)continue;
        const hit=collision(a,b);if(!hit)continue;
        // Sleeping bodies are not static: a real overlap wakes them before impulses.
        if(a.sleeping)wake(a);
        if(b.sleeping)wake(b);
        const {nx,ny,depth,x,y}=hit;
        const ia=invMass(a),ib=invMass(b),sum=ia+ib;if(!sum)continue;
        const arx=x-a.x,ary=y-a.y,brx=x-b.x,bry=y-b.y;
        const correction=Math.max(0,depth-.3)*.85/sum;
        a.x-=nx*correction*ia;a.y-=ny*correction*ia;b.x+=nx*correction*ib;b.y+=ny*correction*ib;
        const relative=()=>({x:b.vx-b.spin*bry-a.vx+a.spin*ary,y:b.vy+b.spin*brx-a.vy-a.spin*arx});
        let v=relative(),vn=v.x*nx+v.y*ny;
        if(vn<0){
          const ai=invInertia(a),bi=invInertia(b),ac=arx*ny-ary*nx,bc=brx*ny-bry*nx;
          const bounce=Math.abs(vn)<35?0:Math.min(a.material.bounce,b.material.bounce);
          const j=-(1+bounce)*vn/(sum+ac*ac*ai+bc*bc*bi);
          impulseAt(a,-j*nx,-j*ny,arx,ary);impulseAt(b,j*nx,j*ny,brx,bry);
          v=relative();const tx=-ny,ty=nx,at=arx*ty-ary*tx,bt=brx*ty-bry*tx;
          const friction=Math.sqrt(a.material.friction*b.material.friction);
          const f=clamp(-(v.x*tx+v.y*ty)/(sum+at*at*ai+bt*bt*bi),-j*friction,j*friction);
          impulseAt(a,-f*tx,-f*ty,arx,ary);impulseAt(b,f*tx,f*ty,brx,bry);
          if((a===buddy||b===buddy)&&vn < -100 && !play && now > expressionUntil)react('surprised','Bonk! Buddy is okay.',1000);
        }
      }
      for(const o of objects)if(held?.object!==o&&!o.sleeping)bounds(o);
    }
    // Sleep only stable floor-supported toys. Stacks remain active, so removing
    // a supporting object never leaves a sleeping toy suspended in midair.
    for(const o of objects){
      if(o===buddy||held?.object===o||o.sleeping)continue;
      const foot=support(o,vertices(o),0,1).y;
      const quiet=gravity && Math.abs(foot-(h-13))<.65 && Math.hypot(o.vx,o.vy)<3 && Math.abs(o.spin)<.09;
      o.quietTime=quiet?o.quietTime+dt:0;
      if(o.quietTime>=SLEEP_AFTER){o.sleeping=true;o.vx=o.vy=o.spin=0;}
    }
  }
  function round(x,y,ww,hh,r,fill,stroke) {
    ctx.beginPath();ctx.roundRect(x,y,ww,hh,r);
    if(fill){ctx.fillStyle=fill;ctx.fill();}
    if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();}
  }
  function circle(x,y,r,fill) {
    ctx.beginPath();ctx.arc(x,y,r,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();
  }
  function draw(now) {
    if(!palette||!buddy)return;
    const [bg,grid,floor,sage]=palette;
    ctx.clearRect(0,0,w,h);if(!world){ctx.fillStyle=bg;ctx.fillRect(0,0,w,h);}
    ctx.fillStyle=grid;
    for(let x=14;x<w;x+=24)for(let y=12;y<h-14;y+=24){
      if(obstacles.some(a=>x>a.l-20&&x<a.r+20&&y>a.t-20&&y<a.b+20))continue;
      ctx.globalAlpha=world ? .56 : 1;ctx.fillRect(x,y,1.3,1.3);
    }ctx.globalAlpha=1;
    ctx.strokeStyle=floor;ctx.lineWidth=1;ctx.beginPath();ctx.moveTo(12,h-12);ctx.lineTo(w-12,h-12);ctx.stroke();
    // Small, soft contact shadows, with no glow or external artwork.
    for(const o of objects){
      const distance=Math.max(0,h-13-o.y-o.r);
      ctx.globalAlpha=.14*Math.max(.08,1-distance/160);
      ctx.beginPath();ctx.ellipse(o.x,h-10,o.r*.86,3,0,0,Math.PI*2);ctx.fillStyle='#25221e';ctx.fill();
    }
    ctx.globalAlpha=1;
    for(const o of objects){
      if(o===buddy)continue;
      ctx.save();ctx.translate(o.x,o.y);ctx.rotate(o.angle);
      if(o.kind==='ball'){
        circle(0,0,o.r,o.color);
        ctx.beginPath();ctx.arc(0,0,Math.max(2,o.r-3),3.65,4.9);ctx.strokeStyle='#ffffff66';ctx.lineWidth=1.7;ctx.stroke();
      }else{
        const points=o.kind==='star'?Array.from({length:10},(_,i)=>({x:Math.cos(-Math.PI/2+i*Math.PI/5)*o.r*(i%2?.48:1),y:Math.sin(-Math.PI/2+i*Math.PI/5)*o.r*(i%2?.48:1)})):o.hull;
        ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.fillStyle=o.color;ctx.fill();ctx.strokeStyle='#ffffff42';ctx.lineWidth=1.1;ctx.lineJoin='round';ctx.stroke();
        ctx.save();ctx.clip();
        if(o.materialName==='wood'){ctx.strokeStyle='#59442b25';ctx.lineWidth=1;for(let y=-o.r;y<o.r;y+=6){ctx.beginPath();ctx.moveTo(-o.r,y);ctx.lineTo(o.r,y+3);ctx.stroke();}}
        if(o.materialName==='metal'){ctx.fillStyle='#ffffff27';ctx.rotate(.65);ctx.fillRect(-o.r*.5,-o.r*2,o.r*.35,o.r*4);}
        if(o.materialName==='foam'){ctx.fillStyle='#ffffff24';for(let i=0;i<9;i++){ctx.beginPath();ctx.arc((i%3-1)*o.r*.4,(Math.floor(i/3)-1)*o.r*.4,1,0,Math.PI*2);ctx.fill();}}
        ctx.restore();
      }
      ctx.restore();
    }
    const {x,y}=buddy;
    const sleepy=!paused&&gravity&&now-lastActive>14000;
    const active=now<expressionUntil;
    const moving=objects.filter(o=>o!==buddy&&Math.hypot(o.vx,o.vy)>55&&Math.hypot(o.x-x,o.y-y)<190).sort((a,b)=>Math.hypot(a.x-x,a.y-y)-Math.hypot(b.x-x,b.y-y))[0];
    const look=play?.target||(nearby(pointer)?pointer:null)||moving||{x,y:y-4};
    const mood=active?expression:play?'fetch':'curious';
    ctx.save();ctx.translate(x,y);
    const tilt=active&&mood==='shy'?.075:active&&mood==='love'?Math.sin(now/120)*.09:0;
    ctx.rotate(tilt);ctx.translate(-x,-y);
    const dx=look.x-x,dy=look.y-y,len=Math.hypot(dx,dy)||1;
    const ex=sleepy?0:dx/len*3,ey=sleepy?0:dy/len*2.5;
    const blink=sleepy||(!paused&&now%5300<120);
    round(x-24,y+18,48,12,5,'#877d6b');
    round(x-33,y-25,66,49,11,'#cdbb9f','#a2927c');
    round(x-25,y-18,50,35,6,'#343a34','#777e6d');
    round(x-37,y-9,6,21,3,'#9a8d78');
    if(active&&mood==='wave'){
      ctx.save();ctx.translate(x+33,y+2);ctx.rotate(-1.9+Math.sin(now/120)*.48);round(-3,-2,6,23,3,'#cdbb9f');ctx.restore();
    }else round(x+31,y-9,6,21,3,'#9a8d78');
    ctx.strokeStyle='#aa9a84';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(x,y-25);ctx.lineTo(x,y-34);ctx.stroke();
    circle(x,y-37,4,active?'#e3a178':sage);
    const eyeH=blink?2:active&&(mood==='surprised'||mood==='wake')?14:11;
    if(active&&['pet','love','shy'].includes(mood)){
      ctx.strokeStyle='#c7d8af';ctx.lineWidth=2.1;ctx.lineCap='round';
      for(const e of [-11,11]){ctx.beginPath();ctx.moveTo(x+e-4,y-2);ctx.quadraticCurveTo(x+e,y-10,x+e+4,y-2);ctx.stroke();}
      circle(x-19,y+6,2.2,'#d49a84');circle(x+19,y+6,2.2,'#d49a84');
    }else{round(x-15+ex,y-7+ey,8,eyeH,3,'#c7d8af');round(x+7+ex,y-7+ey,8,eyeH,3,'#c7d8af');}
    ctx.strokeStyle='#c7d8af';ctx.lineWidth=1.6;ctx.lineCap='round';
    if(active&&expression==='surprised'){ctx.beginPath();ctx.arc(x,y+10,2.7,0,Math.PI*2);ctx.stroke();}
    else {ctx.beginPath();ctx.moveTo(x-4,y+9);ctx.quadraticCurveTo(x,y+(active?16:13),x+4,y+9);ctx.stroke();}
    ctx.lineCap='butt';ctx.restore();
    if((sleepy||active||play)&&!(speech && now<speechUntil)){
      ctx.font='500 12px monospace';ctx.fillStyle=active?'#c38e72':floor;
      const symbol=sleepy?'z Z': ['pet','love','happy','shy'].includes(mood)?'♥':mood==='wave'?'hi!':mood==='follow'||mood==='fetch'?'?':mood==='kick'?'↗':'!';
      const float=active&&mood==='love'?Math.sin(now/180)*3:0;
      const sx=clamp(x+35,5,w-30),sy=Math.max(15,y-30+float);
      if(!obstacles.some(a=>sx>a.l-8&&sx<a.r+8&&sy>a.t-8&&sy<a.b+8)){
        ctx.fillText(symbol,sx,sy);
        if(active&&mood==='love')ctx.fillText('♥',clamp(sx+9,5,w-13),Math.max(12,sy-16));
      }
    }
    // A brief, theme-aware speech bubble follows Buddy, never the text column.
    if(speech && now<speechUntil && !sleepy) drawSpeech(x,y,now);
  }
  function drawSpeech(x,y,now){
    ctx.save();ctx.font='500 11px monospace';
    const bw=Math.ceil(ctx.measureText(speech).width)+24,bh=30;
    const candidates=[[x-bw/2,y-82],[x+49,y-40],[x-49-bw,y-40],[x-bw/2,y+45]];
    const overlaps=(l,t,a)=>l<a.r+8&&l+bw>a.l-8&&t<a.b+8&&t+bh>a.t-8;
    let spot=null;
    for(const [cx,cy] of candidates){
      const l=clamp(cx,8,w-bw-8),t=clamp(cy,6,h-bh-17);
      if(w<bw+16||obstacles.some(a=>overlaps(l,t,a)))continue;
      if(l<x+40&&l+bw>x-40&&t<y+34&&t+bh>y-42)continue;
      spot={l,t};break;
    }
    if(spot){
      const {l,t}=spot;
      ctx.globalAlpha=motion.matches?1:Math.min(1,(speechUntil-now)/240);
      round(l,t,bw,bh,8,palette[4],palette[5]);
      ctx.fillStyle=palette[6];ctx.textAlign='center';ctx.textBaseline='middle';
      ctx.fillText(speech,l+bw/2,t+bh/2);
    }
    ctx.restore();
  }
  function frame(now) {
    raf=0;
    if(!visible||document.hidden||paused)return;
    const dt=previous?Math.min((now-previous)/1000,.05):0;
    previous=now;accumulator+=dt;
    while(accumulator>=STEP){step(STEP,now);accumulator-=STEP;}
    personality(now);
    if(play)message('Buddy is going after it!');
    else if(gravity&&now-lastActive>14000)message('Buddy is taking a nap.');
    else if(now>expressionUntil&&now-lastActive>2200)message('Buddy is curious.');
    draw(now);raf=requestAnimationFrame(frame);
  }
  function schedule() {
    if(!visible||document.hidden||paused){if(raf)cancelAnimationFrame(raf);raf=0;previous=0;accumulator=0;return;}
    if(!raf){previous=0;accumulator=0;raf=requestAnimationFrame(frame);}
  }
  function resume() {
    if(paused){paused=false;updateControls();schedule();}
  }
  function point(e) {
    const r=canvas.getBoundingClientRect();
    return {x:e.clientX-r.left,y:e.clientY-r.top};
  }
  function hitObject(q) {
    return [...objects].reverse().find(o=>Math.hypot(o.x-q.x,o.y-q.y)<o.r+8);
  }
  function spawnPosition(q,r=9) {
    if(!q || q.x<0 || q.x>w || q.y<0 || q.y>h-13 || w<2*r+8 || h<2*r+15)return null;
    const x=clamp(q.x,r+4,w-r-4),y=clamp(q.y,r+2,h-13-r);
    if(obstacles.some(a=>x>a.l-r-2&&x<a.r+r+2&&y>a.t-r-2&&y<a.b+r+2))return null;
    if(objects.some(o=>Math.hypot(o.x-x,o.y-y)<o.r+r+3))return null;
    return {x,y};
  }
  function spawnAt(q) {
    const kind=pickWeighted(shapeWeights);
    const wanted=pickWeighted([[sizes[0],20],[sizes[1],45],[sizes[2],28],[sizes[3],7]]);
    let r=w<420?Math.min(wanted,24):wanted;
    let at=spawnPosition(q,r);if(!at&&r>9){r=9;at=spawnPosition(q,r);}if(!at)return false;
    // Validate space before eviction, so an invalid click never removes a toy.
    while(objects.length-1>=objectLimit())if(!recycleOldest())return false;
    resume();
    const material=kind==='star'?'metal':kind==='ball'?pickWeighted([['rubber',80],['foam',12],['metal',8]]):pickWeighted([['wood',50],['foam',30],['metal',20]]);
    const color=kind==='star'?'#dfb985':colors[Math.floor(Math.random()*colors.length)];
    const o=body(at.x,at.y,r,color,kind,material);
    if(kind!=='ball')o.angle=(Math.random()-.5)*.7;
    // Place the object at the chosen spot; normal physics takes over immediately.
    objects.push(o);
    dismissSpawnHint();
    lastActive=performance.now();
    if(kind==='star'){react('love','A rare star!',2300);speak('A little star!',2300);}
    updateControls();draw(lastActive);
    return true;
  }
  // A press starting on empty space immediately adds one toy. A held
  // press continues at a bounded rate, even if toys drift under the pointer.
  function validSpawnPoint(q) {
    const rect = canvas.getBoundingClientRect();
    return q && q.x >= 0 && q.x <= w && q.y >= 0 && q.y <= h-13 &&
      document.elementFromPoint(rect.left+q.x, rect.top+q.y) === canvas &&
      !obstacles.some(a=>q.x>a.l && q.x<a.r && q.y>a.t && q.y<a.b);
  }
  function repeatSpawn(press) {
    if (emptyPress !== press) return;
    if (!visible || document.hidden) { cancelEmptyPress(); return; }
    const q = press.point;
    if (validSpawnPoint(q)) {
      if (!spawnAt(q)) {
        // Search more nearby space when the cursor's immediate area fills up.
        let placed = false;
        for (const radius of [26, 52, 78, 104, 140, 180]) {
          for (let i=0; i<12; i++) {
            const angle=(i+press.sequence)*Math.PI/6;
            const at={x:q.x+radius*Math.cos(angle),y:q.y+radius*Math.sin(angle)};
            if (validSpawnPoint(at) && spawnPosition(at) && spawnAt(at)) {
              placed=true; break;
            }
          }
          if (placed) break;
        }
      }
      press.sequence++;
    }
    holdTimer = setTimeout(()=>repeatSpawn(press), HOLD_INTERVAL);
  }
  canvas.addEventListener('pointerdown',e=>{
    if(held||emptyPress||!e.isPrimary||e.button!==0)return;
    notice(point(e),performance.now());
    const target=hitObject(pointer);
    if(!target){
      if(validSpawnPoint(pointer)){
        emptyPress={id:e.pointerId,point:pointer,sequence:0};
        const press=emptyPress;
        canvas.setPointerCapture(e.pointerId);
        spawnAt(pointer);
        holdTimer=setTimeout(()=>repeatSpawn(press),HOLD_DELAY);
      }
      return;
    }
    stopPlay();resume();canvas.setPointerCapture(e.pointerId);
    held={object:target,id:e.pointerId,dx:target.x-pointer.x,dy:target.y-pointer.y,last:performance.now(),started:performance.now(),startX:pointer.x,startY:pointer.y,moved:false,vx:0,vy:0};
    wake(target);target.vx=target.vy=target.spin=0;
    react('happy',target===buddy?'Pick me up or tap me!':'Give it a toss.');
  });
  canvas.addEventListener('pointermove',e=>{
    if(held&&held.id!==e.pointerId)return;
    const q=point(e);
    if(emptyPress&&emptyPress.id===e.pointerId){
      emptyPress.point=q;
    }
    notice(q,performance.now());
    if(held){
      lastActive=performance.now();
      if(Math.hypot(pointer.x-held.startX,pointer.y-held.startY)>9)held.moved=true;
      const o=held.object,now=performance.now(),dt=Math.max((now-held.last)/1000,1/120);
      const x=clamp(pointer.x+held.dx,o.r+4,w-o.r-4),y=clamp(pointer.y+held.dy,o.r+2,h-13-o.r);
      held.vx=.5*held.vx+.5*clamp((x-o.x)/dt,-850,850);
      held.vy=.5*held.vy+.5*clamp((y-o.y)/dt,-850,850);
      // Subdivide drag motion so the pointer cannot pull a body through text.
      const dx=x-o.x,dy=y-o.y,n=Math.max(1,Math.ceil(Math.hypot(dx,dy)/5));
      for(let i=0;i<n;i++){o.x+=dx/n;o.y+=dy/n;bounds(o);}
      o.vx=held.vx;o.vy=held.vy;held.last=now;
    }
    if(paused)draw(performance.now());
  });
  function release(e, toss) {
    if(emptyPress?.id===e.pointerId){
      cancelEmptyPress();return;
    }
    if(!held||held.id!==e.pointerId)return;
    const now=performance.now(),o=held.object,moving=now-held.last<100;
    const isTap=toss&&o===buddy&&!held.moved&&now-held.started<650;
    o.vx=toss&&moving&&!isTap?held.vx:0;o.vy=toss&&moving&&!isTap?held.vy:0;
    const origin={x:held.startX,y:held.startY};
    const thrown=toss&&held.moved&&o!==buddy&&Math.hypot(o.vx,o.vy)>65;
    if(thrown)o.spin=clamp((o.vx*.013-o.vy*.006),-8,8);
    held=null;
    if(thrown)startPlay(o,origin,now);
    if(isTap)pet(now);
    else if(toss&&o===buddy){react('happy','Wheee! Nice toss.',1500);nextAction=now+2500;}
    if(canvas.hasPointerCapture(e.pointerId))canvas.releasePointerCapture(e.pointerId);
  }
  canvas.addEventListener('pointerup',e=>release(e,true));
  canvas.addEventListener('pointercancel',e=>release(e,false));
  window.addEventListener('blur', cancelEmptyPress);
  canvas.addEventListener('contextmenu',e=>{ if(emptyPress) e.preventDefault(); });
  canvas.addEventListener('lostpointercapture',e=>release(e,false));
  canvas.addEventListener('pointerleave',()=>{if(!held){pointer=null;nearSince=0;greeted=false;}});
  // Keyboard fallback finds an unoccupied spot without covering the introduction.
  $('add').addEventListener('click',()=>{
    for(let y=42;y<h-20;y+=42)for(let x=Math.floor(w*.75);x>20;x-=42){
      if(spawnAt({x,y}))return;
    }
    for(let y=42;y<h-20;y+=42)for(let x=42;x<w-20;x+=42){
      if(spawnAt({x,y}))return;
    }
  });
  $('gravity').addEventListener('click',()=>{
    stopPlay();resume();gravity=!gravity;wakeAll();
    if(!gravity)objects.forEach((o,i)=>{o.vy=-75-(i%3)*27;o.vx=(i%2?1:-1)*(25+Math.min(i,15)*7);});
    react('surprised',gravity?'Back down to earth.':'Look, no gravity!');updateControls();
  });
  $('nudge').addEventListener('click',()=>{
    stopPlay();resume();greeting=(greeting+1)%3;
    if(greeting===1){react('wave','Hi! Nice to meet you.',1900);}
    else if(greeting===2){if(gravity)hop(0,235);else buddy.vy=-120;react('love','A little happy hop!',2000);}
    else {react('shy','Buddy is happy to see you.',1800);}
    nextAction=performance.now()+3500;
  });
  $('reset').addEventListener('click',reset);
  controls.forEach(k=>$(k).disabled=false);
  resize();
  if(world){
    // Font loading and responsive changes can move the protected DOM areas.
    document.fonts?.ready.then(()=>{measureObstacles();wakeAll();objects.forEach(bounds);draw(performance.now());});
    if('ResizeObserver' in window){const ro=new ResizeObserver(()=>{measureObstacles();wakeAll();objects.forEach(bounds);draw(performance.now());});world.querySelectorAll('.hero-copy-column').forEach(el=>ro.observe(el));}
    world.addEventListener('pointermove',e=>{if(!held&&e.pointerType==='mouse'){notice(point(e),performance.now());if(paused)draw(performance.now());}}, {passive:true});
    world.addEventListener('pointerleave',()=>{if(!held){pointer=null;nearSince=0;greeted=false;}});
  }
  if('ResizeObserver' in window)new ResizeObserver(resize).observe(canvas);
  else window.addEventListener('resize',resize,{passive:true});
  new MutationObserver(()=>{readPalette();draw(performance.now());}).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
  if('IntersectionObserver' in window)new IntersectionObserver(entries=>{visible=entries[0].isIntersecting;if(!visible){cancelEmptyPress();}schedule();},{threshold:0}).observe(canvas);
  if ('IntersectionObserver' in window) {
    const hintObserver = new IntersectionObserver(entries => {
      if (entries[0].intersectionRatio >= .35) {
        showSpawnHint();
        if (hintShown || hintDismissed) hintObserver.disconnect();
      }
    }, {threshold:.35});
    hintObserver.observe(canvas);
  } else showSpawnHint();
  document.addEventListener('visibilitychange',()=>{
    if(document.hidden){cancelEmptyPress();if(hintShown)hideSpawnHint();}
    else if(!hintShown && !hintDismissed) {
      const r=canvas.getBoundingClientRect();
      const overlap=Math.max(0,Math.min(r.bottom,innerHeight)-Math.max(r.top,0));
      if(r.height && overlap/r.height>=.35)showSpawnHint();
    }
    schedule();
  });
  motion.addEventListener?.('change',e=>{if(e.matches){stopPlay();paused=true;message('Tap an object to start.');updateControls();schedule();draw(performance.now());}else{paused=false;schedule();}});
  compactDevice.addEventListener?.('change',()=>{trimToLimit();wakeAll();draw(performance.now());});
  schedule();
})();
