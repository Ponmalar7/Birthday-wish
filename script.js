let video = document.getElementById('video');
let overlay = document.getElementById('overlay');
let status = document.getElementById('status');
let revealBtn = document.getElementById('revealBtn');
let gallerySection = document.getElementById('gallerySection');
let fileInput = document.getElementById('fileInput');
let uploadArea = document.getElementById('uploadArea');
let gallery = document.getElementById('gallery');

let model = null;
let capDetected = false;

// list of asset filenames that may be provided by you in the `assets/` folder
const assetFilenames = ['01.jpg','02.jpg','03.jpg','04.jpg','05.jpg'];

// helper to try loading asset images from `assets/` and add only those that exist
function tryLoadAssets(){
  for(let name of assetFilenames){
    const path = `assets/${name}`;
    const img = new Image();
    img.onload = ()=>{ addImage(path); };
    img.onerror = ()=>{};
    img.src = path;
  }
}

const slides = []; // {url, caption}

async function init(){
  status.textContent = 'Starting camera...';
  try{
    const stream = await navigator.mediaDevices.getUserMedia({video:{facingMode:'user'}, audio:false});
    video.srcObject = stream;
    await video.play();
    overlay.width = video.videoWidth;
    overlay.height = video.videoHeight;
  }catch(e){
    status.textContent = 'Camera access denied or unavailable.';
    console.error(e);
    return;
  }

  status.textContent = 'Loading face model...';
  model = await blazeface.load();
  status.textContent = 'Ready! — Click the button to start';
  detectLoop();
}

async function detectLoop(){
  const ctx = overlay.getContext('2d');
  overlay.width = video.videoWidth;
  overlay.height = video.videoHeight;

  while(true){
    ctx.clearRect(0,0,overlay.width,overlay.height);
    ctx.drawImage(video,0,0,overlay.width,overlay.height);
    if(!model) break;
    let predictions = await model.estimateFaces(video, false);
    if(predictions.length>0){
      // take the first face
      let p = predictions[0];
      let topLeft = p.topLeft;
      let bottomRight = p.bottomRight;
      let x = topLeft[0], y = topLeft[1];
      let x2 = bottomRight[0], y2 = bottomRight[1];
      let w = x2 - x, h = y2 - y;

      // draw face box
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth=2; ctx.strokeRect(x,y,w,h);

      // define cap region above the face (a bit wider)
      let capX = Math.max(0, x - w*0.15);
      let capW = Math.min(overlay.width - capX, w * 1.3);
      let capY = Math.max(0, y - h*0.6);
      let capH = Math.min(overlay.height - capY, h * 0.6);

      // draw cap area
      ctx.strokeStyle = 'rgba(255,200,80,0.9)'; ctx.lineWidth=2; ctx.strokeRect(capX,capY,capW,capH);

      // sample pixels in the cap region
      try{
        let img = ctx.getImageData(capX, capY, Math.max(1, Math.floor(capW)), Math.max(1, Math.floor(capH)));
        let count = 0, total = 0;
        for(let i=0;i<img.data.length;i+=4){
          let r=img.data[i], g=img.data[i+1], b=img.data[i+2];
          let hsv = rgbToHsv(r,g,b);
          let hdeg = hsv[0]*360; // 0-360
          let sat = hsv[1];
          let val = hsv[2];
          // detect bright red or blue hues with reasonable saturation/value
          let isRed = ( (hdeg < 20 || hdeg > 340) && sat > 0.25 && val > 0.15 );
          let isBlue = ( hdeg > 180 && hdeg < 260 && sat > 0.2 && val > 0.15 );
          if(isRed || isBlue) count++;
          total++;
        }
        let ratio = count/Math.max(1,total);
        if(ratio > 0.07){
          capDetected = true;
          status.textContent = '✅ Birthday cap detected!';
        }else{
          capDetected = false;
          status.textContent = 'Face detected — ready to celebrate!';
        }
      }catch(e){ console.warn('sampling error', e); }
    }else{
      status.textContent = '📹 Position face in camera view';
    }

    // Always enable the button — no cap required!
    revealBtn.disabled = false;

    await new Promise(r => setTimeout(r, 120));
  }
}

function rgbToHsv(r,g,b){
  r/=255; g/=255; b/=255;
  let max=Math.max(r,g,b), min=Math.min(r,g,b);
  let h, s, v=max;
  let d = max-min;
  s = max===0?0:d/max;
  if(max===min){ h=0; } else {
    switch(max){
      case r: h = (g-b)/d + (g<b?6:0); break;
      case g: h = (b-r)/d + 2; break;
      case b: h = (r-g)/d + 4; break;
    }
    h /= 6;
  }
  return [h, s, v];
}

revealBtn.addEventListener('click', ()=>{
  gallerySection.classList.remove('hidden');
  gallerySection.scrollIntoView({behavior:'smooth'});
  // celebration
  confetti({particleCount:80, spread:110, origin:{y:0.2}});
  // try to load project assets if present
  tryLoadAssets();
});

// enable button immediately (don't wait for cap detection)
window.addEventListener('load', ()=>{ revealBtn.disabled = false; });

