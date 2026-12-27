"use strict";
const $ = (s) => document.querySelector(s),
  shell = $("#shell"),
  modal = $("#modal");
const esc = (x) =>
  String(x ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const icon = (name, size = 19) =>
  '<i data-lucide="' +
  name +
  '" width="' +
  size +
  '" height="' +
  size +
  '"></i>';
const icons = () => lucide.createIcons({ attrs: { "stroke-width": 1.8 } });
const btn = (label, act, ic = "", cls = "") =>
  '<button class="' +
  cls +
  '" data-act="' +
  act +
  '" aria-label="' +
  esc(label || ic) +
  '">' +
  (ic ? icon(ic, 17) : "") +
  (label ? "<span>" + esc(label) + "</span>" : "") +
  "</button>";
const tag = (s) =>
  '<span class="tag ' + s.replaceAll(" ", "") + '">' + esc(s) + "</span>";
const avatar = (name) =>
  '<span class="avatar v' +
  ((name.charCodeAt(0) + name.charCodeAt(2)) % 5) +
  '">' +
  esc(
    name
      .split(" ")
      .map((n) => n[0])
      .slice(0, 2)
      .join(""),
  ) +
  "</span>";
const person = (c) =>
  '<div class="person">' + avatar(c.name) + "<b>" + esc(c.name) + "</b></div>";
const nav = {
  Overview: "layout-dashboard",
  Customers: "users",
  Loans: "landmark",
  Documents: "files",
  Repayments: "calendar-days",
  Collections: "wallet",
  "Risk alerts": "shield-alert",
  Tasks: "list-checks",
  Reports: "chart-no-axes-combined",
};
const colors = ["#ad91ff", "#46e2d6", "#64a6ff", "#ffc37d"];
let page = "Overview",
  filter = "",
  query = "",
  limit = 12,
  range = 12;
const headerAction = {
  Customers: ["New customer", "customer"],
  Loans: ["New loan", "newloan"],
  Documents: ["Upload document", "pickdoc"],
  Tasks: ["New task", "task"],
  Repayments: ["Record payment", "pickpay"],
  Collections: ["New task", "task"],
};
function go(p, f = "") {
  page = p;
  filter = f;
  query = "";
  limit = 12;
  modal.close();
  render();
  window.scrollTo(0, 0);
}
function render() {
  let scroll = $("aside")?.scrollTop || 0;
  const alerts = risk(),
    action = headerAction[page];
  shell.innerHTML =
    '<div id="veil" data-act="menu"></div><aside><div class="brand"><img src="mark.svg" alt="">IntelliFinance</div><nav>' +
    menuItems()
      .map(
        (p, i) =>
          ([0, 7, 14].includes(i)
            ? '<div class="cap">' +
              (i === 7 ? "Lending" : i ? "Management" : "Insights") +
              "</div>"
            : "") +
          '<button class="nav ' +
          (p === page ? "selected" : "") +
          '" data-act="go:' +
          p +
          '">' +
          icon(nav[p], 20) +
          p +
          (p === "Risk alerts" && alerts.length
            ? "<small>" + alerts.length + "</small>"
            : "") +
          "</button>",
      )
      .join("") +
    '</nav><div class="sideEnd">' +
    btn("Settings", "settings", "settings-2", "nav") +
    btn("Sign out", "logout", "log-out", "nav") +
    '<div class="demo">' +
    icon("database", 17) +
    (cloud ? "<div>Cloud workspace<small>" : "<div>Demo workspace<small>") +
    "Sample data" +
    "</small></div></div></div></aside>" +
    "<main><header>" +
    btn("", "menu", "menu", "mobile") +
    btn("", "collapse", "panel-left", "collapse") +
    btn("Ask", "ask", "sparkles", "ask") +
    '<button class="search" data-act="search">' +
    icon("search", 18) +
    '<span>Search customers, loans...</span><kbd>Ctrl K</kbd></button><div class="spacer"></div><div class="date">' +
    icon("calendar-days", 17) +
    fmt(today) +
    "</div>" +
    btn("", "present", "maximize", "present") +
    '<button aria-label="Notifications" class="bell" data-act="notifications">' +
    icon("bell", 20) +
    (alerts.length ? "<em></em>" : "") +
    '</button><button class="profile" data-act="settings">' +
    avatar(username) +
    "<span>" +
    esc(username) +
    "<small>" +
    role +
    "</small></span>" +
    icon("chevron-down", 15) +
    "</button></header>" +
    '<div class="content"><div class="title"><h1>' +
    (page === "Overview" ? "National overview" : page) +
    '</h1><div class="row">' +
    (page === "Overview" || page === "Reports"
      ? btn("Export", "export", "download", "export")
      : "") +
    (page === "Overview"
      ? btn("New loan", "newloan", "plus", "primary")
      : action
        ? btn(
            action[0],
            action[1],
            action[1] === "pickdoc" ? "upload" : "plus",
            "primary",
          )
        : "") +
    "</div></div>" +
    (page === "Overview"
      ? overview()
      : page === "Reports"
        ? reports()
        : extraPages[page]
          ? extraPages[page]()
          : (page === "Risk alerts" ? managementAlerts() : "") + listPage()) +
    "</div></main>";
  decorate();
  glassDashboard();
  $("aside").scrollTop = scroll;
  icons();
}
function path(v, w, h, max, top = 0) {
  let pts = v.map((value, i) => [
    (i * w) / (v.length - 1),
    top + h - (value * h) / (max || 1),
  ]);
  return pts
    .map(([x, y], i) => {
      if (!i) return "M0 " + y;
      let [u, b] = pts[i - 1],
        d = (x - u) * 0.44;
      return (
        "C" + (u + d) + " " + b + " " + (x - d) + " " + y + " " + x + " " + y
      );
    })
    .join(" ");
}
function series(v, w, h, max, id, c, small = false) {
  let d = path(v, w, h, max, 4);
  return (
    '<defs><linearGradient id="g' +
    id +
    '" x2="0" y2="1"><stop stop-color="' +
    c +
    '" stop-opacity=".32"/><stop offset="1" stop-color="' +
    c +
    '" stop-opacity="0"/></linearGradient></defs><path fill="url(#g' +
    id +
    ')" d="' +
    d +
    " L" +
    w +
    " " +
    (h + 8) +
    'H0Z"/><path d="' +
    d +
    '" fill="none" stroke="' +
    c +
    '" stroke-width="' +
    (small ? 1.9 : 2.8) +
    '" vector-effect="non-scaling-stroke" stroke-linejoin="round" stroke-linecap="round"/>'
  );
}
function overview() {
  let a = active(),
    o = overdue(),
    flow = flows(12),
    collections = sum(
      journal().filter((e) => e.kind.includes("EMI")),
      (e) => e.cash,
    );
  let metrics = [
    [
      "Total disbursed",
      "banknote",
      sum(funded(), (l) => l.amount),
      funded().length + " funded loans",
      flow.a,
      "Loans",
    ],
    [
      "Active loans",
      "layers-3",
      a.length,
      db.customers.length + " customers",
      flow.periods.map(
        (m) =>
          funded().filter(
            (l) =>
              l.start.slice(0, 7) <= m &&
              (l.status === "Active" ||
                (l.deal?.closed || l.payments.at(-1) || today).slice(0, 7) > m),
          ).length,
      ),
      "Loans:Active",
    ],
    [
      "EMI collected",
      "wallet",
      collections,
      "Includes partial EMIs",
      flow.b,
      "Repayments",
    ],
    [
      "Overdue amount",
      "clock-3",
      sum(o, (l) => stats(l).overdue),
      o.length + " accounts",
      flow.periods.map((m) =>
        sum(o, (l) =>
          sum(
            stats(l).plan.filter(
              (x) => !x.paid && x.due < today && x.due.slice(0, 7) === m,
            ),
            (x) => x.total,
          ),
        ),
      ),
      "Collections",
    ],
  ];
  return (
    quickLinks() +
    '<section class="metrics">' +
    metrics
      .map(([label, ic, n, s, v, p], i) => {
        let c = [colors[0], colors[2], colors[1], "#ff91ae"][i];
        let values = v.slice(-9),
          low = Math.min(...values) * 0.8;
        return (
          '<button class="glass metric" style="--accent:' +
          c +
          '" data-act="go:' +
          p +
          '" title="' +
          label +
          " · " +
          (i === 1 ? n : money(n)) +
          '"><div class="row"><i class="tile">' +
          icon(ic, 19) +
          "</i>" +
          label +
          "</div><strong>" +
          (i === 1 ? n : compact(n)) +
          "</strong><small>" +
          s +
          '</small><svg class="spark" viewBox="0 0 100 45" preserveAspectRatio="none">' +
          series(
            values.map((v) => v - low),
            100,
            32,
            Math.max(...values) - low,
            i,
            c,
            true,
          ) +
          "</svg></button>"
        );
      })
      .join("") +
    '</section><div class="panels"><section class="glass trend">' +
    trend() +
    "</section>" +
    donut() +
    "</div>" +
    pulse() +
    '<section class="glass recent"><div class="sectiontitle"><h2>Recent applications</h2>' +
    btn("View all", "go:Loans", "", "link") +
    "</div>" +
    table(loanHead, loanRows(db.loans.slice(0, 5))) +
    "</section>"
  );
}
function dot(i) {
  return '<i class="dot" style="--dot:' + colors[i] + '"></i>';
}
function trend() {
  let { a, b, periods } = flows(range),
    max = Math.max(400000, Math.ceil(Math.max(...a, ...b) / 400000) * 400000);
  return (
    '<div class="sectiontitle"><h2>Loan activity</h2><select aria-label="Chart period" id="range">' +
    [6, 12, 18]
      .map(
        (n) =>
          '<option value="' +
          n +
          '" ' +
          (range === n ? "selected" : "") +
          ">Last " +
          n +
          " months</option>",
      )
      .join("") +
    '</select></div><div class="legend">' +
    dot(0) +
    "Disbursed " +
    dot(1) +
    'Collected</div><div class="plot">' +
    Array.from(
      { length: 5 },
      (_, i) =>
        '<div class="grid" style="top:' +
        i * 25 +
        '%"><span>' +
        (i === 4 ? "₹0" : "₹" + ((4 - i) * max) / 400000 + "L") +
        "</span></div>",
    ).join("") +
    '<svg viewBox="0 0 640 190" preserveAspectRatio="none">' +
    series(a, 640, 182, max, "dis", colors[0]) +
    series(b, 640, 182, max, "col", colors[1]) +
    "</svg>" +
    periods
      .map(
        (m, i) =>
          '<div class="hoverbar" style="left:' +
          (i * 100) / (range - 1) +
          "%;width:" +
          100 / (range - 1) +
          '%"><small>' +
          ((range === 18 && i % 2 === 1) ||
          (range === 12 && i % 2 === 1 && innerWidth < 520)
            ? ""
            : fmt(m + "-01", false).slice(3)) +
          '</small><div class="tip" style="' +
          (i >= range / 2 ? "right" : "left") +
          ':45%"><b>' +
          fmt(m + "-01").slice(3) +
          "</b><br>Disbursed " +
          money(a[i]) +
          "<br>Collected " +
          money(b[i]) +
          "</div></div>",
      )
      .join("") +
    "</div>"
  );
}
function donut() {
  let a = active(),
    total = a.length,
    parts = products.map((p) => a.filter((l) => l.product === p).length),
    offset = 0;
  return (
    '<section class="glass portfolio"><div class="sectiontitle"><h2>Loan portfolio</h2>' +
    btn("", "breakdown", "info", "info") +
    '</div><div class="split"><div class="ring"><svg viewBox="0 0 140 140"><circle cx="70" cy="70" r="58" fill="none" stroke="#ffffff10" stroke-width="17"/>' +
    parts
      .map((n, i) => {
        let len = (n / (total || 1)) * 100,
          html =
            '<circle pathLength="100" transform="rotate(-90 70 70)" cx="70" cy="70" r="58" fill="none" stroke="' +
            colors[i] +
            '" stroke-width="17" stroke-dasharray="' +
            Math.max(0, len - 0.84) +
            ' 100" stroke-dashoffset="-' +
            offset +
            '"><title>' +
            products[i] +
            " · " +
            n +
            "</title></circle>";
        offset += len;
        return html;
      })
      .join("") +
    "</svg><div><strong>" +
    total +
    '</strong><small>Active loans</small></div></div><div class="parts">' +
    parts
      .map(
        (n, i) =>
          '<button data-act="go:Loans:' +
          products[i] +
          '">' +
          dot(i) +
          products[i] +
          "<b>" +
          n +
          "</b></button>",
      )
      .join("") +
    "</div></div></section>"
  );
}
const loanHead = [
  "Applicant",
  "Loan ID",
  "Loan type",
  "Amount",
  "Applied on",
  "Status",
];
const loanRows = (arr) =>
  arr.map((l) => [
    "loan:" + l.id,
    person(borrower(l)),
    l.id,
    l.product,
    money(l.amount),
    fmt(l.created),
    tag(l.status),
  ]);
function table(head, rows) {
  return (
    '<div class="scroll"><table><thead><tr>' +
    head.map((h) => "<th>" + h + "</th>").join("") +
    "</tr></thead><tbody>" +
    rows
      .map(
        ([act, ...row]) =>
          "<tr " +
          (act ? 'tabindex="0" data-act="' + act + '"' : "") +
          ">" +
          row.map((x) => "<td>" + x + "</td>").join("") +
          "</tr>",
      )
      .join("") +
    "</tbody></table></div>" +
    (!rows.length ? '<p class="empty">No matching records</p>' : "")
  );
}
function dataset(p) {
  if (customReports.includes(p)) return extraReport(p);
  let ls = db.loans;
  switch (p) {
    case "Loans":
      return [
        loanHead,
        loanRows(ls),
        [
          "Draft",
          "In review",
          "Approved",
          "Active",
          "Declined",
          "Closed",
          "Settled",
          ...products,
        ],
      ];
    case "Customers":
      return [
        ["Customer", "Customer ID", "Phone", "City", "Loans", "Registered"],
        db.customers.map((c) => [
          "customer:" + c.id,
          person(c),
          c.id,
          esc(c.phone),
          esc(c.city),
          ls.filter((l) => l.customer === c.id).length,
          fmt(c.created),
        ]),
      ];
    case "Repayments":
      return [
        [
          "Borrower",
          "Loan ID",
          "Next amount",
          "Due date",
          "Principal left",
          "Status",
        ],
        funded().map((l) => {
          let s = stats(l);
          return [
            "loan:" + l.id,
            person(borrower(l)),
            l.id,
            money(
              l.deal?.state === "Approved"
                ? l.deal.amount - l.deal.received
                : (s.next?.total || 0) - (l.partial || 0),
            ),
            fmt(s.next?.due),
            money(s.pending),
            tag(
              l.deal?.state === "Approved"
                ? "Settlement"
                : l.status === "Settled"
                  ? "Settled"
                  : s.late
                    ? "Overdue"
                    : s.next
                      ? "Scheduled"
                      : "Closed",
            ),
          ];
        }),
        ["Overdue", "Scheduled", "Closed", "Settlement", "Settled"],
      ];
    case "Collections":
      return [
        [
          "Borrower",
          "Loan ID",
          "Overdue",
          "Days late",
          "Last follow-up",
          "Open tasks",
        ],
        overdue().map((l) => [
          "loan:" + l.id,
          person(borrower(l)),
          l.id,
          money(stats(l).overdue),
          stats(l).days,
          fmt(db.notes.find((n) => n.loan === l.id)?.date),
          db.tasks.filter((t) => t.loan === l.id && !t.done).length,
        ]),
      ];
    case "Risk alerts":
      return [
        ["Borrower", "Loan ID", "Review reason", "Category", "Status"],
        risk().map(({ l, reason, type }) => [
          "loan:" + l.id,
          person(borrower(l)),
          l.id,
          reason,
          type,
          tag("Pending"),
        ]),
        ["Application", "Repayment", "Document"],
      ];
    case "Tasks":
      return [
        ["Task", "Loan ID", "Assigned to", "Due date", "Status"],
        db.tasks.map((t) => [
          "task:" + t.id,
          esc(t.title),
          t.loan,
          esc(t.owner),
          fmt(t.date),
          tag(t.done ? "Completed" : t.date < today ? "Overdue" : "Pending"),
        ]),
        ["Overdue", "Pending", "Completed"],
      ];
    case "Documents":
      return [
        ["Borrower", "Loan ID", "Document", "File", "Status"],
        ls.flatMap((l) =>
          checklist.map((k, i) => {
            let d = doc(l, k);
            return [
              "doc:" + l.id + ":" + i,
              person(borrower(l)),
              l.id,
              k,
              esc(d?.name || "—"),
              tag(d?.status || "Missing"),
            ];
          }),
        ),
        ["Missing", "Pending", "Verified", "Mismatch"],
      ];
  }
}
function listPage() {
  let [, , filters] = dataset(page);
  let help = {
    "Risk alerts":
      "Review unpaid instalments, document mismatches and applications waiting over seven days. Lending decisions stay with staff.",
    Documents:
      "Open a document to upload a sample, extract text or record a review.",
    Collections:
      "Select an overdue loan to record a payment, log a follow-up or assign a task.",
    Repayments: "Select a loan to view the EMI schedule and record a payment.",
  };
  return (
    (help[page] ? '<p class="help">' + help[page] + "</p>" : "") +
    '<section class="glass list"><div class="sectiontitle"><label class="search">' +
    icon("search", 17) +
    '<input id="filter" placeholder="Search ' +
    page.toLowerCase() +
    '..." value="' +
    esc(query) +
    '"></label>' +
    (filters
      ? '<select id="status" aria-label="Filter"><option value="">All records</option>' +
        filters
          .map(
            (x) =>
              "<option " +
              (filter === x ? "selected" : "") +
              ">" +
              x +
              "</option>",
          )
          .join("") +
        "</select>"
      : "") +
    '</div><div id="results">' +
    results() +
    "</div></section>"
  );
}
function results() {
  let [head, rows] = dataset(page);
  rows = rows.filter(
    (r) =>
      (!filter ||
        r.some(
          (x) => String(x).includes(">" + filter + "<") || x === filter,
        )) &&
      (!products.includes(filter) || r.includes(tag("Active"))) &&
      strip(r.join(" ")).toLowerCase().includes(query.toLowerCase()),
  );
  return (
    table(head, rows.slice(0, limit)) +
    "<footer>" +
    Math.min(rows.length, limit) +
    " of " +
    rows.length +
    " records" +
    (rows.length > limit ? btn("Show more", "more") : "") +
    "</footer>"
  );
}
function strip(x) {
  if (!/[<&]/.test(String(x))) return String(x);
  let t = document.createElement("div");
  t.innerHTML = String(x).replace(/<span class="avatar[^>]*>.*?<\/span>/g, "");
  return t.textContent;
}
function reports() {
  return (
    '<div class="reportGrid">' +
    reportNames()
      .map(
        (p) =>
          '<section class="glass block">' +
          icon(nav[p], 24) +
          "<h2>" +
          p +
          "</h2><p>" +
          dataset(p)[1].length +
          " records · " +
          fmt(today) +
          '</p><div class="row">' +
          btn("PDF", "download:" + p + ":pdf", "file-text") +
          btn("Excel", "download:" + p + ":xlsx", "sheet") +
          btn("CSV", "download:" + p + ":csv") +
          "</div></section>",
      )
      .join("") +
    "</div>"
  );
}
