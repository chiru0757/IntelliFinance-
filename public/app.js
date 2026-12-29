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
// Navigation only: never replay an action or roll back a saved workspace.
const workspaceTrail = (() => {
  let pages = [], dialogs = [], current = null, leaving = null, revision;
  function reset() {
    pages = [];
    dialogs = [];
    current = leaving = null;
    revision = undefined;
  }
  const snapshot = () => ({
    page, filter, query, limit, range, viewCustomer, fromDate, through,
    targetRate, trialCost, period, bookQuery, bookLimit,
    geo: {...focusGeo}, office: {...collectionOffice}, portfolio: bookView.position()
  });
  // Search, show more, the chart period and scenario inputs update in place.
  function sync() {
    if (current && current.page === page)
      Object.assign(current, {filter, query, limit, range, targetRate, trialCost});
  }
  function scrollState(root) {
    return [...root.querySelectorAll(".scroll, .cells, .bkTabs, aside")].map(el=>[el.scrollLeft,el.scrollTop]);
  }
  function applyScroll(root, positions) {
    root.querySelectorAll(".scroll, .cells, .bkTabs, aside").forEach((el,i)=>{
      if(positions[i]) [el.scrollLeft,el.scrollTop] = positions[i];
    });
  }
  function rememberDialog() {
    // Detached DOM preserves event handlers, form inputs and expanded rows.
    // Skip credentials, one-time keys and uploads.
    if (modal.querySelector('input[type=password],input[type=file],input[autocomplete="one-time-code"],code')) return null;
    return {nodes:[...modal.childNodes], className:modal.className,
      y:modal.scrollTop, positions:scrollState(modal), focus:document.activeElement};
  }
  function restoreDialog(entry) {
    modal.className = entry.className;
    modal.replaceChildren(...entry.nodes);
    if (!modal.open) modal.showModal();
    (modal.contains(entry.focus) ? entry.focus : modal.querySelector(".navBack"))?.focus({preventScroll:true});
    modal.scrollTop = entry.y;
    applyScroll(modal,entry.positions);
  }
  function enteringDialog() {
    if (!modal.open) { dialogs = []; return; }
    const previous = rememberDialog();
    if (previous) {
      dialogs.push(previous);
      if (dialogs.length > 15) dialogs.shift();
    }
  }
  function leaveDialog() {
    if (!modal.open) return;
    const top = rememberDialog();
    if (db && top) leaving = {top, parents:dialogs};
    dialogs = [];
    modal.close();
  }
  function enterPage() {
    if (version !== revision) {
      // Updated data must always render from the current book.
      for (const item of pages) item.popup = null;
      dialogs = [];
      leaving = null;
      revision = version;
    }
    const next = snapshot();
    if (current && (leaving || JSON.stringify(current)!==JSON.stringify(next))) {
      pages.push({state:current, y:window.scrollY, positions:scrollState(shell), popup:leaving});
      if (pages.length>40) pages.shift();
    }
    current = next;
    leaving = null;
    return pages.length ? btn("Back","back","arrow-left","navBack") : "";
  }
  function back() {
    if (locked) return;
    if (modal.open) {
      const previous = dialogs.pop();
      if (previous) restoreDialog(previous);
      else modal.close();
      return;
    }
    const item = pages.pop();
    if (!item || !db) return;
    const s = item.state;
    ({page, filter, query, limit, range, viewCustomer, fromDate, through,
      targetRate, trialCost, period, bookQuery, bookLimit} = s);
    focusGeo = {...s.geo};
    collectionOffice = {...s.office};
    bookView.restorePosition(s.portfolio);
    current = leaving = null;
    render();
    window.scrollTo(0,item.y);
    applyScroll(shell,item.positions);
    if (item.popup) {
      dialogs = item.popup.parents;
      restoreDialog(item.popup.top);
    } else {
      shell.querySelector(".screenHeading .navBack, .screenHeading h1")?.focus({preventScroll:true});
    }
  }
  return {reset, sync, enterPage, enteringDialog, leaveDialog, back,
    dismiss:()=>{dialogs=[];modal.close();}};
})();

