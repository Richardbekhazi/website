'use strict';
const $ = (selector, scope = document) => scope.querySelector(selector);
const all = (selector, scope = document) => [...scope.querySelectorAll(selector)];
const reduced = matchMedia('(prefers-reduced-motion: reduce)');
$('#year').textContent = new Date().getFullYear();

const header = $('header');
const menu = $('.menu');
function toggleMenu(open) {
  header.classList.toggle('expanded', open);
  for (const part of all('main, footer')) part.inert = open;
  if (open) $('nav a').focus({preventScroll:true});
  menu.setAttribute('aria-expanded', String(open));
  menu.setAttribute('aria-label', open ? 'Close menu' : 'Open menu');
}
menu.onclick = () => toggleMenu(!header.classList.contains('expanded'));
document.addEventListener('click', e => {
  if (header.classList.contains('expanded') && !menu.contains(e.target)) toggleMenu(false);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && header.classList.contains('expanded')) {
    toggleMenu(false);
    menu.focus();
  }
});
matchMedia('(max-width: 960px)').addEventListener('change', () => toggleMenu(false));
const sectionLinks = all('nav a');
const destinations = sectionLinks.map(link => $(link.hash));
function setHeader() {
  const bottom = document.documentElement.scrollHeight - innerHeight;
  const active = scrollY >= bottom - 2 ? destinations.length - 1 :
    destinations.findLastIndex(section => section.getBoundingClientRect().top <= innerHeight * .36);
  sectionLinks.forEach((link,i) => {
    if (i === active) link.setAttribute('aria-current','location');
    else link.removeAttribute('aria-current');
  });
  $('.reading').style.transform = 'scaleX(' + Math.min(1,scrollY / Math.max(bottom,1)) + ')';
  header.classList.toggle('compact', scrollY > 55);
}
setHeader();
addEventListener('scroll', setHeader, {passive:true});

function swipe(element, move) {
  let start;
  element.addEventListener('touchstart', e => {
    start = e.touches.length === 1 && e.touches[0];
  }, {passive:true});
  element.addEventListener('touchend', e => {
    if (!start) return;
    const end = e.changedTouches[0];
    const distance = start.clientX - end.clientX;
    if (Math.abs(distance) > 52 && Math.abs(distance) > 1.7 * Math.abs(start.clientY - end.clientY)) move(Math.sign(distance));
    start = null;
  });
}
function handleKeys(element, move) {
  element.addEventListener('keydown', e => {
    if (e.key === 'ArrowLeft') move(-1);
    if (e.key === 'ArrowRight') move(1);
  });
}
const scenes = all('.scenes > *');
const sceneButtons = all('.reel button[aria-pressed]');
const descriptions = ['Cocktail hour', 'A candlelit dinner', 'Canapé service'];
let scene = 0;
function changeScene(direction) {
  scene = (scene + direction + scenes.length) % scenes.length;
  scenes.forEach((img, i) => img.classList.toggle('show', scene === i));
  sceneButtons.forEach((button,i) => button.setAttribute('aria-pressed',String(i === scene)));
  syncFilm();
  const label = $('#sceneName');
  label.textContent = descriptions[scene];
  if (!reduced.matches) label.animate([{opacity:0,transform:'translateY(7px)'},{opacity:1,transform:'none'}],{duration:530});
}
sceneButtons.forEach((button,i) => button.onclick = () => changeScene(i - scene));
swipe($('.hero'), changeScene);
handleKeys($('.reel'), direction => {
  changeScene(direction);
  sceneButtons[scene].focus({preventScroll:true});
});
const backdrop = $('.scenes');
$('.hero').addEventListener('pointermove', e => {
  if (reduced.matches || e.pointerType !== 'mouse') return;
  backdrop.style.setProperty('--dx', (0.5 - e.clientX / innerWidth) * 14 + 'px');
  backdrop.style.setProperty('--dy', (0.5 - e.clientY / innerHeight) * 12 + 'px');
});

// Use one media source per browser. Don't fetch motion when a still is preferred.
const film = $('#cocktail-film');
const filmControl = $('.film-toggle');
const elapsedRing = $('.runtime');
const sources = [['video/mp4','mp4'],['video/webm','webm']].filter(([mime]) => film.canPlayType(mime));
let sourceIndex = 0;
let onScreen = true;
let wantsFilm = !reduced.matches && !navigator.connection?.saveData;
film.muted = true;
function setPlaybackLabel(playing) {
  filmControl.classList.toggle('running', playing);
  filmControl.setAttribute('aria-label', (playing ? 'Pause' : 'Play') + ' cocktail film');
}
function syncFilm() {
  const available = sourceIndex < sources.length;
  filmControl.hidden = scene !== 0 || !available;
  if (filmControl.hidden || !wantsFilm || document.hidden || !onScreen ||
      document.querySelector('dialog[open]') || header.classList.contains('expanded')) {
    film.pause();
    return;
  }
  if (!film.hasAttribute('src')) film.src = 'media/cocktail.' + sources[sourceIndex][1];
  film.play().catch(error => {
    if (error.name === 'NotAllowedError') {
      wantsFilm = false;
      setPlaybackLabel(false);
    }
  });
}
film.addEventListener('error', () => {
  sourceIndex++;
  film.removeAttribute('src');
  if (sourceIndex >= sources.length) film.load();
  syncFilm();
});
film.addEventListener('playing', () => setPlaybackLabel(true));
film.addEventListener('pause', () => setPlaybackLabel(false));
film.addEventListener('timeupdate', () => {
  if (film.duration) elapsedRing.style.strokeDashoffset = 1 - film.currentTime/film.duration;
});
filmControl.onclick = () => { wantsFilm = film.paused; syncFilm(); };
reduced.addEventListener('change', () => { wantsFilm = !reduced.matches && !navigator.connection?.saveData; syncFilm(); });
document.addEventListener('visibilitychange',syncFilm);
const modalObserver = new MutationObserver(syncFilm);
all('dialog').forEach(d => modalObserver.observe(d,{attributes:true,attributeFilter:['open']}));
modalObserver.observe(menu,{attributes:true,attributeFilter:['aria-expanded']});
if ('IntersectionObserver' in window) {
  const watcher = new IntersectionObserver(([entry]) => {
    onScreen = entry.isIntersecting;
    syncFilm();
  });
  watcher.observe($('.hero'));
}
syncFilm();

