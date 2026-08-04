// ---------- Theme ----------
const root = document.documentElement;
const themeToggle = document.getElementById('themeToggle');
const iconSun = document.getElementById('iconSun');
const iconMoon = document.getElementById('iconMoon');

function applyTheme(theme){
  root.setAttribute('data-theme', theme);
  iconSun.style.display = theme === 'dark' ? 'none' : 'block';
  iconMoon.style.display = theme === 'dark' ? 'block' : 'none';
  localStorage.setItem('sv-theme', theme);
}
const savedTheme = localStorage.getItem('sv-theme') ||
  (window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
applyTheme(savedTheme);
themeToggle.addEventListener('click', () => {
  const current = root.getAttribute('data-theme') || 'light';
  applyTheme(current === 'dark' ? 'light' : 'dark');
});

// ---------- Elements ----------
const langSelect = document.getElementById('langSelect');
const genderSelect = document.getElementById('genderSelect');
const voiceSelect = document.getElementById('voiceSelect');
const textInput = document.getElementById('textInput');
const charCount = document.getElementById('charCount');
const rateRange = document.getElementById('rateRange');
const pitchRange = document.getElementById('pitchRange');
const rateVal = document.getElementById('rateVal');
const pitchVal = document.getElementById('pitchVal');
const generateBtn = document.getElementById('generateBtn');
const genLabel = document.getElementById('genLabel');
const spinner = document.getElementById('spinner');
const statusBox = document.getElementById('statusBox');
const playerCard = document.getElementById('playerCard');
const player = document.getElementById('player');
const playBtn = document.getElementById('playBtn');
const pauseBtn = document.getElementById('pauseBtn');
const stopBtn = document.getElementById('stopBtn');
const trackFill = document.getElementById('trackFill');
const timeLabel = document.getElementById('timeLabel');
const downloadBtn = document.getElementById('downloadBtn');

let allVoices = [];
let currentAudioUrl = null;
let provider = 'edge';          // 'edge' or 'azure'
let azureVoices = [];

// ---------- Elements (Azure/emotion additions) ----------
const toggleBtns = document.querySelectorAll('.toggle-btn');
const azureKeysBox = document.getElementById('azureKeys');
const azureKeyInput = document.getElementById('azureKey');
const azureRegionInput = document.getElementById('azureRegion');
const emotionRow = document.getElementById('emotionRow');
const childOnlyRow = document.getElementById('childOnlyRow');
const styleSelect = document.getElementById('styleSelect');
const childMode = document.getElementById('childMode');
const childModeEdge = document.getElementById('childModeEdge');

toggleBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    toggleBtns.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    provider = btn.dataset.provider;
    const isAzure = provider === 'azure';
    azureKeysBox.style.display = isAzure ? 'grid' : 'none';
    emotionRow.style.display = isAzure ? 'grid' : 'none';
    childOnlyRow.style.display = isAzure ? 'none' : 'grid';
    if(isAzure && azureKeyInput.value && azureRegionInput.value){
      loadAzureVoices();
    }
  });
});

async function loadAzureVoices(){
  const key = azureKeyInput.value.trim();
  const region = azureRegionInput.value.trim();
  if(!key || !region) return;
  setStatus('Loading Azure voices…', 'info');
  try{
    const res = await fetch('/api/azure-voices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ key, region })
    });
    const data = await res.json();
    if(!res.ok) throw new Error(data.error || 'Could not load Azure voices.');
    azureVoices = data;
    const locales = [...new Set(azureVoices.map(v => v.locale))].sort();
    langSelect.innerHTML = locales.map(l => `<option value="${l}">${localeDisplayName(l)}</option>`).join('');
    const defaultLocale = locales.includes('en-US') ? 'en-US' : locales[0];
    langSelect.value = defaultLocale;
    populateVoices();
    clearStatus();
  }catch(err){
    setStatus(err.message, 'error');
  }
}
azureRegionInput.addEventListener('change', loadAzureVoices);
azureKeyInput.addEventListener('change', loadAzureVoices);

function updateStyleOptions(){
  if(provider !== 'azure') return;
  const locale = langSelect.value;
  const gender = genderSelect.value;
  const v = azureVoices.find(v => v.locale === locale && (gender === 'all' || v.gender === gender) && v.name === voiceSelect.value)
    || azureVoices.find(v => v.name === voiceSelect.value);
  const styles = v ? v.styles : ['neutral'];
  styleSelect.innerHTML = styles.map(s => `<option value="${s}">${s[0].toUpperCase() + s.slice(1)}</option>`).join('');
}

// ---------- Load voices ----------
function localeDisplayName(locale){
  try{
    const dn = new Intl.DisplayNames(['en'], { type: 'language' });
    const parts = locale.split('-');
    const lang = dn.of(parts[0]) || locale;
    return `${lang} (${locale})`;
  }catch(e){
    return locale;
  }
}

fetch('/api/voices')
  .then(res => res.json())
  .then(voices => {
    allVoices = voices;
    const locales = [...new Set(voices.map(v => v.locale))].sort();
    langSelect.innerHTML = locales.map(l => `<option value="${l}">${localeDisplayName(l)}</option>`).join('');
    const defaultLocale = locales.includes('en-US') ? 'en-US' : locales[0];
    langSelect.value = defaultLocale;
    populateVoices();
  })
  .catch(() => {
    langSelect.innerHTML = '<option>Failed to load</option>';
    setStatus('Could not load voice list. Refresh the page.', 'error');
  });