function go(p, f = "") {
  if (p === "Collections") { selectCollectionOffice(f); f = ""; }
  page = p;
  filter = f;
  query = "";
  limit = 12;
  workspaceTrail.leaveDialog();
  render();
  window.scrollTo(0, 0);
}
function render() {
  const backButton = workspaceTrail.enterPage();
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
    '<div class="content"><div class="title"><div class="screenHeading">' +
    backButton + '<h1 tabindex="-1">' +
    (page === "Overview" ? "Portfolio overview" : page) +
    '</h1></div><div class="row">' +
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
  const charts = '<div class="panels overviewCharts">' + donut() +
    '<section class="glass trend">' + trend() + '</section></div>';
  return bookView.overview(charts) + quickLinks() +
    (bookView.locations().length === branches.length ? pulse() : "") +
    '<section class="glass recent"><div class="sectiontitle"><h2>Recent applications</h2>' +
    btn("View all", "bookDetail:applications", "", "link") +
    "</div>" + table(loanHead, loanRows(bookView.loans().sort((a,b)=>b.created.localeCompare(a.created)).slice(0,5))) + "</section>";
}
function dot(i) {
  return '<i class="dot" style="--dot:' + colors[i] + '"></i>';
}
function trend() {
  let { a, b, periods } = bookView.flow(range),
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
  const live = bookView.loans().filter(l => l.status === "Active");
  const parts = products.map(product => {
    const loans = live.filter(l => l.product === product);
    return {product, count: loans.length, value: sum(loans, l => Math.max(0, stats(l).pending))};
  });
  const total = sum(parts, part => part.value);
  let offset = 0;
  const arcs = parts.map(({product, value}, i) => {
    if (!value) return "";
    const length = value * 100 / total;
    const gap = length === 100 ? 0 : Math.min(.84, length / 5);
    const arc = `<circle pathLength="100" transform="rotate(-90 70 70)" cx="70" cy="70" r="58"
      fill="none" stroke="${colors[i]}" stroke-width="17" stroke-dasharray="${length-gap} 100"
      stroke-dashoffset="-${offset}" data-act="bookProduct:${product}">
      <title>${product} · ${money(value)} · ${pct(value,total)}</title></circle>`;
    offset += length;
    return arc;
  }).join("");
  return `<section class="glass portfolio"><div class="sectiontitle"><h2>Loan portfolio</h2>
    ${btn("", "bookDetail:portfolio", "info", "info")}</div>
    <div class="split"><div class="ring">
      <svg viewBox="0 0 140 140" aria-label="Outstanding principal by product">
        <circle cx="70" cy="70" r="58" fill="none" stroke="#9999bd26" stroke-width="17"/>${arcs}
      </svg>
      <button class="ringValue" title="${money(total)}" data-act="bookDetail:portfolio">
        <strong>${compact(total)}</strong><small>${live.length} active loans</small>
      </button>
    </div>
    <div class="parts">${parts.map(({product,count,value},i) =>
      `<button data-act="bookProduct:${product}" title="${money(value)} · ${pct(value,total)}">
        ${dot(i)}<span>${product}<small>${count} ${count===1?"loan":"loans"}</small></span>
        <b>${compact(value)}</b></button>`).join("")}</div>
    </div></section>`;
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
          "Branch",
          "Overdue",
          "Days late",
          "Promise to pay",
          "Last follow-up",
          "Open tasks",
        ],
        overdue().map((l) => [
          "loan:" + l.id,
          person(borrower(l)),
          l.id,
          esc(l.branch),
          money(stats(l).overdue),
          stats(l).days,
          bookView.promiseLabel(l),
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
      (cloud ? "" : "Fictional accounts · ") + "Select a loan to record an EMI, promise to pay or follow-up.",
    Repayments: "Select a loan to view the EMI schedule and record a payment.",
  };
  return (
    (page === "Collections" ? collectionFilters() : "") +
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
  if (page === "Collections") rows = rows.filter(r => collectionMatches(loan(r[2])));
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
    (rows.length === 1 ? " record" : " records") +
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
