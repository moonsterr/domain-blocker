const DEFAULT_WHITELIST = ['google.com', 'youtube.com', 'github.com'];

chrome.runtime.onInstalled.addListener(async () => {
  // Initialize storage if empty
  const data = await chrome.storage.local.get(['whitelist', 'blacklist']);
  if (!data.whitelist)
    await chrome.storage.local.set({ whitelist: DEFAULT_WHITELIST });
  if (!data.blacklist) await chrome.storage.local.set({ blacklist: [] });
  await rebuildRules();
});

chrome.storage.onChanged.addListener(rebuildRules);

async function rebuildRules() {
  const { whitelist = [] } = await chrome.storage.local.get('whitelist');
  const oldRules = await chrome.declarativeNetRequest.getDynamicRules();
  const oldRuleIds = oldRules.map((r) => r.id);

  const newRules = [];

  // 1. Allow Whitelist
  whitelist.forEach((domain, index) => {
    newRules.push({
      id: index + 1,
      priority: 2,
      action: { type: 'allow' },
      condition: { urlFilter: `||${domain}`, resourceTypes: ['main_frame'] },
    });
  });

  // 2. Global Redirect to Block Page
  newRules.push({
    id: 9999,
    priority: 1,
    action: {
      type: 'redirect',
      redirect: {
        regexSubstitution: chrome.runtime.getURL('/blocked.html') + '?url=\\0',
      },
    },
    condition: { regexFilter: '^https?://.*', resourceTypes: ['main_frame'] },
  });

  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: oldRuleIds,
    addRules: newRules,
  });
}

/**
 * AGGRESSIVE POPUP PROTECTION
 * Logic: If a tab is created by another tab (openerTabId exists)
 * AND it is not on the whitelist, kill it immediately.
 */
chrome.tabs.onCreated.addListener(async (tab) => {
  if (tab.openerTabId) {
    // Small delay to let the URL or redirect settle
    setTimeout(async () => {
      try {
        const currentTab = await chrome.tabs.get(tab.id);
        const { whitelist = [], blacklist = [] } =
          await chrome.storage.local.get(['whitelist', 'blacklist']);

        // If it's the blocked page, or a known bad site, or just not whitelisted... ZAP IT.
        const isBlockedPage = currentTab.url.includes(
          chrome.runtime.getURL('/blocked.html'),
        );

        if (isBlockedPage) {
          console.log('🛡️ Popup Blocked & Closed');
          chrome.tabs.remove(tab.id);
        }
      } catch (e) {
        /* Tab might already be closed */
      }
    }, 150);
  }
});

/**
 * CLEANUP & BLACKLIST AUTO-KILLER
 * Handles cases where a tab updates its URL to a blacklisted site.
 */
chrome.tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete' && tab.url.includes('?url=')) {
    const urlParams = new URLSearchParams(new URL(tab.url).search);
    const originalUrl = urlParams.get('url');

    if (originalUrl) {
      const host = new URL(originalUrl).hostname;
      const { blacklist = [] } = await chrome.storage.local.get('blacklist');

      // Add your hardcoded shady sites here too
      const autoCloseList = [
        'ww4.fmovies.co',
        'fmovies.to',
        'vidsrc.to',
        ...blacklist,
      ];

      if (autoCloseList.some((shady) => host.includes(shady))) {
        chrome.tabs.remove(tabId);
      }
    }
  }
});