// upload handling
fileInput.addEventListener('change', handleFiles);
uploadArea.addEventListener('click', ()=> fileInput.click());

['dragenter','dragover','dragleave','drop'].forEach(ev => {
  uploadArea.addEventListener(ev, e=>{ e.preventDefault(); e.stopPropagation(); });
});
uploadArea.addEventListener('drop', e=>{
  let dt = e.dataTransfer; if(!dt) return;
  let files = dt.files; handleFiles({target:{files}});
});

function handleFiles(e){
  const files = e.target.files;
  for(let f of files){
    if(!f.type.startsWith('image/')) continue;
    const reader = new FileReader();
    reader.onload = ev => {
      const url = ev.target.result;
      addImage(url);
    };
    reader.readAsDataURL(f);
  }
}

function addImage(url, caption=null){
  // derive filename-based caption when possible
  if(!caption){
    try{ caption = url.split('/').pop().split('?')[0]; }catch(e){ caption = 'Photo'; }
  }
  // push to slides array
  slides.push({url, caption});

  // create gallery item
  const item = document.createElement('div');
  item.className = 'gallery-item';
  const img = document.createElement('img'); img.src = url; item.appendChild(img);
  const cap = document.createElement('div'); cap.className = 'caption editable'; cap.contentEditable = false; cap.textContent = caption; item.appendChild(cap);

  // double click caption to edit
  cap.addEventListener('dblclick', ()=>{ cap.contentEditable = true; cap.focus(); });
  cap.addEventListener('blur', ()=>{ cap.contentEditable = false; slides[Array.from(gallery.children).indexOf(item)].caption = cap.textContent; });

  // click image to open slideshow at this index
  item.addEventListener('click', ()=>{
    const idx = Array.from(gallery.children).indexOf(item);
    openModalAt(idx);
  });

  gallery.appendChild(item);
}

// slideshow modal logic
const modal = document.getElementById('slideshowModal');
const slideImg = document.getElementById('slideImg');
const openSlideshow = document.getElementById('openSlideshow');
const closeSlide = document.getElementById('closeSlide');
const prevBtn = document.getElementById('prev');
const nextBtn = document.getElementById('next');
const playPause = document.getElementById('playPause');
const slideWrap = document.getElementById('slideWrap');
const slideCaption = document.getElementById('slideCaption');
const overlayBig = document.getElementById('overlayBig');
const overlayInput = document.getElementById('overlayInput');
const bgMusic = document.getElementById('bgMusic');
const musicToggle = document.getElementById('musicToggle');
let currentIndex = 0; let playing = false; let playTimer = null; let musicPlaying = false;

function showSlide(i){
  if(slides.length===0) return;
  currentIndex = (i + slides.length) % slides.length;
  const slide = slides[currentIndex];
  slideImg.src = slide.url;
  slideCaption.textContent = slide.caption || '';
  // overlay text
  overlayBig.textContent = overlayInput.value || '';
  // fade in
  slideWrap.classList.remove('show');
  void slideWrap.offsetWidth;
  slideWrap.classList.add('show');
}

function openModalAt(idx){ if(slides.length===0) return alert('No images yet — upload or add assets to assets/'); modal.classList.remove('hidden'); showSlide(idx); }
function openModal(){ openModalAt(0); }
function closeModal(){ modal.classList.add('hidden'); stopPlaying(); }
function nextSlide(){ showSlide(currentIndex+1); }
function prevSlide(){ showSlide(currentIndex-1); }
function playSlides(){ if(slides.length===0) return; playing=true; playPause.textContent='⏸'; if(bgMusic && bgMusic.paused && musicPlaying) bgMusic.play().catch(()=>{}); playTimer = setInterval(nextSlide, 3000); }
function stopPlaying(){ playing=false; playPause.textContent='▶'; clearInterval(playTimer); playTimer=null; }

openSlideshow.addEventListener('click', openModal);
closeSlide.addEventListener('click', closeModal);
nextBtn.addEventListener('click', ()=>{ nextSlide(); if(playing){ stopPlaying(); } });
prevBtn.addEventListener('click', ()=>{ prevSlide(); if(playing){ stopPlaying(); } });
playPause.addEventListener('click', ()=>{ if(playing) stopPlaying(); else playSlides(); });

// close modal on background click
modal.addEventListener('click', (e)=>{ if(e.target===modal) closeModal(); });

// overlay input updates
overlayInput.addEventListener('input', ()=>{ overlayBig.textContent = overlayInput.value; });

// music toggle handling
musicToggle.addEventListener('click', async ()=>{
  if(!bgMusic) return alert('No music file found at assets/music.mp3 — add one to assets/');
  try{
    if(bgMusic.paused){
      await bgMusic.play();
      musicToggle.textContent = 'Pause Music';
      musicPlaying = true;
    }else{
      bgMusic.pause();
      musicToggle.textContent = 'Play Music';
      musicPlaying = false;
    }
  }catch(e){ console.warn('music play failed', e); }
});

// try preloading assets on script load in case files are already there
tryLoadAssets();

// start
init();
