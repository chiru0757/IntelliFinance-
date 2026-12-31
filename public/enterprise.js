"use strict";
const cityOffices = [
  [
    "South",
    "Karnataka",
    "Karnataka",
    "Bengaluru Urban",
    "Bengaluru",
    "Meera Nair",
  ],
  ["South", "Karnataka", "Karnataka", "Mysuru", "Mysuru", "Rohit Rao"],
  ["West", "Deccan", "Maharashtra", "Pune", "Pune", "Isha Shah"],
  ["South", "Coastal", "Tamil Nadu", "Chennai", "Chennai", "Priya Raj"],
  ["South", "Deccan", "Telangana", "Hyderabad", "Hyderabad", "Ravi Roy"],
  ["North", "Capital", "Delhi", "New Delhi", "New Delhi", "Nisha Singh"],
  ["East", "Bengal", "West Bengal", "Kolkata", "Kolkata", "Amit Das"],
  ["West", "Gujarat", "Gujarat", "Ahmedabad", "Ahmedabad", "Dev Patel"],
];
// Fictional service locations. Keep existing city IDs for earlier loans.
const localOffices = {
  Bengaluru: ["BTM Layout", "Jayanagar", "JP Nagar", "Koramangala", "Indiranagar", "Whitefield"],
  Mysuru: ["Kuvempunagar", "Vijayanagar", "Gokulam"],
  Pune: ["Kothrud", "Baner", "Hadapsar"],
  Chennai: ["Anna Nagar", "T Nagar", "Velachery"],
  Hyderabad: ["Banjara Hills", "Jubilee Hills", "Kukatpally"],
  "New Delhi": ["Connaught Place", "Chanakyapuri", "Lodhi Road"],
  Kolkata: ["Ballygunge", "Gariahat", "Park Street"],
  Ahmedabad: ["Navrangpura", "Maninagar", "Satellite"],
};
const branches = cityOffices.flatMap(([zone,region,state,district,city,owner]) =>
  ["", ...localOffices[city]].map(area => ({
    zone,region,state,district,city,area,owner,
    branch: area ? city + " · " + area : city,
  })),
);

// Add once to the browser practice book. Never merge examples into cloud books.
function addLocalExamples() {
  if (db.localExamplesVersion || typeof cloud === "undefined" || cloud) return;
  const first = "Aditya Ishita Mohit Tanvi Krish Megha Sai Divya Siddharth Neel Kavitha Ishan Pallavi Arvind Sneha Varun Anjali Tejas".split(" ");
  const last = ["Kulkarni", "Gowda", "Menon", "Bhat", "Das", "Shah"];
  const offsets = [11, 102, 39, 76, 20, 55, 127, 8, 62];
  const notes = [
    "Borrower requested a call after the next salary credit.",
    "Missed the scheduled call. Try again tomorrow.",
    "Sent the instalment breakdown and arranged a follow-up.",
    "Requested a branch visit to discuss the unpaid instalments.",
  ];
  db.promises ??= [];
  branches.filter(b => b.area).forEach((b,i) => {
    // Pair a recent disbursement with an older account in collections.
    for (const past of [true,false]) {
      const j = 2*i + Number(!past);
      const start = past ? month(day(today,-offsets[i%offsets.length]),-5) :
        day(today,-(i*3 % Math.min(24,Number(today.slice(-2)))));
      const customer = {
        id: "C"+(1201+db.customers.length),
        name: first[j%first.length]+" "+last[Math.floor(j/first.length)],
        city: b.city, branch: b.branch, created: start,
        phone: "000001"+String(j).padStart(4,"0"),
        email: "sample.area"+j+"@example.invalid",
      };
      db.customers.push(customer);
      const l = {
        id:"LN-"+(2401+db.loans.length), customer:customer.id, branch:b.branch,
        product:products[(i+Number(!past))%products.length],
        amount:(12+(j*13)%37)*10000, term:[18,24,36][j%3],rate:10.5+(j%7)*.5,
        created:start,start,status:"Active",payments:[],localExample:true,
      };
      db.loans.push(l);
      for(const kind of checklist)db.files.push({
        loan:l.id, kind, name:"Sample record", status:"Verified",text:customer.name,created:start,
      });
      if(!past) continue;
      const plan=schedule(l);
      l.payments=plan.slice(0,4).map(x=>x.due);
      const owner=staff[i%staff.length],contact=day(today,-(i%4+1));
      const promise=i%4!==0;
      const due=day(today,[1,0,3,-1][i%4]);
      const value=plan[4].total;
      if(promise)db.promises.push({
        loan:l.id,created:contact,due,from:1+l.payments.length,value,owner,
        note:"Sample commitment following a call from "+b.area+".",
      });
      db.notes.push({loan:l.id,date:contact,owner,
        text:promise?"Sample call · Promised "+money(value)+" by "+fmt(due)+".":notes[Math.floor(i/4)%notes.length]});
      db.tasks.push({id:"T"+(1000+db.tasks.length),loan:l.id,owner,
        title:promise?"Follow up on payment promise":"Call about overdue EMI",
        date:due<today?today:due,done:false});
    }
  });
  db.localExamplesVersion=1;
}
const branchOf = (l) =>
  branches.find((b) => b.branch === l.branch) || branches[0];
