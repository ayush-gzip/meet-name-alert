// Background service worker for Meet Name Alert

const DEFAULT_SETTINGS = {
  keywords: ["Your Name"],
  soundEnabled: true,
  speechEnabled: true,
  notificationEnabled: true,
  soundVolume: 0.9,
  autoCaptions: true,
  cooldownSeconds: 6,
  recentAlerts: []
};

// Initialize settings on install
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.sync.get(Object.keys(DEFAULT_SETTINGS), (items) => {
    const toSet = {};
    for (const key of Object.keys(DEFAULT_SETTINGS)) {
      if (items[key] === undefined) {
        toSet[key] = DEFAULT_SETTINGS[key];
      }
    }
    if (Object.keys(toSet).length > 0) {
      chrome.storage.sync.set(toSet);
    }
  });
});

// Track the tab ID of the most recent alert so clicking the notification focuses the tab
let lastAlertTabId = null;

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === "name_called") {
    const { speaker, text, timestamp } = request.data;
    if (sender && sender.tab) {
      lastAlertTabId = sender.tab.id;
    }

    // Save alert to recent history
    chrome.storage.local.get({ recentAlerts: [] }, (res) => {
      const history = res.recentAlerts || [];
      history.unshift({
        speaker: speaker || "Someone",
        text: text || "",
        timestamp: timestamp || new Date().toLocaleTimeString(),
        tabTitle: (sender && sender.tab && sender.tab.title) || "Google Meet"
      });
      // Keep last 25 alerts
      chrome.storage.local.set({ recentAlerts: history.slice(0, 25) });
    });

    // Update extension badge
    chrome.action.setBadgeText({ text: "!" });
    chrome.action.setBadgeBackgroundColor({ color: "#FF3B30" });

    // Show desktop notification if enabled
    chrome.storage.sync.get({ notificationEnabled: true }, (settings) => {
      if (settings.notificationEnabled) {
        const notifId = "meet_alert_" + Date.now();
        chrome.notifications.create(notifId, {
          type: "basic",
          iconUrl: "icons/icon128.png",
          title: "🚨 You are being called in Meet!",
          message: `${speaker || "Someone"}: "${text.trim()}"`,
          priority: 2,
          requireInteraction: true
        });
      }
    });

    sendResponse({ success: true });
    return true;
  }

  if (request.action === "clear_badge") {
    chrome.action.setBadgeText({ text: "" });
    sendResponse({ success: true });
    return true;
  }
});

// Click notification to jump directly to Google Meet tab & focus window
chrome.notifications.onClicked.addListener((notifId) => {
  if (lastAlertTabId) {
    chrome.tabs.get(lastAlertTabId, (tab) => {
      if (chrome.runtime.lastError || !tab) {
        chrome.tabs.query({ url: "https://meet.google.com/*" }, (tabs) => {
          if (tabs.length > 0) {
            chrome.tabs.update(tabs[0].id, { active: true });
            chrome.windows.update(tabs[0].windowId, { focused: true });
          }
        });
      } else {
        chrome.tabs.update(lastAlertTabId, { active: true });
        chrome.windows.update(tab.windowId, { focused: true });
      }
    });
  }
  chrome.notifications.clear(notifId);
  chrome.action.setBadgeText({ text: "" });
});
