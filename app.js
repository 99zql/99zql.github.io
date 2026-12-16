const $ = id => document.getElementById(id);
const ICON_PLAY = `<svg viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M240 128a15.74 15.74 0 0 1-7.6 13.51L88.32 229.65a16 16 0 0 1-16.2.3A15.86 15.86 0 0 1 64 216.13V39.87a15.86 15.86 0 0 1 8.12-13.82a16 16 0 0 1 16.2.3l144.08 88.14A15.74 15.74 0 0 1 240 128"/></svg>`;
const ICON_PAUSE = `<svg viewBox="0 0 256 256" aria-hidden="true"><path fill="currentColor" d="M216 48v160a16 16 0 0 1-16 16h-40a16 16 0 0 1-16-16V48a16 16 0 0 1 16-16h40a16 16 0 0 1 16 16M96 32H56a16 16 0 0 0-16 16v160a16 16 0 0 0 16 16h40a16 16 0 0 0 16-16V48a16 16 0 0 0-16-16"/></svg>`;

const { name, github, discord, tabs, about, experiences, tracks } = CONFIG;

const element = (tag, text, className) => {
  const e = document.createElement(tag);
  if (text) e.textContent = text;
  if (className) e.className = className;
  return e;
};

$("name").textContent = name;
$("handle").textContent = "@" + github;
$("github").href = "https://github.com/" + github;
document.querySelector('[data-tab="about"]').textContent = tabs.about;
document.querySelector('[data-tab="care"]').textContent = tabs.gallery;

$("about").append(...about.map(text => element("p", text)), element("h2", "Experiências"));
experiences.forEach(x => {
  const card = element("div", "", "card");
  card.append(element("small", x.period), element("h3", x.title), element("p", x.description));
  $("about").append(card);
});

fetch("https://api.github.com/users/" + github)
  .then(r => r.ok ? r.json() : Promise.reject())
  .then(u => $("avatar").src = u.avatar_url)
  .catch(() => $("avatar").src = `https://github.com/${github}.png`);

$("discord").onclick = async () => {
  try {
    await navigator.clipboard.writeText(discord);
    $("handle").textContent = "Discord copiado!";
  } catch {
    $("handle").textContent = "Discord: " + discord;
  }
  setTimeout(() => $("handle").textContent = "@" + github, 1600);
};

const audio = new Audio();
let index = 0;
let dragging = null;

const time = s => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const duration = () => audio.duration || 0;

function progress(ratio) {
  $("fill").style.transform = `scaleX(${ratio})`;
  $("now").textContent = time(ratio * duration());
  $("total").textContent = time(duration());
}

function paint(src) {
  const image = new Image();
  image.onload = () => {
    if (tracks[index].cover !== src) return;
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 16;
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    ctx.drawImage(image, 0, 0, 16, 16);
    try {
      const { data } = ctx.getImageData(0, 0, 16, 16);
      const sum = [0, 0, 0];
      let total = 0;
      for (let p = 0; p < data.length; p += 4) {
        const rgb = [data[p], data[p + 1], data[p + 2]];
        const weight = (Math.max(...rgb) - Math.min(...rgb)) ** 2 + 1;
        rgb.forEach((v, c) => sum[c] += v * weight);
        total += weight;
      }
      const color = sum.map(v => v / total);
      const light = color[0] * .299 + color[1] * .587 + color[2] * .114;
      const dim = Math.min(1, 150 / light);
      island.style.setProperty("--wave", `rgb(${color.map(v => Math.round(v * dim)).join(",")})`);
    } catch {
      island.style.setProperty("--wave", "#1d1d1f");
    }
  };
  image.src = encodeURI(src);
}

function load(i, autoplay) {
  index = (i + tracks.length) % tracks.length;
  const { title, artist, file, cover } = tracks[index];
  audio.src = encodeURI(file);
  $("song").textContent = title;
  $("artist").textContent = artist;
  paint(cover);
  document.querySelectorAll(".cover").forEach(c => c.style.backgroundImage = `url("${encodeURI(cover)}")`);
  progress(0);
  if ("mediaSession" in navigator) navigator.mediaSession.metadata = new MediaMetadata({ title, artist, artwork: [{ src: encodeURI(cover) }] });
  if (autoplay) audio.play().catch(() => {});
}