function initOps() {
  addLocalExamples();
  db.tickets ??= [];
  db.expenses ??= [];
  db.audit ??= [];
  db.goal ??= 90;
  db.targets ??= {};
  db.imports ??= [];
  for (let c of db.customers)
    if (!c.branch)
      c.branch =
        branches.find((b) => b.branch === c.city)?.branch || branches[0].branch;
  for (let l of db.loans) {
    l.branch ??= borrower(l).branch;
    if (l.start && !l.entries) {
      l.entries = [
        {
          kind: "Disbursement",
          date: l.start,
          cash: -l.amount,
          principal: -l.amount,
          interest: 0,
        },
      ];
      for (let x of schedule(l))
        if (x.paid)
          l.entries.push({
            kind: "EMI",
            // These entries are reconstructed from the fictional opening schedule.
            ...(doc(l, checklist[0])?.name === "Sample record" ? {
              mode: ["Digital","Cash","Digital","RTGS","Cheque","Digital","Cash"][(Number(l.id.slice(3)) + l.entries.length) % 7],
              sampleMode: true,
            } : {}),
            date: x.paid,
            cash: x.total,
            principal: x.principal,
            interest: x.interest,
          });
    }
  }
}
function journal(ls = funded()) {
  return ls
    .flatMap((l) =>
      (l.entries || []).map((e, i) => ({
        ...e,
        id: l.id + "-" + (i + 1),
        loan: l.id,
      })),
    )
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        b.id.localeCompare(a.id, undefined, { numeric: true }),
    );
}
function receipt(l, v, date, ref, mode) {
  if (!bookView.modes.includes(mode)) throw Error("Choose a payment method.");
  const n = stats(l).next,
    prev = l.partial || 0;
  if (
    !n ||
    l.status !== "Active" ||
    ["Pending", "Approved"].includes(l.deal?.state) ||
    !Number.isInteger(v) ||
    v < 1 ||
    v > n.total - prev ||
    date < l.entries.at(-1).date ||
    date > today
  )
    throw Error("Check the amount, settlement status and date.");
  if (ref && journal().some((x) => x.ref?.toLowerCase() === ref.toLowerCase()))
    throw Error("Payment reference already used.");
  const interest = Math.min(v, Math.max(0, n.interest - prev));
  l.entries.push({
    kind: "EMI", by:username,
    mode,
    cash: v,
    principal: v - interest,
    interest,
    date,
    ref,
    prev,
    full: v + prev === n.total,
  });
  l.partial = prev + v;
  if (l.partial === n.total) {
    l.payments.push(date);
    l.partial = 0;
    if (l.payments.length === l.term) l.status = "Closed";
  }
}
function payment(id) {
  if (role === "Customer") {
    const l = loan(id),
      s = stats(l),
      value = s.next.total - (l.partial || 0);
    return show(
      "EMI simulation",
      mini([
        ["Amount", money(value)],
        ["Principal after payment", money(s.next.balance)],
        ["Loan", l.id],
        ["Due date", fmt(s.next.due)],
      ]) +
        "<p>No money will move. A staff member can record a sample payment.</p>" +
        btn("Request help", "ticket"),
    );
  }
  let l = loan(id),
    n = stats(l).next;
  if (["Pending", "Approved"].includes(l.deal?.state)) return deal(id);
  if (!n) return;
  let due = n.total - (l.partial || 0);
  form(
    "Record EMI payment",
    mini([
      ["Loan", id],
      ["Customer", borrower(l).name],
      ["Due date", fmt(n.due)],
      ["Remaining EMI", money(due)],
    ]) +
      amountField("Received (₹)", "value", due, due) +
      bookView.methodField() +
      field("Receipt reference (optional)", "ref", "", "text", "") +
      field(
        "Received on",
        "date",
        today,
        "date",
        'required min="' + l.entries.at(-1).date + '" max="' + today + '"',
      ) +
      "<p>Full or partial payment, applied to interest first. Sample data only.</p>",
    "Record payment",
    (d) => {
      receipt(l, +d.value, d.date, d.ref, d.mode);
      return save(id + " · EMI " + money(+d.value), () => loanView(id));
    },
  );
}
const amountField = (label, name, v, max = 1000000000) =>
  field(
    label,
    name,
    v,
    "number",
    'required min="1" step="1" max="' + max + '"',
  );
