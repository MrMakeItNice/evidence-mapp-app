# Evidence Atlas

A source-grounded research workspace for case files, claims, source references, people, organizations, connection maps, timelines, and modeled outcomes. This repo hosts the static browser frontend; the existing Supabase project stores the research records.

## Live web app

**Primary browser address:** https://www.makeitnice.org/

**Owner workspace:** https://www.makeitnice.org/workspace.html?workspace=1

**Make It Nice website directory:** https://www.makeitnice.org/our-websites.html

The custom domain opens Evidence Atlas. Other public projects are linked from the website directory. See the [domain cutover and recovery procedure](docs/makeitnice-domain-cutover.md) for the coordinated GitHub Pages and DNS configuration.

GitHub Pages is the browser-facing host. Supabase Edge Functions serve JSON APIs and retain a synchronized HTML copy; Supabase gateway headers can prevent rendering HTML directly, so use the primary browser address.

## Rabbit Hole topic collection (December 6, 2026)

`rabbit-hole.html#topics-2026` adds all 50 topics from the owner-supplied stupidDOPE roundup as public research leads. Readers can search locally, filter by category and claim status, expand evidence notes, open source references and share individual topic links. Each topic preserves its source item number and distinguishes the discovery article from independently selected context. Global Search shows these topics in a separate section with visible uncertainty labels. Existing case records and private workspace permissions are unchanged.

The collection contains independently written questions and assessments, not copied article text or 50 verified findings. See [provenance, review scope and integration notes](docs/rabbit-hole-topics-2026.md) and the versioned [topic data](rabbit-hole-topics-2026.json).

## World Religions & Accountability (November 14, 2026)

The public GitHub Pages site now links to `religion-accountability.html` from the homepage and reader menu. The section begins with Watch Tower/Bible Students research and the existing `jehovahs-witnesses.html` hub. `watchtower-authority-history.html` compares Russell’s 1904 congregational model, the 1932 transition, and the 1938 appointment resolution. It identifies source types and reading limits, distinguishes documented policy from religious interpretation, and includes one understanding check. Study continuity and the next research topic are recorded in `docs/watchtower-study-progress.md`.

The section links to the Australian Royal Commission’s official Case Study 29 archive without treating submissions or testimony as criminal convictions. Additional traditions are future research, not seeded allegations. **Survivor-story intake is not enabled:** no forms, uploads, visitor accounts, or moderation backend are added. The page explains the privacy, consent, correction/withdrawal, retention, and safeguarding work needed before collection. Do not direct sensitive stories to public GitHub issues. This static content release does not alter Supabase records, authentication, or access policies.

## Private Agent Control Center (November 10, 2026)

The signed-in owner workspace now has an **Agent Control Center** navigation item (in `workspace.html?workspace=1`). It is a read-only operational console, not automatic public publishing. It shows real snapshot counts for active RSS feeds, collected feed leads, pending private news items, and the Research Watch inbox, plus a recent-run log, seven per-feed last-check/error records, and the latest pending headlines with source links. It provides quick links to existing **News & Information** and **Research Watch** review actions.

A private scheduled database job `evidence-atlas-control-center-sync` refreshes these owner-readable views every five minutes, independently of the user's browser. The source of truth remains the separate `atlas_monitor.feeds` and `atlas_monitor.runs` private tables and the existing review tables. Public mirrors are `public.agent_control_state` (one snapshot), `public.agent_control_feeds`, and `public.agent_control_activity`. All three have row-level security restricting reads to the existing owner UID; anonymous and other authenticated users cannot view these records. No anonymous-accessible monitoring function is added.

The dashboard explicitly labels the four scheduled ChatGPT research agents as **separate tasks whose runtime statuses are not yet connected to this telemetry**. The page must not claim that agents are online or completed merely because the RSS collector succeeded. The Control Center frontend refreshes once a minute while open; statistics are only as recent as the last five-minute database snapshot. Actual page rendering on a physical device and the site's GitHub Pages availability still need verification. Research verification, public publication, and ChatGPT task history integrations are future work.

## Automated research feed monitor (November 10, 2026)

Evidence Atlas has an unattended, database-scheduled **RSS lead collector**. Supabase `pg_cron` runs `atlas_monitor.dispatch_next()` every five minutes, rotating between seven configured feeds; `atlas_monitor.process_responses()` checks completed requests each minute. The private `atlas_monitor.feeds` and `atlas_monitor.runs` tables track requests and results. The first live RSS ingestion test saved three pending records.

