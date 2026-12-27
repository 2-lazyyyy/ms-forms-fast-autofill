importScripts('../shared/defaults.js');

const {
  createDefaultSettings,
  normalizeSettings,
  getActiveProfile
} = globalThis.MS_FORMS_DEFAULTS;

const ALLOWED_ORIGINS = [
  'https://forms.office.com/',
  'https://forms.microsoft.com/',
  'https://forms.cloud.microsoft/'
];

function isSupportedFormUrl(url) {
  if (!url) return false;
  return ALLOWED_ORIGINS.some((prefix) => url.startsWith(prefix));
}

async function getResolvedSettings() {
  const { settings } = await chrome.storage.local.get('settings');
  const normalized = normalizeSettings(settings);
  const activeProfile = getActiveProfile(normalized);
  return {
    ...normalized,
    activeProfileName: activeProfile.name,
    rules: activeProfile.rules
  };
}

async function ensureContentScripts(tabId) {
  try {
    const ping = await chrome.tabs.sendMessage(tabId, { type: 'PING' });
    if (ping?.ready && ping?.hasModel) return true;
  } catch {
    // Content script not injected yet; inject programmatically.
  }

  await chrome.scripting.executeScript({
    target: { tabId },
    files: ['shared/defaults.js', 'content/ms-forms-filler.js']
  });
  return true;
}

async function runFillOnTab(tabId, tabUrl) {
  if (!isSupportedFormUrl(tabUrl)) {
    return {
      ok: false,
      error: 'Please open a Microsoft Form tab (forms.office.com / forms.microsoft.com / forms.cloud.microsoft).'
    };
  }

  try {
    await ensureContentScripts(tabId);
    const settings = await getResolvedSettings();
    const result = await chrome.tabs.sendMessage(tabId, {
      type: 'RUN_AUTOFILL',
      settings
    });

    if (!result?.ok) {
      return { ok: false, error: result?.error || 'Could not scan form fields.' };
    }

    const modeTag = settings.useKeywordRules === false && settings.useLocalModel !== false ? ' [ML Only]' : '';
    const summary = `[${settings.activeProfileName}]${modeTag} Filled ${result.filledCount}/${result.totalCount} fields in ${result.elapsedMs}ms. Review & Submit!`;
    const tone = result.totalCount === 0
      ? 'warn'
      : result.filledCount === result.totalCount
        ? 'success'
        : 'warn';

    await chrome.storage.local.set({
      lastRun: { summary, tone, timestamp: Date.now() }
    });

    await chrome.action.setBadgeText({
      tabId,
      text: result.totalCount > 0 ? `${result.filledCount}/${result.totalCount}` : ''
    });
    await chrome.action.setBadgeBackgroundColor({
      tabId,
      color: result.filledCount === result.totalCount && result.totalCount > 0 ? '#16a34a' : '#d97706'
    });

    return {
      ...result,
      profileName: settings.activeProfileName
    };
  } catch (err) {
    return {
      ok: false,
      error: `Unable to access this tab: ${err.message}`
    };
  }
}

chrome.runtime.onInstalled.addListener(async (details) => {
  const { settings } = await chrome.storage.local.get('settings');
  if (details.reason === 'install' && !settings) {
    await chrome.storage.local.set({ settings: createDefaultSettings() });
  } else if (settings) {
    await chrome.storage.local.set({ settings: normalizeSettings(settings) });
  }
});

chrome.commands.onCommand.addListener(async (command) => {
  if (command !== 'fill-active-form') return;
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (!tab?.id) return;
  await runFillOnTab(tab.id, tab.url || '');
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === 'FILL_ACTIVE_TAB') {
    (async () => {
      const response = await runFillOnTab(message.tabId, message.tabUrl);
      sendResponse(response);
    })();
    return true;
  }
  return false;
});
