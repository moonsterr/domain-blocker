const DEFAULT_WHITELIST = ['google.com', 'youtube.com'];

chrome.runtime.onInstalled.addListener(async () => {
  await chrome.storage.local.set({ whitelist: DEFAULT_WHITELIST });
  await rebuildRules();
});

// Listen for storage changes to keep rules in sync
chrome.storage.onChanged.addListener(rebuildRules);

async function rebuildRules() {
  const { whitelist = [] } = await chrome.storage.local.get('whitelist');
  const oldRules = await chrome.declarativeNetRequest.getDynamicRules();
  const oldRuleIds = oldRules.map((r) => r.id);

  const newRules = [];

  // 1. Allow whitelisted domains (High Priority)
  whitelist.forEach((domain, index) => {
    newRules.push({
      id: index + 1,
      priority: 2,
      action: { type: 'allow' },
      condition: {
        urlFilter: `||${domain}`, // '||' matches domain and any subdomains
        resourceTypes: ['main_frame'],
      },
    });
  });

  // 2. Block everything else (Low Priority)
  newRules.push({
    id: 9999,
    priority: 1,
    action: {
      type: 'redirect',
      redirect: {
        // This regex trick passes the original URL to your blocked page
        regexSubstitution: chrome.runtime.getURL('/blocked.html') + '?url=\\0',
      },
    },
    condition: {
      regexFilter: '^https?://.*', // Match all http/https
      resourceTypes: ['main_frame'],
    },
  });

  return chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: oldRuleIds,
    addRules: newRules,
  });
}
