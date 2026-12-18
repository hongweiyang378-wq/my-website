(function(){
"use strict";

/* ============================ constants ============================ */
const U = {
  room:   "bin/img/room.webp",
  loop:   "bin/img/roomloop.mp4",
  base07: "bin/img/base07.webp",
  base08: "bin/img/base08.webp",
  base09: "bin/img/base09.webp",
  ink07:  "bin/img/ink07.webp",
  ink08:  "bin/img/ink08.webp",
  ink09:  "bin/img/ink09.webp",
  sheA:   "bin/img/sheetA.webp",
  sheB:   "bin/img/sheetB.webp",
  she08:  "bin/img/sheet08.webp",
  she09:  "bin/img/sheet09.webp"
};

const SHEETS = { A:U.sheA, B:U.sheB, "08":U.she08, "09":U.she09 };

const SPR = {
  magnifier:["A",116,22,275,484],
  suspect07:["A",530,92,469,329],
  photo07a:["A",66,555,382,419],
  photo07b:["A",577,556,377,423],
  note:["B",24,66,466,392],
  binder:["B",550,175,448,228],
  banner:["B",13,675,487,174],
  pin:["B",639,654,130,202],
  watch:["08",28,22,462,462],
  suspect08:["08",524,73,474,383],
  photo08a:["08",60,532,388,459],
  photo08b:["08",567,534,388,457],
  key:["09",12,32,465,438],
  suspect09:["09",516,72,494,371],
  photo09a:["09",58,512,393,467],
  photo09b:["09",572,515,386,467]
};

const BW = 900, BH = 605;
const POSE = { cx:528.741, cy:295.829, s:0.984, rx:19.846, ry:22.04, rz:-11.131, P:1428.395 };

const REDUCED = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/* ============================ dom ============================ */
const $ = s => document.querySelector(s);
const bookEl = $("#book"), stageEl = $("#stage"), stageWrap = $("#stageWrap");
const shadowEl = $("#shadow"), slabB = $("#slabB"), slab1 = $("#slab1"), slab2 = $("#slab2");
const pgLeft = $("#pgLeft"), pgRight = $("#pgRight");
const leafEl = $("#leaf"), leafF = $("#leafF"), leafB = $("#leafB");
const closedEl = $("#closed"), blockEl = $("#block"), coverEl = $("#cover"), coverB = $("#coverB");
const rpageEl = $("#rpage");
const magEl = $("#mag"), lensEl = $("#lens"), lensInner = $("#lensInner");
const copyEl = $("#copy"), tabL = $("#tabL"), tabR = $("#tabR");
const titleEl = $(".title"), portraitEl = $(".portrait"), controlsEl = $(".controls");
const btnNext = $("#btnNext"), btnBack = $("#btnBack");

/* ============================ math ============================ */
const D2R = Math.PI/180;
let tiltX = 0, tiltY = 0;   // degrees

function project(u,v,z){
  const s = POSE.s;
  let x = (u - BW/2)*s, y = (v - BH/2)*s, zz = z*s;
  const a = (POSE.ry + tiltY)*D2R, b = (POSE.rx + tiltX)*D2R, c = POSE.rz*D2R;
  const ca = Math.cos(a), sa = Math.sin(a);
  const x1 = x*ca + zz*sa, z1 = -x*sa + zz*ca;
  const cb = Math.cos(b), sb = Math.sin(b);
  const y2 = y*cb - z1*sb, z2 = y*sb + z1*cb;
  const cc = Math.cos(c), sc = Math.sin(c);
  const X = x1*cc - y2*sc, Y = x1*sc + y2*cc;
  const k = POSE.P/(POSE.P - z2);
  return { x: POSE.cx + X*k, y: POSE.cy + Y*k };
}

function unproject(X,Y,z){
  let u = BW/2, v = BH/2;
  for (let i=0;i<12;i++){
    const p = project(u,v,z);
    const fx = p.x - X, fy = p.y - Y;
    const pu = project(u+1,v,z), pv = project(u,v+1,z);
    const a11 = pu.x - p.x, a12 = pv.x - p.x;
    const a21 = pu.y - p.y, a22 = pv.y - p.y;
    const det = a11*a22 - a12*a21;
    if (Math.abs(det) < 1e-9) break;
    const du = (-fx*a22 + fy*a12)/det;
    const dv = (fx*a21 - fy*a11)/det;
    u += du; v += dv;
    if (Math.abs(du) < 1e-4 && Math.abs(dv) < 1e-4) break;
  }
  return { u, v };
}

function bezier(x1,y1,x2,y2){
  const A=(a,b)=>1-3*b+3*a, B=(a,b)=>3*b-6*a, C=a=>3*a;
  const cal=(t,a,b)=>((A(a,b)*t+B(a,b))*t+C(a))*t;
  const sl=(t,a,b)=>3*A(a,b)*t*t+2*B(a,b)*t+C(a);
  return function(x){
    if (x<=0) return 0;
    if (x>=1) return 1;
    let t = x;
    for (let i=0;i<8;i++){
      const s = sl(t,x1,x2);
      if (Math.abs(s) < 1e-6) break;
      t -= (cal(t,x1,x2) - x)/s;
    }
    return cal(t,y1,y2);
  };
}
const EASE_OUT   = bezier(.2,.7,.2,1);
const EASE_BOOK  = bezier(.16,.8,.24,1);
const EASE_COVER = bezier(.6,.05,.3,1);
const EASE_LEAF  = bezier(.55,.05,.35,1);

const wait = ms => new Promise(r => setTimeout(r, ms));
const clamp = (v,a,b) => v<a?a:v>b?b:v;

/* ============================ sprites ============================ */
function applySprite(el, key, x,y,w,h){
  const url = SHEETS[SPR[key][0]];
  el.style.backgroundImage = 'url("' + url + '")';
  el.style.backgroundSize = (1024/w*100).toFixed(4) + "% " + (1024/h*100).toFixed(4) + "%";
  el.style.backgroundPosition = (x/(1024-w)*100).toFixed(4) + "% " + (y/(1024-h)*100).toFixed(4) + "%";
  el.style.backgroundRepeat = "no-repeat";
  return {w,h};
}

/* ============================ preload ============================ */
[U.base07,U.base08,U.base09,U.ink07,U.ink08,U.ink09,U.sheA,U.sheB,U.she08,U.she09]
  .forEach(u => { const i = new Image(); i.src = u; });

/* ============================ case data ============================ */
const CASES = [
  {
    base: U.base07, ink: U.ink07, num:"07",
    copy: [
      "Case 07 opens at the south gate of Old Wexmoor, where the old bell tower clock stopped at nine on a still night. A town map, two photographs and a torn note are all Mara Quill has before the town wakes and the trail starts to cool.",
      "Move the lens slowly across both pages to reveal the hidden notes which the ink alone will never show."
    ],
    items: [
      {k:"suspect", key:"suspect07", cx:722, cy:168, w:352, r:-5, z:13, label:"Suspect card"},
      {k:"photo",   key:"photo07a", cx:572, cy:352, w:182, r:-3, z:11, label:"Case photograph"},
      {k:"photo",   key:"photo07b", cx:697, cy:434, w:178, r: 8, z:14, label:"Case photograph"}
    ],
    pts: [[163,231],[96,394],[261,363]],
    closed: true
  },
  {
    base: U.base08, ink: U.ink08, num:"08",
    copy: [
      "Case 08 moves down to the harbour, where a brass pocket watch washed up beneath the old lighthouse at low tide. A woman in a wide hat was seen on the pier at dusk, and the night ferry left eleven minutes before it was due to leave.",
      "Move the lens slowly across both pages to reveal what the rising tide tried so very hard to wash away."
    ],
    items: [
      {k:"suspect", key:"suspect08", cx:722, cy:168, w:352, r:-4, z:13, label:"Suspect card"},
      {k:"photo",   key:"photo08a", cx:690, cy:388, w:168, r:-4, z:11, label:"Case photograph"},
      {k:"photo",   key:"photo08b", cx:800, cy:472, w:160, r: 6, z:14, label:"Case photograph"},
      {k:"cut",     key:"watch",    cx:566, cy:520, w:128, r:-10, z:26, label:"Brass pocket watch"}
    ],
    pts: [[379,283],[341,440],[501,408]]
  },
  {
    base: U.base09, ink: U.ink09, num:"09",
    copy: [
      "Case 09 ends at the old railway station, where a tiny brass key was found taped beneath platform three. The station master swears the 9:15 never left, yet the timetable, the ticket office and the water tower all tell another story.",
      "Move the lens slowly across both pages to reveal the single clue that no one was ever meant to locate."
    ],
    items: [
      {k:"suspect", key:"suspect09", cx:722, cy:168, w:352, r:-5, z:13, label:"Suspect card"},
      {k:"photo",   key:"photo09a", cx:690, cy:388, w:168, r:-3, z:11, label:"Case photograph"},
      {k:"photo",   key:"photo09b", cx:800, cy:472, w:160, r: 7, z:14, label:"Case photograph"},
      {k:"cut",     key:"key",      cx:566, cy:522, w:128, r: 8, z:26, label:"Brass key"}
    ],
    pts: [[251,322],[386,290],[51,540]]
  }
];

/* ============================ build book ============================ */
function makeItem(o){
  const el = document.createElement("div");
  el.className = "item";
  el.dataset.k = o.k;
  el._z = o.z; el._r = o.r;

  const t = document.createElement("div");
  t.className = "item-t";

  const s = document.createElement("div");
  s.className = "sprite" + ((o.k==="dec" && !o.shadow) ? "" : " sh");
  const d = SPR[o.key];
  applySprite(s, o.key, d[1],d[2],d[3],d[4]);
  s.style.aspectRatio = d[3] + " / " + d[4];
  s.style.width = "100%";
  s.style.opacity = "0";

  if (o.label){ s.setAttribute("role","img"); s.setAttribute("aria-label", o.label); }
  else s.setAttribute("aria-hidden","true");

  if (o.k === "cut"){ s.style.filter = "drop-shadow(0 7px 7px rgba(40,16,4,.33))"; }

  t.appendChild(s);
  el.appendChild(t);

  el.style.width = o.w + "px";
  el.style.opacity = "1";

  const base = o.k === "cut"
    ? "translateZ(" + o.z + "px) rotate(" + o.r + "deg) rotateX(-38deg)"
    : "translateZ(" + o.z + "px) rotate(" + o.r + "deg)";
  el._baseT = base;
  el._t = t; el._s = s;
  t.style.transform = base;

  return el;
}

function placeItem(el, cx, cy, z){
  const p = project(cx, cy, 0);
  const uv = unproject(p.x, p.y, z);
  el.style.left = uv.u.toFixed(2) + "px";
  el.style.top  = uv.v.toFixed(2) + "px";
}

/* build case layers */
const caseEls = [];
CASES.forEach((c, ci) => {
  const layer = document.createElement("div");
  layer.className = "case";
  layer.style.display = "none";

  // string
  const NS = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class","string");
  svg.setAttribute("viewBox","0 0 900 605");
  svg.setAttribute("aria-hidden","true");
  let d = "";
  c.pts.forEach((p,i)=>{ d += (i? "L":"M") + p[0] + " " + p[1] + " "; });
  if (c.num === "07") d += "Z";
  const path = document.createElementNS(NS,"path");
  path.setAttribute("d", d);
  svg.appendChild(path);
  layer.appendChild(svg);
  layer._path = path;

  // pins
  c.pts.forEach(p => {
    const pin = makeItem({k:"dec", key:"pin", w:22, r:0, z:5, shadow:true});
    pin._z = 5;
    placeItem(pin, p[0], p[1] + 9, 5);
    layer.appendChild(pin);
  });

  // evidence
  c.items.forEach(it => {
    const el = makeItem(it);
    placeItem(el, it.cx, it.cy, it.z);
    layer.appendChild(el);
    if (it.k === "suspect"){
      const clip = makeItem({k:"dec", key:"binder", w:128, r:84, z:24, shadow:true});
      clip._z = 24;
      placeItem(clip, it.cx + it.w*0.47, it.cy - 48, 24);
      layer.appendChild(clip);
    }
  });

  bookEl.appendChild(layer);
  caseEls.push(layer);
});

/* persistent items */
const pers = document.createElement("div");
pers.className = "case";
bookEl.appendChild(pers);

const noteEl = makeItem({k:"note", key:"note", w:262, r:-3, z:16, label:"Torn note: meet me at the south gate after the briefing"});
placeItem(noteEl, 128, 104, 16);
pers.appendChild(noteEl);

const binderEl = makeItem({k:"dec", key:"binder", w:150, r:90, z:22, shadow:true});
placeItem(binderEl, 8, 423, 22);
pers.appendChild(binderEl);

const bannerEl = makeItem({k:"dec", key:"banner", w:392, r:4, z:7});
placeItem(bannerEl, 238, 512, 7);
const bannerTxt = document.createElement("div");
bannerTxt.className = "banner-txt";
bannerTxt.textContent = "— Case 07 —";
bannerEl._t.appendChild(bannerTxt);
pers.appendChild(bannerEl);

/* magnifier — must sit above everything, so put it after pers */
bookEl.appendChild(magEl);

(function setupMag(){
  const d = SPR.magnifier;
  const sp = magEl.querySelector(".sprite");
  applySprite(sp, "magnifier", d[1],d[2],d[3],d[4]);
  sp.style.aspectRatio = "";
  sp.style.backgroundSize = (1024/d[3]*100).toFixed(4) + "% " + (1024/d[4]*100).toFixed(4) + "%";
})();

/* ============================ case switching helpers ============================ */
let cur = 0;
let lensActive = false;

function setHalf(el, url, pos){
  el.style.backgroundImage = 'url("' + url + '")';
  el.style.backgroundSize = "900px 605px";
  el.style.backgroundPosition = pos;
}

function applyCase(idx){
  const c = CASES[idx];
  setHalf(pgLeft, c.base, "0px 0px");
  setHalf(pgRight, c.base, "-450px 0px");
  lensInner.style.backgroundImage = 'url("' + c.ink + '")';
  bannerTxt.textContent = "— Case " + c.num + " —";
  copyEl.innerHTML = c.copy.map(t => "<p>" + t + "</p>").join("");
  caseEls.forEach((l,i)=>{ l.style.display = i===idx ? "block" : "none"; });
}

function restoreItems(layer){
  layer.querySelectorAll(".item").forEach(it => {
    it._t.getAnimations().forEach(a=>a.cancel());
    it._s.getAnimations().forEach(a=>a.cancel());
    it._t.style.transform = it._baseT;
    it._s.style.opacity = "1";
  });
  const path = layer._path;
  if (path){ path.getAnimations().forEach(a=>a.cancel()); path.style.strokeDashoffset = "0"; path.style.opacity = "1"; }
  const str = layer.querySelector(".string");
  if (str) str.style.opacity = "1";
}

function hideItems(layer){
  layer.querySelectorAll(".item").forEach(it => {
    it._t.getAnimations().forEach(a=>a.cancel());
    it._s.getAnimations().forEach(a=>a.cancel());
    it._t.style.transform = it._baseT;
    it._s.style.opacity = "0";
  });
  const str = layer.querySelector(".string");
  if (str) str.style.opacity = "0";
}

/* ============================ animations ============================ */
function itemsOut(layer){
  const items = Array.from(layer.querySelectorAll(".item")).sort((a,b)=>b._z - a._z);
  items.forEach((it,i) => {
    it._t.animate(
      [{transform: it._baseT}, {transform:"translateZ(90px) translateY(-30px) rotate(-4deg)"}],
      {duration:300, delay:i*22, easing:"cubic-bezier(.5,0,.8,.4)", fill:"forwards"});
    it._s.animate([{opacity:1},{opacity:0}],
      {duration:300, delay:i*22, easing:"cubic-bezier(.5,0,.8,.4)", fill:"forwards"});
  });
  const str = layer.querySelector(".string");
  if (str) str.animate([{opacity:1},{opacity:0}], {duration:240, easing:"ease-in", fill:"forwards"});
}

function itemsIn(layer){
  const strEl = layer.querySelector(".string");
  if (strEl) strEl.style.opacity = "1";
  const items = Array.from(layer.querySelectorAll(".item"));
  const normals = items.filter(it => it.dataset.k !== "pin" && it.dataset.k !== "dec-pin");
  const pins = items.filter(it => it._isPin);
  const others = items.filter(it => it.dataset.k === "dec" && !it._isPin);

  let i = 0;
  normals.forEach(it => {
    const isCut = it.dataset.k === "cut";
    const d = isCut ? 900 : 640;
    const delay = i * 110; i++;
    const off = (isCut ? 120 : 150);
    const kf = isCut ? [
      {transform:"translateZ(" + off + "px) rotate(" + it._r + "deg) rotateX(0deg) scale(1.1)", offset:0},
      {transform:"translateZ(-4px) rotate(" + it._r + "deg) rotateX(-46deg) scale(1)", offset:0.6},
      {transform: it._baseT, offset:1}
    ] : [
      {transform:"translateZ(" + off + "px) translateY(-24px) rotate(" + (it._r+5) + "deg) scale(1.06)", offset:0},
      {transform:"translateZ(-4px) rotate(" + it._r + "deg) scale(.99)", offset:0.72},
      {transform: it._baseT, offset:1}
    ];
    it._t.animate(kf, {duration:d, delay, easing:"cubic-bezier(.2,.7,.25,1)", fill:"both"});
    it._s.animate([{opacity:0},{opacity:1}], {duration:Math.min(260,d*0.5), delay, fill:"both"});
  });
  others.forEach(it => {
    it._t.animate([{transform:"translateZ(150px) translateY(-24px) scale(1.06)"},{transform:it._baseT}],
      {duration:640, delay:i*110, easing:"cubic-bezier(.2,.7,.25,1)", fill:"both"});
    it._s.animate([{opacity:0},{opacity:1}], {duration:300, delay:i*110, fill:"both"});
    i++;
  });

  const pinStart = 380;
  pins.forEach((it,n) => {
    const d0 = pinStart + n*120;
    it._t.animate([
      {transform:"translateZ(60px) rotate(" + it._r + "deg) scale(1.6)"},
      {transform:it._baseT}
    ], {duration:380, delay:d0, easing:"cubic-bezier(.3,1.5,.5,1)", fill:"both"});
    it._s.animate([{opacity:0},{opacity:1}], {duration:120, delay:d0, fill:"both"});
  });

  const path = layer._path;
  if (path){
    let L = 0;
    try { L = path.getTotalLength(); } catch(e){ L = 1200; }
    path.style.strokeDasharray = L + " " + L;
    path.style.strokeDashoffset = L;
    path.animate([{strokeDashoffset:L},{strokeDashoffset:0}],
      {duration:900, delay: 420 + 120*CASES[cur].pts.length, easing:"cubic-bezier(.45,0,.2,1)", fill:"forwards"});
  }
}

/* mark pins */
caseEls.forEach((layer,ci) => {
  const items = Array.from(layer.querySelectorAll(".item"));
  const n = CASES[ci].pts.length;
  for (let i=0;i<n;i++) items[i]._isPin = true;
});

/* ============================ copy / banner swap ============================ */
async function swapCopy(newCopy){
  const a = copyEl.animate(
    [{opacity:1, transform:"translateY(0)", filter:"blur(0px)"},
     {opacity:0, transform:"translateY(-8px)", filter:"blur(4px)"}],
    {duration:260, easing:"ease-in", fill:"forwards"});
  await wait(260);
  copyEl.innerHTML = newCopy.map(t=>"<p>"+t+"</p>").join("");
  a.cancel();
  Array.from(copyEl.children).forEach((p,i) => {
    p.animate([
      {opacity:0, transform:"translateY(14px)", filter:"blur(6px)"},
      {opacity:1, transform:"translateY(0)", filter:"blur(0px)"}
    ], {duration:700, delay:i*120, easing:"cubic-bezier(.2,.7,.2,1)", fill:"backwards"});
  });
}

async function swapBanner(txt){
  const a = bannerTxt.animate(
    [{opacity:1, filter:"blur(0)"},{"opacity":0, filter:"blur(6px)"}],
    {duration:350, easing:"ease-in", fill:"forwards"});
  await wait(380);
  bannerTxt.textContent = txt;
  a.cancel();
  bannerTxt.animate([{opacity:0,filter:"blur(6px)"},{opacity:1,filter:"blur(0)"}],
    {duration:350, easing:"ease-out", fill:"none"});
}

/* ============================ page turn ============================ */
function pageTurn(dir, fromIdx, toIdx){
  const fB = CASES[fromIdx].base, tB = CASES[toIdx].base;

  if (dir > 0){
    setHalf(pgLeft,  fB, "0px 0px");
    setHalf(pgRight, tB, "-450px 0px");
    setHalf(leafF,   fB, "-450px 0px");
    setHalf(leafB,   tB, "0px 0px");
  } else {
    setHalf(pgLeft,  tB, "0px 0px");
    setHalf(pgRight, fB, "-450px 0px");
    setHalf(leafF,   tB, "-450px 0px");
    setHalf(leafB,   fB, "0px 0px");
  }

  const start = dir > 0 ? 0 : -180;
  const end   = dir > 0 ? -180 : 0;
  leafEl.style.transform = "translateZ(1px) rotateY(" + start + "deg)";
  leafEl.classList.add("on");
  leafF.style.filter = pgLeft.style.filter = pgRight.style.filter = "";

  let inkDone = false;
  const t0 = performance.now();

  return new Promise(resolve => {
    function step(){
      const el = performance.now() - t0;
      const p = Math.min(1, el/950);
      const e = EASE_LEAF(p);
      const ang = start + (end - start)*e;
      const z = 1 + 29*Math.sin(Math.PI*p);
      leafEl.style.transform = "translateZ(" + z.toFixed(2) + "px) rotateY(" + ang.toFixed(3) + "deg)";

      const dip = 0.8 + 0.2*Math.cos(Math.PI*p);
      leafF.style.filter = "brightness(" + dip.toFixed(3) + ")";
      leafB.style.filter = "brightness(" + dip.toFixed(3) + ")";

      if (p < 0.5){
        const q = p/0.5;
        pgLeft.style.filter  = "brightness(" + (1 - 0.38*Math.sin(Math.PI*q)).toFixed(3) + ")";
        pgRight.style.filter = "brightness(1)";
      } else {
        const q = (p-0.5)/0.5;
        pgRight.style.filter = "brightness(" + (1 - 0.38*Math.sin(Math.PI*q)).toFixed(3) + ")";
        pgLeft.style.filter  = "brightness(1)";
      }

      if (!inkDone && el >= 470){
        inkDone = true;
        lensInner.style.backgroundImage = 'url("' + CASES[toIdx].ink + '")';
      }

      if (p < 1) requestAnimationFrame(step);
      else {
        leafEl.classList.remove("on");
        leafEl.style.transform = "translateZ(1px) rotateY(0deg)";
        leafF.style.filter = leafB.style.filter = "";
        pgLeft.style.filter = pgRight.style.filter = "brightness(1)";
        setHalf(pgLeft, tB, "0px 0px");
        setHalf(pgRight, tB, "-450px 0px");
        resolve();
      }
    }
    requestAnimationFrame(step);
  });
}

/* ============================ turn logic ============================ */
let turning = false, lastTurn = -1e9, pending = null;

function updateTabs(){
  tabL.disabled = cur === 0;
  tabR.disabled = cur === CASES.length-1;
}

async function doTurn(dir){
  const from = cur, to = cur + dir;
  turning = true;
  lastTurn = performance.now();
  pending = null;

  const oldLayer = caseEls[from], newLayer = caseEls[to];

  updateTabs();

  // 1. items out
  itemsOut(oldLayer);
  swapCopy(CASES[to].copy);
  swapBanner("— Case " + CASES[to].num + " —");
  await wait(260);
  setTimeout(()=>{ oldLayer.style.display = "none"; }, 420 - 260);

  // 2. page turn
  cur = to;
  await pageTurn(dir, from, to);

  // 3. items in
  newLayer.style.display = "block";
  cur = to;
  applyCaseLater(newLayer, to);
  const nItems = newLayer.querySelectorAll(".item").length;
  await wait(640 + 110*nItems + 500);
  turning = false;
}

function applyCaseLater(layer, idx){
  restoreItems(layer);
  itemsIn(layer);
  lensInner.style.backgroundImage = 'url("' + CASES[idx].ink + '")';
  updateTabs();
}

function requestTurn(dir){
  if (turning || performance.now() - lastTurn < 1100){ pending = dir; return; }
  const t = cur + dir;
  if (t < 0 || t >= CASES.length) return;
  doTurn(dir);
}

setInterval(() => {
  if (pending !== null && !turning && performance.now() - lastTurn >= 1100){
    const d = pending; pending = null;
    const t = cur + d;
    if (t >= 0 && t < CASES.length) doTurn(d);
  }
}, 120);

/* ============================ inputs ============================ */
tabR.addEventListener("click", ()=>requestTurn(1));
tabL.addEventListener("click", ()=>requestTurn(-1));
btnNext.addEventListener("click", ()=>{
  if (cur === CASES.length-1) requestTurn(-1); else requestTurn(1);
});
btnBack.addEventListener("click", ()=>requestTurn(-1));

window.addEventListener("keydown", e => {
  if (e.metaKey || e.ctrlKey || e.altKey) return;
  const k = e.key;
  if (k === "ArrowRight" || k === "e" || k === "E" || k === "PageDown"){ e.preventDefault(); requestTurn(1); }
  else if (k === "ArrowLeft" || k === "q" || k === "Q" || k === "b" || k === "B" || k === "PageUp"){ e.preventDefault(); requestTurn(-1); }
});

/* wheel */
let wHist = [], wLast = 0, wArmed = true;
window.addEventListener("wheel", e => {
  if (document.body.classList.contains("stacked")) return;
  e.preventDefault();
  const dx = Math.abs(e.deltaX), dy = Math.abs(e.deltaY);
  let mag = Math.max(dx, dy);
  if (mag === 0) return;
  if (e.deltaMode === 1) mag *= 33;
  else if (e.deltaMode === 2) mag *= window.innerHeight;
  const now = performance.now();
  if (now - wLast > 180){ wHist = []; wArmed = true; }
  const prev = wHist.length ? wHist[wHist.length-1] : 0;
  if (wHist.length && mag < prev*0.97) wArmed = true;

  const last4 = wHist.slice(-4);
  const avg = last4.length ? last4.reduce((a,b)=>a+b,0)/last4.length : 0;
  const impulse = wHist.length === 0 || mag > avg*1.35 + 2;

  let fire = false;
  if (wArmed && impulse){ fire = true; wArmed = false; }
  else if (wHist.length >= 2 && mag >= avg*0.98 && mag >= 8 && (now - lastTurn) >= 1100 && !turning){
    fire = true;
  }
  wHist.push(mag);
  if (wHist.length > 8) wHist.shift();
  wLast = now;
  if (fire){
    const dir = (Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX) > 0 ? 1 : -1;
    requestTurn(dir);
  }
}, { passive:false });

/* touch swipe */
let tStart = null;
stageEl.addEventListener("touchstart", e => {
  if (!document.body.classList.contains("stacked") || e.touches.length !== 1) return;
  tStart = { x:e.touches[0].clientX, y:e.touches[0].clientY, onPages:true, t:performance.now() };
}, {passive:true});
stageEl.addEventListener("touchend", e => {
  if (!tStart) return;
  const t = e.changedTouches[0];
  const dx = t.clientX - tStart.x, dy = t.clientY - tStart.y;
  if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)*1.4){
    requestTurn(dx < 0 ? 1 : -1);
  }
  tStart = null;
}, {passive:true});

