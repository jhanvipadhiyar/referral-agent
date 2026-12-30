"use client";

import { useState } from "react";
import { Check, Plus, Save, Sparkles, Trash2 } from "lucide-react";
import {
  companySizeOptions,
  industryOptions,
  jobTitleOptions,
  locationOptions,
  serviceOptions,
  skillOptions,
  type AppMode,
  type CaseStudy,
  type SalesProfile,
  type UserProfile,
} from "@/lib/types";
import { CompanyTypeSelection, SearchableInput, SearchableMultiSelect } from "./form-controls";

export function ProfileView({
  mode,
  jobProfile,
  salesProfile,
  onSaveJobProfile,
  onSaveSalesProfile,
  saveMessage,
  saveError,
}: {
  mode: AppMode;
  jobProfile: UserProfile;
  salesProfile: SalesProfile;
  onSaveJobProfile: (profile: UserProfile) => void;
  onSaveSalesProfile: (profile: SalesProfile) => void;
  saveMessage: string;
  saveError: string;
}) {
  const isSales = mode === "project_sales";
  const [resumeText, setResumeText] = useState("");
  const [parsing, setParsing] = useState(false);
  const [parseNotice, setParseNotice] = useState("");
  const [parseError, setParseError] = useState("");
  const [parsedVersion, setParsedVersion] = useState(0);
  const [draftJobProfile, setDraftJobProfile] = useState<UserProfile>(jobProfile);

  const [caseStudies, setCaseStudies] = useState<CaseStudy[]>(salesProfile.caseStudies);
  const [newCsTitle, setNewCsTitle] = useState("");
  const [newCsUrl, setNewCsUrl] = useState("");
  const [newCsOutcome, setNewCsOutcome] = useState("");
  const [newCsIndustry, setNewCsIndustry] = useState("");

  const handleParseResume = async () => {
    if (resumeText.trim().length < 40) {
      setParseError("Paste your resume text (at least a few lines) before parsing.");
      return;
    }
    setParsing(true);
    setParseError("");
    setParseNotice("");
    try {
      const response = await fetch("/api/ai/parse-resume", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ resumeText }),
      });
      const result = (await response.json()) as {
        profile?: Partial<UserProfile>;
        error?: string;
      };
      if (!response.ok || !result.profile) {
        throw new Error(result.error || "Could not parse resume.");
      }
      const p = result.profile;
      setDraftJobProfile((current) => ({
        ...current,
        fullName: p.fullName || current.fullName,
        phoneNumber: p.phoneNumber || current.phoneNumber,
        linkedinProfile: p.linkedinProfile || current.linkedinProfile,
        currentRole: p.currentRole || current.currentRole,
        experienceYears: p.experienceYears || current.experienceYears,
        skills: p.skills && p.skills.length ? Array.from(new Set([...current.skills, ...p.skills])) : current.skills,
        jobTitles: p.jobTitles || current.jobTitles,
        achievements: p.achievements || current.achievements,
      }));
      setParsedVersion((v) => v + 1);
      setParseNotice("Resume parsed! Review the autofilled fields below and click Save profile.");
    } catch (err) {
      setParseError(err instanceof Error ? err.message : "Could not parse resume.");
    } finally {
      setParsing(false);
    }
  };

  const handleJobSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const updated: UserProfile = {
      resumeLink: String(formData.get("resumeLink") ?? "").trim(),
      fullName: String(formData.get("fullName") ?? "").trim(),
      linkedinProfile: String(formData.get("linkedinProfile") ?? "").trim(),
      phoneNumber: String(formData.get("phoneNumber") ?? "").trim(),
      currentRole: String(formData.get("currentRole") ?? "").trim(),
      experienceYears: String(formData.get("experienceYears") ?? ""),
      experienceMonths: String(formData.get("experienceMonths") ?? ""),
      noticePeriod: String(formData.get("noticePeriod") ?? "").trim(),
      currency: (String(formData.get("currency") ?? "INR") as UserProfile["currency"]),
      currentCtc: String(formData.get("currentCtc") ?? "").trim(),
      expectedCtc: String(formData.get("expectedCtc") ?? "").trim(),
      preferredLocations: formData.getAll("preferredLocations").filter((v): v is string => typeof v === "string"),
      openTo: String(formData.get("openTo") ?? "Both"),
      skills: formData.getAll("skills").filter((v): v is string => typeof v === "string"),
      jobTitles: String(formData.get("jobTitles") ?? "").trim(),
      companyTypes: formData.getAll("companyTypes").filter((v): v is string => typeof v === "string"),
      anyCompanyType: formData.get("anyCompanyType") === "true",
      achievements: String(formData.get("achievements") ?? "").trim(),
    };
    setDraftJobProfile(updated);
    onSaveJobProfile(updated);
  };

  const handleSalesSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    const updated: SalesProfile = {
      fullName: String(formData.get("fullName") ?? "").trim(),
      agencyName: String(formData.get("agencyName") ?? "").trim(),
      tagline: String(formData.get("tagline") ?? "").trim(),
      bookingLink: String(formData.get("bookingLink") ?? "").trim(),
      linkedinProfile: String(formData.get("linkedinProfile") ?? "").trim(),
      phoneNumber: String(formData.get("phoneNumber") ?? "").trim(),
      websiteUrl: String(formData.get("websiteUrl") ?? "").trim(),
      services: formData.getAll("services").filter((v): v is string => typeof v === "string"),
      techStack: formData.getAll("techStack").filter((v): v is string => typeof v === "string"),
      targetIndustries: formData.getAll("targetIndustries").filter((v): v is string => typeof v === "string"),
      targetCompanySizes: formData.getAll("targetCompanySizes").filter((v): v is string => typeof v === "string"),
      pricingModel: String(formData.get("pricingModel") ?? "Fixed-price project"),
      minBudget: String(formData.get("minBudget") ?? "").trim(),
      currency: String(formData.get("currency") ?? "USD") as SalesProfile["currency"],
      caseStudies,
    };
    onSaveSalesProfile(updated);
  };

  const addCaseStudy = () => {
    if (!newCsTitle.trim()) return;
    setCaseStudies((prev) => [
      ...prev,
      {
        id: crypto.randomUUID(),
        title: newCsTitle.trim(),
        url: newCsUrl.trim(),
        outcome: newCsOutcome.trim(),
        industry: newCsIndustry.trim(),
      },
    ]);
    setNewCsTitle("");
    setNewCsUrl("");
    setNewCsOutcome("");
    setNewCsIndustry("");
  };

  const activeName = isSales ? salesProfile.agencyName || salesProfile.fullName : draftJobProfile.fullName;
  const initials = (activeName || "HA")
    .split(/\s+/)
    .map((p) => p[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  if (isSales) {
    return (
      <section className="profile-page">
        <div className="profile-intro">
          <div className="avatar profile-avatar">{initials}</div>
          <div>
            <p className="eyebrow">Project sales persona</p>
            <h2>{activeName || "Services & ICP"}</h2>
            <p>Used by Gemini to score lead fit, suggest case studies, and draft client pitches.</p>
          </div>
        </div>

        <form className="profile-form" key={JSON.stringify(salesProfile.services)} onSubmit={handleSalesSubmit}>
          <section className="panel profile-panel">
            <div className="panel-heading">
              <div><h2>Sender & agency details</h2><p>Who you are and how prospects book a call</p></div>
            </div>
            <div className="profile-fields">
              <label>Your name<input name="fullName" required defaultValue={salesProfile.fullName} placeholder="e.g. Alex Morgan" /></label>
              <label>Agency / studio name<input name="agencyName" defaultValue={salesProfile.agencyName} placeholder="e.g. Northstar Digital" /></label>
              <label className="field-wide">Tagline / value proposition<input name="tagline" defaultValue={salesProfile.tagline} placeholder="e.g. We ship AI-powered MVPs in 6 weeks for Series A startups" /></label>
              <label>Booking link (Cal.com / Calendly)<input name="bookingLink" type="url" defaultValue={salesProfile.bookingLink} placeholder="https://cal.com/..." /></label>
              <label>Website / portfolio URL<input name="websiteUrl" type="url" defaultValue={salesProfile.websiteUrl} placeholder="https://..." /></label>
              <label>LinkedIn profile<input name="linkedinProfile" type="url" defaultValue={salesProfile.linkedinProfile} placeholder="https://www.linkedin.com/in/..." /></label>
              <label>Phone<input name="phoneNumber" type="tel" defaultValue={salesProfile.phoneNumber} placeholder="+1 555 000 0000" /></label>
            </div>
          </section>

          <section className="panel profile-panel">
            <div className="panel-heading">
              <div><h2>Offerings & tech stack</h2><p>What projects you want to win</p></div>
            </div>
            <div className="profile-fields">
              <SearchableMultiSelect
                name="services"
                label="Service lines"
                initialValues={salesProfile.services}
                options={serviceOptions}
                placeholder="Search or add services you sell"
              />
              <SearchableMultiSelect
                name="techStack"
                label="Core tech stack / tools"
                initialValues={salesProfile.techStack}
                options={skillOptions}
                placeholder="Search or add technologies"
              />
            </div>
          </section>

          <section className="panel profile-panel">
            <div className="panel-heading">
              <div><h2>Ideal Client Profile (ICP) & pricing</h2><p>Helps Gemini qualify deals accurately</p></div>
            </div>
            <div className="profile-fields">
              <SearchableMultiSelect
                name="targetIndustries"
                label="Target industries"
                initialValues={salesProfile.targetIndustries}
                options={industryOptions}
                placeholder="Search or add industries"
              />
              <SearchableMultiSelect
                name="targetCompanySizes"
                label="Target company sizes (headcount)"
                initialValues={salesProfile.targetCompanySizes}
                options={companySizeOptions}
                placeholder="e.g. 11–50"
              />
              <label>Pricing model
                <select name="pricingModel" defaultValue={salesProfile.pricingModel}>
                  <option>Fixed-price project</option>
                  <option>Monthly retainer</option>
                  <option>Time & materials</option>
                  <option>Dedicated team / augmentation</option>
                </select>
              </label>
              <label>Currency
                <select name="currency" defaultValue={salesProfile.currency}>
                  <option value="USD">USD ($)</option>
                  <option value="INR">INR (₹)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="GBP">GBP (£)</option>
                </select>
              </label>
              <label className="field-wide">Minimum project budget<input name="minBudget" defaultValue={salesProfile.minBudget} placeholder="e.g. $10k+ or ₹8L+" /></label>
            </div>
          </section>

          <section className="panel profile-panel">
            <div className="panel-heading">
              <div><h2>Case studies & proof points</h2><p>Injected automatically into pitches and proposals</p></div>
            </div>
            <div className="case-study-list">
              {caseStudies.map((cs) => (
                <article className="case-study-card" key={cs.id}>
                  <div>
                    <strong>{cs.title}</strong>
                    <span>{cs.industry || "General"} · {cs.outcome || "No outcome added"}</span>
                    {cs.url && <a href={cs.url} target="_blank" rel="noreferrer">{cs.url}</a>}
                  </div>
                  <button
                    type="button"
                    className="icon-tiny-btn"
                    aria-label={`Remove ${cs.title}`}
                    onClick={() => setCaseStudies((prev) => prev.filter((item) => item.id !== cs.id))}
                  >
                    <Trash2 size={14} />
                  </button>
                </article>
              ))}
            </div>
            <div className="job-review-fields">
              <label>Title<input value={newCsTitle} onChange={(e) => setNewCsTitle(e.target.value)} placeholder="e.g. Fintech Checkout Redesign" /></label>
              <label>Industry<input value={newCsIndustry} onChange={(e) => setNewCsIndustry(e.target.value)} placeholder="e.g. Fintech" /></label>
              <label>Case study URL<input value={newCsUrl} onChange={(e) => setNewCsUrl(e.target.value)} placeholder="https://..." /></label>
              <label>Outcome metric<input value={newCsOutcome} onChange={(e) => setNewCsOutcome(e.target.value)} placeholder="e.g. +34% conversion in 6 weeks" /></label>
            </div>
            <button type="button" className="secondary-button" onClick={addCaseStudy}>
              <Plus size={14} /> Add case study
            </button>
          </section>

          <div className="profile-save-row">
            <div aria-live="polite">
              {saveMessage && <span className="save-message"><Check size={15} />{saveMessage}</span>}
              {saveError && <span className="save-error">{saveError}</span>}
            </div>
            <button className="add-button" type="submit"><Save size={16} /> Save sales profile</button>
          </div>
        </form>
      </section>
    );
  }

  return (
    <section className="profile-page">
      <div className="profile-intro">
        <div className="avatar profile-avatar">{initials}</div>
        <div>
          <p className="eyebrow">Job search profile</p>
          <h2>{activeName || "Your profile"}</h2>
          <p>Keep your resume, skills, and preferences up to date for better job matches and referral messages.</p>
        </div>
      </div>

      <section className="panel profile-panel resume-parser-card">
        <div className="panel-heading">
          <div>
            <h2>AI Resume Autofill</h2>
            <p>Paste text from your resume and let Gemini extract your role, skills, and achievements.</p>
          </div>
        </div>
        <textarea
          rows={4}
          value={resumeText}
          onChange={(e) => setResumeText(e.target.value)}
          placeholder="Paste your resume text here..."
          className="resume-parser-textarea"
        />
        <div className="review-action-bar">
          <button type="button" className="secondary-button" disabled={parsing} onClick={handleParseResume}>
            <Sparkles size={14} /> {parsing ? "Parsing resume…" : "Parse with Gemini"}
          </button>
          {parseNotice && <span className="save-message">{parseNotice}</span>}
          {parseError && <span className="save-error">{parseError}</span>}
        </div>
      </section>

      <form className="profile-form" key={`job-profile-${parsedVersion}`} onSubmit={handleJobSubmit}>
        <section className="panel profile-panel">
          <div className="panel-heading">
            <div><h2>Resume & contact</h2><p>How employers can reach you</p></div>
          </div>
          <div className="profile-fields">
            <label className="field-wide">Resume link<input name="resumeLink" type="url" defaultValue={draftJobProfile.resumeLink} placeholder="https://..." /></label>
            <label>Full name<input name="fullName" required defaultValue={draftJobProfile.fullName} placeholder="Your full name" /></label>
            <label>Phone number<input name="phoneNumber" type="tel" defaultValue={draftJobProfile.phoneNumber} placeholder="+91 98765 43210" /></label>
            <label className="field-wide">LinkedIn profile<input name="linkedinProfile" type="url" defaultValue={draftJobProfile.linkedinProfile} placeholder="https://www.linkedin.com/in/your-profile" /></label>
          </div>
        </section>

        <section className="panel profile-panel">
          <div className="panel-heading">
            <div><h2>Background & achievements</h2><p>Used in AI fit scoring and cover letters</p></div>
          </div>
          <div className="profile-fields">
            <SearchableInput
              label="Current role"
              name="currentRole"
              value={draftJobProfile.currentRole}
              options={jobTitleOptions}
              placeholder="Search or enter a job title"
              required
            />
            <div className="experience-selectors field-wide">
              <label>Years of experience
                <select name="experienceYears" defaultValue={draftJobProfile.experienceYears}>
                  <option value="">Select years</option>
                  {Array.from({ length: 41 }, (_, year) => (
                    <option value={String(year)} key={year}>{year} {year === 1 ? "year" : "years"}</option>
                  ))}
                </select>
              </label>
              <label>Months of experience
                <select name="experienceMonths" defaultValue={draftJobProfile.experienceMonths}>
                  <option value="">Select months</option>
                  {Array.from({ length: 12 }, (_, month) => (
                    <option value={String(month)} key={month}>{month} {month === 1 ? "month" : "months"}</option>
                  ))}
                </select>
              </label>
            </div>
            <label>Notice period
              <select name="noticePeriod" defaultValue={draftJobProfile.noticePeriod}>
                <option value="">Select notice period</option>
                <option value="Immediate">Immediate</option>
                <option value="15 days">15 days</option>
                <option value="30 days">30 days</option>
                <option value="45 days">45 days</option>
                <option value="60 days">60 days</option>
                <option value="More than 60 days">More than 60 days</option>
              </select>
            </label>
            <label className="field-wide">Top measurable achievements
              <textarea name="achievements" rows={3} defaultValue={draftJobProfile.achievements} placeholder="e.g. Led redesign that lifted activation by 22%; scaled API to 50k req/min." />
            </label>
          </div>
        </section>

        <section className="panel profile-panel">
          <div className="panel-heading">
            <div><h2>Compensation</h2><p>Flexible across currencies</p></div>
          </div>
          <div className="profile-fields">
            <label>Currency
              <select name="currency" defaultValue={draftJobProfile.currency}>
                <option value="INR">INR (₹ lakhs/year)</option>
                <option value="USD">USD ($/year)</option>
                <option value="EUR">EUR (€/year)</option>
                <option value="GBP">GBP (£/year)</option>
              </select>
            </label>
            <div />
            <label>Current compensation<input name="currentCtc" type="number" min="0" step="0.1" defaultValue={draftJobProfile.currentCtc} placeholder="e.g. 18" /></label>
            <label>Expected compensation<input name="expectedCtc" type="number" min="0" step="0.1" defaultValue={draftJobProfile.expectedCtc} placeholder="e.g. 24" /></label>
          </div>
        </section>

        <section className="panel profile-panel">
          <div className="panel-heading">
            <div><h2>Locations & work mode</h2><p>Controls Himalayas, Remotive, and Arbeitnow live feeds</p></div>
          </div>
          <div className="profile-fields">
            <SearchableMultiSelect
              name="preferredLocations"
              label="Preferred locations"
              initialValues={draftJobProfile.preferredLocations}
              options={locationOptions}
              placeholder="Search and add locations"
            />
            <label>Open to
              <select name="openTo" defaultValue={draftJobProfile.openTo}>
                <option value="Remote">Remote</option>
                <option value="On-site">On-site</option>
                <option value="Both">Both remote and on-site</option>
              </select>
            </label>
          </div>
        </section>

        <section className="panel profile-panel">
          <div className="panel-heading">
            <div><h2>Skills & target roles</h2><p>Powers live job recommendations and fit scores</p></div>
          </div>
          <div className="profile-fields">
            <SearchableMultiSelect
              name="skills"
              label="Skills"
              initialValues={draftJobProfile.skills}
              options={skillOptions}
              placeholder="Search skills or add your own"
            />
            <label className="field-wide">Target job titles (comma separated)
              <textarea name="jobTitles" rows={2} defaultValue={draftJobProfile.jobTitles} placeholder="e.g. Senior Product Designer, UX Lead" />
            </label>
          </div>
        </section>

        <section className="panel profile-panel">
          <div className="panel-heading">
            <div><h2>Company preferences</h2><p>Filter target company types</p></div>
          </div>
          <div className="profile-fields">
            <div className="field-wide company-type-field">
              <CompanyTypeSelection
                initialTypes={draftJobProfile.companyTypes}
                initiallyOpenToAny={draftJobProfile.anyCompanyType}
              />
            </div>
          </div>
        </section>

        <div className="profile-save-row">
          <div aria-live="polite">
            {saveMessage && <span className="save-message"><Check size={15} />{saveMessage}</span>}
            {saveError && <span className="save-error">{saveError}</span>}
          </div>
          <button className="add-button" type="submit"><Save size={16} /> Save profile</button>
        </div>
      </form>
    </section>
  );
}