const toggle = () => audio.paused ? audio.play().catch(() => {}) : audio.pause();
const previous = () => audio.currentTime > 3 ? audio.currentTime = 0 : load(index - 1, !audio.paused);
const next = () => load(index + 1, !audio.paused);

function state() {
  const on = !audio.paused;
  island.classList.toggle("playing", on);
  island.classList.toggle("paused", !on);
  $("play").innerHTML = on ? ICON_PAUSE : ICON_PLAY;
  $("play").ariaLabel = on ? "Pausar" : "Tocar";
}

audio.onplay = audio.onpause = audio.onemptied = state;
audio.ontimeupdate = () => dragging === null && progress(audio.currentTime / duration() || 0);
audio.onloadedmetadata = () => progress(audio.currentTime / duration());
audio.onended = () => load(index + 1, true);
$("play").onclick = toggle;
$("prev").onclick = previous;
$("next").onclick = next;
if ("mediaSession" in navigator) {
  navigator.mediaSession.setActionHandler("previoustrack", previous);
  navigator.mediaSession.setActionHandler("nexttrack", next);
}

const seek = $("seek");
const ratioAt = e => {
  const r = seek.getBoundingClientRect();
  return Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
};
seek.onpointerdown = e => {
  seek.setPointerCapture(e.pointerId);
  seek.classList.add("drag");
  progress(dragging = ratioAt(e));
};
seek.onpointermove = e => dragging !== null && progress(dragging = ratioAt(e));
seek.onpointerup = seek.onpointercancel = () => {
  if (dragging === null) return;
  if (audio.duration) audio.currentTime = dragging * audio.duration;
  dragging = null;
  seek.classList.remove("drag");
};

const island = $("island");
const spring = (value, stiffness, damping) => ({ value, target: value, velocity: 0, stiffness, damping });
const s = {
  w: spring(148, 320, 26),
  h: spring(37, 300, 27),
  r: spring(18.5, 300, 30),
  p: spring(0, 260, 30),
  k: spring(1, 500, 24)
};
let open = false;
let frame = 0;
let last = 0;
const fullWidth = () => Math.min(370, innerWidth - 24);

function render() {
  const p = Math.min(1, Math.max(0, s.p.value));
  island.style.width = s.w.value + "px";
  island.style.height = s.h.value + "px";
  island.style.borderRadius = s.r.value + "px";
  island.style.transform = `translateX(-50%) scale(${s.k.value})`;
  island.style.setProperty("--fw", fullWidth() + "px");
  const compact = $("compact");
  const full = $("full");
  compact.style.opacity = Math.max(0, 1 - p * 2.5);
  compact.style.filter = `blur(${p * 14}px)`;
  compact.style.transform = `translateX(-50%) scale(${1 + p * .25})`;
  full.style.opacity = Math.max(0, (p - .2) / .8);
  full.style.filter = p > .995 ? "none" : `blur(${(1 - p) * 14}px)`;
  full.style.transform = `translateX(-50%) scale(${s.w.value / fullWidth()},${s.h.value / 188})`;
  full.style.pointerEvents = open ? "auto" : "none";
  full.inert = !open;
}

function tick(now) {
  const dt = Math.min(.032, (now - last) / 1000 || .016);
  last = now;
  let moving = false;
  for (const a of Object.values(s)) {
    for (let i = 0; i < 4; i++) {
      a.velocity += (a.stiffness * (a.target - a.value) - a.damping * a.velocity) * dt / 4;
      a.value += a.velocity * dt / 4;
    }
    if (Math.abs(a.target - a.value) > .001 || Math.abs(a.velocity) > .01) moving = true;
    else a.value = a.target;
  }
  render();
  frame = moving ? requestAnimationFrame(tick) : 0;
}

function animate() {
  if (frame) return;
  last = performance.now();
  frame = requestAnimationFrame(tick);
}

function expand(value) {
  open = value;
  island.classList.toggle("open", open);
  s.w.target = open ? fullWidth() : 148;
  s.h.target = open ? 188 : 37;
  s.r.target = open ? 44 : 18.5;
  s.p.target = open ? 1 : 0;
  s.k.target = 1;
  animate();
}