const images = {
  staff: 'A server carrying a tray of canapés at a reception',
  bartender: 'A bartender finishing a drink with orange peel',
  planning: 'A coordinator inspecting a ceremony space before guests arrive',
  food: 'Pan-seared scallops being finished with a drizzle of sauce',
  rental: 'An ivory fluted bar and leather stools against velvet curtains'
};
const services = all('.services details');
const portrait = $('.service-image');
let selectedService = 'staff';
function changeService(name) {
  selectedService = name;
  const previous = $('img:last-child',portrait);
  const src = 'media/' + name + '.webp';
  if (previous.getAttribute('src') === src) return;
  const img = new Image();
  img.alt = images[name];
  img.onload = () => {
    if (selectedService !== name || !previous.isConnected) return;
    portrait.append(img);
    previous.alt = '';
    if (reduced.matches) { previous.remove(); return; }
    const reveal = img.animate([{clipPath:'inset(100% 0 0 0)',transform:'scale(1.07)'},{clipPath:'inset(0 0 0 0)',transform:'none'}],{duration:700,easing:'cubic-bezier(.22,.72,.15,1)'});
    reveal.onfinish = () => previous.remove();
  };
  img.src = src;
}
services.forEach(detail => detail.addEventListener('toggle', () => {
  if (!detail.open) return;
  services.forEach(other => { if (other !== detail) other.open = false; });
  changeService(detail.dataset.image);
}));

const lightbox = $('.lightbox');
const photos = all('.photos button');
const album = $('.photos');
const [albumPrev,albumNext] = all('.album-nav button');
function albumIndex() {
  const stride = photos[1].offsetLeft - photos[0].offsetLeft;
  return Math.min(photos.length-1,Math.max(0,Math.round(album.scrollLeft/stride)));
}
function moveAlbum(direction) {
  const index = (albumIndex() + direction + photos.length) % photos.length;
  album.scrollTo({left:photos[index].offsetLeft - photos[0].offsetLeft,behavior:reduced.matches ? 'instant' : 'smooth'});
}
albumPrev.onclick = () => moveAlbum(-1);
albumNext.onclick = () => moveAlbum(1);
album.addEventListener('scroll',() => $('.album-nav').style.setProperty('--position',albumIndex()*100+'%'),{passive:true});
let photo = 0;
function showPhoto(direction) {
  photo = (photo + direction + photos.length) % photos.length;
  const original = $('img', photos[photo]);
  const viewer = $('img', lightbox);
  viewer.src = original.src;
  viewer.alt = original.alt;
  if (lightbox.open && !reduced.matches) viewer.animate([{opacity:.45},{opacity:1}],{duration:400});
  $('span', lightbox).textContent = $('span', photos[photo]).textContent;
}
photos.forEach((button, i) => button.onclick = () => {
  photo = i;
  showPhoto(0);
  lightbox.showModal();
});
$('.previous').onclick = () => showPhoto(-1);
$('.next').onclick = () => showPhoto(1);
handleKeys(lightbox, showPhoto);
swipe(lightbox, showPhoto);
all('dialog').forEach(dialog => {
  $('.dismiss', dialog).onclick = () => dialog.close();
  dialog.addEventListener('click', e => {
    if (e.target !== dialog) return;
    const r = dialog.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) dialog.close();
  });
});

const guests = $('#guests');
function estimate() {
  const n = Number(guests.value);
  const lo = Math.ceil(n / 50);
  const hi = Math.ceil(n / 40);
  $('#guest-count').value = n;
  $('#bartenders').value = (lo === hi ? hi : lo + '–' + hi) + (hi === 1 ? ' bartender' : ' bartenders');
  $('.liquid').style.setProperty('--level', (49 - 49*Math.sqrt((n-guests.min)/(guests.max-guests.min)))+'px');
  $('.etching').style.setProperty('--bubbles', String((n-guests.min)/(guests.max-guests.min)));
  guests.style.setProperty('--fill', 100 * (n - guests.min) / (guests.max - guests.min) + '%');
}
guests.oninput = estimate;
estimate();

if ('IntersectionObserver' in window && !reduced.matches) {
  const observer = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (!entry.isIntersecting) return;
      entry.target.classList.remove('pending');
      observer.unobserve(entry.target);
    });
  },{rootMargin:'0px 0px 35px'});
  all('.section-title, .offers, .about>div, .photos, .bar>div, .faq>div, footer h2').forEach(block => {
    block.classList.add('reveal','pending');
    observer.observe(block);
  });
}
