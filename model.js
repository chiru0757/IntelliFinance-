"use strict";
const today = new Date().toLocaleDateString("sv-SE", {
    timeZone: "Asia/Kolkata",
  }),
  products = ["Business", "Personal", "Vehicle", "Housing"],
  checklist = ["Identity proof", "Income proof"],
  staff = ["Asha Rao", "Meera Nair", "Rohit Rao"];
const dateOf = (d) => new Date(d + "T00:00Z"),
  iso = (d) => d.toISOString().slice(0, 10),
  day = (d, n) => iso(new Date(+dateOf(d) + 86400000 * n)),
  diff = (d, e = today) => Math.round((dateOf(e) - dateOf(d)) / 86400000);
function month(d, n) {
  let t = dateOf(d);
  const k = t.getUTCDate();
  t.setUTCDate(1);
  t.setUTCMonth(t.getUTCMonth() + n + 1);
  t.setUTCDate(0);
  t.setUTCDate(Math.min(k, t.getUTCDate()));
  return iso(t);
}
const formats = [false, true].map(
  (year) =>
    new Intl.DateTimeFormat("en-GB", {
      day: "2-digit",
      month: "short",
      year: year ? "numeric" : undefined,
      timeZone: "UTC",
    }),
);
const fmt = (d, year = true) => (d ? formats[+!!year].format(dateOf(d)) : "—");
const money = (x) => "₹" + Math.round(x).toLocaleString("en-IN"),
  compact = (x) =>
    x >= 1e7
      ? "₹" + +(x / 1e7).toFixed(2) + " Cr"
      : x >= 1e5
        ? "₹" + +(x / 1e5).toFixed(2) + " L"
        : money(x);
const sum = (arr, f) => arr.reduce((s, x) => s + f(x), 0);
const planCache = new WeakMap();
function schedule(l) {
  let key = [
    l.amount,
    l.term,
    l.rate,
    l.start,
    l.payments.length,
    l.payments.at(-1),
  ].join("/");
  const cached = planCache.get(l);
  if (cached?.key === key) return cached.plan;
  const plan = buildSchedule(l);
  planCache.set(l, { key, plan });
  return plan;
}
function buildSchedule(l) {
  const r = l.rate / 1200,
    emi = Math.round(
      r ? (l.amount * r) / (1 - (1 + r) ** -l.term) : l.amount / l.term,
    );
  let balance = l.amount;
  return Array.from({ length: l.term }, (_, i) => {
    const interest = Math.round(balance * r),
      principal =
        i === l.term - 1 ? balance : Math.min(balance, emi - interest);
    balance -= principal;
    return {
      due: month(l.start || today, i + 1),
      interest,
      principal,
      balance,
      total: interest + principal,
      paid: l.payments[i] || null,
    };
  });
}
function seed() {
  let db = { customers: [], loans: [], tasks: [], files: [], notes: [] };
  let names =
      "Aarav Priya Rohan Neha Vikram Ananya Arjun Sneha Kavya Rahul Nisha Varun Diya Sanjay Lakshmi Isha Manoj Shreya Dev Ajay Anil".split(
        " ",
      ),
    last =
      "Sharma Nair Kumar Rao Patel Iyer Reddy Singh Gowda Joshi Shetty Das".split(
        " ",
      );
  let i = 0;
  for (let m = 17; m >= 0; m--) {
    const count = [7, 5, 8, 6, 9, 5, 8, 6, 4, 7, 5, 8, 4, 7, 5, 6, 5, 7][m];
    for (let j = count - 1; j >= 0; j--) {
      let id = ++i,
        date = day(month(today, -m), -j * 3);
      let c = {
        id: "C" + (1200 + id),
        name:
          names[(id * 5) % 21] + " " + last[Math.floor(id / 21) * 2 + (id % 2)],
        city:
          id % 7 === 0
            ? ["New Delhi", "Kolkata", "Ahmedabad"][id % 3]
            : ["Bengaluru", "Mysuru", "Pune", "Chennai", "Hyderabad"][id % 5],
        phone: "000000" + (1000 + id),
        email: "demo" + id + "@example.com",
        created: date,
      };
      if (m === 0)
        c.name = [
          "Ananya Rao",
          "Arjun Mehta",
          "Priya Sharma",
          "Vikram Nair",
          "Sanjay Reddy",
          "Riya Shah",
          "Ravi Gupta",
        ][j];
      db.customers.unshift(c);
      let status =
        m === 0
          ? [
              "In review",
              "Active",
              "Approved",
              "Active",
              "Draft",
              "In review",
              "Active",
            ][j]
          : id % 19 === 0
            ? "Declined"
            : id % 13 === 0
              ? "In review"
              : "Active";
      let l = {
        id: "LN-" + (2400 + id),
        customer: c.id,
        product: products[((id * 7) % 13) % 4],
        amount: (10 + ((id * 17) % 41)) * 10000,
        rate: 10.5 + (id % 6),
        term: [12, 24, 36, 24][id % 4],
        status,
        created: date,
        start: status === "Active" ? date : null,
        payments: [],
      };
      if (status === "Approved")
        l.review = {
          result: "Ready for decision",
          notes: "Sample review completed.",
        };
      if (l.start) {
        let due = schedule(l).filter((x) => x.due <= today),
          miss = id % 9 === 0 ? 1 + (id % 3) : id % 17 === 0 ? 2 : 0;
        l.payments = due
          .slice(0, Math.max(0, due.length - miss))
          .map((x) => x.due);
        if (l.payments.length === l.term) l.status = "Closed";
      }
      db.loans.unshift(l);
      if (status !== "Draft")
        for (let kind of checklist) {
          if (status === "In review" && kind === checklist[1]) continue;
          db.files.push({
            loan: l.id,
            kind,
            name: "Sample record",
            status: status === "In review" ? "Pending" : "Verified",
            text: c.name,
            created: date,
          });
        }
    }
  }
  for (let [i, l] of db.loans
    .filter(
      (l) =>
        l.status === "In review" ||
        (l.start && schedule(l).some((x) => !x.paid && x.due < today)),
    )
    .entries()) {
    db.tasks.push({
      id: "T" + (1000 + i),
      loan: l.id,
      title: l.start ? "Follow up on overdue EMI" : "Review income proof",
      owner: staff[i % 3],
      date: day(today, (i % 6) - 1),
      done: false,
    });
  }
  return db;
}
let db,
  role = null,
  username = null,
  version = 0;
