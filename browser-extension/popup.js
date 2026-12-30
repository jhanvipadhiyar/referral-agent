const defaultOrigin = "http://localhost:3000";
const originInput = document.getElementById("appOrigin");
const statusEl = document.getElementById("status");
const captureBtn = document.getElementById("captureBtn");
const saveOriginBtn = document.getElementById("saveOriginBtn");

function setStatus(text, isError = false) {
  statusEl.textContent = text;
  statusEl.style.color = isError ? "#a54237" : "#4a6337";
}

function normalizeOrigin(value) {
  try {
    const parsed = new URL(value.trim());
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    return parsed.origin;
  } catch {
    return null;
  }
}

chrome.storage.sync.get({ appOrigin: defaultOrigin }, (items) => {
  originInput.value = items.appOrigin || defaultOrigin;
});

saveOriginBtn.addEventListener("click", () => {
  const origin = normalizeOrigin(originInput.value);
  if (!origin) {
    setStatus("Enter a valid http(s) origin URL.", true);
    return;
  }
  chrome.storage.sync.set({ appOrigin: origin }, () => {
    originInput.value = origin;
    setStatus(`Saved origin: ${origin}`);
  });
});

captureBtn.addEventListener("click", async () => {
  const origin = normalizeOrigin(originInput.value) || defaultOrigin;
  setStatus("Reading current page…");

  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.id || !tab.url || !tab.url.startsWith("http")) {
      setStatus("Open a valid web page to capture.", true);
      return;
    }

    const [{ result }] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => {
        const title = document.title || "";
        const metaDesc = document.querySelector('meta[name="description"]')?.getAttribute("content") || "";
        const mainText = (document.querySelector("main") || document.body)?.innerText || "";
        const cleaned = [title, metaDesc, mainText].filter(Boolean).join("\n\n").replace(/\s+/g, " ").trim();
        return cleaned.slice(0, 12000);
      },
    });

    const response = await chrome.runtime.sendMessage({
      type: "CAPTURE_CURRENT_PAGE",
      appOrigin: origin,
      url: tab.url,
      description: typeof result === "string" ? result : "",
    });

    if (response?.ok) {
      setStatus("Sent to HAPPY Agent!");
    } else {
      setStatus(response?.error || "Open your HAPPY Agent tab first.", true);
    }
  } catch {
    setStatus("Could not read this page. Try pasting the text in Run Agent.", true);
  }
});