function reverse(id) {
  const l = loan(id),
    e = l.entries.at(-1);
  if (
    !admin() ||
    e.kind !== "EMI" ||
    e.prev === undefined ||
    ["Approved", "Pending"].includes(l.deal?.state)
  )
    return toast(
      "Only the latest new EMI without an open settlement can be reversed.",
    );
  form(
    "Reverse " + money(e.cash) + " · " + id,
    field("Reason", "reason"),
    "Post reversal",
    (d) => {
      if (!d.reason) throw Error("Enter a reason");
      if (e.full) l.payments.pop();
      l.partial = e.prev;
      l.status = "Active";
      l.entries.push({
        kind: "EMI reversal", by:e.by,
        mode: e.mode || "Unrecorded",
        date: today,
        cash: -e.cash,
        interest: -e.interest,
        principal: -e.principal,
        reason: d.reason,
      });
      return save(id + " · Reversed " + money(e.cash) + " · " + d.reason);
    },
  );
}
function deal(id) {
  let l = loan(id),
    d = l.deal,
    p = stats(l).pending;
  if (!d || d.state === "Rejected") {
    if (admin())
      return show(
        "Settlement request",
        "<p>Use the Employee role to request a settlement. Return as Admin to review and approve it.</p>" +
          btn("Sign out", "logout"),
      );
    if (l.status !== "Active" || l.partial)
      return toast("Choose an active account with no partial EMI.");
    return form(
      "Request settlement",
      mini([
        ["Loan", id],
        ["Principal left", money(p)],
      ]) +
        amountField("Proposed principal settlement (₹)", "value", p, p) +
        field("Reason", "reason") +
        "<p>Demo policy covers principal only. Approval replaces the remaining EMI schedule. The waiver posts after full receipt.</p>",
      "Send for approval",
      (x) => {
        if (!x.reason || +x.value > p) throw Error("Check request");
        l.deal = {
          state: "Pending",
          amount: +x.value,
          received: 0,
          waiver: p - x.value,
          by: username,
          reason: x.reason,
          date: today,
        };
        return save(id + " · Settlement requested " + money(+x.value), () =>
          go("Settlements"),
        );
      },
    );
  }
  let info = mini([
    ["Loan", id],
    ["Status", d.state],
    ["Requested by", d.by],
    ["Agreed / proposed", money(d.amount)],
    ["Waiver", money(d.waiver)],
    ["Received", money(d.received)],
    ["Balance", money(d.amount - d.received)],
    ["Reason", d.reason],
  ]);
  if (d.state === "Pending")
    return show(
      "Review settlement",
      info +
        (admin() && username !== d.by
          ? '<div class="actions">' +
            btn("Approve", "decide:" + id + ":Approved", "check", "primary") +
            btn("Reject", "decide:" + id + ":Rejected", "x") +
            "</div>"
          : "<p>Another administrator must approve. For this demo, submit requests as Employee and review as Admin.</p>") +
        btn("Withdraw request", "decide:" + id + ":Rejected"),
    );
  if (d.state === "Completed") return show("Settlement complete", info);
  form(
    "Record settlement receipt",
    info +
      bookView.methodField() +
      amountField(
        "Received (₹)",
        "value",
        d.amount - d.received,
        d.amount - d.received,
      ),
    "Record receipt",
    (x) => {
      let v = +x.value;
      if (v > d.amount - d.received || v < 1) throw Error("Check amount");
      d.received += v;
      l.entries.push({
        kind: "Settlement",
        mode: x.mode,
        date: today,
        cash: v,
        principal: v,
        interest: 0,
      });
      if (d.received === d.amount) {
        d.state = "Completed";
        d.closed = today;
        l.status = "Settled";
        if (d.waiver)
          l.entries.push({
            kind: "Waiver",
            cash: 0,
            date: today,
            principal: d.waiver,
            interest: 0,
          });
      }
      return save(id + " · Settlement receipt " + money(v) + " · " + d.state);
    },
  );
}
function decide(id, state) {
  let d = loan(id).deal;
  if (
    d.state !== "Pending" ||
    (state === "Approved" && (!admin() || d.by === username)) ||
    (!admin() && username !== d.by)
  )
    return;
  d.state = state;
  d.reviewer = username;
  return save(id + " · Settlement " + state);
}
const card = (title, inner) =>
  '<section class="glass ops"><h2>' + title + "</h2>" + inner + "</section>";
const wrap = (...items) => '<div class="opsWrap">' + items.join("") + "</div>";
const line = (...items) => '<div class="opsLine">' + items.join("") + "</div>";
const tiles = (arr) =>
  '<div class="opsTiles">' +
  arr
    .map(
      ([label, val, act]) =>
        '<button class="glass" ' +
        (act ? 'data-act="' + act + '"' : "disabled") +
        "><small>" +
        label +
        "</small><strong>" +
        esc(val) +
        "</strong></button>",
    )
    .join("") +
  "</div>";