/* ============================ pointer / lens ============================ */
let px = -1, py = -1, hasPointer = false, inside = false;
let leaveTime = 0;
let lensU = 0, lensV = 0, lensVU = 0, lensVV = 0, lensR = -23, lensRV = 0;
let targetU = 0, targetV = 0, targetR = -23;
const RING_X = 137*182/275, RING_Y = 138*182/275, LENS_R = 101*182/275;

const rest = unproject(435, 275, 44);
lensU = targetU = rest.u; lensV = targetV = rest.v;

function stagePoint(clientX, clientY){
  const r = stageEl.getBoundingClientRect();
  const sx = r.width / 1020, sy = r.height / 700;
  return { x: (clientX - r.left)/sx, y: (clientY - r.top)/sy };
}

window.addEventListener("pointermove", e => {
  px = e.clientX; py = e.clientY; hasPointer = true;

  if (document.body.classList.contains("stacked")) return;
  const tx = (px / window.innerWidth - 0.5) * 11;
  const ty = -(py / window.innerHeight - 0.5) * 9;
  if (!REDUCED){ targetTiltY = tx; targetTiltX = ty; }

  updateLensTarget();
}, {passive:true});

function updateLensTarget(){
  if (!lensActive) return;
  if (px < 0) { inside = false; return; }
  const sp = stagePoint(px, py);
  const uv = unproject(sp.x, sp.y, 44);
  if (uv.u > 8 && uv.u < BW-8 && uv.v > 8 && uv.v < BH-8){
    inside = true;
    targetU = uv.u; targetV = uv.v;
    targetR = -23 + (uv.u - 450)/450*10;
  } else {
    inside = false;
  }
}

