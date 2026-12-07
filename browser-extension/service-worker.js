const appOrigin = "http://localhost:3000";
const jobsByTab = new Map();
const tabsByRequest = new Map();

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

function isHappyAgentTab(sender) {
  if (!sender.tab?.id || !sender.url) return false;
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
    // The app may have been closed while the job page was loading.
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
      // The tab may already have been closed.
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
            ? "Could not read the LinkedIn page. Check that the HAPPY Agent extension is enabled for LinkedIn, then retry."
            : "LinkedIn did not return enough job details to analyze.",
        },
        false,
      );
      return;
    }

    await finishJob(tabId, { description: result.description.trim().slice(0, 12_000) }, true);
  } catch {
    await finishJob(
      tabId,
      { error: "Could not read the LinkedIn job details. Open the listing in Chrome and try again." },
      false,
    );
  }
}

chrome.runtime.onMessage.addListener((message, sender) => {
  if (!isHappyAgentTab(sender) || typeof message?.requestId !== "string") return;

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
        if (typeof tab.id !== "number") {
          throw new Error("Chrome did not create a LinkedIn tab.");
        }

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
          error: "Chrome could not open this LinkedIn job. Try again or paste the description.",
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
