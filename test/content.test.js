const assert = require("node:assert/strict");
const fs = require("node:fs");
const test = require("node:test");
const vm = require("node:vm");

function loadContentScript(captionText) {
  const intervals = new Map();
  const timeouts = new Map();
  const clearedTimeouts = new Set();
  const messages = [];
  let nextTimerId = 1;
  let loadSettings;
  let storageListener;
  let contextValid = true;
  let failNextMessage = false;
  let audioCloseCount = 0;
  let speechCancelCount = 0;

  const speaker = { innerText: "Alice" };
  const caption = {
    innerText: captionText,
    querySelector: () => speaker
  };

  class AudioContext {
    constructor() {
      this.currentTime = 0;
      this.destination = {};
      this.state = "running";
    }
    createOscillator() {
      return {
        connect() {},
        frequency: { setValueAtTime() {}, linearRampToValueAtTime() {} },
        start() {},
        stop() {}
      };
    }
    createGain() {
      return {
        connect() {},
        gain: {
          setValueAtTime() {},
          linearRampToValueAtTime() {},
          exponentialRampToValueAtTime() {}
        }
      };
    }
    createBiquadFilter() {
      return {
        connect() {},
        frequency: { setValueAtTime() {} }
      };
    }
    close() {
      audioCloseCount++;
      this.state = "closed";
    }
  }

  const runtime = {
    get id() {
      return contextValid ? "test-extension" : undefined;
    },
    sendMessage(message) {
      if (!contextValid || failNextMessage) {
        failNextMessage = false;
        throw new Error("Extension context invalidated.");
      }
      messages.push(message);
    }
  };

  const context = {
    chrome: {
      runtime,
      storage: {
        onChanged: { addListener: (listener) => { storageListener = listener; } },
        sync: {
          get: (defaults, callback) => {
            loadSettings = () => callback({
              ...defaults,
              keywords: ["Ayush"],
              speechEnabled: true,
              listening: false
            });
          }
        }
      }
    },
    console: { log() {} },
    Date,
    document: {
      title: "Meet",
      querySelector: () => null,
      querySelectorAll: () => [caption]
    },
    setInterval: (callback, delay) => {
      const id = nextTimerId++;
      intervals.set(id, { callback, delay });
      return id;
    },
    clearInterval: (id) => intervals.delete(id),
    setTimeout: (callback, delay) => {
      const id = nextTimerId++;
      timeouts.set(id, { callback, delay });
      return id;
    },
    clearTimeout: (id) => clearedTimeouts.add(id),
    SpeechSynthesisUtterance: class {},
    window: {
      AudioContext,
      speechSynthesis: {
        cancel: () => { speechCancelCount++; },
        speak() {}
      }
    }
  };
  context.window.window = context.window;

  vm.runInNewContext(fs.readFileSync("content.js", "utf8"), context);
  loadSettings();

  return {
    caption,
    clearedTimeouts,
    messages,
    start() {
      storageListener({ listening: { newValue: true } }, "sync");
    },
    stop() {
      storageListener({ listening: { newValue: false } }, "sync");
    },
    poll() {
      const poller = [...intervals.values()].find(({ delay }) => delay === 800);
      assert.ok(poller, "caption poller must be active");
      poller.callback();
    },
    pendingAlertTimeoutIds() {
      return [...timeouts.keys()];
    },
    invalidateContext() {
      contextValid = false;
    },
    failNextMessageWithInvalidContext() {
      failNextMessage = true;
    },
    isPolling() {
      return [...intervals.values()].some(({ delay }) => delay === 800);
    },
    audioCloseCount: () => audioCloseCount,
    speechCancelCount: () => speechCancelCount
  };
}

test("a listening session ignores captions that were already visible", () => {
  const app = loadContentScript("Alice\nAyush, can you share your screen?");

  app.start();
  app.poll();
  assert.equal(app.messages.length, 0);

  app.caption.innerText = "Alice\nAyush, can you answer now?";
  app.poll();
  assert.equal(app.messages.length, 1);
});

test("stopping listening cancels pending alert effects", () => {
  const app = loadContentScript("Alice\nNo alert yet");
  app.start();
  app.poll();
  app.caption.innerText = "Alice\nAyush, can you answer now?";
  app.poll();

  const pendingIds = app.pendingAlertTimeoutIds();
  assert.equal(pendingIds.length, 3);

  app.stop();
  assert.deepEqual([...app.clearedTimeouts].sort(), pendingIds.sort());
  assert.equal(app.audioCloseCount(), 1);
  assert.equal(app.speechCancelCount(), 1);
});

test("an invalidated extension context stops polling without an uncaught error", () => {
  const app = loadContentScript("Alice\nNo alert yet");
  app.start();
  app.invalidateContext();
  app.caption.innerText = "Alice\nAyush, can you answer now?";

  assert.doesNotThrow(() => app.poll());
  assert.equal(app.messages.length, 0);
  assert.equal(app.isPolling(), false);
});

test("a context invalidation during messaging cancels pending alert effects", () => {
  const app = loadContentScript("Alice\nNo alert yet");
  app.start();
  app.failNextMessageWithInvalidContext();
  app.caption.innerText = "Alice\nAyush, can you answer now?";

  assert.doesNotThrow(() => app.poll());
  assert.equal(app.messages.length, 0);
  assert.equal(app.isPolling(), false);
  assert.equal(app.clearedTimeouts.size, 3);
  assert.equal(app.audioCloseCount(), 1);
});
