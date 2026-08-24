// ==UserScript==
// @name         Google Meet Name Alert
// @namespace    https://github.com/ayush-gzip/meet-name-alert
// @version      1.1.0
// @description  Alerts you with a buzz alarm and desktop notification when your name is spoken in Google Meet
// @match        https://meet.google.com/*
// @grant        GM_notification
// @grant        window.focus
// ==/UserScript==

(function () {
  'use strict';

  console.log('[MeetNameAlert] Standalone Userscript running...');

  // ⚠️ CONFIGURE YOUR NAME HERE
  const KEYWORDS = ["your name", "your nickname"];
  const KEYWORD_REGEX = new RegExp(`\\b(${KEYWORDS.join("|")})\\b`, "i");
  let lastAlertTime = 0;
  const COOLDOWN_MS = 30000;
  const recentTriggered = new Set();
  let audioCtx = null;

  function playBuzzBuzzAlarm() {
    try {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!audioCtx) audioCtx = new AudioCtx();
      if (audioCtx.state === 'suspended') audioCtx.resume();
      const now = audioCtx.currentTime;

      const pulses = [
        { start: 0.00, dur: 0.18, freq: 220 },
        { start: 0.24, dur: 0.28, freq: 230 },
      ];

      pulses.forEach((p) => {
        const osc = audioCtx.createOscillator();
        const subOsc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        const filter = audioCtx.createBiquadFilter();

        osc.type = "sawtooth";
        osc.frequency.setValueAtTime(p.freq, now + p.start);
        osc.frequency.linearRampToValueAtTime(p.freq + 20, now + p.start + p.dur);

        subOsc.type = "square";
        subOsc.frequency.setValueAtTime(p.freq / 2, now + p.start);

        filter.type = "lowpass";
        filter.frequency.setValueAtTime(1600, now + p.start);

        gain.gain.setValueAtTime(0.001, now + p.start);
        gain.gain.linearRampToValueAtTime(0.85, now + p.start + 0.015);
        gain.gain.setValueAtTime(0.85, now + p.start + p.dur - 0.02);
        gain.gain.linearRampToValueAtTime(0.0001, now + p.start + p.dur);

        osc.connect(filter);
        subOsc.connect(filter);
        filter.connect(gain);
        gain.connect(audioCtx.destination);

        osc.start(now + p.start);
        subOsc.start(now + p.start);
        osc.stop(now + p.start + p.dur + 0.02);
        subOsc.stop(now + p.start + p.dur + 0.02);
      });
    } catch(e) { console.error(e); }
  }

  function playTripleBuzz() {
    playBuzzBuzzAlarm();
    setTimeout(() => playBuzzBuzzAlarm(), 1800);
    setTimeout(() => playBuzzBuzzAlarm(), 3600);
  }

  function notify(speaker, text) {
    if (Notification.permission === 'granted') {
      new Notification("🚨 You are being called in Meet!", {
        body: `${speaker}: "${text}"`,
        requireInteraction: true
      });
    } else if (Notification.permission !== 'denied') {
      Notification.requestPermission();
    }
  }

  function onNameDetected(speaker, text) {
    const now = Date.now();
    if (now - lastAlertTime < COOLDOWN_MS) return;
    lastAlertTime = now;

    console.log(`[MeetNameAlert] 🚨 Triggered by ${speaker}: "${text}"`);
    playTripleBuzz();
    notify(speaker, text);

    let count = 0;
    const orig = document.title;
    const interval = setInterval(() => {
      document.title = (count % 2 === 0) ? "🚨 YOU WERE CALLED! 🚨" : orig;
      count++;
      if (count > 12) {
        clearInterval(interval);
        document.title = orig;
      }
    }, 500);
  }

  // Auto enable captions
  setInterval(() => {
    const captionBtn = document.querySelector('button[aria-label*="caption" i], button[data-tooltip*="caption" i]');
    if (captionBtn && (captionBtn.getAttribute('aria-pressed') === 'false' || (captionBtn.getAttribute('aria-label')||'').toLowerCase().includes('turn on'))) {
      captionBtn.click();
    }
  }, 4000);

  // Poll captions
  setInterval(() => {
    const now = Date.now();
    if (now - lastAlertTime < COOLDOWN_MS) return;

    const containers = document.querySelectorAll('.a4bIc, [jsname="YSxPfc"], [jsname="tgaKEf"], div[aria-live="polite"]');
    containers.forEach(el => {
      const text = el.innerText || '';
      if (KEYWORD_REGEX.test(text)) {
        const hash = text.trim();
        if (!recentTriggered.has(hash)) {
          recentTriggered.add(hash);
          setTimeout(() => recentTriggered.delete(hash), 30000);
          const speakerEl = el.querySelector('.zs75Ib, .NWbI4c, .YTbKfe') || el.closest('.T4LgNb, .nMxHgf')?.querySelector('.zs75Ib, .NWbI4c');
          const speaker = speakerEl ? speakerEl.innerText.trim() : 'Someone';
          onNameDetected(speaker, text);
        }
      }
    });
  }, 800);

  if (Notification.permission === 'default') {
    Notification.requestPermission();
  }
})();