let targetTiltX = 0, targetTiltY = 0;

/* ============================ render loop ============================ */
let last = performance.now();
let fx = 0, fy = 0, fs = 1;         // intro fly offsets
let introStart = -1, introEnded = false;
let coverRemoved = false;

function render(now){
  const dt = Math.min(0.05, (now - last)/1000) || 0.016;
  last = now;

  /* tilt springs */
  render.vx = (render.vx||0) + ((targetTiltX - tiltX)*40 - (render.vx||0)*11)*dt;
  render.vy = (render.vy||0) + ((targetTiltY - tiltY)*40 - (render.vy||0)*11)*dt;
  tiltX += render.vx*dt;
  tiltY += render.vy*dt;

  /* intro book fly */
  let el = now - introStart;
  if (introStart > 0 && !introEnded){
    if (el >= 250){
      const p = clamp((el-250)/1100, 0, 1);
      const e = EASE_BOOK(p);
      fx = 160*(1-e); fy = 120*(1-e); fs = 0.86 + 0.14*e;
      stageEl.style.opacity = String(Math.min(1, (el-250)/605));
    } else {
      fx = 160; fy = 120; fs = 0.86; stageEl.style.opacity = "0";
    }
    driveCover(el);
  }

  bookEl.style.transform =
    "translate(" + fx.toFixed(2) + "px," + fy.toFixed(2) + "px) scale(" + fs.toFixed(4) + ") " +
    "rotateZ(" + POSE.rz + "deg) rotateX(" + (POSE.rx + tiltX).toFixed(4) + "deg) rotateY(" + (POSE.ry + tiltY).toFixed(4) + "deg) scale(" + POSE.s + ")";

  /* lens */
  if (lensActive && !REDUCED){
    if (!inside){ if (!leaveTime) leaveTime = now; } else leaveTime = 0;
    if (!inside && leaveTime && now - leaveTime > 700){ targetU = rest.u; targetV = rest.v; targetR = -23; }
    lensVU += ((targetU - lensU)*120 - lensVU*20)*dt;
    lensVV += ((targetV - lensV)*120 - lensVV*20)*dt;
    lensU += lensVU*dt;
    lensV += lensVV*dt;
    lensRV += ((targetR - lensR)*80 - lensRV*16)*dt;
    lensR += lensRV*dt;
    updateLensTarget();
  }

  magEl.style.left = (lensU - RING_X).toFixed(2) + "px";
  magEl.style.top  = (lensV - RING_Y).toFixed(2) + "px";
  magEl.style.transform = "translateZ(44px) rotate(" + lensR.toFixed(3) + "deg)";
  lensEl.style.transform = "rotate(" + (-lensR).toFixed(3) + "deg)";
  lensInner.style.transform =
    "translate(" + (LENS_R - lensU*1.65).toFixed(2) + "px," + (LENS_R - lensV*1.65).toFixed(2) + "px)";

  roomTick(now);

  requestAnimationFrame(render);
}

