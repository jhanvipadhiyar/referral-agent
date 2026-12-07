const descriptionSelectors = [
  ".jobs-description__content",
  ".jobs-box__html-content",
  ".jobs-description-content__text",
  ".job-details-module__content",
  "#job-details",
  "[data-test-job-description]",
];

function getText(element) {
  return element instanceof HTMLElement ? element.innerText.replace(/\s+/g, " ").trim() : "";
}

function getFirstText(selectors) {
  for (const selector of selectors) {
    const text = getText(document.querySelector(selector));
    if (text) return text;
  }
  return "";
}

function getDescription() {
  for (const selector of descriptionSelectors) {
    const text = getText(document.querySelector(selector));
    if (text.length >= 80) return text;
  }

  const mainText = getText(document.querySelector("main"));
  const heading = /\b(?:about this job|job description)\b/i.exec(mainText);
  if (!heading) return "";

  return mainText.slice(heading.index, heading.index + 12_000).trim();
}

function extractJob() {
  const title = getFirstText([".job-details-jobs-unified-top-card__job-title", ".jobs-unified-top-card__job-title", "main h1"]);
  const company = getFirstText([
    ".job-details-jobs-unified-top-card__company-name",
    ".jobs-unified-top-card__company-name",
    ".topcard__org-name-link",
  ]);
  const details = getFirstText([
    ".job-details-jobs-unified-top-card__primary-description-container",
    ".jobs-unified-top-card__primary-description",
    ".topcard__flavor--bullet",
  ]);
  const description = getDescription();

  if (description.length < 80) {
    return {
      error: "LinkedIn did not expose readable job details in this tab. Confirm you can view the posting, then try again.",
    };
  }

  return {
    url: window.location.href,
    description: [title, company, details, description].filter(Boolean).join("\n\n").slice(0, 12_000),
  };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message?.type !== "EXTRACT_LINKEDIN_JOB") return false;

  sendResponse(extractJob());
  return false;
});