let start = null;
island.addEventListener("pointerdown", e => {
  if (e.target.closest("button,.seek")) return;
  start = e.clientY;
  s.k.target = open ? .97 : 1.06;
  animate();
});
addEventListener("pointerup", e => {
  if (start === null) return;
  const delta = e.clientY - start;
  start = null;
  if (!open && delta > -20) expand(true);
  else if (open && delta < -20) expand(false);
  else { s.k.target = 1; animate(); }
});
addEventListener("pointercancel", () => { start = null; s.k.target = 1; animate(); });
addEventListener("pointerdown", e => open && !island.contains(e.target) && expand(false));
addEventListener("keydown", e => {
  if (e.key === "Escape") expand(false);
  if (e.key === "Enter" && e.target === island) expand(!open);
});
addEventListener("resize", () => expand(open));
island.tabIndex = 0;

const viewer = $("viewer");

function addMedia(src, i) {
  const video = /\.(mp4|webm|mov)$/i.test(src);
  const tile = document.createElement("button");
  const media = document.createElement(video ? "video" : "img");
  tile.className = "tile";
  tile.style.setProperty("--ph", [240, 170, 290, 200, 160, 260][i % 6] + "px");
  tile.textContent = decodeURIComponent(src);
  const show = () => {
    tile.classList.add("loaded");
    tile.replaceChildren(media);
  };
  media.src = src;
  if (video) {
    media.muted = true;
    media.playsInline = true;
    media.preload = "metadata";
    media.onloadeddata = show;
  } else {
    media.alt = "";
    media.onload = show;
  }
  tile.onclick = () => {
    if (!media.isConnected) return;
    const big = media.cloneNode();
    if (video) {
      big.muted = false;
      big.controls = true;
      big.autoplay = true;
      audio.pause();
    }
    viewer.replaceChildren(big);
    viewer.showModal();
  };
  $("grid").append(tile);
}

const emptyGallery = text => $("grid").replaceWith(element("p", text, "empty"));

fetch(`https://api.github.com/repos/${github}/${github}.github.io/contents/midias`)
  .then(r => r.ok ? r.json() : Promise.reject())
  .then(files => {
    const found = files
      .filter(f => f.type === "file" && /\.(jpe?g|png|webp|gif|avif|mp4|webm|mov)$/i.test(f.name))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    if (!found.length) return emptyGallery("Em breve.");
    found.forEach((f, i) => addMedia("midias/" + encodeURIComponent(f.name), i));
  })
  .catch(() => emptyGallery("Não foi possível carregar a galeria."));

viewer.onclick = e => e.target === viewer && viewer.close();
viewer.onclose = () => viewer.replaceChildren();

document.querySelectorAll(".tab").forEach(tab => tab.onclick = () => {
  document.querySelectorAll(".tab").forEach(t => t.ariaSelected = t === tab);
  document.querySelectorAll(".content").forEach(c => c.hidden = c.id !== tab.dataset.tab);
});

const win = $("window");
const bar = win.querySelector(".titlebar");
let offset = { x: 0, y: 0 };
let grab = null;

function place(x, y) {
  offset = { x, y };
  win.style.setProperty("--x", x + "px");
  win.style.setProperty("--y", y + "px");
}

bar.addEventListener("pointerdown", e => {
  if (e.button || e.target.closest("button") || win.classList.contains("maximized")) return;
  const r = win.getBoundingClientRect();
  grab = { x: e.clientX, y: e.clientY, from: offset, rect: r };
  bar.setPointerCapture(e.pointerId);
  win.classList.add("dragging");
});
bar.addEventListener("pointermove", e => {
  if (!grab) return;
  const { rect, from } = grab;
  const dx = Math.min(innerWidth - 80 - rect.left, Math.max(80 - rect.right, e.clientX - grab.x));
  const dy = Math.min(innerHeight - 52 - rect.top, Math.max(-rect.top, e.clientY - grab.y));
  place(from.x + dx, from.y + dy);
});
bar.onpointerup = bar.onpointercancel = () => {
  grab = null;
  win.classList.remove("dragging");
};

const zoom = () => win.classList.toggle("maximized");
$("zoom").onclick = zoom;
bar.ondblclick = e => e.target.closest("button") || zoom();
$("close").onclick = () => win.classList.add("closed");
$("minimize").onclick = () => win.classList.add("minimized");
$("reopen").onclick = () => win.classList.remove("closed", "minimized");
addEventListener("resize", () => place(0, 0));

load(0, false);
render();
