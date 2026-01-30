const params = new URLSearchParams(window.location.search);
const blockedUrl = params.get('url');
let host = '';

try {
  host = new URL(blockedUrl).hostname;
} catch (e) {
  host = 'this site';
}

document.getElementById('msg').textContent = `Do you want to allow ${host}?`;

document.getElementById('allow').onclick = async () => {
  const { whitelist = [] } = await chrome.storage.local.get('whitelist');

  if (host && !whitelist.includes(host)) {
    whitelist.push(host);
    // 1. Update storage
    await chrome.storage.local.set({ whitelist });

    // 2. Wait a tiny bit for the background script to finish rebuilding rules
    // (Storage.onChanged in background.js is async)
    setTimeout(() => {
      window.location.href = blockedUrl;
    }, 150);
  }
};

// Immediately closes the tab
document.getElementById('never').onclick = async () => {
  const params = new URLSearchParams(window.location.search);
  const blockedUrl = params.get('url');
  const host = new URL(blockedUrl).hostname;

  const { blacklist = [] } = await chrome.storage.local.get('blacklist');
  if (!blacklist.includes(host)) {
    blacklist.push(host);
    await chrome.storage.local.set({ blacklist });
  }
  window.close(); // Close the block page
};

document.getElementById('cancel').onclick = () => {
  window.location.href = 'chrome://newtab';
};
