(() => {
'use strict';

const DAY = 86_400_000;
const THAI_OFFSET = 7 * 60 * 60 * 1000;
const THEME_KEY = 'combinepdf-festival-mode';
// Gregorian dates corresponding to the traditional Thai lunar calendar.
// Sources: myhora.com/calendar/important-day.aspx?46 and ?11 (through 2027);
// duangma.com/wan/loi-krathong and wanyut.com/wan-yut/khao-phansa (2028–29).
const lunarDates = {
  2024: { candle: [7, 21], 'loy-krathong': [11, 15] },
  2025: { candle: [7, 11], 'loy-krathong': [11, 5] },
  2026: { candle: [7, 30], 'loy-krathong': [11, 24] },
  2027: { candle: [7, 19], 'loy-krathong': [11, 13] },
  2028: { candle: [7, 7], 'loy-krathong': [11, 1] },
  2029: { candle: [7, 26], 'loy-krathong': [11, 20] },
};

const root = document.documentElement;
const dialog = document.getElementById('festival-dialog');
const mode = document.getElementById('festival-mode');
const stage = document.getElementById('festival-stage');
const name = document.getElementById('festival-name');
const sound = document.getElementById('festival-sound');
const labels = new Map(Array.from(mode.options, (option) => [option.value, option.textContent]));
const Audio = window.AudioContext || window.webkitAudioContext;
let activeTheme;
let dateTimer;

try {
  const saved = localStorage.getItem(THEME_KEY);
  if (labels.has(saved)) mode.value = saved;
} catch {
  // Theme selection still works where browser storage is unavailable.
}

function festivalOn(today) {
  // Use a UTC timestamp as a calendar-day number, after shifting to Thai time.
  const year = new Date(today).getUTCFullYear();
  const day = (y, month, date) => Date.UTC(y, month - 1, date);
  const inWindow = (start, end = start) => today >= start - 7 * DAY && today <= end + DAY;
  for (const january of [year, year + 1]) {
    if (inWindow(day(january - 1, 12, 31), day(january, 1, 1))) return 'new-year';
  }
  if (inWindow(day(year, 4, 13), day(year, 4, 15))) return 'songkran';
  for (const [id, date] of Object.entries(lunarDates[year] ?? {})) {
    if (inWindow(day(year, ...date))) return id;
  }
  return 'default';
}

function refreshTheme() {
  const thaiNow = Date.now() + THAI_OFFSET;
  const today = Math.floor(thaiNow / DAY) * DAY;
  const theme = mode.value === 'auto' ? festivalOn(today) : mode.value;
  if (activeTheme !== theme) {
    activeTheme = theme;
    const festive = theme !== 'default';
    if (festive) root.dataset.festival = theme;
    else delete root.dataset.festival;
    name.hidden = !festive;
    name.textContent = festive ? labels.get(theme) : '';
    stage.replaceChildren();
  }
  refreshMusic();
  clearTimeout(dateTimer);
  dateTimer = setTimeout(refreshTheme, today + DAY - thaiNow);
}

mode.addEventListener('change', () => {
  try {
    localStorage.setItem(THEME_KEY, mode.value);
  } catch {
    // Use this page's selection for the rest of the visit.
  }
  refreshTheme();
});

const konami = ['ArrowUp', 'ArrowUp', 'ArrowDown', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'ArrowLeft', 'ArrowRight', 'b', 'a'];
const recentKeys = [];
document.addEventListener('keydown', (event) => {
  if (event.repeat) return;
  if (event.defaultPrevented || event.isComposing || event.altKey || event.ctrlKey || event.metaKey ||
      event.target.isContentEditable || event.target.closest?.('input, textarea, select, [role="textbox"]') ||
      document.querySelector('dialog[open]')) {
    recentKeys.length = 0;
    return;
  }
  const letter = { KeyB: 'b', KeyA: 'a' }[event.code];
  recentKeys.push(letter ?? (event.key.length === 1 ? event.key.toLowerCase() : event.key));
  if (recentKeys.length > konami.length) recentKeys.shift();
  if (recentKeys.length === konami.length && recentKeys.every((key, index) => key === konami[index])) {
    event.preventDefault();
    recentKeys.length = 0;
    dialog.showModal();
  }
});
window.addEventListener('blur', () => { recentKeys.length = 0; });

const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let lastParticle = -Infinity;

function canDecorate(event) {
  return !reducedMotion.matches && event.pointerType === 'mouse' &&
    !event.target.closest?.('dialog, button, a, input, select, label, .file-list');
}

function emitParticle(x, y, driftX, driftY, size) {
  // Keep the overlay bounded even if the mouse produces a burst of events.
  if (stage.childElementCount >= 28) return;
  const particle = document.createElement('span');
  particle.className = 'festival-particle';
  particle.style.left = `${x}px`;
  particle.style.top = `${y}px`;
  particle.style.setProperty('--size', `${size}px`);
  stage.append(particle);
  const animation = particle.animate([
    { transform: 'scale(.55)', opacity: .86 },
    { transform: `translate(${driftX}px, ${driftY}px) rotate(55deg) scale(1.35)`, opacity: 0 },
  ], { duration: 760, easing: 'ease-out' });
  animation.onfinish = () => particle.remove();
}

window.addEventListener('pointermove', (event) => {
  if (!canDecorate(event) || event.buttons || event.timeStamp - lastParticle < 68) return;
  lastParticle = event.timeStamp;
  emitParticle(event.clientX, event.clientY, Math.random() * 26 - 13, -28, 9);
}, { passive: true });

window.addEventListener('pointerdown', (event) => {
  if (!canDecorate(event) || event.button !== 0) return;
  for (let index = 0; index < 8; index += 1) {
    const angle = index * Math.PI / 4;
    emitParticle(event.clientX, event.clientY, Math.cos(angle) * 54, Math.sin(angle) * 46, 12);
  }
}, { passive: true });

reducedMotion.addEventListener('change', () => {
  if (reducedMotion.matches) stage.replaceChildren();
});

// Original instrumental loops. Each group of four steps shares a bass note.
const scores = {
  default: {
    step: .38, voice: 'triangle', sustain: .66, pulse: false,
    melody: [76, null, 79, 74, 72, null, 74, null, 69, null, 72, 76, 74, 72, 69, null,
      76, 79, 81, null, 79, 76, 74, null, 72, 74, 76, 74, 72, null, 67, null],
    bass: [48, 43, 45, 41, 48, 52, 41, 43],
  },
  'new-year': {
    step: .26, voice: 'triangle', sustain: .44, pulse: true,
    melody: [72, 76, 79, 84, 83, 79, 76, 74, 77, 81, 84, 81, 79, 76, 74, null,
      72, 76, 79, 84, 86, 83, 79, 76, 77, 81, 79, 74, 76, 74, 72, null],
    bass: [48, 43, 41, 43, 48, 52, 41, 43],
  },
  songkran: {
    step: .21, voice: 'triangle', sustain: .20, pulse: true,
    melody: [72, 74, 76, 79, 81, 79, 76, null, 76, 79, 81, 84, 81, 79, 74, null,
      72, 76, 79, 76, 74, 76, 79, null, 81, 84, 81, 79, 76, 74, 72, null],
    bass: [48, 43, 45, 43, 48, 50, 45, 48],
  },
  candle: {
    step: .48, voice: 'sine', sustain: 1.12, pulse: false,
    melody: [69, null, 72, 74, 76, null, 74, null, 72, 69, 67, null, 64, null, 67, null,
      69, null, 72, 74, 76, 79, 76, null, 74, 72, 69, null, 67, null, 69, null],
    bass: [45, 40, 45, 43, 45, 48, 43, 45],
  },
  'loy-krathong': {
    step: .37, voice: 'sine', sustain: .83, pulse: false,
    melody: [74, 76, 79, null, 81, 79, 76, null, 74, 71, 69, null, 71, 74, 76, null,
      79, 81, 83, null, 86, 83, 81, null, 79, 76, 74, 71, 69, 71, 74, null],
    bass: [43, 47, 40, 45, 43, 47, 40, 43],
  },
};
let audioContext;
let musicEnabled = false;
let playing;

function playNote(channel, note, time, duration, volume, type) {
  const tone = audioContext.createOscillator();
  const envelope = audioContext.createGain();
  tone.type = type;
  tone.frequency.value = 440 * 2 ** ((note - 69) / 12);
  envelope.gain.setValueAtTime(.0001, time);
  envelope.gain.exponentialRampToValueAtTime(volume, time + .018);
  envelope.gain.exponentialRampToValueAtTime(.0001, time + duration);
  tone.connect(envelope).connect(channel);
  tone.start(time);
  tone.stop(time + duration);
}

function stopMusic() {
  if (!playing) return;
  clearInterval(playing.timer);
  playing.channel.disconnect();
  playing = null;
}

function refreshMusic() {
  const score = scores[activeTheme];
  if (!musicEnabled || document.hidden || audioContext?.state !== 'running' || !score) {
    stopMusic();
    return;
  }
  if (playing?.theme === activeTheme) return;
  stopMusic();
  const channel = audioContext.createGain();
  channel.gain.value = .24;
  channel.connect(audioContext.destination);
  let step = 0;
  let time = audioContext.currentTime + .03;
  function schedule() {
    const now = audioContext.currentTime;
    if (time < now) time = now + .03;
    while (time < now + .15) {
      const note = score.melody[step];
      if (note !== null) playNote(channel, note, time, score.sustain, .24, score.voice);
      if (step % 4 === 0) playNote(channel, score.bass[step / 4], time, score.step * 3.5, .18, 'sine');
      if (score.pulse && step % 2 === 0) playNote(channel, 35, time, .12, .14, 'triangle');
      step = (step + 1) % score.melody.length;
      time += score.step;
    }
  }
  schedule();
  playing = { theme: activeTheme, channel, timer: setInterval(schedule, 50) };
}

sound.hidden = !Audio;
sound.addEventListener('click', async () => {
  if (!musicEnabled) {
    try {
      if (!audioContext) {
        audioContext = new Audio();
        audioContext.addEventListener('statechange', refreshMusic);
      }
      if (audioContext.state !== 'running') {
        sound.disabled = true;
        await audioContext.resume();
      }
      musicEnabled = audioContext.state === 'running';
    } catch {
      musicEnabled = false;
    } finally {
      sound.disabled = false;
    }
  } else {
    musicEnabled = false;
  }
  sound.setAttribute('aria-pressed', String(musicEnabled));
  refreshMusic();
});

document.addEventListener('visibilitychange', refreshTheme);
window.addEventListener('pageshow', refreshTheme);
window.addEventListener('pagehide', () => {
  clearTimeout(dateTimer);
  stopMusic();
});
refreshTheme();
})();