const quickLinks = () =>
  line(
    btn("India map", "go:Geography", "map"),
    btn("Financial ledger", "go:Finance", "book-open"),
    btn("Performance", "go:Performance", "chart-column"),
    btn("Import data", "go:Import", "upload"),
  );
const pct = (a, b) => (b ? ((100 * a) / b).toFixed(1) + "%" : "—");
function summary(ls) {
  let rows = ls.filter((l) => l.start),
    events = journal(rows),
    due = 0,
    applied = 0,
    late = 0,
    pending = 0,
    par = 0;
  for (let l of rows) {
    let s = stats(l);
    pending += s.pending;
    late += s.overdue;
    if (s.days > 30 && s.late) par += s.pending;
    if (["Approved", "Completed"].includes(l.deal?.state)) continue;
    for (let x of s.plan)
      if (x.due <= today) {
        due += x.total;
        applied += x.paid ? x.total : x === s.next ? l.partial || 0 : 0;
      }
  }
  let receipts = sum(
      events.filter((x) => x.kind !== "Disbursement"),
      (e) => e.cash,
    ),
    interest = sum(events, (e) => e.interest);
  return {
    count: rows.length,
    out: sum(rows, (l) => l.amount),
    receipts,
    interest,
    principal: receipts - interest,
    pending,
    late,
    par,
    due,
    applied,
    eff: pct(applied, due),
    diff: pending + sum(events, (e) => e.principal),
  };
}
const cases = () => db.loans.filter((l) => l.deal);
function settlements() {
  let a = cases(),
    eligible = active().filter(
      (l) => !l.partial && (!l.deal || l.deal.state === "Rejected"),
    );
  return wrap(
    line(
      admin()
        ? "<p>Review requests submitted from the Employee demo.</p>"
        : btn("New request", "newDeal", "plus", "primary"),
    ),
    tiles([
      ["Pending", a.filter((l) => l.deal.state === "Pending").length],
      [
        "Approved balance",
        money(
          sum(
            a.filter((l) => l.deal.state === "Approved"),
            (l) => l.deal.amount - l.deal.received,
          ),
        ),
      ],
      ["Received", money(sum(a, (l) => l.deal.received))],
      [
        "Waived",
        money(
          sum(
            a.filter((l) => l.status === "Settled"),
            (l) => l.deal.waiver,
          ),
        ),
      ],
    ]),
    card("Settlement register", table(...extraReport("Settlements"))),
    card(
      "Overdue accounts",
      table(
        ["Customer", "Loan", "Principal left", "Action"],
        overdue()
          .filter((l) => eligible.includes(l))
          .map((l) => [
            "",
            esc(borrower(l).name),
            l.id,
            money(stats(l).pending),
            admin()
              ? btn("View", "loan:" + l.id)
              : btn("Request", "deal:" + l.id),
          ]),
      ),
    ),
  );
}
let focusGeo = {},
  period = "",
  bookQuery = "",
  bookLimit = 40;
const levels = ["zone", "region", "state", "district", "branch"];
const current = () =>
  branches.filter((b) =>
    levels.every((k) => !focusGeo[k] || focusGeo[k] === b[k]),
  );