/* cover drive during intro */
function driveCover(el){
  if (coverRemoved) return;
  const s = 1050, d = 1050;
  if (el < s) return;
  const p = clamp((el - s)/d, 0, 1);
  let ang, z;
  if (p < 0.5){
    const q = EASE_COVER(p/0.5);
    ang = -95*q;
    z = 29 + 7*q;
  } else {
    const q = EASE_COVER((p-0.5)/0.5);
    ang = -95 - 85*q;
    z = 36 - 34*q;
  }
  coverEl.style.transform = "translateZ(" + z.toFixed(2) + "px) rotateY(" + ang.toFixed(3) + "deg)";

  const k = 1 - (1 - 9/37)*p;
  blockEl.style.setProperty("--k", k.toFixed(4));
  rpageEl.style.transform = "translateZ(" + (28*(1-p)).toFixed(2) + "px)";

  const c = Math.cos(ang*D2R);
  let leftInset = 450;
  if (c <= -0.9){
    const t = clamp((-c - 0.9)/0.1, 0, 1);
    leftInset = 450*(1-t);
  }
  const clip = "inset(-60px -60px -60px " + leftInset.toFixed(1) + "px)";
  shadowEl.style.clipPath = clip;
  slabB.style.clipPath = clip;
  slab1.style.clipPath = clip;
  slab2.style.clipPath = clip;

  if (p >= 1) finishCover();
}

