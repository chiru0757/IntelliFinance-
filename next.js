"use strict";
const Next = (() => {
  let months = 12,
    focus = "",
    asOf = today,
    periodOffset = 0,
    fieldDate = today,
    routeBranch = "",
    mapZoom = 1,
    deckTimer,
    slide = 0,
    paused = false,
    deckScope,
    installPrompt,
    sessionOwner = "",
    aiHistory = [],
    reportRows;
  const localKey = (k) =>
    "if2:" +
    (cloud ? "cloud" : "sample") +
    ":" +
    username +
    ":" +
    role +
    ":" +
    (scopeGrant?.offices.join("|") || "all") +
    ":" +
    k;
  const read = (k, def = []) =>
    JSON.parse(localStorage.getItem(localKey(k)) || "null") ?? def;
  const write = (k, v) => localStorage.setItem(localKey(k), JSON.stringify(v));
  const all = () => db.loans,
    live = (ls) => ls.filter((l) => l.status === "Active"),
    issue = (ls) => ls.filter((l) => l.start);
  const total = (a, k) => sum(a, (e) => Number(e[k]) || 0);
  const dateRange = (d, n) =>
    Array.from({ length: n }, (_, i) =>
      i === n - 1 ? d : day(month(d.slice(0, 8) + "01", i - n + 2), -1),
    );
  const inPeriod = (d, m) => d?.slice(0, 7) === m.slice(0, 7) && d <= m;
  const change = (a, b) => (b ? (a > b ? "+" : "") + pct(a - b, b) : "—");
  const metricLink = (label, value, hint, action) =>
    `<button class="nxMetric" data-act="${esc(action)}"><small>${esc(label)} ${icon("arrow-up-right", 15)}</small><b>${esc(value)}</b><small>${esc(hint)}</small></button>`;
  const group = (...items) =>
    '<div class="nxMetrics">' + items.join("") + "</div>";
  const officesFor = () => branches.filter((b) => !focus || b.branch === focus);
  const subset = () => db.loans.filter((l) => !focus || l.branch === focus);
  const goBtn = (name, i = "arrow-up-right") => btn(name, "go:" + name, i);
  const clamp = (v, m = 100) => Math.max(0, Math.min(m, v));
  const lookup = (id) => db.loans.find((l) => l.id === id);
  const fmtBal = (n) => compact(Math.round(n));
  const seriesLabels = (d) => fmt(d, false).split(" ")[1];
  function amountAt(l, d) {
    if (!l.start || l.start > d) return 0;
    if (d === today)
      return l.status === "Active" ? Math.max(0, stats(l).pending) : 0;
    return Math.max(
      0,
      -total(
        (l.entries || []).filter((e) => e.date <= d),
        "principal",
      ),
    );
  }
  function snapshot(ls, d) {
    const rows = issue(ls).filter((l) => l.start <= d),
      bal = rows
        .map((l) => ({
          l,
          amount: amountAt(l, d),
          days: d === today ? stats(l).days : priorDays(l, d),
        }))
        .filter((x) => x.amount > 0);
    const bad = (n) =>
      total(
        bal.filter((x) => x.days > n),
        "amount",
      );
    return {
      d,
      bal,
      value: total(bal, "amount"),
      count: new Set(bal.map((x) => x.l.customer)).size,
      issued: total(
        rows.filter((l) => inPeriod(l.start, d)),
        "amount",
      ),
      emi: total(
        paymentsFor(rows).filter((e) => inPeriod(e.date, d)),
        "cash",
      ),
      bad,
    };
  }
  function curve(points, act = "point", unit = compact) {
    const max = Math.max(1, ...points.map((p) => p.value)),
      floor = Math.max(0, Math.min(...points.map((p) => p.value)) * 0.86);
    const p = points.map(({ d, value }, i) => ({
      d,
      value,
      x: 2 + (96 * i) / Math.max(1, points.length - 1),
      y: 91 - ((value - floor) * 80) / (max - floor),
    }));
    const linepath = p
      .map(({ x, y }, i) =>
        i
          ? `C${(x + p[i - 1].x) * 5} ${p[i - 1].y * 2},${(x + p[i - 1].x) * 5} ${y * 2},${x * 10} ${y * 2}`
          : `M${x * 10} ${y * 2}`,
      )
      .join(" ");
    const key = "shade" + act.replace(/\W/g, "");
    return `<div class="nxChart"><div class="nxAxis">${[1, 0.5, 0].map((v) => "<small>" + unit(floor + v * (max - floor)) + "</small>").join("")}</div><div class="nxPlot">
 <svg viewBox="0 0 1000 200" preserveAspectRatio="none" aria-hidden="true"><defs><linearGradient id="${key}" x2="0%" y2="100%"><stop stop-color="#9877fc" stop-opacity=".48"/><stop offset="1" stop-color="#846bfc" stop-opacity=".01"/></linearGradient></defs>
 <path d="${linepath} L980 200 L20 200Z" fill="url(#${key})"/><path class="nxStroke" d="${linepath}" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round" vector-effect="non-scaling-stroke" pathLength="1"/></svg>
 ${p.map(({ d, value, x, y }, i) => `<button type="button" style="left:${x}%;--h:${y}%;width:${95 / p.length}%" aria-label="${fmt(d)} · ${unit(value)}" ${act ? 'data-act="' + act + ":" + d + '"' : "disabled"}><i></i><span>${fmt(d)}<br><b>${unit(value)}</b></span><small>${seriesLabels(d)}</small></button>`).join("")}</div></div>`;
  }
  function hero() {
    const ls = bookView.loans(),
      points = dateRange(today, months).map((d) => snapshot(ls, d)),
      s = points.at(-1),
      prev = points.at(-2),
      yr = snapshot(ls, month(today, -12)),
      a = summary(ls);
    const late = live(ls).filter((l) => stats(l).days > 0),
      ratio = a.due ? clamp((a.applied / a.due) * 100) : 0;
    return `<div class="nxHero"><section class="glass nxMain">
 <div class="nxHeading"><div><div class="nxLabel"><i></i>Portfolio value</div><button class="nxValue" data-act="bookDetail:portfolio">${money(s.value)} ${icon("arrow-up-right", 21)}</button></div>
 <div class="nxTabs">${[6, 12, 18].map((n) => btn(n + "M", "historyLength:" + n, "", months === n ? "on" : "")).join("")}</div></div>
 <div class="nxMeta"><b class="${s.value < prev.value ? "nxRed" : ""}">${change(s.value, prev.value)}</b> since last month-end <span>·</span> ${change(s.value, yr.value)} YoY</div>
 ${curve(points)}<div class="nxUnder">${icon("users", 16)} ${s.count} active customers <span>·</span> ${s.bal.length} active loans</div></section>
 <section class="glass nxAside"><div class="nxHeading"><h2>Collection efficiency</h2>${btn("", "go:Field desk", "arrow-up-right", "link")}</div>
 <button data-act="efficiency" class="nxRing" style="--progress:${ratio * 3.6}deg"><span><b>${pct(a.applied, a.due)}</b><small>Due to date</small></span></button>
 ${[
   ["Applied", compact(a.applied), "efficiency"],
   ["Overdue", compact(a.late), "bookDetail:overdue"],
   [
     "DPD > 90",
     late.filter((l) => stats(l).days > 90).length + " loans",
     "bookDetail:red",
   ],
 ]
   .map(
     ([k, v, act]) =>
       `<button class="nxPair" data-act="${act}"><span>${k}</span><b>${v}</b></button>`,
   )
   .join("")}</section></div>
 <div class="nxLinks">${goBtn("Command centre", "panels-top-left")}${goBtn("Review centre", "shield-check")}${goBtn("Field desk", "map-pin")}${goBtn("Report builder", "chart-no-axes-combined")}${btn("Present", "showDeck", "play")}</div>`;
  }
  function accountTable(ls) {
    return table(
      ["Customer", "Loan", "Branch", "Principal", "Overdue", "DPD"],
      ls.map((l) => [
        "loan:" + l.id,
        esc(borrower(l).name),
        l.id,
        esc(l.branch),
        money(stats(l).pending),
        money(stats(l).overdue),
        dpdPill(stats(l).days),
      ]),
    );
  }
  function historic(d, ls = bookView.loans(), threshold = -1) {
    const s = snapshot(ls, d),
      rows = s.bal.filter((x) => x.days > threshold);
    show(
      "Portfolio · " + fmt(d) + (threshold >= 0 ? " · DPD > " + threshold : ""),
      mini([
        ["Outstanding", money(total(rows, "amount"))],
        ["Customers", distinctVals(rows.map((x) => x.l.customer)).length],
        ["Loans", rows.length],
      ]) +
        textHint(
          "Reconstructed from posted principal entries and the current repayment schedule. Open a loan to see its current record.",
        ) +
        table(
          ["Loan", "Customer", "Office", "Balance", "Days past due"],
          rows.map(({ l, amount, days }) => [
            "loan:" + l.id,
            l.id,
            esc(borrower(l).name),
            esc(l.branch),
            money(amount),
            days,
          ]),
        ),
      true,
    );
  }
  function track(v) {
    return `<div class="nxTrack"><i style="--len:${clamp(v * 100)}%"></i></div>`;
  }
  function leaderboard(rows) {
    return table(
      [
        "Branch",
        "Active customers",
        "Target",
        "Issued MTD",
        "Achieved",
        "EMI efficiency",
        "Overdue",
      ],
      rows.map((r, i) => [
        "bookBranch:" + r.b.branch,
        "<b>" + (i + 1) + "</b>　" + esc(r.b.branch),
        r.count,
        compact(r.goal),
        compact(r.issued),
        pct(r.issued, r.goal) + track(r.ach),
        pct(r.s.applied, r.s.due),
        compact(r.s.late),
      ]),
    );
  }
  function ranks() {
    return branchRows().sort(
      (a, b) => b.ach - a.ach || b.s.pending - a.s.pending,
    );
  }
  function story(ls) {
    const s = snapshot(ls, today),
      t = snapshot(ls, month(today, -1)),
      e = day(today, -1),
      byOffice = officesFor()
        .map((b) => {
          let a = ls.filter((l) => l.branch === b.branch);
          return {
            b,
            change:
              snapshot(a, today).issued - snapshot(a, month(today, -1)).issued,
          };
        })
        .sort((a, b) => Math.abs(b.change) - Math.abs(a.change))[0];
    const collected = total(
        paymentsFor(issue(ls)).filter((x) => x.date === today),
        "cash",
      ),
      out = total(
        ls.filter((l) => l.start === today),
        "amount",
      );
    return [
      `Today • ${money(out)} disbursed and ${money(collected)} in net EMI receipts. Outstanding principal changed by ${money(s.value - snapshot(ls, e).value)} since yesterday.`,
      `Month to date • Disbursements changed by ${money(s.issued - t.issued)} against the same period last month. ${byOffice?.change ? byOffice.b.branch + " had the largest movement (" + money(byOffice.change) + ")." : ""}`,
      `Attention • ${live(ls).filter((l) => stats(l).days > 90).length} accounts are over 90 days late. ${promisesFor(live(ls)).filter((p) => bookView.ptpState(p).status === "Broken").length} promises were missed.`,
    ];
  }
  function command() {
    const ls = subset(),
      s = snapshot(ls, asOf),
      prev = snapshot(ls, month(asOf, -1)),
      rows = ranks(),
      sel = focus ? rows.filter((r) => r.b.branch === focus) : rows;
    const region = distinctVals(
      officesFor().map((b) => b.zone + " / " + b.region),
    );
    return wrap(
      card(
        "Executive briefing · " + fmt(today),
        line(
          select(
            "Branch",
            "cmdOffice",
            [["", "All offices"], ...branches.map((b) => b.branch)],
            focus,
          ),
          btn("Presentation", "showDeck", "play", "primary"),
          btn("Download PDF", "briefNext", "download"),
          btn("Branch simulator", "simulate", "sliders-horizontal"),
        ) +
          story(ls)
            .map(
              (t, i) =>
                '<div class="nxStory">' +
                icon(["activity", "trending-up", "bell"][i]) +
                "<span>" +
                esc(t) +
                "</span></div>",
            )
            .join(""),
      ),
      card(
        "Portfolio history",
        line(
          field(
            "View as of",
            "cmdDate",
            asOf,
            "date",
            'min="2000-01-01" max="' + today + '"',
          ),
          btn("Today", "todayView", "rotate-ccw"),
        ) +
          group(
            metricLink(
              "Outstanding",
              compact(s.value),
              change(s.value, prev.value) + " vs prior month",
              "past:" + asOf,
            ),
            ...[30, 60, 90].map((n) =>
              metricLink(
                "PAR > " + n,
                pct(s.bad(n), s.value),
                compact(s.bad(n)) + " at risk",
                "past:" + asOf + ":" + n,
              ),
            ),
          ) +
          curve(
            dateRange(asOf, 12).map((d) => snapshot(ls, d)),
            "past",
          ) +
          textHint(
            "Select a point to inspect outstanding balances. Older balances use posted principal entries. DPD uses the current payment history.",
          ),
      ),
      card(
        "Branch leaderboard",
        textHint("Current month · ranked by disbursements against target.") +
          line(
            admin() ? btn("Set targets", "issueTargets", "target") : "",
            goBtn("Insights"),
            goBtn("Performance"),
          ) +
          leaderboard(sel),
      ),
      card(
        "Regional comparison",
        table(
          [
            "Region",
            "Offices",
            "Booked MTD",
            "Target",
            "Achievement",
            "Active customers",
          ],
          region.map((k) => {
            let rs = sel.filter((r) => r.b.zone + " / " + r.b.region === k),
              v = total(rs, "issued"),
              g = total(rs, "goal");
            return [
              "",
              esc(k),
              rs.length,
              money(v),
              money(g),
              pct(v, g) + track(v / g),
              distinctVals(
                live(ls)
                  .filter((l) => rs.some((r) => r.b.branch === l.branch))
                  .map((l) => l.customer),
              ).length,
            ];
          }),
        ),
      ),
      card(
        "Staff activity",
        table(...officerTable()) +
          textHint(
            "All assigned offices · targets and payments are grouped by officer.",
          ),
      ),
    );
  }
  function simulate() {
    const ls = subset(),
      s = summary(ls),
      sl = live(ls).filter((l) => l.deal?.state !== "Approved"),
      goal = total(
        officesFor().map((b) => ({ n: issueGoal(b) })),
        "n",
      ),
      due = sl.flatMap((l) =>
        schedule(l).filter(
          (e) => e.due > today && e.due <= day(today, 30) && !e.paid,
        ),
      );
    show(
      "Branch simulator · " + (focus || "All offices"),
      textHint(
        "Illustrative next 30 days. Change the assumptions without posting any entries.",
      ) +
        [
          ["Collection rate", "collect", 85, 100],
          ["Arrears recovered", "recover", 30, 100],
          ["Production vs target", "production", 90, 150],
        ]
          .map(
            ([t, k, v, max]) =>
              `<label>${t} <output id="nx${k}"></output><input type="range" id="${k}" min="0" max="${max}" value="${v}"></label>`,
          )
          .join("") +
        '<div id="nxSim"></div>' +
        textHint(
          "Projected cash = scheduled EMIs × collection rate + overdue EMIs × recovery rate − new disbursements. Excludes expenses, future defaults and fees.",
        ),
    );
    const calc = () => {
      const g = (k) => {
        let v = +$("#" + k).value;
        $("#nx" + k).textContent = v + "%";
        return v / 100;
      };
      let a = total(due, "total") * g("collect"),
        b = s.late * g("recover"),
        c = goal * g("production");
      $("#nxSim").innerHTML = mini([
        ["Scheduled receipts", money(a)],
        ["Arrears recovery", money(b)],
        ["Disbursements", money(c)],
        ["Net cash", money(a + b - c)],
      ]);
    };
    modal.querySelectorAll("input").forEach((e) => (e.oninput = calc));
    calc();
  }

  // Transparent, retrospective priority indicators. No scoring result changes a loan.
  function score(ls, d = today) {
    const open = ls.filter((l) => amountAt(l, d) > 0);
    if (!open.length)
      return { value: 0, days: 0, late: 0, broken: 0, label: "No balance" };
    const days = Math.max(
      ...open.map((l) => (d === today ? stats(l).days : priorDays(l, d))),
    );
    const dues = open.flatMap((l) => schedule(l).filter((x) => x.due < d)),
      late = dues.filter((x) => !x.paid || x.paid > x.due).length;
    const broken = promisesFor(open).filter(
      (p) => p.due < d && bookView.ptpState(p).status === "Broken",
    ).length;
    const a = Math.round(Math.min(60, (days * 2) / 3)),
      b = Math.round((25 * late) / Math.max(1, dues.length)),
      c = Math.min(15, broken * 5),
      value = a + b + c;
    return {
      days,
      late,
      broken,
      value,
      a,
      b,
      c,
      label: value >= 60 ? "High" : value >= 30 ? "Medium" : "Low",
    };
  }
  function custRisk(id) {
    const ls = all().filter((l) => l.customer === id),
      s = score(ls);
    show(
      "Repayment review · " + id,
      mini([
        ["Follow-up score", s.value + "/100"],
        ["Priority", s.label],
        ["Oldest overdue", s.days + " days"],
        ["Late instalments", s.late],
        ["Broken promises", s.broken],
      ]) +
        textHint(
          "Illustrative priority for human follow-up only. An account with no outstanding principal has zero priority. This is not a credit rating or a probability of default.",
        ) +
        card(
          "Six-month history",
          curve(
            dateRange(today, 6).map((d) => ({ value: score(ls, d).value, d })),
            "",
            (x) => Math.round(x),
          ),
        ) +
        table(
          ["Component", "Rule", "Points"],
          [
            ["", "Oldest unpaid EMI", "2 per 3 days, up to 60", s.a || 0],
            ["", "Late share", "Fraction of past instalments × 25", s.b || 0],
            ["", "Broken promises", "5 each, up to 15", s.c || 0],
          ],
        ) +
        textHint(
          s.days
            ? "Check receipts, contact the customer and agree on a follow-up date."
            : "Check the next scheduled instalment.",
        ) +
        line(
          btn("Customer profile", "customer:" + id),
          ...live(ls)
            .slice(0, 2)
            .map((l) => btn("Follow up " + l.id, "taskfor:" + l.id)),
        ),
      true,
    );
  }
  function custID(id) {
    const c = db.customers.find((x) => x.id === id),
      ls = all().filter((l) => l.customer === id),
      s = summary(ls),
      rows = journal(ls);
    show(
      "Customer card",
      `<div class="nxID"><div class="nxLabel">IntelliFinance · Sample</div><h2>${esc(c.name)}</h2>${esc(id)} · ${esc(c.branch)}<br>${esc(maskPhone(c))}</div>` +
        mini([
          ["Loans", ls.length],
          ["Principal outstanding", money(s.pending)],
          ["EMIs overdue", money(s.late)],
        ]) +
        line(
          btn("Account statement", "customerPDF:" + id, "download"),
          btn("Repayment review", "custRisk:" + id),
        ) +
        table(
          ["Date", "Loan", "Activity", "Cash flow"],
          rows.map((r) => [
            "loan:" + r.loan,
            fmt(r.date),
            r.loan,
            esc(r.kind),
            money(r.cash),
          ]),
        ),
      true,
    );
  }
  function cases() {
    const seen = new Map(),
      out = [];
    const flag = (key, label, target, info, act) =>
      out.push({ key, label, target, info, act });
    function pair(kind, key, id, action) {
      if (!key) return;
      const token = kind + key,
        prev = seen.get(token);
      if (prev && prev !== id)
        flag(
          kind + "-" + prev + "-" + id,
          kind,
          id,
          "Also appears on " + prev,
          action,
        );
      if (!prev) seen.set(token, id);
    }
    for (const c of db.customers) {
      pair(
        "Shared contact",
        /^\d{10}$/.test(c.phone) ? c.phone : "",
        c.id,
        "customer:" + c.id,
      );
      pair(
        "Matching email",
        c.email?.includes("@") ? c.email.toLowerCase() : "",
        c.id,
        "customer:" + c.id,
      );
      pair(
        "Matching name and city",
        c.name.toLowerCase().trim() + "|" + c.city,
        c.id,
        "customer:" + c.id,
      );
    }
    for (const f of db.files) {
      pair("Same uploaded file", f.data, f.loan, "loan:" + f.loan);
      pair(
        "Same document text",
        f.text?.length >= 28 ? f.text.toLowerCase().replace(/\s+/g, "") : "",
        f.loan,
        "loan:" + f.loan,
      );
    }
    const apps = new Map();
    for (const l of all()) {
      if (!l.start && l.status !== "Declined") {
        if (apps.has(l.customer))
          flag(
            "open-" + l.id,
            "Multiple applications",
            l.id,
            "Another open loan " + apps.get(l.customer),
            "loan:" + l.id,
          );
        apps.set(l.customer, l.id);
      }
      const js = l.entries || [],
        n = js.filter((e) => e.kind === "EMI reversal").length;
      if (n)
        flag(
          "rev-" + l.id + "-" + n,
          "Receipt reversal",
          l.id,
          n + " reversed payments",
          "loan:" + l.id,
        );
      for (const e of js)
        if (e.kind === "EMI" && e.ref)
          pair(
            "Duplicate reference",
            e.ref.toLowerCase(),
            l.id,
            "loan:" + l.id,
          );
      for (const d of distinctVals(
        js.filter((e) => e.kind === "EMI").map((e) => e.date),
      ))
        if (js.filter((e) => e.kind === "EMI" && e.date === d).length >= 3)
          flag(
            "burst-" + l.id + d,
            "Payment cluster",
            l.id,
            "3+ payments on " + fmt(d),
            "loan:" + l.id,
          );
    }
    return out;
  }
  function review() {
    const queue = all()
      .filter((l) => ["Draft", "In review", "Approved"].includes(l.status))
      .sort((a, b) => a.created.localeCompare(b.created));
    const flags = cases(),
      risks = distinctVals(live(all()).map((l) => l.customer))
        .map((id) => ({ id, ...score(all().filter((l) => l.customer === id)) }))
        .sort((a, b) => b.value - a.value);
    const declined = all().filter((l) => l.status === "Declined"),
      done = all().filter((l) => l.start && l.created && l.start >= l.created);
    return wrap(
      card(
        "Application inbox",
        metrics(
          metric("Pending", queue.length, "Including drafts"),
          metric(
            "Over 3 days",
            queue.filter((l) => diff(l.created) > 3).length,
            "Internal review cue",
          ),
          metric(
            "Avg. time to fund",
            done.length
              ? (
                  total(
                    done.map((l) => ({ d: diff(l.created, l.start) })),
                    "d",
                  ) / done.length
                ).toFixed(1) + " days"
              : "—",
            "With recorded dates",
          ),
          metric("Declined", declined.length, "All recorded decisions"),
        ) +
          table(
            [
              "Application",
              "Stage",
              "Pending since",
              "Age",
              "Verification",
              "Next step",
            ],
            queue.map((l) => [
              "",
              btn(l.id, "journey:" + l.id),
              tag(l.status),
              fmt(l.created),
              diff(l.created) + " days",
              checklist.filter((k) => doc(l, k)?.status === "Verified").length +
                "/" +
                checklist.length,
              line(
                btn("Open", "loan:" + l.id),
                diff(l.created) > 3 ? btn("Follow up", "taskfor:" + l.id) : "",
              ),
            ]),
          ) +
          (declined.length
            ? textHint(
                distinctVals(
                  declined.map((l) => l.declineReason || "Reason unavailable"),
                )
                  .map(
                    (k) =>
                      k +
                      " · " +
                      declined.filter(
                        (l) => (l.declineReason || "Reason unavailable") === k,
                      ).length,
                  )
                  .join(" | "),
              )
            : ""),
      ),
      card(
        "Exceptions to investigate",
        textHint(
          "Matching identifiers and unusual transactions are review prompts. Verify the evidence before reaching a conclusion.",
        ) +
          line(btn("Run another check", "inspect", "scan-search")) +
          table(
            ["Record", "Signal", "Evidence", "Status", "Action"],
            flags.map((f, i) => {
              const state = db.casesV2?.[f.key];
              return [
                "",
                btn(f.target, f.act),
                esc(f.label),
                esc(f.info),
                esc(state?.status || "New"),
                admin() ? btn("Review", "resolveIssue:" + i) : "Admin review",
              ];
            }),
          ),
      ),
      card(
        "Follow-up watchlist",
        line(goBtn("Early warnings"), goBtn("Collection desk")) +
          textHint(
            "Select a customer to see the calculation and six-month history.",
          ) +
          table(
            [
              "Customer",
              "Priority",
              "Score",
              "Oldest DPD",
              "Missed promises",
              "Next action",
            ],
            risks.map((r) => [
              "custRisk:" + r.id,
              esc(db.customers.find((c) => c.id === r.id)?.name),
              r.label,
              r.value + "/100" + track(r.value / 100),
              dpdPill(r.days),
              r.broken,
              r.broken
                ? "Review promise"
                : r.days
                  ? "Verify arrears"
                  : "Monitor next EMI",
            ]),
          ),
      ),
    );
  }
  function resolveIssue(i) {
    if (!admin()) return;
    const f = cases()[i],
      old = db.casesV2?.[f.key];
    form(
      f.label + " · " + f.target,
      textHint(f.info) +
        (old
          ? textHint(old.by + " · " + fmt(old.date) + " · " + old.note)
          : "") +
        select(
          "Decision",
          "status",
          ["Investigating", "Resolved", "False match", "Escalated"],
          old?.status,
        ) +
        field("Investigation notes", "note"),
      "Save decision",
      (v) => {
        db.casesV2 ??= {};
        db.casesV2[f.key] = { ...v, date: today, by: username };
        return save("Review " + f.target + " · " + v.status);
      },
    );
  }
  function inspect() {
    form(
      "Check a proposed application",
      field("Customer name", "name") +
        field(
          "Mobile number",
          "phone",
          "",
          "tel",
          'required pattern="[0-9]{10}"',
        ) +
        '<div id="nxMatches"></div>',
      "Check records",
      (v) => {
        const hits = db.customers.filter(
          (c) =>
            c.name.toLowerCase() === v.name.toLowerCase() ||
            c.phone === v.phone,
        );
        $("#nxMatches").innerHTML = hits.length
          ? choices(
              hits.map((c) =>
                choice(c.name, c.id + " · " + c.branch, "customer:" + c.id),
              ),
            )
          : textHint("No exact match in your accessible records.");
      },
    );
  }
  function ptpCalendar() {
    const first = month(monthStart, periodOffset),
      end = day(month(first, 1), -1);
    const ps = promisesFor(all()).filter((p) => p.due >= first && p.due <= end);
    return card(
      "Promise calendar",
      line(
        btn("", "calendar:-1", "chevron-left"),
        fmt(first).slice(3),
        btn("", "calendar:1", "chevron-right"),
        btn("New promise", "ptpNew", "plus"),
        btn("History", "ptpDesk"),
      ) +
        '<div class="nxCal">' +
        ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
          .map((x) => "<b>" + x + "</b>")
          .join("") +
        "<i></i>".repeat((dateOf(first).getUTCDay() + 6) % 7) +
        Array.from({ length: +end.slice(-2) }, (_, i) => {
          const d = day(first, i),
            items = ps.filter((p) => p.due === d),
            broken = items.some(
              (p) => bookView.ptpState(p).status === "Broken",
            );
          return `<button class="${d === today ? "nxToday" : ""} ${broken ? "nxBroken" : ""}" data-act="promisesDay:${d}">${i + 1}<small>${items.length || ""}</small></button>`;
        }).join("") +
        "</div>" +
        textHint("Counts are promises due. Pink marks missed commitments."),
    );
  }
  function dayRows(d) {
    return paymentsFor(funded()).filter((e) => e.date === d);
  }
  function recon() {
    const rows = dayRows(fieldDate),
      sum = total(rows, "cash"),
      log = db.reconciliations?.[fieldDate];
    return card(
      "Daily reconciliation",
      line(
        field(
          "Collection date",
          "fieldDate",
          fieldDate,
          "date",
          'max="' + today + '"',
        ),
        admin() ? btn("Count receipts", "reconcileDay", "calculator") : "",
      ) +
        table(
          ["Channel", "Entries", "Net amount", "Mix", "Counted", "Difference"],
          [...bookView.modes, "Unrecorded"].map((m) => {
            const xs = rows.filter(
                (e) =>
                  (bookView.modes.includes(e.mode) ? e.mode : "Unrecorded") ===
                  m,
              ),
              v = total(xs, "cash");
            return [
              "",
              m,
              xs.length,
              money(v),
              pct(v, sum),
              log ? money(log[m]) : "—",
              log ? money(log[m] - v) : "—",
            ];
          }),
        ) +
        textHint(
          "Net EMI receipts · " +
            money(sum) +
            (log ? " · Last checked by " + log.by : ""),
        ) +
        table(
          ["Reference", "Loan", "Mode", "Amount"],
          rows.map((e) => [
            "loan:" + e.loan,
            esc(e.ref || e.id),
            e.loan,
            esc(e.mode || "Unrecorded"),
            money(e.cash),
          ]),
        ),
    );
  }
  function reconcileDay() {
    if (!admin()) return;
    const modes = [...bookView.modes, "Unrecorded"],
      date = fieldDate;
    form(
      "Reconcile · " + fmt(date),
      modes
        .map((k) =>
          field(
            k + " · counted INR",
            k,
            db.reconciliations?.[date]?.[k] || 0,
            "number",
            'required step="1"',
          ),
        )
        .join(""),
      "Record count",
      (v) => {
        db.reconciliations ??= {};
        db.reconciliations[date] = { ...v, by: username };
        return save("Reconciled receipts · " + date);
      },
    );
  }
  function fieldDesk() {
    const qs = read("drafts"),
      visits = overdue()
        .filter((l) => !routeBranch || l.branch === routeBranch)
        .sort(
          (a, b) =>
            a.branch.localeCompare(b.branch) || stats(b).days - stats(a).days,
        );
    return wrap(
      card(
        "Field collections",
        line(
          btn("Queue a receipt", "fieldEntry", "plus", "primary"),
          goBtn("Collection desk"),
          goBtn("Planner"),
        ) +
          textHint(
            (navigator.onLine ? "Online" : "Offline") +
              " · Drafts stay on this device until you review and post them. No money is transferred.",
          ) +
          table(
            ["Loan", "Date", "Mode", "Value", "Actions"],
            qs.map((q) => [
              "",
              esc(q.loan),
              fmt(q.date),
              esc(q.mode),
              money(q.amount),
              line(
                btn("Post", "postDraft:" + q.id),
                btn("Discard", "dropDraft:" + q.id),
              ),
            ]),
          ),
      ),
      '<div class="axGrid">' + ptpCalendar() + recon() + "</div>",
      card(
        "Visit plan",
        line(
          select(
            "Starting list",
            "routeBranch",
            [["", "All branches"], ...branches.map((b) => b.branch)],
            routeBranch,
          ),
          btn("Download route", "routeCsv", "download"),
        ) +
          textHint(
            "Visits grouped by branch, then oldest overdue first. Check locations with the branch before travel.",
          ) +
          table(
            ["Stop", "Office", "Customer", "Officer", "DPD", "Visit"],
            visits.map((l, i) => [
              "",
              i + 1,
              esc(l.branch),
              btn(l.customer, "customer:" + l.customer),
              esc(officerFor(l)),
              dpdPill(stats(l).days),
              line(
                btn("Log visit", "visit:" + l.id),
                btn("Queue", "fieldEntry:" + l.id),
              ),
            ]),
          ),
      ),
    );
  }
  function fieldEntry(id) {
    const ls = live(all()).filter(
      (l) => stats(l).next && !["Approved", "Pending"].includes(l.deal?.state),
    );
    if (!ls.length) return toast("No eligible loans.");
    form(
      "Queue an EMI receipt",
      select(
        "Loan",
        "loan",
        ls.map((l) => [
          l.id,
          l.id + " · " + money(stats(l).next.total - (l.partial || 0)) + " due",
        ]),
        id,
      ) +
        field(
          "Amount in INR",
          "value",
          "",
          "number",
          'min="1" step="1" required',
        ) +
        select("Method", "mode", bookView.modes) +
        textHint(
          "Only a sample loan ID, date, method, amount and reference are stored locally. Posting is a separate step.",
        ),
      "Save draft",
      (v) => {
        const l = lookup(v.loan);
        if (!l || +v.value > stats(l).next.total - (l.partial || 0))
          throw Error("Enter no more than the current instalment balance.");
        write("drafts", [
          ...read("drafts"),
          {
            id: crypto.randomUUID(),
            loan: l.id,
            mode: v.mode,
            amount: +v.value,
            date: today,
            seq: l.entries.length,
          },
        ]);
        modal.close();
        render();
        toast("Receipt queued on this device.");
      },
    );
  }
  const removeDraft = (id) =>
    write(
      "drafts",
      read("drafts").filter((q) => q.id !== id),
    );
  function postDraft(id) {
    const q = read("drafts").find((q) => q.id === id);
    if (!q) return;
    const l = lookup(q.loan);
    if (!l || l.entries.length !== q.seq)
      return fault(
        "Loan changed. Check posted payments before replacing this draft.",
      );
    if (cloud && !navigator.onLine)
      return toast("Connect before posting this receipt.");
    form(
      "Post this receipt?",
      mini([
        ["Loan", q.loan],
        ["Amount", money(q.amount)],
        ["Channel", q.mode],
        ["Date", fmt(q.date)],
      ]),
      "Confirm posting",
      () => {
        receipt(l, q.amount, q.date, "FD-" + q.id, q.mode);
        return save("Field payment · " + q.loan, () => {
          removeDraft(id);
          render();
        });
      },
    );
  }

  const columns = [
    "Active customers",
    "Balance",
    "Issued MTD",
    "EMI MTD",
    "PAR >30",
    "PAR >90",
    "Accounts",
  ];
  function buildReport(d, level, fields) {
    const groups = distinctVals(
      branches.map((b) =>
        level === "region" ? b.zone + " / " + b.region : b[level],
      ),
    );
    const rows = groups.map((name) => {
      const ls = all().filter((l) => {
        const b = branchOf(l);
        return (
          (level === "region" ? b.zone + " / " + b.region : b[level]) === name
        );
      });
      const s = snapshot(ls, d);
      const values = [
        s.count,
        s.value,
        s.issued,
        s.emi,
        pct(s.bad(30), s.value),
        pct(s.bad(90), s.value),
        s.bal.length,
      ];
      return [name, ...fields.map((k) => values[columns.indexOf(k)])];
    });
    return { d, level, fields, rows };
  }
  function reportView(r) {
    return (
      textHint(
        "As of " +
          fmt(r.d) +
          " · monetary figures in INR · month-to-date flows through this date.",
      ) +
      table(
        [esc(r.level.toUpperCase()), ...r.fields.map(esc)],
        r.rows.map((row) => ["", ...row.map(esc)]),
      ) +
      line(
        btn("PDF", "reportOut:pdf", "file-text"),
        btn("Excel", "reportOut:xlsx", "sheet"),
        btn("CSV", "reportOut:csv", "download"),
      )
    );
  }
  function reportsPage() {
    scheduled();
    const last = read("mis", null),
      s = interval(monthStart, today);
    return wrap(
      card(
        "Custom portfolio report",
        line(
          field("As of", "misDate", today, "date", 'max="' + today + '"'),
          select("Group by", "misGroup", levels, "branch"),
          btn("Generate", "buildReport", "play", "primary"),
        ) +
          '<div class="nxChecks">' +
          columns
            .map(
              (k, i) =>
                `<label><input type="checkbox" data-column="${i}" checked>${esc(k)}</label>`,
            )
            .join("") +
          '</div><div id="misOutput"></div>',
      ),
      card(
        "Scheduled management report",
        textHint(
          "On this device, prepare an aggregate report the first time you open the workspace each day or month. Monthly reports cover the last completed month.",
        ) +
          line(
            select(
              "Schedule",
              "misPlan",
              ["Off", "Daily", "Monthly"],
              read("plan", "Off"),
            ),
            last ? btn("Open " + fmt(last.d), "scheduled", "calendar") : "",
            goBtn("Reports"),
          ),
      ),
      card(
        "Cash contribution · this month",
        metrics(
          metric("Interest", money(s.income), "Cash interest"),
          metric("Expenses", money(s.cost), "Entered costs"),
          metric("Waivers", money(s.waiver), "Principal waived"),
          metric(
            "Contribution",
            money(s.result),
            "Before tax and funding costs",
          ),
        ) +
          textHint(
            "Figures reflect your accessible records. Use Business to enter expenses and compare periods.",
          ) +
          goBtn("Business"),
      ),
    );
  }
  function scheduled() {
    if (role === "Customer") return;
    const p = read("plan", "Off");
    if (p === "Off") return;
    const d = p === "Monthly" ? day(monthStart, -1) : today;
    if (read("mis", {})?.d !== d)
      write("mis", buildReport(d, "branch", columns));
  }
  async function reportOut(type) {
    const r = reportRows;
    if (!r) return;
    const rows = [[r.level, ...r.fields], ...r.rows],
      name = "IntelliFinance-MIS-" + r.d;
    if (type === "csv") return csvFile(name, rows);
    if (type === "pdf")
      return paper("Portfolio MIS · " + r.d, [
        "Amounts in INR",
        ...r.rows.map(
          (row) =>
            row[0] +
            "   " +
            row
              .slice(1)
              .map((x, i) => r.fields[i] + " " + x)
              .join(" / "),
        ),
      ]);
    await loadScript("xlsx.full.min.js", "XLSX");
    const wb = XLSX.utils.book_new(),
      sheet = XLSX.utils.aoa_to_sheet(rows);
    sheet["!cols"] = rows[0].map((x, i) => ({ wch: i ? 19 : 35 }));
    XLSX.utils.book_append_sheet(wb, sheet, "Portfolio");
    XLSX.writeFile(wb, name + ".xlsx");
  }
  function notices() {
    const list = [],
      add = (id, t, n, a) => list.push({ id, t, n, a });
    const cutoff = day(today, 3);
    for (const p of promisesFor(live(all()))) {
      const { status } = bookView.ptpState(p);
      if (["Due today", "Broken"].includes(status))
        add(
          "p" + p.loan + p.due,
          "Promise " + status.toLowerCase(),
          p.loan + " · " + money(p.value) + " · " + fmt(p.due),
          "loan:" + p.loan,
        );
    }
    for (const l of all()) {
      if (["In review", "Approved", "Draft"].includes(l.status))
        add(
          l.status + l.id,
          l.status === "In review"
            ? "Pending approval"
            : l.status === "Draft"
              ? "Application started"
              : "Ready for funding",
          l.id + " · " + money(l.amount),
          "journey:" + l.id,
        );
      if (l.status !== "Active") continue;
      const s = stats(l);
      if (s.days > 90)
        add(
          "risk" + l.id + s.next?.due,
          "Over 90 days late",
          l.id + " · " + s.days + " days",
          "custRisk:" + l.customer,
        );
      if (s.next?.due >= today && s.next.due <= cutoff)
        add(
          "soon" + l.id + s.next.due,
          "EMI due soon",
          l.id + " · " + fmt(s.next.due),
          "loan:" + l.id,
        );
    }
    for (const r of ranks())
      if (r.ach >= 1)
        add(
          "goal" + monthStart + r.b.branch,
          "Monthly target met",
          r.b.branch + " · " + pct(r.issued, r.goal),
          "bookBranch:" + r.b.branch,
        );
    if (read("drafts").length)
      add(
        "draft" + read("drafts").length,
        "Receipts waiting to post",
        "Check your local drafts",
        "go:Field desk",
      );
    return list;
  }
  function notificationsNext() {
    const viewed = new Set(read("seen")),
      rows = notices();
    show(
      "Notification centre",
      line(
        btn("Mark all read", "markAll", "check-check"),
        btn("Risk alerts", "go:Risk alerts"),
        btn("Activity", "eventLog"),
      ) +
        choices(
          rows.map((r, i) =>
            choice((viewed.has(r.id) ? "" : "● ") + r.t, r.n, "notice:" + i),
          ),
        ),
    );
  }
  function mark(rows) {
    const log = read("alerts"),
      ids = new Set(log.map((x) => x.id));
    write(
      "alerts",
      [
        ...rows
          .filter((r) => !ids.has(r.id))
          .map(({ id, t }) => ({ id, t, date: today })),
        ...log,
      ].slice(0, 100),
    );
    write(
      "seen",
      distinctVals([...rows.map((r) => r.id), ...read("seen")]).slice(0, 500),
    );
    const count = notices().filter((r) => !read("seen").includes(r.id)).length;
    if ($(".bell"))
      $(".bell").innerHTML = icon("bell", 20) + (count ? "<em></em>" : "");
  }
  function explain(q) {
    const low = q.toLowerCase(),
      contains = (re) => re.test(low);
    const geo = ["area", "city", "state", "region", "zone"].flatMap((k) =>
      distinctVals(
        branches
          .map((b) => b[k])
          .filter((x) => x && low.includes(x.toLowerCase())),
      ).map((v) => [k, v]),
    );
    const chosen = geo
      .filter(([k, v], i) => geo.findIndex((x) => x[1] === v) === i)
      .filter(
        ([k, v]) =>
          k !== "city" ||
          !geo.some(
            ([f, x]) =>
              f === "area" &&
              branches.some((b) => b.area === x && b.city === v),
          ),
      );
    const ls = chosen.length
      ? all().filter((l) => chosen.some(([k, v]) => branchOf(l)[k] === v))
      : all();
    if (contains(/compare|versus| vs |comparison/) || chosen.length > 1) {
      const sets = chosen.length
        ? chosen.map(([k, v]) => [v, ls.filter((l) => branchOf(l)[k] === v)])
        : branches.map((b) => [
            b.branch,
            ls.filter((l) => l.branch === b.branch),
          ]);
      return table(
        ["Location", "Outstanding", "EMI MTD", "Active customers", "Overdue"],
        sets.map(([k, a]) => {
          const s = snapshot(a, today);
          return [
            "",
            esc(k),
            compact(s.value),
            compact(s.emi),
            s.count,
            compact(summary(a).late),
          ];
        }),
      );
    }
    if (
      contains(/branch|highest|worst|top/) &&
      contains(/overdue|arrears|late|dpd/)
    ) {
      let rows = ranks()
          .filter((r) => ls.some((l) => l.branch === r.b.branch))
          .sort((a, b) => b.s.late - a.s.late)
          .slice(0, 5),
        high = rows[0]?.s.late || 1;
      return (
        "<h3>Highest overdue balances</h3>" +
        rows
          .map(
            (r) =>
              `<button type="button" class="nxAskBar" data-act="bookBranch:${esc(r.b.branch)}">${esc(r.b.branch)} <b>${money(r.s.late)}</b>${track(r.s.late / high)}</button>`,
          )
          .join("")
      );
    }
    if (contains(/dpd|past due|overdue|days late/)) {
      const n = Number(low.match(/\d+/)?.[0] || 0),
        rows = live(ls)
          .filter((l) => stats(l).days > n)
          .sort((a, b) => stats(b).days - stats(a).days);
      return (
        textHint(
          distinctVals(rows.map((l) => l.customer)).length +
            " customers · " +
            rows.length +
            " loans over " +
            n +
            " days past due",
        ) + accountTable(rows)
      );
    }
    if (contains(/officer|employee/)) {
      const by = {};
      for (const e of paymentsFor(issue(ls)).filter(
        (e) => e.date >= monthStart && e.by,
      )) {
        if (!Object.hasOwn(by, e.by))
          Object.defineProperty(by, e.by, {
            value: 0,
            writable: true,
            enumerable: true,
          });
        by[e.by] += e.cash;
      }
      const rows = Object.entries(by).sort((a, b) => b[1] - a[1]);
      return rows.length
        ? table(
            ["Officer", "Net receipts MTD"],
            rows.map(([k, v]) => ["", esc(k), money(v)]),
          )
        : textHint(
            "No attributed payments this month. Showing operational activity for the team.",
          ) + table(...officerTable());
    }
    if (contains(/next month|expect|forecast/)) {
      const next = month(monthStart, 1),
        due = total(
          live(ls).flatMap((l) =>
            schedule(l).filter(
              (e) => !e.paid && e.due.startsWith(next.slice(0, 7)),
            ),
          ),
          "total",
        ),
        s = summary(ls);
      return textHint(
        "Scheduled next month · " +
          money(due) +
          ". " +
          (s.due
            ? "At the observed collection efficiency of " +
              pct(s.applied, s.due) +
              ", the illustration is " +
              money((due * s.applied) / s.due) +
              "."
            : "Insufficient payment history.") +
          " This simple estimate excludes arrears and changes in borrower behaviour.",
      );
    }
    if (contains(/report|brief|summary/))
      return (
        story(subset()).map(textHint).join("") +
        btn("Download briefing", "briefNext", "download")
      );
    if (chosen.length || contains(/portfolio|trend|growth/))
      return (
        textHint("Outstanding · " + money(snapshot(ls, today).value)) +
        curve(
          dateRange(today, 6).map((d) => snapshot(ls, d)),
          "",
        )
      );
    return textHint(answer(q));
  }
  function converse(q = "") {
    const chat = () =>
      aiHistory
        .map(
          (m) =>
            '<div class="nxBubble"><b>' + esc(m.q) + "</b>" + m.a + "</div>",
        )
        .join("");
    form(
      "Ask IntelliFinance",
      textHint(
        "Answers use local calculations on visible records. Optional voice input uses your browser’s speech service.",
      ) +
        line(
          ...[
            "Highest overdue branch",
            "DPD > 90",
            "Compare Bengaluru and Hyderabad",
            "Next month collections",
            "Management report",
          ].map((t) => btn(t, "ask:" + t)),
        ) +
        '<div id="reply" aria-live="polite">' +
        chat() +
        "</div>" +
        field(
          "Ask about your book",
          "question",
          "",
          "text",
          'required placeholder="Show customers over 90 days past due"',
        ) +
        btn("Voice", "voice", "mic"),
      "Ask",
      (d) => respond(d.question),
      true,
    );
    function respond(x) {
      const navTo = menuItems().find(
        (p) => x.toLowerCase() === "open " + p.toLowerCase(),
      );
      if (navTo) return go(navTo);
      const prev = aiHistory.at(-1)?.q || "";
      if (
        /^(and |what about |how about )/i.test(x) &&
        /dpd|past due|overdue/i.test(prev) &&
        !/(dpd|past due|overdue)/i.test(x)
      )
        x =
          "DPD > " +
          (x.match(/\d+/)?.[0] || prev.match(/\d+/)?.[0] || 0) +
          " " +
          x;
      aiHistory.push({ q: x, a: explain(x) });
      aiHistory = aiHistory.slice(-4);
      $("#reply").innerHTML = chat();
      $("dialog [name=question]").value = "";
      applyPermissions(modal);
      icons();
      $("#reply").scrollTop = $("#reply").scrollHeight;
    }
    if (q) respond(q);
  }

  async function localSummary() {
    const box = $("#nxAI");
    if (!box) return;
    const msg = story(subset());
    let model;
    try {
      if (
        !window.LanguageModel ||
        (await LanguageModel.availability()) !== "available"
      )
        return (box.textContent =
          "An on-device language model is not ready here. " + msg.join(" "));
      box.textContent = "Preparing a summary on this device…";
      model = await LanguageModel.create();
      const result = await model.prompt(
        "Summarize the following fictional portfolio aggregates in two sentences. Retain the figures. Do not invent causes or make credit decisions. " +
          JSON.stringify(msg),
      );
      box.textContent = "AI draft · verify the numbers. " + result;
    } catch {
      box.textContent = msg.join(" ");
    } finally {
      model?.destroy();
    }
  }
  function mapLayer() {
    const svg = $(".india");
    if (!svg) return;
    const rows = ranks(),
      pins = {
        Bengaluru: [243, 519],
        Mysuru: [226, 531],
        Pune: [186, 424],
        Chennai: [284, 509],
        Hyderabad: [251, 437],
        "New Delhi": [214, 228],
        Kolkata: [384, 351],
        Ahmedabad: [147, 343],
      };
    svg.querySelectorAll("path[role]").forEach((p) => {
      const bs = rows.filter((r) => r.b.state === p.getAttribute("aria-label")),
        v = total(bs, "issued") / (total(bs, "goal") || 1);
      p.style.fill = v >= 1 ? "#34d2c0" : v >= 0.5 ? "#9d83ff" : "#6078c5";
      p.style.opacity = p.classList.contains("dim") ? ".38" : "1";
    });
    const layer = document.createElement("div");
    layer.className = "nxMap";
    svg.before(layer);
    layer.append(svg);
    const selected = current();
    for (const city of distinctVals(selected.map((b) => b.city))) {
      const xy = pins[city],
        b = selected.find((b) => b.city === city);
      if (!xy) continue;
      svg.insertAdjacentHTML(
        "beforeend",
        `<g class="nxPin" tabindex="0" role="button" aria-label="${esc(city)} branches" data-act="city:${esc(city)}" transform="translate(${xy.join(" ")})"><circle r="15"/><circle r="6"/><title>${esc(city)} · ${esc(b.district)}</title></g>`,
      );
    }
    layer.before(
      Object.assign(document.createElement("div"), {
        innerHTML:
          line(
            btn("Zoom in", "zoomMap:1", "zoom-in"),
            btn("Zoom out", "zoomMap:-1", "zoom-out"),
            btn("Fit", "zoomMap:0", "maximize"),
          ) +
          textHint(
            "MTD target · Blue below 50% · Violet 50–99% · Mint 100%+. Pins approximate city locations.",
          ),
      }),
    );
    if (focusGeo.state || focusGeo.district || focusGeo.branch) {
      layer.insertAdjacentHTML(
        "afterend",
        line(
          ...distinctVals(selected.map((b) => b.district)).map((d) =>
            btn(d, "area:district:" + d),
          ),
        ) +
          line(
            ...selected.map((b) =>
              btn(b.area || b.city, "bookBranch:" + b.branch),
            ),
          ),
      );
    }
    svg.querySelectorAll("[role=button]").forEach(
      (n) =>
        (n.onkeydown = (e) => {
          if (["Enter", " "].includes(e.key)) {
            e.preventDefault();
            n.dispatchEvent(new MouseEvent("click", { bubbles: true }));
          }
        }),
    );
    mapZoom = 1;
  }
  function stopDeck() {
    clearInterval(deckTimer);
    deckTimer = null;
    deckScope = null;
    const overlay = $("#nxDeck");
    if (!overlay) return;
    overlay.remove();
    shell.inert = false;
    document.body.classList.remove("nxPlaying");
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }
  function deckPage() {
    const root = $("#nxDeck");
    if (!root || !db) return stopDeck();
    const ls = deckScope,
      now = snapshot(ls, today),
      s = summary(ls),
      rs = ranks()
        .filter((r) => ls.some((l) => l.branch === r.b.branch))
        .slice(0, 6);
    const loans = live(ls),
      ps = promisesFor(loans),
      example = issue(ls)[0];
    const pages = [
      [
        "Portfolio value",
        `<div class="nxHuge">${money(now.value)}</div>${curve(
          dateRange(today, 12).map((d) => snapshot(ls, d)),
          "",
        )}${metrics(metric("Active customers", now.count, "Unique borrowers"), metric("Active loans", loans.length, "In this portfolio"), metric("Issued MTD", compact(now.issued), "Month to date"))}`,
      ],
      [
        "Branch performance",
        rs
          .map(
            (r) =>
              `<div class="nxSlideBar"><span>${esc(r.b.branch)}</span>${track(r.ach)}<b>${pct(r.issued, r.goal)}</b></div>`,
          )
          .join("") || textHint("No branches with loan activity."),
      ],
      [
        "Collection efficiency",
        '<div class="nxHuge">' +
          pct(s.applied, s.due) +
          "</div>" +
          metrics(
            metric("Overdue", compact(s.late), "Unpaid overdue instalments"),
            metric("EMI MTD", compact(now.emi), "Net collections"),
            metric(
              "Broken PTP",
              ps.filter((p) => bookView.ptpState(p).status === "Broken").length,
              "Active book",
            ),
          ) +
          curve(
            dateRange(today, 6).map((d) => ({
              d,
              value: Math.max(0, snapshot(ls, d).emi),
            })),
            "",
          ) +
          textHint("Monthly EMI collections · negative months shown at zero"),
      ],
      [
        "Portfolio at risk",
        metrics(
          ...[30, 60, 90].map((n) =>
            metric(
              "PAR > " + n,
              pct(now.bad(n), now.value),
              compact(now.bad(n)) + " outstanding",
            ),
          ),
        ) +
          [30, 60, 90]
            .map(
              (n) =>
                '<div class="nxSlideBar"><span>Over ' +
                n +
                " days</span>" +
                track(now.bad(n) / (now.value || 1)) +
                "<b>" +
                loans.filter((l) => stats(l).days > n).length +
                " loans</b></div>",
            )
            .join(""),
      ],
      [
        "A customer’s journey",
        example
          ? '<div class="nxJourney">' +
            [
              ["Application", fmt(example.created)],
              ["Loan", example.product],
              ["Disbursed", fmt(example.start)],
              ["EMIs paid", example.payments.length + " / " + example.term],
              ["Current status", example.status],
            ]
              .map(
                ([a, b], i) =>
                  "<div><small>0" +
                  (i + 1) +
                  " · " +
                  esc(a) +
                  "</small><h2>" +
                  esc(b) +
                  "</h2></div>",
              )
              .join("") +
            "</div>" +
            textHint(
              "Illustrative account · contact information and identifiers hidden.",
            )
          : "No funded accounts in this selection.",
      ],
    ];
    const [title, data] = pages[slide];
    root.innerHTML = `<div class="nxScreen"><div class="nxHeading"><div class="brand"><img src="mark.svg" alt="">IntelliFinance</div>${btn("Exit", "endDeck", "x")}</div><div class="nxSlide"><div class="nxLabel">${fmt(today)} · Sample portfolio</div><h1>${title}</h1>${data}</div><div class="nxHeading"><div>${slide + 1} / ${pages.length}　·　Personal details hidden</div>${line(btn("", "slideBy:-1", "arrow-left"), btn(paused ? "Play" : "Pause", "pauseDeck", paused ? "play" : "pause"), btn("", "slideBy:1", "arrow-right"))}</div></div>`;
    icons();
    clearInterval(deckTimer);
    if (!paused)
      deckTimer = setInterval(() => {
        slide = (slide + 1) % 5;
        deckPage();
      }, 10500);
  }
  function showDeck() {
    if (role === "Customer") return;
    modal.close();
    stopTour();
    slide = 0;
    paused = matchMedia("(prefers-reduced-motion: reduce)").matches;
    deckScope =
      page === "Overview"
        ? bookView.loans()
        : page === "Command centre"
          ? subset()
          : all();
    document.body.insertAdjacentHTML(
      "beforeend",
      '<section id="nxDeck" aria-label="Presentation" role="dialog" aria-modal="true"></section>',
    );
    shell.inert = true;
    document.body.classList.add("nxPlaying");
    deckPage();
    $("#nxDeck")
      .requestFullscreen?.()
      .catch(() => {});
  }
  function purgeDemo() {
    if (!cloud)
      for (const name of Object.values(accounts))
        for (const key of Object.keys(localStorage))
          if (key.startsWith("if2:sample:" + name.name + ":"))
            localStorage.removeItem(key);
  }
  function clear() {
    stopDeck();
    focus = routeBranch = sessionOwner = "";
    aiHistory = [];
    reportRows = null;
    periodOffset = 0;
    asOf = fieldDate = today;
  }
  const names = {
    "Command centre": ["ನಿರ್ವಹಣಾ ಕೇಂದ್ರ", "प्रबंधन केंद्र"],
    "Review centre": ["ಪರಿಶೀಲನೆ", "समीक्षा केंद्र"],
    "Field desk": ["ಕ್ಷೇತ್ರ ಕಾರ್ಯ", "क्षेत्र कार्य"],
    "Report builder": ["ವರದಿ ತಯಾರಿ", "रिपोर्ट बनाएँ"],
    Insights: ["ಒಳನೋಟಗಳು", "विश्लेषण"],
    "Collection desk": ["ವಸೂಲಿ ಕೇಂದ್ರ", "वसूली केंद्र"],
    "Early warnings": ["ಮುನ್ನೆಚ್ಚರಿಕೆ", "शुरुआती चेतावनी"],
    "Portfolio overview": ["ಪೋರ್ಟ್‌ಫೋಲಿಯೊ ಅವಲೋಕನ", "पोर्टफोलियो अवलोकन"],
    "Portfolio value": ["ಪೋರ್ಟ್‌ಫೋಲಿಯೊ ಮೌಲ್ಯ", "पोर्टफोलियो मूल्य"],
    "Collection efficiency": ["ವಸೂಲಿ ದಕ್ಷತೆ", "वसूली दक्षता"],
    Present: ["ಪ್ರಸ್ತುತಿ", "प्रस्तुति"],
    Overdue: ["ಬಾಕಿ", "बकाया"],
    "New loan": ["ಹೊಸ ಸಾಲ", "नया ऋण"],
    Export: ["ರಫ್ತು", "निर्यात"],
    Settings: ["ಸೆಟ್ಟಿಂಗ್‌ಗಳು", "सेटिंग्स"],
    "Sign out": ["ನಿರ್ಗಮಿಸಿ", "साइन आउट"],
    Report: ["ವರದಿ", "रिपोर्ट"],
    Ask: ["ಕೇಳಿ", "पूछें"],
  };
  function localize() {
    const lang = ["Kannada", "Hindi"].indexOf(prefs.lang);
    if (lang < 0) return;
    shell
      .querySelectorAll(
        "nav .nav span,.sideEnd button span,.title h1,.title button span,.nxLinks button span,.nxPair span,.nxLabel,.nxAside h2,.ask span",
      )
      .forEach((n) => {
        for (const node of n.childNodes)
          if (node.nodeType === 3 && names[node.textContent.trim()])
            node.textContent = names[node.textContent.trim()][lang];
      });
  }
  function enhance() {
    if (role === "Customer") {
      document.querySelector(".present")?.remove();
      return;
    }
    if (!branches.some((b) => b.branch === focus)) focus = "";
    if (sessionOwner !== username) {
      sessionOwner = username;
      aiHistory = [];
    }
    const h = $(".screenHeading");
    if (h && page !== "Overview")
      h.insertAdjacentHTML(
        "beforeend",
        btn("", "go:Command centre", "panels-top-left", "nxQuick"),
      );
    const bar = $("nav");
    if (bar) {
      const sec = document.createElement("div");
      sec.className = "cap";
      sec.textContent = "Operations";
      const first = bar.querySelectorAll(".nav")[1];
      bar.insertBefore(sec, first);
      for (const name of [
        "Command centre",
        "Review centre",
        "Field desk",
        "Report builder",
      ]) {
        const node = bar.querySelector('[data-act="go:' + name + '"]');
        if (node) bar.insertBefore(node, first);
      }
      const cap = document.createElement("div");
      cap.className = "cap";
      cap.textContent = "Workspace";
      bar.insertBefore(cap, first);
    }
    if (page === "Geography") mapLayer();
    if (page === "Overview" && $(".nxLinks")) {
      const info = story(bookView.loans())[0];
      $(".nxLinks").insertAdjacentHTML(
        "afterend",
        '<div class="nxDaily">' + icon("sunrise", 18) + esc(info) + "</div>",
      );
    }

    if (page === "Reports")
      $(".reportGrid")?.insertAdjacentHTML(
        "beforebegin",
        goBtn("Report builder"),
      );
    if (page === "Command centre")
      $(".nxStory")?.parentNode.insertAdjacentHTML(
        "beforeend",
        line(btn("Summarise on device", "localSummary", "sparkles")) +
          '<output id="nxAI"></output>',
      );
    if ($(".bell")) {
      $(".bell em")?.remove();
      const seen = new Set(read("seen"));
      if (notices().some((r) => !seen.has(r.id)))
        $(".bell").insertAdjacentHTML("beforeend", "<em></em>");
    }
    if (installPrompt)
      $(".sideEnd")?.insertAdjacentHTML(
        "afterbegin",
        btn("Install app", "installNext", "download", "nav"),
      );
    if (read("plan", "Off") !== "Off") scheduled();
    localize();
  }
  Object.assign(nav, {
    "Command centre": "panels-top-left",
    "Review centre": "shield-check",
    "Field desk": "map-pinned",
    "Report builder": "file-chart-column",
  });
  Object.assign(extraPages, {
    "Command centre": command,
    "Review centre": review,
    "Field desk": fieldDesk,
    "Report builder": reportsPage,
  });

  Object.assign(handlers, {
    historyLength: (n) => {
      months = +n;
      render();
    },
    point: (d) => historic(d),
    past: (d, n) => historic(d, subset(), n === undefined ? -1 : +n),
    todayView() {
      asOf = today;
      render();
    },
    efficiency() {
      const ls = bookView.loans(),
        s = summary(ls);
      show(
        "Collection efficiency",
        mini([
          ["EMIs due", money(s.due)],
          ["Applied", money(s.applied)],
          ["Efficiency", pct(s.applied, s.due)],
        ]) +
          textHint(
            "Payments applied to instalments due through today. Approved and completed settlements are excluded from this calculation.",
          ) +
          accountTable(live(ls).filter((l) => stats(l).days)),
        true,
      );
    },
    simulate,
    custRisk,
    custID,
    inspect,
    resolveIssue,
    reconcileDay,
    fieldEntry,
    postDraft,
    localSummary,
    ask: converse,
    notifications: notificationsNext,
    async historyNext() {
      if (!admin() || !cloud) return;
      const r = await apiCall("history");
      show(
        "Workspace backups",
        textHint(
          "Up to three recent workspace versions are kept automatically. Sign-in details and permissions are managed separately.",
        ) +
          table(
            ["Version", "Backed up", "Action"],
            r.items.map((x) => [
              "",
              x.revision,
              new Date(x.saved).toLocaleString(),
              btn("Restore", "rollBack:" + x.revision),
            ]),
          ),
        true,
      );
    },
    rollBack: (n) =>
      form(
        "Restore version " + n + "?",
        textHint(
          "This replaces the current shared records for everyone. The current workspace will be saved as a new backup.",
        ),
        "Restore this version",
        async () => {
          await apiCall("rollBack", { revision: +n, version });
          modal.close();
          workspaceTrail.reset();
          await connectCloud();
        },
      ),
    endDevice: async (since) => {
      await apiCall("endDevice", { since: +since });
      await devices();
    },
    loginLog: async () => {
      const r = await apiCall("loginLog");
      show(
        "My recent sign-ins",
        textHint("Last 30 days · successful sign-ins since the update") +
          table(
            ["Time", "Device"],
            r.rows.map((x) => [
              "",
              new Date(x.stamp).toLocaleString(),
              esc(x.device).slice(0, 75),
            ]),
          ),
        true,
      );
    },
    customerPDF: (id) =>
      paper("Customer statement · " + id, [
        fmt(today),
        ...journal(all().filter((l) => l.customer === id)).map(
          (e) =>
            e.date + "   " + e.loan + "   " + e.kind + "   " + money(e.cash),
        ),
      ]),
    briefNext: () =>
      paper("Executive briefing", [
        focus || "All assigned offices",
        ...story(subset()),
        ...ranks()
          .filter((r) => !focus || r.b.branch === focus)
          .map(
            (r) =>
              r.b.branch + "   " + money(r.issued) + " of " + money(r.goal),
          ),
      ]),
    calendar: (n) => {
      periodOffset += +n;
      render();
    },
    promisesDay: (d) =>
      show(
        "Promises · " + fmt(d),
        choices(
          promisesFor(all())
            .filter((p) => p.due === d)
            .map((p) =>
              choice(
                p.loan,
                money(p.value) + " · " + bookView.ptpState(p).status,
                "loan:" + p.loan,
              ),
            ),
        ) + btn("Create promise", "ptpNew"),
      ),
    dropDraft: (id) =>
      form(
        "Discard draft?",
        textHint("This will only remove the unposted draft from this device."),
        "Discard",
        () => {
          removeDraft(id);
          modal.close();
          render();
        },
      ),
    routeCsv() {
      csvFile("Visit-plan-" + today, [
        ["Office", "Loan", "DPD", "Overdue"],
        ...overdue()
          .filter((l) => !routeBranch || l.branch === routeBranch)
          .sort(
            (a, b) =>
              a.branch.localeCompare(b.branch) || stats(b).days - stats(a).days,
          )
          .map((l) => [l.branch, l.id, stats(l).days, stats(l).overdue]),
      ]);
    },
    buildReport() {
      const d = $("[name=misDate]").value,
        level = $("[name=misGroup]").value,
        fields = Array.from(
          document.querySelectorAll("[data-column]:checked"),
          (n) => columns[+n.dataset.column],
        );
      if (!fields.length || !d || d > today)
        return toast("Select a valid past date and at least one column.");
      reportRows = buildReport(d, level, fields);
      $("#misOutput").innerHTML = reportView(reportRows);
      icons();
    },
    scheduled() {
      reportRows = read("mis");
      if (reportRows) show("Scheduled report", reportView(reportRows), true);
    },
    reportOut,
    markAll() {
      mark(notices());
      notificationsNext();
    },
    notice: (i) => {
      const r = notices()[i];
      if (!r) return;
      mark([r]);
      const [k, ...args] = r.a.split(":");
      return handlers[k](...args);
    },
    eventLog() {
      show(
        "Read history",
        choices(
          read("alerts").map((r) => choice(r.t, fmt(r.date), "notifications")),
        ),
      );
    },
    city: (n) => {
      focusGeo = { district: branches.find((b) => b.city === n).district };
      render();
    },
    zoomMap(n) {
      mapZoom = +n ? Math.min(3, Math.max(1, mapZoom + 0.5 * +n)) : 1;
      const el = $(".india");
      el.style.width = mapZoom * 100 + "%";
      el.style.height = mapZoom * 440 + "px";
      const box = $(".nxMap");
      box.scrollTo(
        (box.scrollWidth - box.clientWidth) / 2,
        (box.scrollHeight - box.clientHeight) / 2,
      );
    },
    showDeck,
    startTour: showDeck,
    present: showDeck,
    endDeck: stopDeck,
    slideBy: (n) => {
      slide = (slide + 5 + Number(n)) % 5;
      deckPage();
    },
    pauseDeck: () => {
      paused = !paused;
      deckPage();
    },
    async installNext() {
      if (installPrompt) {
        await installPrompt.prompt();
        installPrompt = null;
        render();
      }
    },
  });
  document.addEventListener("change", (e) => {
    const { name, value } = e.target;
    if (!db) return;
    if (name === "cmdOffice") focus = value;
    else if (name === "cmdDate" && value && value <= today) asOf = value;
    else if (name === "fieldDate" && value && value <= today) fieldDate = value;
    else if (name === "routeBranch") routeBranch = value;
    else if (name === "misPlan") {
      write("plan", value);
      if (value === "Off") localStorage.removeItem(localKey("mis"));
      else if (!scopeGrant) scheduled();
      else
        write(
          "mis",
          buildReport(
            value === "Daily" ? today : day(monthStart, -1),
            "branch",
            columns,
          ),
        );
    } else return;
    render();
  });
  document.addEventListener("keydown", (e) => {
    if (!$("#nxDeck")) return;
    if (e.key === "Escape") stopDeck();
    if (["ArrowRight", "ArrowLeft", " "].includes(e.key)) {
      e.preventDefault();
      if (e.key === " ") handlers.pauseDeck();
      else handlers.slideBy(e.key === "ArrowLeft" ? -1 : 1);
    }
  });
  document.addEventListener("fullscreenchange", () => {
    if (!document.fullscreenElement && $("#nxDeck")) stopDeck();
  });
  window.addEventListener("online", () => {
    if (db && role !== "Customer" && read("drafts").length)
      toast("Online again. Review your queued receipts in Field desk.");
  });
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    installPrompt = e;
    if (db && !modal.open) render();
  });
  if (
    "serviceWorker" in navigator &&
    (location.protocol === "https:" ||
      ["localhost", "127.0.0.1"].includes(location.hostname))
  )
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  return {
    hero,
    enhance,
    clear,
    purgeDemo,
    snapshot,
    score,
    buildReport,
    cases,
    notices,
    explain,
  };
})();
