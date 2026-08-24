// Popup script for Meet Name Alert

document.addEventListener("DOMContentLoaded", () => {
  const listenBtn = document.getElementById("listen-btn");
  const listenLabel = document.getElementById("listen-label");
  const listenHint = document.getElementById("listen-hint");
  const keywordsInput = document.getElementById("keywords-input");
  const soundToggle = document.getElementById("sound-toggle");
  const soundStyleSelect = document.getElementById("sound-style-select");
  const volumeSlider = document.getElementById("volume-slider");
  const speechToggle = document.getElementById("speech-toggle");
  const notifToggle = document.getElementById("notif-toggle");
  const captionsToggle = document.getElementById("captions-toggle");
  const saveBtn = document.getElementById("save-btn");
  const testBtn = document.getElementById("test-btn");
  const clearHistoryBtn = document.getElementById("clear-history-btn");
  const historyContainer = document.getElementById("history-container");

  let isListening = false;

  chrome.runtime.sendMessage({ action: "clear_badge" });

  // ── Load settings ──
  chrome.storage.sync.get(
    {
      keywords: ["Your Name"],
      soundEnabled: true,
      soundStyle: "buzz",
      speechEnabled: false,
      notificationEnabled: true,
      soundVolume: 0.95,
      autoCaptions: true,
      listening: false
    },
    (items) => {
      keywordsInput.value = (items.keywords || []).join(", ");
      soundToggle.checked = items.soundEnabled;
      soundStyleSelect.value = items.soundStyle || "buzz";
      speechToggle.checked = items.speechEnabled;
      notifToggle.checked = items.notificationEnabled;
      volumeSlider.value = items.soundVolume || 0.95;
      captionsToggle.checked = items.autoCaptions;
      isListening = items.listening;
      updateListenUI();
    }
  );

  loadHistory();

  // ── Listen Toggle ──
  function updateListenUI() {
    if (isListening) {
      listenBtn.className = "listen-btn listen-on";
      listenLabel.textContent = "Stop Listening";
      listenHint.textContent = "Checking new Meet captions for your phrases.";
    } else {
      listenBtn.className = "listen-btn listen-off";
      listenLabel.textContent = "Start Listening";
      listenHint.textContent = "Paused. No captions are being checked.";
    }
    listenBtn.setAttribute("aria-pressed", String(isListening));
  }

  listenBtn.addEventListener("click", () => {
    isListening = !isListening;
    chrome.storage.sync.set({ listening: isListening });
    updateListenUI();
  });

  // ── Save settings ──
  function saveSettings() {
    const raw = keywordsInput.value;
    const keywords = raw.split(",").map((k) => k.trim()).filter(Boolean);

    chrome.storage.sync.set({
      keywords: keywords.length > 0 ? keywords : ["Your Name"],
      soundEnabled: soundToggle.checked,
      soundStyle: soundStyleSelect.value || "buzz",
      speechEnabled: speechToggle.checked,
      notificationEnabled: notifToggle.checked,
      soundVolume: parseFloat(volumeSlider.value),
      autoCaptions: captionsToggle.checked,
      listening: isListening
    }, () => {
      saveBtn.innerText = "Saved";
      saveBtn.classList.add("is-saved");
      setTimeout(() => {
        saveBtn.innerText = "Save Settings";
        saveBtn.classList.remove("is-saved");
      }, 1500);
    });
  }

  saveBtn.addEventListener("click", saveSettings);

  [soundToggle, soundStyleSelect, speechToggle, notifToggle, captionsToggle, volumeSlider].forEach((el) => {
    if (el) el.addEventListener("change", saveSettings);
  });

  // ── History ──
  function loadHistory() {
    chrome.storage.local.get({ recentAlerts: [] }, (res) => {
      const list = res.recentAlerts || [];
      if (list.length === 0) {
        historyContainer.innerHTML = `<div class="empty-history">No mentions yet.</div>`;
        return;
      }
      historyContainer.innerHTML = list.map((item) => `
        <div class="history-item">
          <div class="history-item-top">
            <span>${esc(item.speaker)}</span>
            <span class="history-item-time">${item.timestamp}</span>
          </div>
          <div class="history-item-text">"${esc(item.text)}"</div>
        </div>
      `).join("");
    });
  }

  clearHistoryBtn.addEventListener("click", () => {
    chrome.storage.local.set({ recentAlerts: [] }, loadHistory);
  });

  // ── Test Button ──
  testBtn.addEventListener("click", () => {
    const style = soundStyleSelect.value || "buzz";
    const vol = parseFloat(volumeSlider.value);

    if (soundToggle.checked) {
      playTestBuzz(style, vol);
      setTimeout(() => playTestBuzz(style, vol), 1800);
      setTimeout(() => playTestBuzz(style, vol), 3600);
    }

    if (notifToggle.checked) {
      chrome.notifications.create("test_" + Date.now(), {
        type: "basic",
        iconUrl: "icons/icon128.png",
        title: "🚨 You are being called in Meet!",
        message: 'Someone: "Hey, can you share your screen?"',
        priority: 2,
        requireInteraction: true
      });
    }

    if (speechToggle.checked && "speechSynthesis" in window) {
      setTimeout(() => {
        window.speechSynthesis.cancel();
        const u = new SpeechSynthesisUtterance("Hey, this is a test alert");
        u.volume = vol;
        window.speechSynthesis.speak(u);
      }, 4500);
    }
  });

  function playTestBuzz(style, vol) {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const now = ctx.currentTime;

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
    } catch (e) { console.error(e); }
  }

  function esc(s) {
    return (s || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;").replace(/'/g, "&#039;");
  }
});
