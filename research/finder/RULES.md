# Finder test — written before looking at any return
Data: SEC frames CY2009-2025 (every filer, including ones that later disappeared), Yahoo prices (only names still listed).
Signal day: first trading day of July, year Y+1, using calendar-year-Y results. Entries whose year ends after 31 March Y+1 are dropped.
Universe: revenue >= $1B, a ticker today, no banks/insurers (no operating income or no gross structure -> not scored).
Rules
 A "good business": revenue up >=5%/yr over 3 years and not down last year; operating margin >=10% and not 3 points lower than 3 years ago;
   FCF positive in each of the last 3 years and >=80% of 3-year net income; net long-term debt <=3 years of FCF; shares growing <=1%/yr over 3 years.
 B = A and return on capital >=15% (operating income / (equity + long-term debt - cash), or capital <= 0).
 C = A and price not demanding: growth needed for 10%/yr over 5 years at exit P/E 20 <= past 3-year profit-per-share growth.
 D = top fifth by operating income / assets (single-number profitability, literature).
Outcomes: hold 5 years (also 3 and 1), total return, versus (1) equal average of the same-day universe, (2) SPY.
 Yearly portfolio: re-pick every July, equal weight.
Useful only if: 5-year result beats the universe on average AND median AND in both halves of the start years, and the yearly portfolio t-stat >= 2.
Also report: share of passing vs failing companies that have no price today (survivorship).