function finishCover(){
  if (coverRemoved) return;
  coverRemoved = true;
  coverEl.style.display = "none";
  closedEl.style.display = "none";
  [shadowEl, slabB, slab1, slab2].forEach(e => { e.style.clipPath = "none"; });
  pgLeft.style.visibility = "visible";
}

/* ============================ intro ============================ */
function reveal(el, opts){
  const o = opts || {};
  const y = o.y || 0, blur = o.blur || 0;
  return el.animate([
    {opacity:0, transform:"translateY(" + y + "px)", filter:blur ? "blur(" + blur + "px)" : "blur(0px)"},
    {opacity:1, transform:"translateY(0)", filter:"blur(0px)"}
  ], {duration:o.dur || 900, delay:o.delay || 0, easing:o.ease || "cubic-bezier(.2,.7,.2,1)", fill:"both"});
}

function persistentIn(){
  tabL.style.opacity = "1"; tabR.style.opacity = "1";
  bannerEl._t.style.opacity = "1";
  magEl.style.opacity = "1";
  const list = [noteEl, binderEl, bannerEl, tabR, tabL, magEl];
  list.forEach((el, i) => {
    const t = el === magEl ? el : el;
    const isItem = el.classList.contains("item");
    const target = isItem ? el._t : el;
    const from = isItem
      ? "translateZ(150px) translateY(-24px) scale(1.06)"
      : "translate(-50%,-50%) translateZ(10px) translateY(-26px) scale(1.06)";
    const to = isItem ? el._baseT : (el === tabL || el === tabR
      ? "translate(-50%,-50%) translateZ(10px)"
      : "translateZ(44px) rotate(-23deg)");
    if (isItem) el._s.style.opacity = "1";
    target.animate([{transform:from},{transform:to}],
      {duration:640, delay:i*90, easing:"cubic-bezier(.2,.7,.2,1)", fill:"backwards"});
    if (isItem) el._s.animate([{opacity:0},{opacity:1}], {duration:260, delay:i*90, fill:"backwards"});
    else if (el === magEl) el.style.opacity = "1";
  });
}

