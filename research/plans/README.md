Trade-plan tests (1 Jan 2027): 108 large US stocks, daily prices 2006-2026 (today's survivors, so averages flatter reality)
- test.mjs: does a stock's own past success with a stop/target distance predict the next 60 days? No. Stocks graded "bad" did as well as "good". Not shown in the app.
- test2.mjs: buy the dip, wait for a breakout, or buy now, against the same stop/target distances on a random later day. Differences +0.07%, -0.22%, -0.14% per trade, none clear. The app says so.
- grid.mjs: how often the target or the stop comes first within 60 days, by distance in normal daily ranges. Almost identical in 2006-2016 and 2016-2026 (within 3 points). This table is what lib/plan.js uses.
test.mjs used pastOdds(), since removed from lib/plan.js because it predicted nothing.