Current feeds: Epstein Files (Google News search), COVID-19 research (Google News search), Palestine/Gaza humanitarian reporting (Google News search), BBC World, BBC government/politics, BBC health, and Positive News. Rotation means any individual feed is checked roughly every 35 minutes under normal conditions, not continuously. Provider outages, access restrictions, and rate limits may delay updates.

**What this collector actually does:** Fetches publicly available RSS headlines, source links and feed attribution; deduplicates source URLs; limits new entries per feed; and saves them as private `public.news_items` records with `review_status=pending`, `assessment=unassessed`, and `origin=daily_monitor`. It does **not** scrape full articles, independently verify reported claims, automatically publish to the public website, alter evidence ratings, or assert connections between cases. Google News links may redirect; feed timestamps are not necessarily the original story publication time.

The separate hourly **Evidence Atlas 24/7 Research** ChatGPT automation can perform deeper source analysis, but is not the same as this five-minute RSS collector. The three other existing research automations retain their prior schedules. To inspect operation, query `cron.job`, `cron.job_run_details`, and `atlas_monitor.runs` in the owner-only database. Existing Research Watch and News & Information screens remain the editorial review path. Service costs and provider quotas should be monitored before increasing frequency or feed count.

## Website addresses and Edge Function limitation

**Current release:** v1.9.0 (About / README for the public reader and owner workspace, including mission, walkthrough, editorial evidence standards, privacy/security overview, contact route and release history).

- **Public website:** https://mrmakeitnice.github.io/evidence-mapp-app/
- **About / README:** https://mrmakeitnice.github.io/evidence-mapp-app/discover.html#about
- **Private researcher workspace:** https://mrmakeitnice.github.io/evidence-mapp-app/workspace.html?workspace=1
- **GitHub Pages setup (if the links return 404):** https://github.com/MrMakeItNice/evidence-mapp-app/settings/pages — select **Deploy from a branch**, **main**, **/(root)**, then Save.

**Do not use** `https://nxlffnplqdobfqxogmxo.supabase.co/functions/v1/evidence-atlas` as the browser website. Supabase's Edge Function gateway can present an HTML response as `text/plain`, causing visitors to see HTML/code instead of the rendered application. The Edge Functions should be used for back-end API endpoints; GitHub Pages is the intended static web host. This does not affect the database or scheduled research tasks.

The public reader presents available published educational summaries without a login. The separate owner workspace requires an authorized Supabase Auth account; research drafts and private records remain protected by database row-level security (RLS). The public reader and owner workspace should be opened through GitHub Pages once Pages deployment is enabled; Supabase Edge Functions remain available for backend APIs.

GitHub Pages serves the public homepage from `index.html` and the owner workspace from `workspace.html`. Existing links to `homepage-v2-preview.html` and `index.html?workspace=1` still reach their respective destinations.

## About / README — public reader and owner workspace

The **About / README** area is available in two places:

- Public reader: select **About / README** in the top navigation. Its `#about` section explains the project mission, why associations are not proof of culpability, how to read citations, types of evidence, key features, project update history, and appropriate correction practices.
- Signed-in workspace: select **About / README** in the left sidebar. It also offers a detailed guide to features, evidence assessment categories, owner data review, and source traceability.
- Contact and corrections: use the repository at https://github.com/MrMakeItNice/evidence-mapp-app as the project reference. A direct public contact email has **not** been supplied or published; do not invent one.
- Privacy: the published privacy summary explains the current public-reader / private-workspace boundary and links to the existing `/privacy` notice. Do not mistake these explanatory notes for an attorney-reviewed contractual privacy policy.

Editorial convention: distinguish verified individual facts, attributed legal or institutional findings, disputed factual assertions, allegations and unassessed leads. Letter grades from the original master index are contextual and do not authenticate every claim in a file. An arrest warrant is not a conviction; an ICJ provisional-measures order is not a final merits finding. Shared citations in the relationship view do not establish coordination.

## Optional: publish using GitHub Pages

