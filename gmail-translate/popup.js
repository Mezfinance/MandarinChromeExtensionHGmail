/* GmailTranslate — Popup Script */

const apiKeyInput = document.getElementById('apiKeyInput');
const saveKeyBtn = document.getElementById('saveKeyBtn');
const clearKeyBtn = document.getElementById('clearKeyBtn');
const keyInputGroup = document.getElementById('keyInput');
const keyDisplay = document.getElementById('keyDisplay');
const maskedKey = document.getElementById('maskedKey');
const statusEl = document.getElementById('status');
const autoTranslateToggle = document.getElementById('autoTranslateToggle');

function maskKey(key) {
  if (key.length <= 12) return '••••••••';
  return key.slice(0, 10) + '...' + key.slice(-4);
}

function showConnected(key) {
  statusEl.textContent = '✅ API Connected';
  statusEl.className = 'status status-ok';
  maskedKey.textContent = maskKey(key);
  keyInputGroup.style.display = 'none';
  keyDisplay.style.display = 'flex';
}

function showDisconnected() {
  statusEl.textContent = '⚠️ No API Key';
  statusEl.className = 'status status-warning';
  keyInputGroup.style.display = 'flex';
  keyDisplay.style.display = 'none';
  apiKeyInput.value = '';
}

// Load saved settings
chrome.storage.sync.get(['apiKey', 'autoTranslate'], ({ apiKey, autoTranslate }) => {
  if (apiKey) {
    showConnected(apiKey);
  } else {
    showDisconnected();
  }
  autoTranslateToggle.checked = !!autoTranslate;
});

// Save API key
saveKeyBtn.addEventListener('click', () => {
  const key = apiKeyInput.value.trim();
  if (!key) return;

  chrome.storage.sync.set({ apiKey: key }, () => {
    showConnected(key);
  });
});

// Allow Enter key to save
apiKeyInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') saveKeyBtn.click();
});

// Clear API key
clearKeyBtn.addEventListener('click', () => {
  chrome.storage.sync.remove('apiKey', () => {
    showDisconnected();
  });
});

// Auto-translate toggle
autoTranslateToggle.addEventListener('change', () => {
  chrome.storage.sync.set({ autoTranslate: autoTranslateToggle.checked });
});
