/* GmailTranslate — Content Script */

(function () {
  'use strict';

  const DEBOUNCE_MS = 300;
  const EMAIL_BODY_SELECTOR = '.a3s.aiL';
  const COMPOSE_BODY_SELECTOR = 'div[role="textbox"][aria-label*="Message Body"], div[role="textbox"][g_editable="true"]';
  const SEND_BUTTON_SELECTOR = 'div[data-tooltip*="Send"], div[aria-label*="Send"]';

  let debounceTimer = null;
  let processedEmails = new WeakSet();
  let processedComposeBoxes = new WeakSet();

  // --- Language Detection ---

  function detectMandarin(text) {
    const chineseChars = (text.match(/[\u4e00-\u9fff]/g) || []).length;
    return chineseChars >= 3;
  }

  // --- API Key Check ---

  async function hasApiKey() {
    try {
      const { apiKey } = await chrome.storage.sync.get('apiKey');
      return !!apiKey;
    } catch {
      return false;
    }
  }

  function showApiKeyBanner() {
    if (document.querySelector('.gt-api-banner')) return;
    const banner = document.createElement('div');
    banner.className = 'gt-api-banner gt-error-banner';
    banner.innerHTML = 'GmailTranslate: Add your API key in extension settings ⚙️';
    const target = document.querySelector('.nH') || document.body;
    target.prepend(banner);
  }

  // --- Translation Helper ---

  function translate(text, direction) {
    return new Promise((resolve, reject) => {
      chrome.runtime.sendMessage(
        { type: 'TRANSLATE', text, direction },
        (response) => {
          if (chrome.runtime.lastError) {
            reject(new Error(chrome.runtime.lastError.message));
            return;
          }
          if (response && response.success) {
            resolve(response.translation);
          } else {
            reject(new Error(response ? response.error : 'Translation failed'));
          }
        }
      );
    });
  }

  // --- Incoming Email Hook ---

  function injectTranslateButton(emailBody) {
    if (processedEmails.has(emailBody)) return;
    processedEmails.add(emailBody);

    if (!detectMandarin(emailBody.innerText)) return;

    const originalHTML = emailBody.innerHTML;
    let isTranslated = false;

    const btn = document.createElement('button');
    btn.className = 'gt-translate-btn';
    btn.innerHTML = '🌐 Translate to English';

    btn.addEventListener('click', async () => {
      if (isTranslated) {
        emailBody.innerHTML = originalHTML;
        btn.innerHTML = '🌐 Translate to English';
        btn.classList.remove('gt-btn-active');
        isTranslated = false;
        emailBody.parentNode.insertBefore(btn, emailBody);
        return;
      }

      btn.innerHTML = 'Translating...';
      btn.classList.add('gt-loading');
      btn.disabled = true;

      try {
        const keyExists = await hasApiKey();
        if (!keyExists) {
          showApiKeyBanner();
          btn.innerHTML = '🌐 Translate to English';
          btn.classList.remove('gt-loading');
          btn.disabled = false;
          return;
        }

        const translated = await translate(emailBody.innerText, 'zh-to-en');
        emailBody.innerHTML = '<div class="gt-translated">' + escapeHTML(translated) + '</div>';
        btn.innerHTML = '🌐 Show Original';
        btn.classList.remove('gt-loading');
        btn.classList.add('gt-btn-active');
        btn.disabled = false;
        isTranslated = true;
        emailBody.parentNode.insertBefore(btn, emailBody);
      } catch (err) {
        btn.innerHTML = 'Translation failed — click to retry';
        btn.classList.remove('gt-loading');
        btn.classList.add('gt-error');
        btn.disabled = false;
        btn.addEventListener('click', function retry() {
          btn.removeEventListener('click', retry);
          btn.classList.remove('gt-error');
          btn.click();
        }, { once: true });
      }
    });

    emailBody.parentNode.insertBefore(btn, emailBody);

    // Auto-translate if enabled
    chrome.storage.sync.get('autoTranslate', ({ autoTranslate }) => {
      if (autoTranslate) {
        btn.click();
      }
    });
  }

  // --- Outgoing Email Hook ---

  function injectSendInMandarinButton(composeBox) {
    if (processedComposeBoxes.has(composeBox)) return;
    processedComposeBoxes.add(composeBox);

    // Find the send button area — walk up to the compose container and find send button
    const composeContainer = composeBox.closest('div.M9') || composeBox.closest('div[role="dialog"]') || composeBox.closest('table');
    if (!composeContainer) return;

    const sendBtn = composeContainer.querySelector(SEND_BUTTON_SELECTOR);
    if (!sendBtn) return;

    const mandarinBtn = document.createElement('button');
    mandarinBtn.className = 'gt-mandarin-btn';
    mandarinBtn.innerHTML = '🌐 Send in Mandarin';

    mandarinBtn.addEventListener('click', async (e) => {
      e.preventDefault();
      e.stopPropagation();

      const text = composeBox.innerText.trim();
      if (!text) {
        showTooltip(mandarinBtn, 'Write your message first');
        return;
      }

      const keyExists = await hasApiKey();
      if (!keyExists) {
        showApiKeyBanner();
        return;
      }

      mandarinBtn.innerHTML = 'Translating...';
      mandarinBtn.classList.add('gt-loading');
      mandarinBtn.disabled = true;

      try {
        const translated = await translate(text, 'en-to-zh');

        // Replace compose box content
        composeBox.innerHTML = escapeHTML(translated);

        // Dispatch input event so Gmail registers the change
        composeBox.dispatchEvent(new Event('input', { bubbles: true }));

        // Show review banner
        showTranslationBanner(composeBox);

        mandarinBtn.innerHTML = '🌐 Send in Mandarin';
        mandarinBtn.classList.remove('gt-loading');
        mandarinBtn.disabled = false;
      } catch (err) {
        mandarinBtn.innerHTML = 'Translation failed — click to retry';
        mandarinBtn.classList.remove('gt-loading');
        mandarinBtn.classList.add('gt-error');
        mandarinBtn.disabled = false;
        setTimeout(() => {
          mandarinBtn.innerHTML = '🌐 Send in Mandarin';
          mandarinBtn.classList.remove('gt-error');
        }, 3000);
      }
    });

    sendBtn.parentNode.insertBefore(mandarinBtn, sendBtn.nextSibling);
  }

  function showTooltip(anchor, message) {
    const tooltip = document.createElement('div');
    tooltip.className = 'gt-tooltip';
    tooltip.textContent = message;
    anchor.parentNode.insertBefore(tooltip, anchor);
    setTimeout(() => tooltip.remove(), 2500);
  }

  function showTranslationBanner(composeBox) {
    // Remove existing banner if present
    const existing = composeBox.parentNode.querySelector('.gt-translation-banner');
    if (existing) existing.remove();

    const banner = document.createElement('div');
    banner.className = 'gt-translation-banner';
    banner.innerHTML = 'Translated to Mandarin — review before sending <span class="gt-banner-close">✕</span>';
    banner.querySelector('.gt-banner-close').addEventListener('click', () => banner.remove());
    composeBox.parentNode.insertBefore(banner, composeBox);
  }

  // --- Utility ---

  function escapeHTML(str) {
    const div = document.createElement('div');
    div.textContent = str;
    return div.innerHTML.replace(/\n/g, '<br>');
  }

  // --- MutationObserver ---

  function handleMutations() {
    // Check for email bodies
    const emailBodies = document.querySelectorAll(EMAIL_BODY_SELECTOR);
    emailBodies.forEach((el) => injectTranslateButton(el));

    // Check for compose boxes
    const composeBoxes = document.querySelectorAll(COMPOSE_BODY_SELECTOR);
    composeBoxes.forEach((el) => injectSendInMandarinButton(el));
  }

  function debouncedHandler() {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(handleMutations, DEBOUNCE_MS);
  }

  const observer = new MutationObserver(debouncedHandler);
  observer.observe(document.body, {
    childList: true,
    subtree: true
  });

  // Initial scan
  handleMutations();
})();