function runIntro(){
  if (REDUCED){
    document.body.classList.remove("intro");
    stageEl.style.opacity = "1";
    closedEl.style.display = "none";
    coverEl.style.display = "none";
    [shadowEl, slabB, slab1, slab2].forEach(e => e.style.clipPath = "none");
    pgLeft.style.visibility = "visible";
    lensActive = true;
    caseEls[0].style.display = "block";
    restoreItems(caseEls[0]);
    noteEl._s.style.opacity = "1"; binderEl._s.style.opacity = "1";
    bannerEl._s.style.opacity = "1"; bannerEl._t.style.opacity = "1";
    magEl.style.opacity = "1";
    tabL.style.opacity = "1"; tabR.style.opacity = "1";
    updateTabs();
    introEnded = true;
    return;
  }

  introStart = performance.now();
  const T = introStart;

  reveal(titleEl, {y:22, blur:8, dur:1000, delay:150});
  reveal(portraitEl, {y:30, blur:8, dur:1200, delay:320});

  setTimeout(()=>{
    document.body.classList.remove("intro");
  }, 60);

  Array.from(copyEl.children).forEach((p,i) => {
    p.style.opacity = "0";
    setTimeout(()=>{
      p.style.opacity = "";
      reveal(p, {y:16, dur:900, delay:0});
    }, 1500 + 140*i);
  });

  [btnNext, btnBack].forEach((b,i)=>{});
  const ctlList = [btnNext, controlsEl.querySelector(".sep"), btnBack];
  ctlList.forEach((el,i) => {
    el.style.opacity = "0";
    setTimeout(()=>{
      el.style.opacity = "";
      reveal(el, {y:12, dur:800, delay:0});
    }, 1800 + 120*i);
  });

  // cover end
  setTimeout(()=>{
    finishCover();
    persistentIn();
  }, 2100);

  setTimeout(()=>{
    const l = caseEls[0];
    l.style.display = "block";
    itemsIn(l);
  }, 2360);

  setTimeout(()=>{
    lensActive = true;
    caseEls[0].querySelectorAll('.item[data-k="cut"]').forEach(it => {});
    introEnded = true;
  }, 3000);

  // failsafe
  setTimeout(()=>{
    if (!introEnded){
      finishCover();
      document.body.classList.remove("intro");
      stageEl.style.opacity = "1";
      fx = 0; fy = 0; fs = 1;
      persistentIn();
      lensActive = true;
      introEnded = true;
    }
  }, 6000);
}

