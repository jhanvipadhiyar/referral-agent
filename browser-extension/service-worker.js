const defaultAppOrigin = "http://localhost:3000";
const jobsByTab = new Map();
const tabsByRequest = new Map();

async function getAppOrigin() {
  const items = await chrome.storage.sync.get({ appOrigin: defaultAppOrigin });
  return items.appOrigin || defaultAppOrigin;
}

function isLinkedInJobUrl(value) {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      !url.username &&
      !url.password &&
      (!url.port || url.port === "443") &&
      (url.hostname === "linkedin.com" || url.hostname.endsWith(".linkedin.com")) &&
      url.pathname.includes("/jobs/")
    );
  } catch {
    return false;
  }
}

async function isHappyAgentTab(sender) {
  if (!sender.tab?.id || !sender.url) return false;
  const appOrigin = await getAppOrigin();
  try {
    return new URL(sender.url).origin === appOrigin;
  } catch {
    return false;
  }
}

async function sendResult(tabId, result) {
  try {
    await chrome.tabs.sendMessage(tabId, {
      type: "LINKEDIN_JOB_RESULT",
      ...result,
    });
  } catch {
    // App tab closed
  }
}

async function finishJob(tabId, result, closeTab) {
  const job = jobsByTab.get(tabId);
  if (!job) return;

  jobsByTab.delete(tabId);
  tabsByRequest.delete(job.requestId);
  await sendResult(job.appTabId, {
    requestId: job.requestId,
    url: job.url,
    ...result,
  });

  if (closeTab) {
    try {
      await chrome.tabs.remove(tabId);
    } catch {
      // Tab already closed
    }
  }
}

async function extractFromTab(tabId) {
  const job = jobsByTab.get(tabId);
  if (!job || job.extracting) return;
  job.extracting = true;

  try {
    let result;
    let lastError;
    for (let attempt = 0; attempt < 4; attempt += 1) {
      try {
        result = await chrome.tabs.sendMessage(tabId, { type: "EXTRACT_LINKEDIN_JOB" });
        break;
      } catch (error) {
        lastError = error;
        await new Promise((resolve) => setTimeout(resolve, 300));
      }
    }

    if (typeof result?.error === "string") {
      await finishJob(tabId, { error: result.error }, false);
      return;
    }
    if (typeof result?.description !== "string" || result.description.trim().length < 80) {
      await finishJob(
        tabId,
        {
          error: lastError
            ? "Could not read the LinkedIn page. Check extension permissions and retry."
            : "LinkedIn did not return enough job details.",
        },
        false,
      );
      return;
    }

    await finishJob(tabId, { description: result.description.trim().slice(0, 12_000) }, true);
  } catch {
    await finishJob(tabId, { error: "Could not read LinkedIn job details." }, false);
  }
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message?.type === "CAPTURE_CURRENT_PAGE") {
    const targetOrigin = message.appOrigin || defaultAppOrigin;
    chrome.tabs
      .query({ url: `${targetOrigin}/*` })
      .then(async (tabs) => {
        const appTab = tabs[0];
        if (!appTab?.id) {
          sendResponse({ ok: false, error: `Open ${targetOrigin} in a tab first.` });
          return;
        }
        await chrome.tabs.sendMessage(appTab.id, {
          type: "PAGE_CAPTURED",
          url: message.url,
          description: message.description || "",
        });
        await chrome.tabs.update(appTab.id, { active: true });
        sendResponse({ ok: true });
      })
      .catch(() => {
        sendResponse({ ok: false, error: "Could not deliver page to HAPPY Agent tab. Refresh the app tab and retry." });
      });
    return true;
  }

  void isHappyAgentTab(sender).then((allowed) => {
    if (!allowed || typeof message?.requestId !== "string") return;

    if (message.type === "FETCH_LINKEDIN_JOB") {
      if (typeof message.url !== "string" || !isLinkedInJobUrl(message.url)) {
        void sendResult(sender.tab.id, {
          requestId: message.requestId,
          error: "Enter a valid LinkedIn job URL and try again.",
        });
        return;
      }

      if (tabsByRequest.has(message.requestId)) return;

      void chrome.tabs
        .create({ url: message.url, active: false })
        .then((tab) => {
          if (typeof tab.id !== "number") throw new Error("No tab created");
          jobsByTab.set(tab.id, {
            requestId: message.requestId,
            appTabId: sender.tab.id,
            url: message.url,
            extracting: false,
          });
          tabsByRequest.set(message.requestId, tab.id);
          return chrome.tabs.get(tab.id);
        })
        .then((tab) => {
          if (tab.status === "complete" && typeof tab.id === "number") {
            void extractFromTab(tab.id);
          }
        })
        .catch(() => {
          void sendResult(sender.tab.id, {
            requestId: message.requestId,
            error: "Chrome could not open this LinkedIn job.",
          });
        });
    } else if (message.type === "CANCEL_LINKEDIN_JOB") {
      const tabId = tabsByRequest.get(message.requestId);
      if (typeof tabId !== "number") return;
      jobsByTab.delete(tabId);
      tabsByRequest.delete(message.requestId);
      void chrome.tabs.remove(tabId).catch(() => {});
    }
  });

  return false;
});

chrome.tabs.onUpdated.addListener((tabId, changeInfo) => {
  if (changeInfo.status === "complete") void extractFromTab(tabId);
});

chrome.tabs.onRemoved.addListener((tabId) => {
  const job = jobsByTab.get(tabId);
  if (!job) return;
  jobsByTab.delete(tabId);
  tabsByRequest.delete(job.requestId);
  void sendResult(job.appTabId, {
    requestId: job.requestId,
    error: "The LinkedIn job tab was closed before its details could be read.",
  });
});
