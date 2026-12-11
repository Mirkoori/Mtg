'use strict';
/* Anteprima al passaggio del mouse: sopra una carta compare la versione grande, per leggerla senza aprirla.
   Solo con il mouse (su telefono resta il tocco che apre la carta). */
(function () {
  if (!window.matchMedia || !matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  const SEL = '.tile, .rtile, .res img, .w img, .iv img, .it img, img.thumb';
  const imgOf = el => el ? (el.tagName === 'IMG' ? el : el.querySelector('img')) : null;
  let box = null, cur = null;
  const big = s => String(s).replace('/small/', '/normal/').replace('/art_crop/', '/normal/').replace('/large/', '/normal/');
  function hide() { if (box) { box.remove(); box = null; } cur = null; }
  function place(ev) {
    if (!box) return;
    const w = box.offsetWidth || 300, h = box.offsetHeight || 420, m = 16, vw = innerWidth, vh = innerHeight;
    let x = ev.clientX + m; if (x + w + 8 > vw) x = ev.clientX - m - w; if (x < 8) x = 8;
    let y = ev.clientY - h / 2; y = Math.max(8, Math.min(y, vh - h - 8));
    box.style.left = x + 'px'; box.style.top = y + 'px';
  }
  document.addEventListener('mouseover', ev => {
    const hit = ev.target.closest && ev.target.closest(SEL), img = imgOf(hit);
    if (!img) { if (cur) hide(); return; }
    if (img === cur || !img.src || document.getElementById('modal') && !document.getElementById('modal').hidden) return;
    hide(); cur = img;
    box = document.createElement('img'); box.alt = '';
    box.style.cssText = 'position:fixed;z-index:90;width:min(300px,40vw);aspect-ratio:488/680;border-radius:5%/3.6%;box-shadow:0 8px 32px rgba(0,0,0,.65);background:#222;pointer-events:none';
    box.src = img.currentSrc || img.src;
    const hi = new Image(); hi.onload = () => { if (box && cur === img) box.src = hi.src; }; hi.src = big(img.currentSrc || img.src);
    document.body.appendChild(box); place(ev);
  });
  document.addEventListener('mousemove', place);
  document.addEventListener('mouseout', ev => { if (cur && !(ev.relatedTarget && ev.relatedTarget.closest && imgOf(ev.relatedTarget.closest(SEL)) === cur)) hide(); });
  document.addEventListener('click', hide, true);
  document.addEventListener('scroll', hide, true);
  document.addEventListener('keydown', ev => { if (ev.key === 'Escape') hide(); });
})();