/* ============================ room loop ============================ */
const vs = [document.getElementById("v1"), document.getElementById("v2")];
vs.forEach(v => { v.src = U.loop; v.muted = true; v.playsInline = true; v.loop = false; });
let activeV = 0, roomReady = false, crossfade = null;

function roomInit(){
  const a = vs[activeV];
  a.play().then(()=>{}).catch(()=>{});
  a.addEventListener("playing", () => {
    if (roomReady) return;
    roomReady = true;
    let t0 = performance.now();
    (function fade(){
      const p = Math.min(1, (performance.now()-t0)/600);
      a.style.opacity = String(p);
      if (p < 1) requestAnimationFrame(fade);
    })();
  }, {once:true});
}

function roomTick(now){
  if (!roomReady || REDUCED) return;
  const a = vs[activeV], b = vs[1-activeV];
  if (!crossfade){
    if (a.currentTime >= 4.84){
      crossfade = { t0: now };
      try { b.currentTime = 0; } catch(e){}
      b.play().catch(()=>{});
      b.style.zIndex = "2";
      b.style.opacity = "0";
    }
  } else {
    const p = Math.min(1, (now - crossfade.t0)/400);
    if (b.currentTime > 0){
      const op = Math.min(1, b.currentTime/0.2);
      b.style.opacity = String(op);
      if (op >= 1){
        a.pause();
        try { a.currentTime = 0; } catch(e){}
        a.style.opacity = "0";
        a.style.zIndex = "1";
        b.style.zIndex = "1";
        vs[activeV] = b; vs[1-activeV] = a;
        activeV = 1 - activeV;
        crossfade = null;
      }
    }
    if (p >= 3) { /* safety */ }
  }
}

