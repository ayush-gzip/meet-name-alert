// Content Script: Google Meet Caption Monitor & Name Alert
// Lightweight polling. Only active when "Listen" mode is ON.

(function () {
  if (window.__MEET_NAME_ALERT_LOADED__) return;
  window.__MEET_NAME_ALERT_LOADED__ = true;

  console.log("[MeetNameAlert] Script injected.");

  // ── Settings ──────────────────────────────
  let settings = {
    keywords: ["Your Name"],
    soundEnabled: true,
    soundStyle: "buzz",
    speechEnabled: false,
    notificationEnabled: true,
    soundVolume: 0.95,
    autoCaptions: true,
    cooldownSeconds: 30,
    listening: false
  };

  // ── State ─────────────────────────────────
  let lastAlertFiredAt = 0;
  let seenCaptionTexts = new Set();
  let pollIntervalId = null;
  let audioCtx = null;
  const alertTimeoutIds = new Set();
  let titleBeforeFlash = "";
  let titleFlashInterval = null;
  let autoCaptionIntervalId = null;

  const CAPTION_SELECTOR = ".a4bIc, .T4LgNb, .nMxHgf, div[aria-live='polite']";

  // ── Load settings ─────────────────────────
  chrome.storage.sync.get(settings, (loaded) => {
    settings = { ...settings, ...loaded };
    updateKeywordsRegex();
    syncPolling();
  });

  chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "sync") {
      for (const [key, { newValue }] of Object.entries(changes)) {
        settings[key] = newValue;
      }
      updateKeywordsRegex();
      syncPolling();
    }
  });

  // ── Keyword regex ─────────────────────────
  let keywordRegex = null;
  function updateKeywordsRegex() {
    if (!settings.keywords || settings.keywords.length === 0) {
      keywordRegex = null;
      return;
    }
    const escaped = settings.keywords
      .map((k) => k.trim()).filter(Boolean)
      .map((k) => k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
    if (escaped.length > 0) {
      keywordRegex = new RegExp(`\\b(${escaped.join("|")})\\b`, "i");
    }
  }

  // ── Start / Stop polling based on Listen state ──
  function syncPolling() {
    if (settings.listening && !pollIntervalId) {
      console.log("[MeetNameAlert] 🟢 Listening ON — polling started.");
      seenCaptionTexts = getVisibleCaptionTexts();
      pollIntervalId = setInterval(pollCaptions, 800);
      if (settings.autoCaptions) attemptEnableCaptions();
    } else if (!settings.listening && pollIntervalId) {
      console.log("[MeetNameAlert] ⚫ Listening OFF — polling stopped.");
      stopListening();
    }
  }

  function stopListening() {
    settings.listening = false;
    if (pollIntervalId) clearInterval(pollIntervalId);
    pollIntervalId = null;
    seenCaptionTexts.clear();
    stopAlertEffects();
  }

  function hasValidExtensionContext() {
    try {
      return Boolean(chrome.runtime && chrome.runtime.id);
    } catch {
      return false;
    }
  }

  function handleInvalidExtensionContext() {
    stopListening();
    if (autoCaptionIntervalId) clearInterval(autoCaptionIntervalId);
    autoCaptionIntervalId = null;
  }

  function getVisibleCaptionTexts() {
    return new Set([...document.querySelectorAll(CAPTION_SELECTOR)]
      .map((container) => (container.innerText || "").trim())
      .filter(Boolean));
  }

  function scheduleAlert(callback, delay) {
    const id = setTimeout(() => {
      alertTimeoutIds.delete(id);
      if (!hasValidExtensionContext()) {
        handleInvalidExtensionContext();
        return;
      }
      if (settings.listening) callback();
    }, delay);
    alertTimeoutIds.add(id);
  }

  function stopAlertEffects() {
    alertTimeoutIds.forEach(clearTimeout);
    alertTimeoutIds.clear();
    if (audioCtx && audioCtx.state !== "closed") audioCtx.close();
    audioCtx = null;
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    stopTitleFlash();
  }

  // ══════════════════════════════════════════
  //  SOUND: Buzz-Buzzz / Alarm / Chime
  // ══════════════════════════════════════════
  function ensureAudioCtx() {
    if (!audioCtx || audioCtx.state === "closed") {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
    }
    if (audioCtx.state === "suspended") audioCtx.resume();
    return audioCtx;
  }

  function playOneBuzz(volume) {
    const ctx = ensureAudioCtx();
    const now = ctx.currentTime;
    const vol = Math.max(0.05, Math.min(volume || 0.95, 1.0));
    const style = settings.soundStyle || "buzz";

    if (style === "chime") {
      [{ f: 587, t: 0, d: .15 }, { f: 740, t: .12, d: .15 }, { f: 880, t: .24, d: .25 }, { f: 1175, t: .45, d: .4 }]
        .forEach(n => {
          const o = ctx.createOscillator(), g = ctx.createGain();
          o.type = "sine"; o.frequency.setValueAtTime(n.f, now + n.t);
          g.gain.setValueAtTime(.001, now + n.t);
          g.gain.exponentialRampToValueAtTime(vol, now + n.t + .03);
          g.gain.exponentialRampToValueAtTime(.0001, now + n.t + n.d);
          o.connect(g); g.connect(ctx.destination);
          o.start(now + n.t); o.stop(now + n.t + n.d + .05);
        });
    } else if (style === "alarm") {
      [0, .15, .35, .50].forEach(t => {
        const o = ctx.createOscillator(), g = ctx.createGain();
        o.type = "square"; o.frequency.setValueAtTime(880, now + t);
        g.gain.setValueAtTime(.001, now + t);
        g.gain.linearRampToValueAtTime(vol * .7, now + t + .01);
        g.gain.setValueAtTime(vol * .7, now + t + .08);
        g.gain.linearRampToValueAtTime(.0001, now + t + .09);
        o.connect(g); g.connect(ctx.destination);
        o.start(now + t); o.stop(now + t + .1);
      });
    } else {
      // BUZZ BUZZZ
      [{ t: 0, d: .18, f: 220 }, { t: .24, d: .28, f: 230 }].forEach(p => {
        const o = ctx.createOscillator(), s = ctx.createOscillator();
        const g = ctx.createGain(), flt = ctx.createBiquadFilter();
        o.type = "sawtooth"; o.frequency.setValueAtTime(p.f, now + p.t);
        o.frequency.linearRampToValueAtTime(p.f + 20, now + p.t + p.d);
        s.type = "square"; s.frequency.setValueAtTime(p.f / 2, now + p.t);
        flt.type = "lowpass"; flt.frequency.setValueAtTime(1600, now + p.t);
        g.gain.setValueAtTime(.001, now + p.t);
        g.gain.linearRampToValueAtTime(vol * .9, now + p.t + .015);
        g.gain.setValueAtTime(vol * .9, now + p.t + p.d - .02);
        g.gain.linearRampToValueAtTime(.0001, now + p.t + p.d);
        o.connect(flt); s.connect(flt); flt.connect(g); g.connect(ctx.destination);
        o.start(now + p.t); s.start(now + p.t);
        o.stop(now + p.t + p.d + .02); s.stop(now + p.t + p.d + .02);
      });
    }
  }

  // Play 3 buzzes with pauses
  function playTripleBuzz() {
    if (!settings.soundEnabled) return;
    const vol = settings.soundVolume;
    playOneBuzz(vol);
    scheduleAlert(() => playOneBuzz(vol), 1800);
    scheduleAlert(() => playOneBuzz(vol), 3600);
  }

  // ══════════════════════════════════════════
  //  ALERT TRIGGER
  // ══════════════════════════════════════════
  function triggerNameAlert(speaker, text) {
    lastAlertFiredAt = Date.now();

    console.log(`[MeetNameAlert] 🚨 ALERT! Speaker: "${speaker}", Text: "${text}"`);

    // 1. Triple buzz
    playTripleBuzz();

    // 2. TTS after buzzes finish
    if (settings.speechEnabled && "speechSynthesis" in window) {
      scheduleAlert(() => {
        window.speechSynthesis.cancel();
        const phrase = speaker && speaker !== "Someone"
          ? `Hey, ${speaker} is calling you`
          : "Hey, you are being called in Meet";
        const u = new SpeechSynthesisUtterance(phrase);
        u.rate = 1.05; u.pitch = 1.1;
        u.volume = Math.min(settings.soundVolume || 0.9, 1.0);
        window.speechSynthesis.speak(u);
      }, 4500);
    }

    // 3. Desktop notification via background
    try {
      chrome.runtime.sendMessage({
        action: "name_called",
        data: {
          speaker: speaker || "Someone",
          text: text,
          timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })
        }
      });
    } catch (error) {
      if (error && error.message === "Extension context invalidated.") {
        handleInvalidExtensionContext();
        return;
      }
      throw error;
    }

    // 4. Flash tab title
    flashTabTitle();
  }

  function flashTabTitle() {
    stopTitleFlash();
    titleBeforeFlash = document.title.replace(/🚨.*🚨/g, "").trim();
    let flashes = 0;
    titleFlashInterval = setInterval(() => {
      document.title = flashes % 2 === 0 ? "🚨 YOU WERE CALLED! 🚨" : titleBeforeFlash;
      flashes++;
      if (flashes > 14) {
        stopTitleFlash();
      }
    }, 600);
  }

  function stopTitleFlash() {
    if (!titleFlashInterval) return;
    clearInterval(titleFlashInterval);
    titleFlashInterval = null;
    document.title = titleBeforeFlash;
  }

  // ══════════════════════════════════════════
  //  CAPTION POLLING
  // ══════════════════════════════════════════
  function pollCaptions() {
    if (!hasValidExtensionContext()) {
      handleInvalidExtensionContext();
      return;
    }
    if (!settings.listening) return;
    if (!keywordRegex) return;

    const now = Date.now();
    if (now - lastAlertFiredAt < (settings.cooldownSeconds || 30) * 1000) return;

    const containers = document.querySelectorAll(CAPTION_SELECTOR);
    if (containers.length === 0) return;

    const visibleCaptionTexts = new Set();
    containers.forEach((container) => {
      const rawText = (container.innerText || "").trim();
      if (!rawText || rawText.length < 2) return;
      visibleCaptionTexts.add(rawText);

      if (seenCaptionTexts.has(rawText)) return;

      // Extract speaker
      let speaker = "Someone";
      const speakerEl = container.querySelector(".zs75Ib, .NWbI4c, .YTbKfe, .jxFHg");
      if (speakerEl && speakerEl.innerText.trim()) {
        speaker = speakerEl.innerText.trim();
      }

      let captionText = rawText;
      if (speaker !== "Someone") {
        captionText = rawText.replace(speaker, "").trim();
      }
      if (captionText.length < 2) return;

      if (!keywordRegex.test(captionText)) return;
      if (now - lastAlertFiredAt < 30000) return;

      triggerNameAlert(speaker, captionText);
    });
    seenCaptionTexts = visibleCaptionTexts;
  }

  // ══════════════════════════════════════════
  //  AUTO-ENABLE CAPTIONS
  // ══════════════════════════════════════════
  function attemptEnableCaptions() {
    if (!settings.autoCaptions) return;
    const btn = document.querySelector(
      'button[aria-label*="caption" i], button[aria-label*="subtitle" i], button[data-tooltip*="caption" i]'
    );
    if (btn) {
      const pressed = btn.getAttribute("aria-pressed");
      const label = (btn.getAttribute("aria-label") || "").toLowerCase();
      if (pressed === "false" || label.includes("turn on")) {
        console.log("[MeetNameAlert] Auto-enabling captions.");
        btn.click();
      }
    }
  }

  autoCaptionIntervalId = setInterval(() => {
    if (!hasValidExtensionContext()) {
      handleInvalidExtensionContext();
      return;
    }
    if (settings.listening && settings.autoCaptions) attemptEnableCaptions();
  }, 5000);
})();