const scope = () => db.loans.filter((l) => current().includes(branchOf(l)));
function geoControls() {
  return line(
    ...levels.map((k) =>
      select(
        k[0].toUpperCase() + k.slice(1),
        "geo" + k,
        [
          ["*", "All"],
          ...new Set(
            branches
              .filter((b) =>
                levels
                  .slice(0, levels.indexOf(k))
                  .every((j) => !focusGeo[j] || focusGeo[j] === b[j]),
              )
              .map((b) => b[k]),
          ),
        ],
        focusGeo[k],
      ),
    ),
    btn("Reset", "area", "rotate-ccw"),
  );
}
function area(k, v) {
  focusGeo = k ? { [k]: v } : {};
  render();
}
function geography() {
  let ls = scope(),
    s = summary(ls),
    selected = current();
  let map =
    '<svg viewBox="' +
    indiaData.viewBox +
    '" class="india" aria-label="Select a state with sample branches">' +
    indiaData.locations
      .map((x) => {
        let bs = branches.filter((b) => b.state === x.name),
          on = bs.some((b) => selected.includes(b)),
          val = sum(
            funded().filter((l) => bs.includes(branchOf(l))),
            (l) => l.amount,
          );
        return (
          '<path d="' +
          x.path +
          '" ' +
          (bs.length
            ? 'role="button" tabindex="0" aria-label="' +
              x.name +
              '" data-act="area:state:' +
              x.name +
              '" class="' +
              (on ? "lit" : "dim") +
              '"'
            : "") +
          "><title>" +
          x.name +
          " · " +
          (bs.length ? money(val) + " disbursed" : "No sample branch") +
          "</title></path>"
        );
      })
      .join("") +
    "</svg>";
  return wrap(
    geoControls(),
    tiles([
      ["Funded loans", s.count, "geoLoans"],
      ["Disbursed", compact(s.out), "geoLoans"],
      ["Receipts", compact(s.receipts), "geoLoans"],
      ["Overdue", compact(s.late), "geoLoans"],
    ]),
    '<div class="mapSplit">' +
      card(
        "India • " + selected.length + " branches",
        map +
          '<p>Choose a coloured state to explore sample branches. Illustrative boundaries. <a href="lib/map-license.txt">MapSVG / SVG Maps, CC BY 4.0</a></p>',
      ) +
      card(
        "Branch comparison",
        "<p>Disbursements by service branch</p>" +
          selected
            .map((b) => [b, summary(ls.filter((l) => l.branch === b.branch))])
            .sort((a, b) => b[1].out - a[1].out)
            .map(
              ([b, x]) =>
                '<button class="branchBar" data-act="area:branch:' +
                b.branch +
                '"><span>' +
                b.branch +
                "<small>" +
                b.state +
                " · " +
                b.zone +
                "</small></span><b>" +
                compact(x.out) +
                '</b><i style="width:' +
                (100 * x.out) / (s.out || 1) +
                '%"></i></button>',
            )
            .join("") +
          line(
            btn("View loans", "geoLoans", "list"),
            btn("Export", "download:Geography:xlsx", "download"),
          ),
      ) +
      "</div>",
    card("Filtered portfolio", table(...extraReport("Geography"))),
  );
}
function finance() {
  let s = summary(funded()),
    j = journal().filter((e) =>
      [e.loan, e.kind, e.id, e.ref, e.date]
        .join(" ")
        .toLowerCase()
        .includes(bookQuery.toLowerCase()),
    );
  return wrap(
    tiles([
      ["Disbursed", money(s.out)],
      ["Total receipts", money(s.receipts)],
      ["Principal recovered", money(s.principal)],
      ["Interest received", money(s.interest)],
    ]),
    card(
      "Principal reconciliation",
      mini([
        ["Operational balance", money(s.pending)],
        ["Ledger balance", money(s.pending - s.diff)],
        ["Difference", money(s.diff)],
        [
          "Approved, awaiting funding",
          money(
            sum(
              db.loans.filter((l) => l.status === "Approved"),
              (l) => l.amount,
            ),
          ),
        ],
      ]) +
        "<p>Outstanding principal equals disbursements less principal recovered and posted waivers. Click a transaction to inspect its debit and credit entries.</p>",
    ),
    card(
      "Transaction journal",
      line(
        btn(bookQuery || "Search ledger", "findEntry", "search"),
        bookQuery ? btn("Clear", "clearBook") : "",
        btn("Export ledger", "download:Finance:xlsx", "download"),
      ) +
        table(...ledgerRows(j.slice(0, bookLimit))) +
        line(
          "<p>" +
            Math.min(bookLimit, j.length) +
            " of " +
            j.length +
            " entries</p>",
          j.length > bookLimit ? btn("Show more", "moreBook") : "",
        ),
    ),
  );
}
function ledgerRows(j) {
  return [
    [
      "ID",
      "Date",
      "Branch",
      "Event",
      "Cash flow",
      "Principal change",
      "Interest",
    ],
    j.map((e) => [
      "entry:" + e.id,
      e.id,
      fmt(e.date),
      loan(e.loan).branch,
      e.kind,
      money(e.cash),
      money(e.principal),
      money(e.interest),
    ]),
  ];
}
function entry(id) {
  const e = journal().find((x) => x.id === id),
    l = loan(e.loan);
  let postings = [
    ["Cash", e.cash],
    ["Principal receivable", -e.principal],
    ["Interest income", -e.interest],
    ["Waiver expense", e.kind === "Waiver" ? e.principal : 0],
  ];
  show(
    e.kind + " · " + id,
    mini([
      ["Method", e.mode || "Unrecorded"],
      ["Date", fmt(e.date)],
      ["Customer", borrower(l).name],
      ["Reference", e.ref || e.id],
      ["Reason", e.reason || "—"],
    ]) +
      table(
        ["Account", "Debit", "Credit"],
        postings
          .filter((x) => x[1])
          .map(([a, v]) => [
            "",
            a,
            v > 0 ? money(v) : "—",
            v < 0 ? money(-v) : "—",
          ]),
      ) +
      line(
        btn("View loan", "loan:" + l.id),
        admin() &&
          e.kind === "EMI" &&
          e.prev !== undefined &&
          id === l.id + "-" + l.entries.length
          ? btn("Reverse EMI", "reverse:" + l.id, "undo", "danger")
          : "",
      ),
  );
}
const target = (b) => db.targets[b.branch] || 400000;
function performances() {
  const j = journal(),
    m = period || today.slice(0, 7);
  return branches
    .map((b) => {
      let ls = funded().filter((l) => l.branch === b.branch),
        s = summary(ls),
        received = sum(
          j.filter(
            (x) =>
              loan(x.loan).branch === b.branch &&
              x.date.startsWith(m) &&
              x.kind !== "Disbursement",
          ),
          (x) => x.cash,
        );
      return { b, s, received, ratio: received / target(b) };
    })
    .sort((a, b) => b.ratio - a.ratio);
}
function managementAlerts() {
  let low = performances().filter((x) => 100 * x.ratio < db.goal),
    delayed = cases().filter(
      (l) => l.deal.state === "Pending" && diff(l.deal.date) > 7,
    );
  return line(
    btn(
      low.length + " branches below " + db.goal + "%",
      "go:Performance",
      "chart-column",
    ),
    btn(delayed.length + " requests over 7 days", "go:Settlements", "clock"),
    btn(
      "Reconciliation " + money(summary(funded()).diff),
      "go:Finance",
      "book-open",
    ),
  );
}
function performancePage() {
  let s = summary(funded()),
    f = flows(13),
    m = period || today.slice(0, 7),
    a = performances(),
    under = a.filter((x) => 100 * x.ratio < db.goal),
    amt = sum(a, (x) => x.received),
    prev = f.b[f.periods.indexOf(m) - 1],
    growth = prev ? pct(f.b[f.periods.indexOf(m)] - prev, prev) : "—";
  return wrap(
    line(
      select("Reporting month", "opMonth", f.periods, m),
      admin() ? btn("Set targets", "goals", "settings") : "",
      btn("Excel", "download:Performance:xlsx", "download"),
    ),
    tiles([
      ["Monthly receipts", money(amt)],
      ["Target achieved", pct(amt, sum(branches, target))],
      ["EMI growth vs prior month", growth],
      ["Branches below " + db.goal + "%", under.length],
    ]),
    card(
      "Branch and officer rankings",
      table(...extraReport("Performance")) +
        "<p>Sample portfolio owners ranked by monthly receipts against current targets. " +
        (under.length
          ? "Below threshold: " + under.map((x) => x.b.branch).join(", ")
          : "All branches met the threshold.") +
        "</p>",
    ),
    card("Receipt outlook", outlook()),
    card(
      "Portfolio health today",
      mini([
        ["EMI due to date", money(s.due)],
        ["Applied to due EMIs", money(s.applied)],
        ["Collection efficiency", s.eff],
        ["Principal over 30 days late / total", pct(s.par, s.pending)],
      ]) +
        "<p>Efficiency excludes future dues and accounts on approved settlement plans. The risk ratio counts the full principal of accounts over 30 days late.</p>" +
        table(...extraReport("Ageing")),
    ),
  );
}
function outlook() {
  let f = flows(13),
    avg = sum(f.b.slice(-4, -1), (x) => x) / 3;
  return (
    mini([
      ["Next month estimate", money(avg)],
      ["Last complete month", money(f.b.at(-2))],
      ["Previous complete month", money(f.b.at(-3))],
      ["Current month to date", money(f.b.at(-1))],
    ]) +
    "<p>Simple forecast based on the last three complete calendar months of net EMI receipts. Excludes settlements and does not change with the ranking filter.</p>"
  );
}
function goals() {
  if (!admin()) return;
  form(
    "Monthly collection targets",
    amountField("Alert below (%)", "goal", db.goal, 100) +
      branches
        .map((b, i) => amountField(b.branch + " (₹)", "b" + i, target(b)))
        .join(""),
    "Save targets",
    (d) => {
      db.goal = +d.goal;
      branches.forEach((b, i) => (db.targets[b.branch] = +d["b" + i]));
      return save("Collection targets updated");
    },
  );
}
function extraReport(p) {
  if (p === "Settlements")
    return [
      ["Loan", "Customer", "Status", "Proposed", "Waiver", "Received", "Due"],
      cases().map((l) => {
        let d = l.deal;
        return [
          "deal:" + l.id,
          l.id,
          esc(borrower(l).name),
          d.state,
          money(d.amount),
          money(d.waiver),
          money(d.received),
          d.state === "Approved" ? money(d.amount - d.received) : "—",
        ];
      }),
    ];
  if (p === "Geography")
    return [
      [
        "Zone",
        "Region",
        "State",
        "District",
        "Branch",
        "Funded",
        "Receipts",
        "Overdue",
      ],
      current().map((b) => {
        let s = summary(funded().filter((l) => l.branch === b.branch));
        return [
          "area:branch:" + b.branch,
          ...levels.map((k) => b[k]),
          money(s.out),
          money(s.receipts),
          money(s.late),
        ];
      }),
    ];
  if (p === "Finance") return ledgerRows(journal());
  if (p === "Performance")
    return [
      [
        "Month",
        "Officer",
        "Branch",
        "Target",
        "Receipts",
        "Achievement",
        "EMI efficiency today",
      ],
      performances().map(({ b, s, received }) => [
        "officer:" + b.branch,
        period || today.slice(0, 7),
        b.owner,
        b.branch,
        money(target(b)),
        money(received),
        pct(received, target(b)),
        s.eff,
      ]),
    ];
  if (p === "Ageing")
    return [
      ["Days overdue", "Accounts", "Overdue EMI", "Principal exposed"],
      [
        [1, 30],
        [31, 60],
        [61, 90],
        [91, Infinity],
      ].map(([a, b]) => {
        let ls = overdue().filter(
          (l) => stats(l).days >= a && stats(l).days <= b,
        );
        return [
          "",
          a === 91 ? "91+" : a + "–" + b,
          ls.length,
          money(sum(ls, (l) => stats(l).overdue)),
          money(sum(ls, (l) => stats(l).pending)),
        ];
      }),
    ];
  if (p === "Audit")
    return [
      ["Time (IST)", "User", "Role", "Activity", "Screen"],
      db.audit.map((r) => ["", ...r.map(esc)]),
    ];
}
function csvFile(name, data) {
  const csv = data
    .map((row) =>
      row
        .map(
          (x) =>
            '"' +
            (/^[=+@\-\t\r]/.test(String(x)) ? "'" : "") +
            String(x).replaceAll('"', '""') +
            '"',
        )
        .join(","),
    )
    .join("\r\n");
  let a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob(["\ufeff", csv], { type: "text/csv" }));
  a.download = name + ".csv";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  modal.close();
}
const headers = [
  "Name",
  "Phone",
  "Email",
  "City",
  "Branch",
  "Product",
  "Amount",
  "Rate",
  "Months",
];
function importPage() {
  return wrap(
    card(
      "Customer and loan import",
      "<p>Import up to 500 fictional customers with one draft loan each. Use the first sheet, keep the template headers and enter amounts in whole rupees. No money is disbursed.</p>" +
        line(
          btn("CSV template", "template", "download"),
          admin()
            ? '<label class="drop">Choose or drop a CSV or XLSX file<input id="batchFile" type="file" accept=".csv,.xlsx"></label>'
            : "<p>Only Admin can import records.</p>",
        ) +
        "<p>Branches • " +
        branches.map((b) => b.branch).join(", ") +
        '</p><div id="batchPreview"></div>',
    ),
    card(
      "Previous imports",
      table(
        ["Date", "File", "Drafts"],
        db.imports.map((x) => ["", fmt(x.date), esc(x.name), x.count]),
      ),
    ),
  );
}
function validateRows(rows) {
  if (!rows.length || rows.shift().join("|") !== headers.join("|"))
    throw Error("Use the exact column headings in the template.");
  if (!rows.length || rows.length > 500)
    throw Error("Select a file with 1–500 rows.");
  let phones = new Set(db.customers.map((c) => c.phone)),
    emails = new Set(db.customers.map((c) => c.email.toLowerCase()));
  return rows.map((r, i) => {
    let [name, phone, email, city, branch, product, amount, rate, term] =
        headers.map((_, k) => String(r[k] ?? "").trim()),
      errors = [];
    if (
      !name ||
      !city ||
      [name, city, email].some((x) => x.length > 95 || /^[=+@-]/.test(x))
    )
      errors.push("Check name, city or email");
    if (!/^\d{10}$/.test(phone) || !/^\S+@\S+\.\S+$/.test(email))
      errors.push("Invalid phone or email");
    if (phones.has(phone) || emails.has(email.toLowerCase()))
      errors.push("Duplicate phone or email");
    phones.add(phone);
    emails.add(email.toLowerCase());
    if (
      !branches.some((b) => b.branch === branch) ||
      !products.includes(product)
    )
      errors.push("Unknown branch or product");
    if (
      !/^\d+$/.test(amount) ||
      +amount < 1000 ||
      +amount > 100000000 ||
      !/^\d+(\.\d{1,2})?$/.test(rate) ||
      +rate > 40 ||
      !/^\d+$/.test(term) ||
      +term < 1 ||
      +term > 120
    )
      errors.push("Check loan terms");
    return {
      customer: { name, phone, email, city, branch },
      loan: { amount: +amount, rate: +rate, product, term: +term, branch },
      errors,
    };
  });
}
async function previewFile(file) {
  const panel = $("#batchPreview");
  panel.textContent = "Reading…";
  try {
    if (!file || file.size > 2e6 || !/\.(csv|xlsx)$/i.test(file.name))
      throw Error("Select a CSV or XLSX under 2 MB.");
    await loadScript("xlsx.full.min.js", "XLSX");
    const bytes = await file.arrayBuffer();
    const book = XLSX.read(bytes, { type: "array", raw: true, sheetRows: 502 }),
      rows = XLSX.utils.sheet_to_json(book.Sheets[book.SheetNames[0]], {
        header: 1,
        defval: "",
        blankrows: false,
      });
    let data = validateRows(rows),
      bad = data.filter((r) => r.errors.length).length;
    panel.innerHTML =
      "<p>" +
      data.length +
      " records · " +
      bad +
      " invalid. " +
      (bad ? "Correct all errors and upload again." : "Review before saving.") +
      "</p>" +
      table(
        ["Row", "Customer", "Branch", "Product", "Amount", "Check"],
        data.map(({ customer: c, loan: l, errors }, i) => [
          "",
          i + 2,
          esc(c.name),
          esc(c.branch),
          esc(l.product),
          money(l.amount),
          errors.join(", ") || "Valid",
        ]),
      ) +
      (bad
        ? ""
        : '<button class="primary" id="commit">Approve and import ' +
          data.length +
          " records</button>");
    if (!bad)
      panel.querySelector("#commit").onclick = () => {
        if (!admin() || locked || !panel.isConnected) return;
        for (let r of data) {
          let c = {
            ...r.customer,
            id: "C" + (1201 + db.customers.length),
            created: today,
          };
          db.customers.unshift(c);
          db.loans.unshift({
            ...r.loan,
            customer: c.id,
            id: "LN-" + (2401 + db.loans.length),
            created: today,
            start: null,
            status: "Draft",
            payments: [],
          });
        }
        db.imports.unshift({
          date: today,
          name: file.name,
          count: data.length,
        });
        return save("Imported " + data.length + " draft loans");
      };
  } catch (e) {
    panel.textContent = e.message;
  }
}
const extraPages = {
  Geography: geography,
  Finance: finance,
  Settlements: settlements,
  Performance: performancePage,
  Import: importPage,
  Audit: () =>
    wrap(
      card(
        "Activity history",
        "<p>Workspace changes since the upgrade. All times are in India Standard Time.</p>" +
          table(...extraReport("Audit")),
      ),
    ),
};
const original = Object.keys(nav),
  customReports = [
    "Geography",
    "Finance",
    "Settlements",
    "Performance",
    "Ageing",
    "Audit",
  ];