/* ============================ layout ============================ */
function layout(){
  const stacked = (window.innerWidth/window.innerHeight) <= 1.1 || window.innerWidth <= 820;
  document.body.classList.toggle("stacked", stacked);
  if (stacked){
    document.documentElement.style.setProperty("--u", "1");
    const w = stageWrap.clientWidth || document.documentElement.clientWidth;
    const k = w/1020;
    stageEl.style.transform = "scale(" + k + ")";
    stageWrap.style.height = (700*k) + "px";
    stageEl.style.left = "0px";
    stageEl.style.top = "0px";
    targetTiltX = 0; targetTiltY = 0;
  } else {
    document.documentElement.style.setProperty("--u", String(Math.min(window.innerWidth/1440, window.innerHeight/900)));
    stageEl.style.transform = "none";
    stageWrap.style.height = "";
    stageEl.style.left = "400px";
    stageEl.style.top = "60px";
  }
}

/* ============================ boot ============================ */
let booted = false;
function boot(){
  if (booted) return;
  booted = true;

  // initial case
  applyCase(0);
  caseEls.forEach((l,i)=>{ l.style.display = "none"; });
  hideItems(caseEls[0]);
  hideItems(pers);
  noteEl._s.style.opacity = "0";
  binderEl._s.style.opacity = "0";
  bannerEl._s.style.opacity = "0";
  bannerEl._t.style.opacity = "0";
  magEl.style.opacity = "0";
  tabL.style.opacity = "0";
  tabR.style.opacity = "0";
  pgLeft.style.visibility = "hidden";

  setHalf(rpageEl, CASES[0].base, "-450px 0px");
  setHalf(coverB, CASES[0].base, "0px 0px");

  stageEl.style.opacity = "0";
  layout();
  updateTabs();

  requestAnimationFrame(render);
  roomInit();
  runIntro();
}

if (document.fonts && document.fonts.ready){
  let fired = false;
  const go = () => { if (!fired){ fired = true; boot(); } };
  document.fonts.ready.then(go);
  setTimeout(go, 1500);
} else {
  setTimeout(boot, 300);
}

window.addEventListener("resize", layout);
window.addEventListener("orientationchange", () => setTimeout(layout, 120));

/* room reset on visibility */
document.addEventListener("visibilitychange", () => {
  if (document.hidden){ vs.forEach(v=>v.pause()); }
  else { if (roomReady) vs[activeV].play().catch(()=>{}); }
});

})();