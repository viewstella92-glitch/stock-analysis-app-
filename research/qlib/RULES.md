Fixed before seeing any result (1 Jan 2027)
- Stocks: the same list the app uses. Test months: Jan 2013 to now. Models retrained every January on earlier years only.
- Signal at close t, buy at close t+1, hold 21 days, top fifth equally weighted, 0.1% cost per trade. Same for every rule.
- Main contender: Qlib LightGBM with its published settings, Alpha158 features plus 12-month momentum. No tuning.
- Also shown: LightGBM with Alpha158 only, and Qlib's linear model.
- It enters the app only if it beats plain momentum after costs, in both halves, with t >= 2. Otherwise it stays out.

Result (1 Jan 2027): not adopted
- 167 months. Main contender vs momentum: +1.2%/yr, t 0.3, halves +2.8 / -0.2. It failed the rule above.
- Over all 21 possible start days: average difference 0.0%/yr (from -2.8 to +2.3), ahead on 12 of 21. Turnover 62% a month vs 23%.
- Momentum beat the equally held group on all 21 start days (+2.7 to +5.3%/yr), t 1.1 to 1.7: promising, still not proven.
- load.py reads price files saved by hand from Yahoo (paths are local); ROKU left out because its history was gone.