Object.assign(nav, {
  Geography: "map",
  Finance: "book-open",
  Settlements: "handshake",
  Performance: "chart-column",
  Import: "upload",
  Audit: "history",
  Ageing: "clock",
});
const menuItems = () =>
  role === "Customer"
    ? ["Customer portal"]
    : [
        "Overview",
        "Geography",
        "Studio",
        "Planner",
        "Customer portal",
        "Business",
        "Performance",
        "Customers",
        "Loans",
        "Documents",
        "Repayments",
        "Collections",
        "Settlements",
        "Tasks",
        "Finance",
        "Risk alerts",
        "Reports",
        "Import",
        ...(admin() ? ["Audit"] : []),
        "Insights", "Collection desk", "Early warnings", "Command centre", "Review centre", "Field desk", "Report builder",
      ];
const reportNames = () => [
  ...Object.keys(advancedReports),
  ...original.slice(1, -1),
  ...customReports.filter((x) => x !== "Audit" || admin()),
];
Object.assign(handlers, {
  payment,
  reverse,
  area,
  deal,
  decide,
  goals,
  entry,
  officer: (b) => {
    focusGeo = { branch: b };
    go("Geography");
  },
  geoLoans: () =>
    show(
      "Funded loans",
      table(loanHead, loanRows(scope().filter((l) => l.start))),
      true,
    ),
  newDeal: () =>
    form(
      "New settlement",
      select(
        "Active loan",
        "id",
        options(
          active().filter(
            (l) => !l.partial && (!l.deal || l.deal.state === "Rejected"),
          ),
        ),
      ),
      "Continue",
      (d) => deal(d.id),
    ),
  moreBook: () => {
    bookLimit += 80;
    render();
  },
  clearBook: () => {
    bookQuery = "";
    render();
  },
  findEntry: () =>
    form(
      "Find transactions",
      field("Loan, reference, date or event", "search", bookQuery),
      "Search",
      (d) => {
        bookQuery = d.search;
        bookLimit = 40;
        modal.close();
        render();
      },
    ),
  template: () =>
    csvFile("IntelliFinance-Template", [
      headers,
      [
        "Demo Customer",
        "0000034567",
        "fictional@example.com",
        "New Delhi",
        "New Delhi",
        "Business",
        180000,
        12.5,
        12,
      ],
    ]),
});
document.addEventListener("change", (e) => {
  let { name, value } = e.target;
  if (name?.startsWith("geo")) {
    let k = name.slice(3);
    for (let x of levels.slice(levels.indexOf(k))) delete focusGeo[x];
    if (value !== "*") focusGeo[k] = value;
    render();
  }
  if (name === "opMonth") {
    period = value;
    render();
  }
  if (e.target.id === "batchFile" && admin()) previewFile(e.target.files[0]);
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && e.target.matches(".india path[data-act]"))
    handlers.area("state", e.target.getAttribute("aria-label"));
});