1. In this repository, open **Settings → Pages** (https://github.com/MrMakeItNice/evidence-mapp-app/settings/pages).
2. Under **Build and deployment**, set **Source** to **Deploy from a branch**.
3. Choose branch **main** and folder **/(root)**, then **Save**.
4. Once GitHub finishes publishing, open **https://mrmakeitnice.github.io/evidence-mapp-app/**.

If Settings or Pages is unavailable, the GitHub app may not have administrative permission; enable Pages directly through your own GitHub browser session.

## Sign-in and demo

- Sign in with the existing authorized **Supabase Auth** owner's email and password. This is not necessarily the password for the Supabase dashboard.
- **Explore a sample workspace** loads fictitious records and cannot write to the real database.
- The public website serves application code. Its case contents are not made public by Pages.
- Records are fetched from Supabase only after owner authentication; row-level security (RLS) controls database reads and writes.

## Security

This repository is **public**. Never add passwords, private research exports, service-role/secret keys, or authentication tokens. The publishable Supabase API key embedded in the page is intended for use in browser apps. Preserve Supabase RLS policies; do not weaken them to enable Pages.

## Features

- Research overview and evidence coverage
- Searchable 140-case master index, owner-only working drafts, people, organization and source library
- 147 bibliography register entries and 219 case-to-source references with original PDF source-page provenance
- Source-linked claims and evidence status filters
- Case-focused relationship map and source-overlap comparisons (shared citations ≠ causation)
- Date-based timeline
- Draft solution proposals and modeled possible outcomes
- Owner-protected record creation, editing, and JSON export
- Owner-only CSV case catalog import with a preview, duplicate-title skipping, and private draft status
- **News & Information**: Nine topic-based sections, 34 starter topics, five explicitly dated/undated official background references, owner-only adding of sections/topics/stories, topic/investigation/type/status filters, article editing, source-linked review, and optional promotion of reviewed items to Research Watch
- **Research Watch** dashboard: active topics, private source queue, credibility/assessment choices, review/dismiss/reopen decisions, group attribution and deliberately manual promotion to source library
- **Three independent investigation groups**: Epstein Files; COVID-19; and Palestine / Gaza — International Law & Accountability. Each has its own research sections, primary source links, timeline and owner-only add/review actions.


## News & Information workflow

Open **News & Information** from the left navigation. Browse sections (Latest News; Government & Transparency; World Affairs & Conflict; Justice, Rights & Accountability; Health, Science & Medicine; Media, Narratives & Fact-Checking; Economy, Technology & Society; Investigation Updates; Information & Explainers). Each contains topics that can be extended by the owner. Filters find saved items by topic, investigation group, content kind and review status.

**New source entries are private and pending review.** The five starter entries are archival/index references to official materials and should **not** be read as today's breaking news. Editing or marking an item reviewed does not verify its claims. Select **Send to Research Watch** from a reviewed item to open a deeper evidence-analysis queue; case records and evidence grades are not changed automatically. Duplicate URLs in the news desk are blocked.

The Supabase project also contains a distinct **raw news collection** schema (`news_articles`, `news_article_topics`, `news_watch_topics` and related analysis tables), used by separate news-service deployments. The newly added `news_sections`, `news_topics`, and `news_items` represent the **curated owner-only News & Information desk**, rather than silently merging or deleting the raw collection. As of initial setup, the raw article collection had zero items; do not claim that raw and curated feeds are synchronized unless a verified pipeline is built.

The existing daily scheduled research task was updated to review new items across active news topics and stage meaningful, properly sourced URLs in `news_items` as pending. Scheduled workflows depend on authorization and runtime availability; they are not evidence of a successful future ingestion until records appear in the database. Notifications depend on the user's task notification preferences.

## Current limitations

- Existing cases, claims, sources, people and organizations are editable from **Workspace → Edit existing records**. The app intentionally has no automatic deletion feature.
- A linked citation is not itself verification of a claim.
- Relationship map reflects only explicitly recorded links, not automatically inferred ties.
- An existing owner session restored successfully in the real browser. CSV upload, preview, private import, record editing and translation-copy saving passed browser acceptance checks on 18 October 2026. Fresh password sign-in was not exercised; no credentials were collected.
- Internet connection required for the Supabase client and backend.

Maintained as a private-data application served from a public-code repository.

## Imported master index and future CSV imports

**Import completed 16 October 2026:** The uploaded *Documented Government Operations Master Index 1-140* was parsed and imported directly into the connected Supabase project. All case numbers 1–140 are accounted for: existing case #1 was kept without rewriting; 139 additional cases were initially private drafts. As verified on 18 October 2026, all 140 case records are marked published. This publication status is not verification of every assertion; future case imports and new cases remain private drafts. The 147 bibliography register entries from three separate source-register namespaces have been inserted and mapped to the 140 cases via 219 documented citations. Source listings and the original 40-page PDF are not independent verification of their contents or link availability.

**Important:** The original working index deliberately retains repeated/cross-referenced case titles and distinguishes documented events, disputed attribution, and unsupported murder/suppression theories. Do not interpret the network map or a case/source link as proof of culpability or causation.

For future collections, the CSV import workflow still works:

In **Workspace → Import a case catalog**, choose a UTF-8 CSV with a `title` header. Supported optional headers: `summary`, `description`, `category`, `country`, `start_date`, `end_date`, `official_finding`, and `disputed_questions`. Dates must use `YYYY-MM-DD`. Review the preview and confirm before writing. Imports will assign new case numbers, skip duplicate titles, and mark every imported case as a private draft pending review. Never import records that have not been fact-checked as verified claims.

The original master PDF is preserved in the user’s uploaded conversation; its contents have been imported into Supabase, not published into this public GitHub repository. Case Files supports case number/title search and shows its exact master-index source citations. Connections Map supports case selection and compares shared source references, without implying collaboration or wrongdoing.

## Daily discovery schedule

A ChatGPT scheduled task named **Evidence Atlas Daily Research** is enabled and configured for daily morning runs in America/Los_Angeles. The 11 active watch topics cover the original historical cases and the three independent investigations; new findings are staged as pending and tagged by group when applicable. It searches active research topics, attempts to deduplicate source URLs, and stages noteworthy results in `research_inbox` under `review_status='pending'`. It may run only while the connected tools remain authorized and the scheduled task is active. It does not automatically create verified claims or publish findings. If a run cannot access Supabase, it should report the blocker instead of claiming records were saved.

**Review new items:** Sign in → **Research Watch** → open sources, update assessment, mark reviewed, and optionally add them to Source Library as private drafts. A reviewed source is not necessarily corroborated; connect it to a claim only after evaluating the source and its limitations.

Two October 2026 reporting articles were seeded into the review inbox as **pending / unassessed** starter research, without linking either to a case. Their inclusion does not establish the assertions in the articles.

## Independent investigation groups (added October 2026)

Evidence Atlas now stores three private investigation workspaces **separately** from the original case number series, without modifying case #1–140 or their bibliography.

1. **Epstein Files**: 5 research sections, official DOJ releases, Inspector General custody report, timeline, and links to the four relevant pre-existing index cases. Use survivor-centered safeguards. Being named in a record is not proof of involvement in crime.
2. **COVID-19**: 5 research sections and WHO sources on origins, epidemiology, mortality, vaccination research, public policies and communications. The WHO SAGO June 2025 assessment says the available evidence favors zoonotic spillover but substantial origin questions remain unresolved. No hypothesis is deemed established solely by inclusion.
3. **Palestine / Gaza**: 7 research sections, UN fact-finding reports, ICJ and ICC dockets, the official Rome Statute, genocide-law definitions, and event chronology. The UN Commission of Inquiry's September 2025 genocide conclusion must be attributed as its investigative finding; Israel disputes it. ICC arrest warrants alleging war crimes and crimes against humanity are not criminal convictions. ICJ provisional measures under the Genocide Convention are not a final merits judgment. The Rome Statute treats crimes against humanity (Article 7), war crimes (Article 8) and genocide (Article 6) as distinct legal categories, with different elements. A conflict itself should not be categorized as a criminal act without examining specific underlying conduct and legal context.

New group records are owner-only by row-level security. The source links and timelines are curated *references* and should not be mistaken for exhaustive or independent verification of every claim. New research enters the private Research Watch queue before owner review. No automatic publication or guilt attribution is performed.

## Verification

- The deployed case API returns JSON with all 140 published cases; keyword research returns 140 cases, 123 published sources and 18 public problem areas.
- The public-read RLS rule now allows published rows while retaining separate restrictive owner-only INSERT, UPDATE and DELETE rules.
- App inline scripts passed JavaScript syntax validation.
- Supabase owner-role SELECT checks returned the new investigation groups and linked records; simulated non-owner requests saw zero rows in the new group tables. Original 140-case corpus remains intact.
- Browser acceptance tested restored owner access, a real CSV import, editing and separate original/translation storage. New password entry and physical iPhone testing were not performed.
- The security advisor currently reports a warning about leaked-password protection (availability depends on Supabase plan).


## Language preferences (17 October 2026)

The investigation workspace is English-first. Go to **Workspace → Language settings** to choose the default language used for **new** case and source research entries. The preference is stored in the owner's Supabase `workspace_preferences` row and follows the owner across signed-in devices. English (`en`) is the default until explicitly changed.

For **Workspace → Import a case catalog**, the **Language of this CSV case text** dropdown defaults to the workspace preference and can be changed for that specific import. New case drafts store this label in `cases.content_language`. New source references, News & Information items and Research Watch findings also carry a content-language code. The database defaults to `en` for these new records. Existing data and original evidence files are not translated or rewritten.

**Important:** Language preferences label content; they do not translate CSV imports. Use Translation Desk for a separate reading copy. The UI stays in English and originals are never rewritten by translation.


## Web release 1.9 — 18 October 2026

### Repaired and delivered

- `/functions/v1/evidence-atlas/api/cases` now returns JSON, rather than a page of HTML, and exposes only an explicit public field list with `published=true`.
- Published-case/source/problem-area SELECT policies no longer conflict with the restrictive owner guard. Anonymous readers see only published rows; a different signed-in account sees no private owner workspace records. Existing write protection remains enforced.
- Public news has a bounded GDELT request and a BBC RSS fallback. The UI names the provider and limited scope; it does not label a single-publisher fallback as a comprehensive cross-outlet comparison. Article dates are retained. A timed-out request now reaches an actionable error state.
- New cases and source entries explicitly start unpublished. The SDK is pinned to 2.95.3. Password inputs clear after successful sign-in and on sign-out.
- CSV preview now validates actual calendar dates and start/end ordering before saving.
- Backend function source and a reproducible page generator are included in the repository.

### Translation Desk

- A separate owner-only `document_translations` table retains original text, SHA-256 fingerprint, source filename, target-language reading copy, engine, and human-review status.
- Paste text or open UTF-8 `.txt`, `.md`, `.csv`, or `.json` excerpts, up to 20,000 characters. This is text preservation, not original PDF/image/Word binary archival. PDF/image/Word text extraction and OCR are not implemented.
- Supported desktop browsers may use their on-device `Translator` API without sending text to this application's server. Availability depends on browser, device and language pair.
- Cross-browser server translation is implemented through DeepL and requires a `DEEPL_API_KEY` Edge Function secret. The key was **not configured** at release verification. The UI reports the missing configuration and disables server translation until configured. No provider key is stored in frontend code.
- DeepL use requires an explicit in-app consent checkbox. English is the default target unless the owner has chosen another language. Translations remain pending human review and cannot automatically become verified claims or published evidence.
- Manual reading copies can be reviewed and saved without a translation provider. Imported CSVs are still language-labeled, not automatically translated. Bulk automatic translation of every uploaded file is not complete.

### Reproduce checks and deployments

```sh
node tests/web-checks.mjs
node scripts/build-edge.mjs
```

Deploy `supabase/functions/evidence-atlas/index.ts` together with its generated `pages.ts`; deploy the other functions from their matching directories. `pages.ts` is build output, generated from `workspace.html`, `discover.html` and `privacy.html`. The SQL repair files record the remote database changes and are reference history, not blindly repeatable setup scripts.

The downloadable iPhone app and App Store submission are outside this web release.


### Browser acceptance results

- Public history search, case details and topic-matched document lookup worked against the deployed APIs.
- The existing owner session restored in Chrome. A QA CSV file uploaded and previewed one private case; import saved it as unpublished with English language metadata. Editing its summary saved successfully.
- A separate QA reading copy saved the original Spanish text and English copy with a SHA-256 fingerprint and pending review status. The original stayed unchanged.
- The browser exposed the Translator API but could not create the requested Spanish/English translator; this environment could not download/use the language model. That failure is displayed explicitly. DeepL is not configured, so cross-browser automatic translation remains blocked on its provider key.
- All six public news categories returned article references via the named BBC fallback during live endpoint checks.
- Anonymous requests could not read the QA private case; another signed-in identity could read zero private translations or research inbox records. Owner writes for case/source/proposal/outcome records passed rollback-only database tests.
- The original 140-case corpus remains intact. One unpublished QA case (#141, ID 143) and one private translation test record remain after cleanup requests failed at the connector transport layer; they are not public findings.
- The sidebar now scrolls within the viewport; editor form fields have associated labels. Physical iPhone visual testing and automatic PDF/image/Word translation are not claimed complete.


## Healing & Support and Human Design

`healing.html` is linked from the public reader and researcher navigation. It offers an unsaved mood check-in, step-by-step sensory grounding, a quiet-minute timer, reflection text that is never submitted or stored, NHS/NIMH educational links, and clearly U.S.-labeled crisis support. It is a general well-being resource, not diagnosis or treatment.

Human Design links identify Jovian Archive and myBodyGraph as spiritual reflection resources, separate from clinical mental-health information. No personal chart URL was available; these are labeled provider websites rather than a fabricated personal chart. The owner can supply the exact shareable URL for a subsequent link update.

Mental-health source pages: NIMH Caring for Your Mental Health; NHS breathing exercises for stress; NHS inform grounding exercises. U.S. 988 contact routes were verified through the helpline tool before inclusion. No personal mental-health history is included in the public page.


## Ask Evidence Atlas (1.10)

The floating assistant is available on the homepage, public reader, workspace and Healing page. Open `discover.html#ask-evidence` for a direct assistant link. It searches published records only, provides source links and site guidance, and clearly labels keyword retrieval versus AI summaries. Case links open the selected case; sensitive case disclosure still applies. No chat, mood selection, reflection or private workspace record is included in saved chat data. There is no chat-history database.

**Activation check, November 15, 2026:** the live source finder returns published records, the budget table/function are installed with backend-only privileges, and the endpoint reports `ai_available:false`. AI-generated answers remain pending provider setup and a successful real-provider test. See [activation instructions and verification](docs/ask-evidence-activation.md). Connecting a provider account alone does not install its key in Supabase Edge Function secrets.

Natural questions ignore generic research words such as “documented,” “evidence” and “records” when matching topics, so those words do not add unrelated cases to the answer context. Run `node tests/evidence-research.mjs` for this retrieval regression check. Versioned assistant assets keep the direct-open link current after deployment; the Edge page generator also inlines versioned script references.

Deploy `evidence-chat` and apply `supabase/assistant-budget.sql`. Source-finder mode works without a paid AI provider. To enable optional AI summaries, add `OPENAI_API_KEY` and `EVIDENCE_AI_PUBLIC_ENABLED=true` in Supabase Edge Function secrets, then redeploy `evidence-chat`. Never put provider keys in the frontend or repository. `EVIDENCE_AI_MODEL` defaults to `gpt-4.1-mini`; `EVIDENCE_AI_DAILY_LIMIT` defaults to 30 requests per UTC day, clamped to 1–100. Use provider account spend controls too. The aggregate counter is atomic, service-role only, with RLS and no user/chat identifiers. Requests failing after reserving a slot still count.

AI calls require explicit visitor opt-in, retrieve only public excerpts, use strict structured output with validated source IDs, request `store:false`, and fall back to keyword results on provider or budget failure. These safeguards do not establish factual accuracy; original records still require review. No generation has been verified against a real paid provider until a key is configured. Tests mock the provider and cover consent, budget, no-key mode, validation and failure fallback.

Official API references: https://developers.openai.com/api/docs/guides/migrate-to-responses and https://developers.openai.com/api/docs/models/gpt-4.1-mini


## Positive-progress hub and source transparency (1.13)

The homepage leads with a six-item constructive-reporting feed from Positive News and Reasons to be Cheerful, with publisher, available byline and publication date. The API supports `evidence-public-news?topic=positive`, records source availability, tolerates one failed feed, and never replaces a failed constructive feed with general headlines. These publisher-selected items are not all independently reviewed and may include opinion or proposals. A feed appearance is not proof of medical efficacy or another claim. The browser refreshes when opened and every ten minutes while visible; this is not a continuous server-side collector. Broader GDELT/BBC discovery is opt-in by topic below.

The current pillars are Self-Care & Inner Peace, Positive Progress, Government Accountability, and Media & Narrative Watch. The public archive remains the existing published index, not an exhaustive catalog of all deception or a verdict on every case. A source-policy section prioritizes identifiable original reporting, methods, documents, conflicts disclosure, corrections and uncertainty. Newsroom policy links are inspectable references, not accuracy guarantees or claims that every automatically discovered item meets the standard.

The manual two-report comparison keeps notes in page memory, escapes input, allows only http(s) links, and gives reading prompts. It does not fetch article bodies, verify claims, or detect propaganda automatically. The Gates farmland starting note links dated personal statements and an independent ownership profile, separates acreage categories and personal investments from foundation activity, and makes no allegation of wrongdoing. No complete ownership audit has been performed.

Community posting, public Q&A, movement organising, automated source-quality review, and automatically publishing monitored findings are not implemented. A separately configured ChatGPT hourly public-source watch reports only substantive new findings to the user; it does not modify this website.


