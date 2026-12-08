# Repository naming and discovery research

Researched December 8, 2026 UTC (December 7 in US Eastern time).

## Positioning

**Repository:** `facetime-ai-agent`

**README title:** FaceTime AI Agent — ChatGPT & Codex Voice for iPhone

**Main promise:** Call your Codex agent from your iPhone.

The name states the calling channel and the product category. The title and opening paragraph add the more broadly searched ChatGPT/iPhone/voice language while identifying Codex, OAuth and the required Mac host. FaceTimeAgent remains the project nickname. This is a relevance-based editorial choice, not a claim that the repository name itself has the highest search volume.

## Google search-interest evidence

Used [Apify's Google Trends Scraper](https://apify.com/apify/google-trends-scraper) to explore 13 distinct search terms in three batches, followed by one common-scale comparison. Settings: United States, Web Search, all categories, past three months. The final returned timeline ran September 8–December 8, 2026; the latest date may be incomplete.

The final comparison returned these average interest indices, in a single shared scale:

| Search term | Average relative interest |
|---|---:|
| chatgpt iphone | 40 |
| chatgpt voice | 28 |
| call chatgpt | 22 |
| ai calling | 18 |
| facetime ai | 2 |

[Repeat the Google Trends comparison](https://trends.google.com/trends/explore?date=today%203-m&geo=US&q=chatgpt%20voice,chatgpt%20iphone,call%20chatgpt,ai%20calling,facetime%20ai). A later run can return different results. The [captured summary](search-interest.json) preserves this run's values and parameters.

Google Trends provides sampled, normalized relative interest, **not monthly search counts**. Do not combine raw indices from separately scaled batches, interpret a zero as no searches, or claim these are the highest-volume terms across all AI calling queries. See [Google's explanation](https://support.google.com/trends/answer/4365533). Some related-query output was unrelated to the project and was excluded from the strategy.

Exploratory terms: `chatgpt voice`, `ai voice agent`, `ai phone call`, `ai calling`, `iphone ai`, `codex voice`, `facetime ai`, `call chatgpt`, `ai phone agent`, `chatgpt iphone`, `talk to chatgpt`, `voice coding`, `ai assistant iphone`.

## Search intent and existing projects

Live web and GitHub searches showed that AI calling results mix several needs: call screening/translation, business phone automation, ordinary ChatGPT voice conversations, and calling a personal coding agent. This project serves the last need. Broad iPhone AI interest can also concern Apple features that this project does not provide.

Relevant source projects reviewed:

- [kingbootoshi/facetime-bridge](https://github.com/kingbootoshi/facetime-bridge): the upstream FaceTime bridge credited by this repository.
- [zhangzhongnan928/codex-phone-assistant](https://github.com/zhangzhongnan928/codex-phone-assistant): a separate Codex Live phone-assistant workflow.
- [anthnykr/codex-voice](https://github.com/anthnykr/codex-voice): an existing project using the shorter Codex voice name.
- [maxrubin629/Codex-Voice-Agent](https://github.com/maxrubin629/Codex-Voice-Agent): a desktop Realtime/app-server voice interface.

These establish adjacent positioning and naming overlap, not comparative performance or demand. Do not imply affiliation or support for another project's features.

## Listing choices

- Lead with the outcome: call an agent from iPhone, talk through work, hear results.
- Use ChatGPT, Codex, FaceTime Audio, iPhone, AI voice agent and OAuth naturally in the title, summary and relevant headings.
- Explain the Mac requirement near the top. Clarify custom Realtime voice versus an existing ChatGPT Voice conversation.
- Answer practical questions about API keys, FaceTime numbers, regular phone calls, Twilio, local hosting and failed calls.
- Put setup, OAuth, troubleshooting and verified behavior one click from the introduction.
- Show the real build status and license. Use labeled example requests rather than an invented demo or testimonial.
- Add relevant [GitHub topics](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/classifying-your-repository-with-topics), a direct setup homepage link, and a structured setup-help issue form.
- Preserve existing service labels, local configuration and runtime paths when renaming the public listing.

No ranking, traffic, star count or conversion improvement has been established by making these changes. Evaluate actual referral/search traffic and successful setups after publication; do not report search-result counts or GitHub stars as keyword volume.