const customer = (id) => db.customers.find((c) => c.id === id),
  loan = (id) => db.loans.find((l) => l.id === id),
  borrower = (l) => customer(l.customer),
  doc = (l, k) => db.files.find((f) => f.loan === l.id && f.kind === k);
const active = () => db.loans.filter((l) => l.status === "Active"),
  funded = () => db.loans.filter((l) => l.start);
function stats(l) {
  let plan = schedule(l),
    unpaid = l.status === "Settled" ? [] : plan.filter((x) => !x.paid),
    late = unpaid.filter((x) => x.due < today);
  return {
    plan,
    next: l.deal?.state === "Approved" ? null : unpaid[0],
    pending:
      sum(unpaid, (x) => x.principal) -
      Math.max(0, (l.partial || 0) - (unpaid[0]?.interest || 0)) -
      (l.status === "Settled" ? 0 : l.deal?.received || 0),
    overdue:
      l.deal?.state === "Approved"
        ? 0
        : sum(late, (x) => x.total) - (late.length ? l.partial || 0 : 0),
    days:
      l.deal?.state === "Approved" ? 0 : late.length ? diff(late[0].due) : 0,
    late: l.deal?.state === "Approved" ? 0 : late.length,
  };
}
function overdue() {
  return active()
    .filter((l) => stats(l).late)
    .sort((a, b) => stats(b).days - stats(a).days);
}
function risk() {
  let alerts = overdue().map((l) => ({
    l,
    reason: stats(l).days + " days overdue",
    type: "Repayment",
  }));
  for (let l of db.loans) {
    if (l.status === "In review" && diff(l.created) > 7)
      alerts.push({
        l,
        reason: "Review open for " + diff(l.created) + " days",
        type: "Application",
      });
    if (checklist.some((k) => doc(l, k)?.status === "Mismatch"))
      alerts.push({ l, reason: "Document details differ", type: "Document" });
  }
  return alerts;
}
function flows(n) {
  let periods = Array.from({ length: n }, (_, i) =>
    month(today.slice(0, 8) + "01", i - n + 1).slice(0, 7),
  );
  let a = periods.map(() => 0),
    b = a.slice();
  for (let l of funded()) {
    let i = periods.indexOf(l.start.slice(0, 7));
    if (i >= 0) a[i] += l.amount;
    for (let x of l.entries || [])
      if (x.kind.includes("EMI")) {
        i = periods.indexOf(x.date.slice(0, 7));
        if (i >= 0) b[i] += x.cash;
      }
  }
  return { periods, a, b };
}