function populateVoices(){
  const locale = langSelect.value;
  const gender = genderSelect.value;
  const source = provider === 'azure' ? azureVoices : allVoices;
  const filtered = source.filter(v =>
    v.locale === locale && (gender === 'all' || v.gender === gender)
  );
  if(filtered.length === 0){
    voiceSelect.innerHTML = '<option>No voices for this filter</option>';
    return;
  }
  voiceSelect.innerHTML = filtered.map(v =>
    `<option value="${v.name}">${v.friendly.replace(/^Microsoft\s*/, '').replace(/Online.*$/, '').trim()} — ${v.gender}</option>`
  ).join('');
  updateStyleOptions();
}
langSelect.addEventListener('change', populateVoices);
genderSelect.addEventListener('change', populateVoices);
voiceSelect.addEventListener('change', updateStyleOptions);

// ---------- Text counter ----------
textInput.addEventListener('input', () => {
  charCount.textContent = textInput.value.length;
});
charCount.textContent = textInput.value.length;

// ---------- Sliders ----------
rateRange.addEventListener('input', () => {
  const v = parseInt(rateRange.value, 10);
  rateVal.textContent = (v >= 0 ? '+' : '') + v + '%';
});
pitchRange.addEventListener('input', () => {
  const v = parseInt(pitchRange.value, 10);
  pitchVal.textContent = (v >= 0 ? '+' : '') + v + 'Hz';
});

// ---------- Status helper ----------
function setStatus(msg, type){
  statusBox.textContent = msg;
  statusBox.className = 'status show ' + type;
}
function clearStatus(){
  statusBox.className = 'status';
}

// ---------- Generate ----------
async function requestAudio(format){
  const text = textInput.value.trim();
  const voice = voiceSelect.value;
  const rate = (parseInt(rateRange.value, 10) >= 0 ? '+' : '') + rateRange.value + '%';
  const pitch = (parseInt(pitchRange.value, 10) >= 0 ? '+' : '') + pitchRange.value + 'Hz';

  let url, body;
  if(provider === 'azure'){
    url = '/api/generate-azure';
    body = {
      key: azureKeyInput.value.trim(),
      region: azureRegionInput.value.trim(),
      text, voice, format,
      style: styleSelect.value || 'neutral',
      locale: langSelect.value,
      child_mode: childMode.checked
    };
  }else{
    url = '/api/generate';
    body = { text, voice, rate, pitch, format, child_mode: childModeEdge.checked };
  }

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  if(!res.ok){
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Request failed (${res.status})`);
  }
  return res.blob();
}

generateBtn.addEventListener('click', async () => {
  clearStatus();
  const text = textInput.value.trim();
  if(!text){ setStatus('Please enter some text first.', 'error'); textInput.focus(); return; }
  if(!voiceSelect.value || voiceSelect.value === 'No voices for this filter'){
    setStatus('Please choose a valid voice.', 'error'); return;
  }
  if(provider === 'azure' && (!azureKeyInput.value.trim() || !azureRegionInput.value.trim())){
    setStatus('Enter your free Azure Speech key and region first.', 'error'); return;
  }

  generateBtn.disabled = true;
  spinner.classList.add('show');
  genLabel.textContent = 'Generating…';

  try{
    const blob = await requestAudio('mp3');
    if(currentAudioUrl) URL.revokeObjectURL(currentAudioUrl);
    currentAudioUrl = URL.createObjectURL(blob);
    player.src = currentAudioUrl;
    playerCard.classList.add('show');
    setStatus('Voice generated successfully.', 'info');
    player.play();
  }catch(err){
    setStatus(err.message || 'Something went wrong.', 'error');
  }finally{
    generateBtn.disabled = false;
    spinner.classList.remove('show');
    genLabel.textContent = 'Generate Voice';
  }
});

// ---------- Player controls ----------
playBtn.addEventListener('click', () => player.play());
pauseBtn.addEventListener('click', () => player.pause());
stopBtn.addEventListener('click', () => { player.pause(); player.currentTime = 0; });

player.addEventListener('timeupdate', () => {
  if(player.duration){
    trackFill.style.width = (player.currentTime / player.duration * 100) + '%';
    const mins = Math.floor(player.currentTime / 60);
    const secs = Math.floor(player.currentTime % 60).toString().padStart(2, '0');
    timeLabel.textContent = `${mins}:${secs}`;
  }
});
player.addEventListener('ended', () => { trackFill.style.width = '0%'; timeLabel.textContent = '0:00'; });

// ---------- Download WAV ----------
downloadBtn.addEventListener('click', async () => {
  downloadBtn.disabled = true;
  downloadBtn.textContent = 'Preparing WAV…';
  try{
    const blob = await requestAudio('wav');
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'smartvoice.wav';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }catch(err){
    setStatus(err.message || 'Download failed.', 'error');
  }finally{
    downloadBtn.disabled = false;
    downloadBtn.textContent = '⬇ Download WAV';
  }
});
