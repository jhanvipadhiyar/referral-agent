function isAppMessage(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

window.addEventListener("message", (event) => {
  if (event.source !== window || event.origin !== window.location.origin || !isAppMessage(event.data)) {
    return;
  }

  const message = event.data;
  if (message.source !== "happy-agent-app") return;

  if (message.type === "fetch-linkedin-job") {
    void chrome.runtime
      .sendMessage({
        type: "FETCH_LINKEDIN_JOB",
        requestId: message.requestId,
        url: message.url,
      })
      .catch(() => {
        window.postMessage(
          {
            source: "happy-agent-extension",
            type: "linkedin-job-result",
            requestId: message.requestId,
            error: "Could not contact the HAPPY Agent Chrome extension.",
          },
          window.location.origin,
        );
      });
  } else if (message.type === "cancel-linkedin-job") {
    void chrome.runtime.sendMessage({
      type: "CANCEL_LINKEDIN_JOB",
      requestId: message.requestId,
    });
  }
});

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type === "LINKEDIN_JOB_RESULT") {
    window.postMessage(
      {
        source: "happy-agent-extension",
        type: "linkedin-job-result",
        requestId: message.requestId,
        description: message.description,
        error: message.error,
      },
      window.location.origin,
    );
  } else if (message?.type === "PAGE_CAPTURED") {
    window.postMessage(
      {
        source: "happy-agent-extension",
        type: "page-captured",
        url: message.url,
        description: message.description,
      },
      window.location.origin,
    );
  }
});
