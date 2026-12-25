# Copy-Paste AI Agent Prompts for Remote Jobs Scraper MCP

1. **Country-eligible engineering roles (no hybrid)**
   "Use `search_remote_jobs` to find up to 20 remote Python or React roles I can apply to from Germany (`eligibleFrom: ['Germany']`, `excludeHybrid: true`). Show title, company, board, `remote_scope`, and the exact `eligibility_evidence` sentence."

2. **Strictly worldwide roles only**
   "Use `filter_eligible_remote_jobs` with `remoteScopeIn: ['worldwide']` and `requireEligibilityEvidence: true` across all 7 boards, and list roles that explicitly allow hiring from anywhere."

3. **US + worldwide $100k+ roles posted this week**
   "Use `search_remote_jobs` with `usOnly: true`, `minSalaryUsd: 100000`, `salaryOnly: true`, and `postedWithinDays: 7`. Rank results by `salary_usd_yearly_max`."

4. **Daily unseen job monitor**
   "Use `monitor_new_remote_jobs` with `searchQueries: ['python', 'backend']`, `eligibleFrom: ['Germany']`, `monitorId: 'daily-backend-eu'`, and `maxTotalJobs: 25` to fetch only new roles since the last run."

5. **Remote hiring market snapshot**
   "Use `summarize_remote_job_market` for `searchQueries: ['ai engineer']` across all 7 boards and report the share of `worldwide` vs `restricted` listings, visa sponsorship mentions, and average disclosed yearly USD salary."
