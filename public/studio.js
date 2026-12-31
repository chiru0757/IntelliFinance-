"use strict";
let cloud = sessionStorage.getItem("studioUser") || "",
  two = false,
  lastUse = Date.now(),
  prefs = JSON.parse(localStorage.getItem("ifStyle") || "{}"),
  viewCustomer = "C1268",
  selectedMonth = today.slice(0, 7),
  targetRate = 75,
  trialCost = 0;
const applyStyle = () => {
  document.documentElement.classList.toggle("light", prefs.theme === "Light");
  document.documentElement.classList.toggle("compactNav", !!prefs.fold);
  localStorage.setItem("ifStyle", JSON.stringify(prefs));
};
async function apiCall(path, fields = {}) {
  let r = await fetch("/api/" + path, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ user: cloud, ...fields }),
  });
  let a = await r.json();
  if (!r.ok) throw Error(a.error || "Request failed");
  return a;
}
function accountForm(action) {
  const title = {
    register: "Create a private sandbox",
    login: "Workspace sign-in",
    recover: "Reset password",
    invite: "Create linked account",
  }[action];
  form(
    title,
    "<p>Use fictional loan records only. Cloud accounts are separate from the public demo.</p>" +
      (action === "invite"
        ? select("Access", "customer", [
            ["","Select customer"],
            ...db.customers.map((c) => [
              c.id,
              "Customer · " + c.id + " · " + c.name,
            ]),
          ])
        : "") +
      field(
        "Username",
        "name",
        "",
        "text",
        'required pattern="[A-Za-z0-9_]{4,30}" autocomplete="username"',
      ) +
      field(
        action === "recover" ? "New password" : "Password (12+ characters)",
        "pass",
        "",
        "password",
        'required minlength="12" autocomplete="' +
          (action === "login" ? "current" : "new") +
          '-password"',
      ) +
      (action === "recover"
        ? field("Recovery key", "key")
        : action === "login"
          ? field(
              "Authenticator code if enabled",
              "code",
              "",
              "text",
              'autocomplete="one-time-code" inputmode="numeric"',
            )
          : "") +
      (action === "login"
        ? '<div class="opsLine"><button type="button" data-act="accountForm:register">Create account</button><button type="button" data-act="accountForm:recover">Forgot password</button></div>'
        : ""),
    title,
    async (data) => {
      let r = await apiCall(action, data);
      if (action === "login") {
        cloud = r.name;
        sessionStorage.setItem("studioUser", cloud);
        sessionStorage.removeItem(sessionKey);
        modal.close();
        await connectCloud();
        return;
      }
      show(
        "Keep your recovery key",
        "<p>Save this key privately. It can reset the password and authenticator for " +
          esc(data.name) +
          ". It appears only once.</p><code>" +
          esc(r.recovery) +
          "</code>" +
          line(
            btn("Done", action === "invite" ? "close" : "accountForm:login"),
          ),
      );
    },
  );
}
async function connectCloud() {
  try {
    let state = await apiCall("read");
    setGrant(state.grant);
    two = state.otp;
    username = state.user;
    role = state.customer
      ? "Customer"
      : state.isAdmin
        ? "Administrator"
        : state.grant?.role || "Employee";
    version = state.version;
    db = state.db || seed();
    initOps();
    if (!state.db && state.isAdmin) {
      await apiCall("save", { db, version });
      version++;
    }
    if (state.customer) {
      page = "Customer portal";
      viewCustomer = state.customer;
    }
    lastUse = Date.now();
    document.title = "IntelliFinance · Cloud sandbox";
    if (!admin() && page === "Audit") page = "Overview";
    render();
  } catch (e) {
    cloud = "";
    sessionStorage.removeItem("studioUser");
    login();
    toast(e.message);
  }
}
async function devices() {
  let r = await apiCall("devices");
  show(
    "Signed-in devices",
    table(
      ["Sign-in", "Browser", "Session"],
      r.list.map((x) => [
        "",
        new Date(x.created).toLocaleString(),
        esc(x.device).slice(0, 48),
        x.current ? "Current" : btn("Sign out","endDevice:"+x.created),
      ]),
    ) + line(btn("Sign-in history","loginLog","history"),btn("Sign out other devices", "revoke", "log-out")),
  );
}
async function setupOTP() {
  let r = await apiCall("setup");
  form(
    "Set up two-step login",
    "<p>Add this setup key to an authenticator app using time-based codes. Other sessions will sign out.</p><code>" +
      esc(r.secret) +
      "</code>" +
      field("Current six-digit code", "code"),
    "Enable",
    async (d) => {
      await apiCall("confirm", d);
      two = true;
      modal.close();
      toast("Two-step login enabled");
    },
  );
}
function preferences() {
  form(
    "Workspace settings",
    mini([
      ["Account", username],
      ["Role", admin()?"Super Admin":role],
      ["Storage", cloud ? "Cloud sandbox" : "This browser"],
      ["Two-step login", cloud ? (two ? "Enabled" : "Optional") : "Cloud only"],
    ]) +
      line(
        btn("Sign out", "logout", "log-out"),
        ...(cloud
          ? [
              btn("Devices", "devices"),
              ...(!two ? [btn("Enable 2FA", "setupOTP")] : []),
              ...(admin()
                ? [
                    btn("Team access","team","users"),btn("Link customer","accountForm:invite"),
                    btn("Undo last save", "restore"),btn("Backups","historyNext","history"),
                  ]
                : []),
            ]
          : admin()
            ? [btn("Reset sample data", "reset"),...(storeDb?[btn("Undo last save","undoLocal")]:[])]
            : []),
      ) +
      field(
        "Display name on this device",
        "alias",
        prefs.alias || "",
        "text",
        "",
      ) +
      select("Theme", "theme", ["Dark", "Light"], prefs.theme) +
      select(
        "Navigation language",
        "lang",
        ["English", "Kannada", "Hindi"],
        prefs.lang,
      ) +
      select(
        "Overview",
        "layout",
        ["All widgets", "Metrics and charts", "Metrics and loans"],
        prefs.layout,
      ) +
      "<p>30-minute idle sign-out for cloud users. Sample data only.</p>",
    "Save preferences",
    (d) => {
      Object.assign(prefs, d);
      applyStyle();
      modal.close();
      render();
    },
  );
}
const languages = {
  Kannada:
    "ಅವಲೋಕನ|ಭೂಗೋಳ|ವಿಶ್ಲೇಷಣೆ|ಯೋಜನೆ|ಗ್ರಾಹಕ ಪೋರ್ಟಲ್|ವ್ಯವಹಾರ|ಕಾರ್ಯಕ್ಷಮತೆ|ಗ್ರಾಹಕರು|ಸಾಲಗಳು|ದಾಖಲೆಗಳು|ಮರುಪಾವತಿ|ವಸೂಲಿ|ಇತ್ಯರ್ಥ|ಕಾರ್ಯಗಳು|ಹಣಕಾಸು|ಅಪಾಯ ಸೂಚನೆ|ವರದಿಗಳು|ಆಮದು|ಪರಿಶೀಲನೆ",
  Hindi:
    "अवलोकन|भूगोल|विश्लेषण|योजना|ग्राहक पोर्टल|व्यवसाय|प्रदर्शन|ग्राहक|ऋण|दस्तावेज़|किस्त|वसूली|निपटान|कार्य|वित्त|जोखिम|रिपोर्ट|आयात|ऑडिट",
};
function decorate() {
  if (role === "Customer") {
    document
      .querySelectorAll("header .search, header .ask, header .bell")
      .forEach((x) => x.remove());
  }
  let tr = languages[prefs.lang]?.split("|");
  document.querySelectorAll("nav .nav").forEach((n, i) => {
    n.title = menuItems()[i];
    let node = Array.from(n.childNodes).find((a) => a.nodeType === 3);
    if (node) {
      let span = document.createElement("span");
      span.textContent = i<18 && role!=="Customer" && !["Insights","Early warnings","Collection desk"].includes(menuItems()[i]) ? tr?.[i] || node.textContent : node.textContent;
      node.replaceWith(span);
    }
  });
  if (prefs.alias && $(".profile span:nth-child(2)"))
    $(".profile span:nth-child(2)").firstChild.textContent = prefs.alias;
  if (page === "Overview") {
    if (prefs.layout === "Metrics and charts") document.querySelector('[data-part="recent"]').hidden = true;
    if (prefs.layout === "Metrics and loans") $(".panels").hidden = true;
  }
  if (page === "Geography") {
    $(".india").parentElement.insertAdjacentHTML(
      "beforeend",
      line(btn("Tilt map", "tilt", "layers")),
    );
  }
  if (page === "Reports")
    $(".reportGrid").insertAdjacentHTML(
      "beforebegin",
      line(
        btn("Executive briefing", "brief", "file-text", "primary"),
        btn("Monthly summary", "monthly", "calendar-days"),
      ),
    );
}
const branchRanks = () =>
  branches
    .map((b) => ({
      name: b.branch,
      ...summary(funded().filter((l) => l.branch === b.branch)),
    }))
    .sort((a, b) => b.late - a.late);
function health(s) {
  return s.pending
    ? Math.max(0, Math.round(100 * (1 - s.par / s.pending)))
    : "—";
}
function pulse() {
  let s = summary(funded()),
    b = branchRanks()[0];
  return (
    '<section class="glass pulse">' +
    icon("sparkles", 26) +
    "<div><b>" +
    esc(b.name) +
    " leads overdue balances at " +
    money(b.late) +
    "</b><p>" +
    s.eff +
    " of scheduled dues collected · " +
    overdue().length +
    " overdue accounts</p></div>" +
    btn("Run scenario", "go:Studio", "sliders-horizontal", "primary") +
    btn("Briefing", "brief", "file-text") +
    "</section>"
  );
}
function answer(q) {
  q = q.toLowerCase();
  const b = branches.find((x) => q.includes(x.branch.toLowerCase())),
    s = summary(b ? funded().filter((l) => l.branch === b.branch) : funded()),
    place = b ? b.branch : "India",
    rank = branchRanks()[0];
  if (
    /(highest|most|top|worst).*overdue|overdue.*(highest|most|top|worst)|which branch/.test(
      q,
    )
  )
    return (
      rank.name + " has the largest overdue amount at " + money(rank.late) + "."
    );
  if (/efficien|collection rate/.test(q))
    return (
      place +
      " collected " +
      money(s.applied) +
      " of " +
      money(s.due) +
      " in scheduled dues (" +
      s.eff +
      ")."
    );
  if (/overdue|arrear|late/.test(q))
    return (
      place +
      " has " +
      money(s.late) +
      " overdue across " +
      overdue().filter((l) => !b || l.branch === b.branch).length +
      " loans."
    );
  if (/target|rank|best/.test(q)) {
    let a = performances()[0];
    return (
      a.b.branch +
      " leads the selected month with " +
      pct(a.received, target(a.b)) +
      " of target."
    );
  }
  if (/risk|health/.test(q))
    return (
      place +
      " has " +
      money(s.par) +
      " in outstanding principal on loans over 30 days late. The demo health score is " +
      health(s) +
      "/100."
    );
  if (/pending|outstanding|balance/.test(q))
    return place + " has " + money(s.pending) + " outstanding principal.";
  if (/disburs|funded|loan/.test(q))
    return (
      place + " disbursed " + money(s.out) + " across " + s.count + " loans."
    );
  if (/receipt|collect|interest/.test(q))
    return (
      place +
      " received " +
      money(s.receipts) +
      ", including " +
      money(s.interest) +
      " interest."
    );
  if (/settle/.test(q))
    return (
      cases().filter((l) => l.deal.state === "Pending").length +
      " settlement requests await a decision."
    );
  if (/who|priorit|call/.test(q)) {
    let l = overdue()[0];
    return l
      ? l.id +
          " is " +
          stats(l).days +
          " days late. Review the follow-up history in Planner."
      : "No late payments.";
  }
  if (/forecast|predict/.test(q))
    return "The Studio forecast uses repayment history to estimate how many upcoming instalments may run late. Say “open studio” to review it.";
  if (/profit|cash flow|expense/.test(q)) {
    let x = interval(fromDate, through);
    return (
      "Selected period net cash " +
      money(x.cash) +
      " and contribution before funding costs and tax " +
      money(x.result) +
      "."
    );
  }
  return "Try a branch name with overdue, receipts, efficiency, health or outstanding principal. Say “open planner” to navigate.";
}
function ask(question = "") {
  form(
    "Ask IntelliFinance",
    "<p>Local question matching on current sample records. Voice input uses your browser’s speech service when supported.</p>" +
      field("Your question", "question", question) +
      line(
        ...[
          "Highest overdue branch",
          "Collection efficiency",
          "Who to call first",
        ].map(
          (t) =>
            '<button type="button" data-act="ask:' + t + '">' + t + "</button>",
        ),
        '<button type="button" data-act="voice">' +
          icon("mic") +
          " Voice</button>",
      ) +
      '<div id="reply" aria-live="polite">' +
      esc(question ? answer(question) : "") +
      "</div>",
    "Ask",
    (d) => {
      let q = d.question.toLowerCase();
      let p = menuItems().find((p) => q.includes(p.toLowerCase()));
      if (p && /^(open|show|go to) /.test(q)) return go(p);
      $("#reply").textContent = answer(q);
    },
  );
}
function voice() {
  let Rec = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Rec) return fault("Speech unavailable. Type your question instead.");
  let r = new Rec();
  r.lang = "en-IN";
  r.onresult = (e) => {
    let f = $("#reply")?.closest("form");
    if (f) {
      f.elements.question.value = e.results[0][0].transcript;
      f.requestSubmit();
    }
  };
  r.onerror = () =>
    fault("Speech input unavailable. Check microphone permission.");
  r.start();
  $("#reply").textContent = "Listening…";
}
function scenario() {
  let m = today.slice(0, 7),
    base = sum(
      funded().filter(
        (l) => l.deal?.state !== "Approved" && l.status !== "Settled",
      ),
      (l) =>
        sum(
          schedule(l).filter((x) => x.due.startsWith(m)),
          (x) => x.total,
        ),
    ),
    actual = sum(
      journal().filter((e) => e.date.startsWith(m) && e.kind.includes("EMI")),
      (e) => e.cash,
    );
  let v = Math.round((base * targetRate) / 100);
  return (
    '<div class="simValue"><div><small>Projected receipts</small><strong>' +
    money(v) +
    "</strong></div><b>" +
    targetRate +
    '%</b></div><div class="meter"><i style="width:' +
    targetRate +
    '%"></i></div>' +
    mini([
      ["Scheduled this month", money(base)],
      ["Gap to full schedule", money(base - v)],
      ["Actual net EMI cash this month", money(actual)],
      ["Projected cash after scenario costs", money(v - trialCost)],
    ])
  );
}
function studio() {
  let s = summary(funded()),
    a = branchRanks();
  return wrap(
    line(
      btn("Ask IntelliFinance", "ask", "sparkles", "primary"),
      btn("Executive briefing", "brief", "file-text"),
      btn("Loan calculator", "calculator", "calculator"),
    ),
    '<div class="studioGrid">' +
      card(
        "What if collections change?",
        '<p>Model this month’s scheduled EMIs without changing the books.</p><div id="sim">' +
          scenario() +
          '</div><label>Collection rate<input type="range" min="0" max="100" id="simRate" value="' +
          targetRate +
          '"></label>' +
          field(
            "Scenario costs (₹)",
            "simCost",
            trialCost,
            "number",
            'min="0" max="100000000" id="simCost"',
          ),
      ) +
      card(
        "Portfolio health",
        '<div class="gauge" style="--v:' +
          (Number(health(s)) || 0) +
          '%"><strong>' +
          health(s) +
          "</strong></div><p>Out of 100. The share of principal outside the 30+ day risk bucket, rounded to the nearest point. This is a portfolio measure, not a credit score.</p>" +
          btn("Inspect overdue loans", "go:Collections", "arrow-up-right"),
      ) +
      "</div>",
    card(
      "Branch heatmap",
      '<p>Overdue amount relative to the largest branch balance. Select a branch to drill down.</p><div class="heat">' +
        a
          .map(
            (b) =>
              '<button data-act="officer:' +
              b.name +
              '" style="--heat:' +
              (0.08 + (0.47 * b.late) / (a[0].late || 1)) +
              '"><span>' +
              b.name +
              "</span><b>" +
              money(b.late) +
              "</b></button>",
          )
          .join("") +
        "</div>",
    ),
    forecastPanel(),
    card("Review signals", signals()),
  );
}
function signals() {
  let rows = [];
  for (let l of db.loans) {
    let missing = checklist.filter(
      (k) => !doc(l, k) || doc(l, k).status === "Mismatch",
    );
    if (missing.length && l.status === "In review")
      rows.push(["loan:" + l.id, l.id, "Document check", missing.join(", ")]);
    let events = (l.entries || []).filter(
      (e) => e.kind === "EMI" && e.date === today,
    );
    if (events.length >= 2)
      rows.push([
        "loan:" + l.id,
        l.id,
        "Multiple receipts",
        events.length + " payments today",
      ]);
    if (l.entries?.some((e) => e.kind === "EMI reversal"))
      rows.push(["loan:" + l.id, l.id, "Reversal", "Review receipt history"]);
  }
  return (
    "<p>Review prompts only. Multiple receipts may be legitimate partial payments.</p>" +
    table(["Loan", "Signal", "Reason"], rows)
  );
}
function planner() {
  let jobs = overdue().map((l) => {
    let s = stats(l),
      tasks = db.tasks.filter((x) => x.loan === l.id && !x.done);
    return [
      "",
      btn(l.id, "loan:" + l.id),
      esc(borrower(l).name),
      s.days,
      money(s.overdue),
      tasks.length
        ? btn(fmt(tasks[0].date), "task:" + tasks[0].id)
        : btn("Schedule", "taskfor:" + l.id),
      btn("Draft", "remind:" + l.id),
    ];
  });
  let list = active()
    .map((l) => ({ l, n: stats(l).next }))
    .filter((x) => x.n && x.n.due >= today && x.n.due <= day(today, 30))
    .sort((a, b) => a.n.due.localeCompare(b.n.due));
  return wrap(
    tiles([
      ["Overdue", jobs.length],
      ["Due within 30 days", list.length],
      ["Open follow-ups", db.tasks.filter((t) => !t.done).length],
      ["Unresolved tickets", db.tickets.filter((t) => !t.done).length],
    ]),
    card(
      "Collection priority",
      "<p>Oldest missed payment first. Open a date to review the next assigned task.</p>" +
        table(
          ["Loan", "Borrower", "Days late", "Overdue", "Follow-up", "Reminder"],
          jobs,
        ),
    ),
    card(
      "Repayment calendar • next 30 days",
      table(
        ["Due", "Borrower", "Loan", "Remaining EMI", "Reminder"],
        list.map(({ l, n }) => [
          "",
          fmt(n.due),
          esc(borrower(l).name),
          btn(l.id, "loan:" + l.id),
          money(n.total - (l.partial || 0)),
          btn("Draft", "remind:" + l.id),
        ]),
      ),
    ),
    card(
      "Customer requests",
      table(
        ["Date", "Customer", "Request", "Status"],
        db.tickets.map((t, i) => [
          "",
          fmt(t.date),
          esc(customer(t.customer).name),
          esc(t.text),
          t.done ? "Resolved" : btn("Resolve", "resolve:" + i),
        ]),
      ),
    ),
  );
}
function remind(id) {
  let l = loan(id),
    s = stats(l);
  if (!s.next) return;
  let text =
    "Hello " +
    borrower(l).name +
    ", " +
    money(s.overdue || s.next.total - (l.partial || 0)) +
    (s.overdue ? " is overdue. The earliest due date was " : " is due on ") +
    fmt(s.next.due) +
    ". Please contact your branch if you need help. [IntelliFinance demo]";
  show(
    "Review reminder",
    '<p>Fictional records only. Choose a channel to prepare a draft without sending it.</p><textarea id="draft" rows="5">' +
      esc(text) +
      "</textarea>" +
      line(
        ...["Email", "SMS", "WhatsApp"].map((k) => btn(k, "draft:" + k)),
        btn("Copy", "copyDraft", "copy"),
      ),
  );
}
function draft(channel) {
  let t = encodeURIComponent($("#draft").value),
    link =
      channel === "Email"
        ? "mailto:?subject=Demo%20EMI%20reminder&body=" + t
        : channel === "SMS"
          ? "sms:?body=" + t
          : "https://wa.me/?text=" + t;
  $("#error").innerHTML =
    '<a rel="noopener noreferrer" target="_blank" href="' +
    esc(link) +
    '">Open ' +
    channel +
    " draft without a recipient</a>";
}
function portal() {
  let c = customer(viewCustomer) || db.customers[0];
  if(!c)return card("Customer portal","<p>No customer records assigned.</p>");
  viewCustomer = c.id;
  let ls = db.loans.filter((l) => l.customer === c.id);
  return wrap(
    line(
      select(
        "Customer preview",
        "previewCustomer",
        db.customers.map((x) => [x.id, x.name + " · " + x.id]),
        c.id,
      ),
      btn("Support request", "ticket", "message-square"),
    ),
    card(
      esc(c.name) + " • " + esc(c.branch),
      (role === "Customer"
        ? "<p>Your fictional sample records. Payments are simulated.</p>"
        : "<p>Staff preview. Create a linked account in cloud settings for restricted customer access.</p>") +
        mini([
          ["Customer number", c.id],
          ["Applications", ls.length],
          [
            "Open requests",
            db.tickets.filter((x) => x.customer === c.id && !x.done).length,
          ],
        ]),
    ),
    ...ls.map((l) => {
      let s = stats(l),
        j = journal([l]).filter((e) => e.cash > 0);
      return card(
        l.id + " · " + esc(l.product) + " · " + esc(l.status),
        mini([
          ["Applied amount", money(l.amount)],
          ["Principal remaining", l.start ? money(s.pending) : "—"],
          ["Next due", l.start ? fmt(s.next?.due) : "—"],
          ["Overdue", l.start ? money(s.overdue) : "—"],
        ]) +
          line(
            ...(l.start
              ? [
                  btn("Statement", "statement:" + l.id, "download"),
                  btn("Schedule", "scheduleFile:" + l.id, "calendar-days"),
                ]
              : []),
            ...(l.status === "Active" && s.next
              ? [btn("Simulate EMI", "payment:" + l.id, "wallet", "primary")]
              : []),
            ...(["Settled", "Closed"].includes(l.status)
              ? [btn("Closure certificate", "certificate:" + l.id)]
              : []),
            ...(role === "Customer"
              ? ["Draft", "In review"].includes(l.status)
                ? [btn("Submit document", "submitDocument:" + l.id)]
                : []
              : [
                  btn("Identity proof", "doc:" + l.id + ":0"),
                  btn("Income proof", "doc:" + l.id + ":1"),
                ]),
          ) +
          (j.length
            ? table(
                ["Date", "Payment", "Amount", "Receipt"],
                j.map((e) => [
                  "",
                  fmt(e.date),
                  e.kind,
                  money(e.cash),
                  btn("Download", "slip:" + e.id, "download"),
                ]),
              )
            : ""),
      );
    }),
    card(
      "Requests",
      table(
        ["Raised", "Details", "Status"],
        db.tickets
          .filter((t) => t.customer === c.id)
          .map((t) => [
            "",
            fmt(t.date),
            esc(t.text),
            t.done ? "Resolved" : "Open",
          ]),
      ),
    ),
  );
}
async function paper(title, items) {
  await loadScript("jspdf.umd.min.js", "jspdf");
  let pdf = new jspdf.jsPDF({ unit: "pt" }),
    y = 0;
  function heading() {
    pdf.setFillColor("#211c49").rect(0, 0, 596, 92, "F");
    pdf
      .setTextColor("#c7bbff")
      .setFontSize(13)
      .text("IntelliFinance    /    SAMPLE ONLY    /    " + fmt(today), 36, 30);
    pdf.setTextColor("#ffffff").setFontSize(19).text(title, 36, 65);
    pdf.setTextColor("#201d39").setFontSize(11);
    y = 126;
  }
  heading();
  for (let row of items)
    for (let ln of pdf.splitTextToSize(
      String(row)
        .replaceAll("₹", "INR ")
        .replace(/[–—]/g, "-")
        .replace(/[^\x20-\x7e]/g, " "),
      510,
    )) {
      if (y > 790) {
        pdf.addPage();
        heading();
      }
      pdf.text(ln, 36, y);
      y += 20;
    }
  pdf.save("IntelliFinance-" + title.replace(/[^a-z0-9-]+/gi, "-") + ".pdf");
}
const identity = (l) => [
  borrower(l).name + " / " + l.id + " / " + l.product + " / " + l.branch,
  "Loan amount " +
    money(l.amount) +
    "    Outstanding principal " +
    money(stats(l).pending),
];
function statement(id) {
  let l = loan(id);
  return paper("Account statement " + id, [
    ...identity(l),
    "Status " + l.status,
    "Date / Transaction ID / Type / Net cash",
    ...journal([l]).map((e) =>
      [fmt(e.date), e.id, e.kind, money(e.cash)].join("   |   "),
    ),
  ]);
}
function scheduleFile(id) {
  let l = loan(id);
  return paper("Original schedule " + id, [
    ...identity(l),
    "Original contract. Settlement terms supersede this schedule if approved.",
    "Due / Principal / Interest / EMI / Paid date",
    ...schedule(l).map((x) =>
      [
        fmt(x.due),
        money(x.principal),
        money(x.interest),
        money(x.total),
        fmt(x.paid),
      ].join("   |   "),
    ),
  ]);
}
function slip(id) {
  let e = journal().find((x) => x.id === id);
  return paper("Sample receipt " + id, [
    ...identity(loan(e.loan)),
    e.kind + " on " + fmt(e.date),
    "Amount received " + money(e.cash),
    "Principal " + money(e.principal),
    "Interest " + money(e.interest),
    "Reference " + (e.ref || id),
    "See the account statement for later reversals. No money moved.",
  ]);
}
function certificate(id) {
  let l = loan(id);
  if (["Settled", "Closed"].includes(l.status) && !stats(l).pending)
    return paper("Demo closure certificate", [
      ...identity(l),
      "Status " + l.status,
      "Recorded on " + fmt(l.entries.at(-1).date),
      "This fictional account has zero remaining principal.",
      "For classroom demonstration only. This document has no legal validity.",
    ]);
}
function calculator() {
  form(
    "Prepayment estimate",
    select(
      "Loan",
      "loan",
      options(active().filter((l) => !l.partial && !l.deal)),
    ) +
      amountField("Extra principal payment (₹)", "extra", 1000) +
      field(
        "Illustrative fee (%)",
        "fee",
        "0",
        "number",
        'required min="0" max="25" step="0.01"',
      ) +
      "<p>Estimate immediately after the last paid EMI. Assumes no accrued interest, tax or penalties and the same remaining term.</p>",
    "Estimate",
    (d) => {
      let l = loan(d.loan),
        s = stats(l),
        term = l.term - l.payments.length,
        amount = s.pending - +d.extra;
      if (amount < 0 || (amount < term * 2 && amount !== 0))
        throw Error(
          "Reduce the payment or use exactly " +
            money(s.pending) +
            " for full closure.",
        );
      let plan = amount
          ? schedule({ amount, term, rate: l.rate, payments: [] })
          : [],
        fee = Math.round((+d.extra * d.fee) / 100);
      show(
        "Prepayment estimate",
        mini([
          ["Revised EMI", money(plan[0]?.total || 0)],
          ["Remaining principal", money(amount)],
          [
            "Projected interest saved before fees",
            money(
              sum(
                s.plan.filter((x) => !x.paid),
                (x) => x.interest,
              ) - sum(plan, (x) => x.interest),
            ),
          ],
          ["Prepayment fee", money(fee)],
          [
            "Full closure estimate incl. fee",
            money(s.pending + Math.round((s.pending * d.fee) / 100)),
          ],
        ]) +
          "<p>Illustration only. No loan has been changed.</p>" +
          btn("Recalculate", "calculator"),
      );
    },
  );
}
let fromDate = today.slice(0, 8) + "01",
  through = today;
function interval(a, b) {
  let j = journal().filter((x) => x.date >= a && x.date <= b),
    cost = sum(
      db.expenses.filter((x) => x.date >= a && x.date <= b),
      (x) => x.amount,
    ),
    interest = sum(j, (x) => x.interest),
    waiver = sum(
      j.filter((x) => x.kind === "Waiver"),
      (x) => x.principal,
    );
  return {
    out: -sum(
      j.filter((x) => x.kind === "Disbursement"),
      (x) => x.cash,
    ),
    income: interest,
    cost,
    waiver,
    result: interest - cost - waiver,
    cash: sum(j, (x) => x.cash) - cost,
    received: sum(
      j.filter((x) => x.kind !== "Disbursement"),
      (x) => x.cash,
    ),
  };
}
function comparisons() {
  let a = fromDate,
    b = through,
    first = a.endsWith("-01"),
    prev = first ? month(a, -1) : day(a, -diff(a, b) - 1);
  let periods = [
    ["Selected", a, b],
    [
      first ? "Previous month from same start" : "Previous period",
      prev,
      first
        ? b === day(month(a, 1), -1)
          ? day(a, -1)
          : month(b, -1)
        : day(a, -1),
    ],
    ["Prior year", month(a, -12), month(b, -12)],
  ];
  return periods.map(([label, start, end]) => ({
    label,
    start,
    end,
    ...interval(start, end),
  }));
}
function business() {
  let list = comparisons(),
    s = list[0],
    old = overdue().filter((l) => stats(l).days >= 90);
  return wrap(
    line(
      field(
        "From",
        "start",
        fromDate,
        "date",
        'id="firstDay" max="' + today + '"',
      ),
      field(
        "Through",
        "end",
        through,
        "date",
        'id="lastDay" max="' + today + '"',
      ),
      btn("Apply", "applyDates", "filter", "primary"),
      btn("Summary PDF", "monthly", "download"),
      admin() ? btn("Add expense", "expense", "plus") : "",
    ),
    tiles([
      ["Interest received", money(s.income)],
      ["Operating costs", money(s.cost)],
      ["Net cash flow", money(s.cash)],
      ["Contribution", money(s.result)],
    ]),
    card(
      "Cash flow comparison",
      "<p>Contribution is cash interest less recorded expenses and waivers. Funding costs, taxes and provisioning are excluded.</p>" +
        table(
          [
            "Period",
            "Dates",
            "Funded",
            "Receipts",
            "Interest",
            "Costs",
            "Waivers",
            "Contribution",
          ],
          list.map((x) => [
            "",
            x.label,
            fmt(x.start) + " – " + fmt(x.end),
            ...[x.out, x.received, x.income, x.cost, x.waiver, x.result].map(
              money,
            ),
          ]),
        ),
    ),
    card(
      "90+ day watchlist",
      "<p>Illustrative arrears screening as of today. Formal NPA classification requires separate review.</p>" +
        table(
          ["Loan", "Days overdue", "Principal outstanding"],
          old.map((l) => [
            "loan:" + l.id,
            l.id,
            stats(l).days,
            money(stats(l).pending),
          ]),
        ),
    ),
    card(
      "Expense register",
      table(
        ["Date", "Description", "Cost"],
        db.expenses
          .filter((x) => x.date >= fromDate && x.date <= through)
          .map((x) => ["", fmt(x.date), esc(x.label), money(x.amount)]),
      ),
    ),
  );
}
function brief() {
  let s = summary(funded()),
    top = branchRanks()[0];
  return paper("Executive briefing", [
    "Portfolio at " + fmt(today),
    s.count + " funded loans across " + branches.length + " sample branches",
    "Disbursements " + money(s.out) + "    Receipts " + money(s.receipts),
    "Outstanding principal " + money(s.pending),
    "Collection efficiency " + s.eff + "    Total overdue " + money(s.late),
    "Overdue accounts " +
      overdue().length +
      "    Principal over 30 days late " +
      money(s.par),
    "Largest overdue balance: " + top.name + " at " + money(top.late),
    "Settlement decisions pending: " +
      cases().filter((l) => l.deal.state === "Pending").length,
    "Open tasks: " + db.tasks.filter((t) => !t.done).length,
    "Ledger difference " + money(s.diff),
    "Next follow-ups by days overdue",
    ...overdue()
      .slice(0, 5)
      .map(
        (l) =>
          l.id +
          "   " +
          l.branch +
          "    " +
          stats(l).days +
          " days    " +
          money(stats(l).overdue),
      ),
  ]);
}
function monthly() {
  return paper(
    "Period comparison",
    comparisons().flatMap((x) => [
      x.label + " / " + fmt(x.start) + " to " + fmt(x.end),
      "Funded " +
        money(x.out) +
        "    Received " +
        money(x.received) +
        "    Interest " +
        money(x.income),
      "Expenses " + money(x.cost) + "    Waivers " + money(x.waiver),
      "Net cash " + money(x.cash) + "    Contribution " + money(x.result),
    ]),
  );
}
Object.assign(nav, {
  Studio: "sparkles",
  Planner: "calendar-days",
  "Customer portal": "contact",
  Business: "chart-no-axes-combined",
});
Object.assign(extraPages, {
  Studio: studio,
  Planner: planner,
  "Customer portal": portal,
  Business: business,
});
Object.assign(handlers, {
  accountForm,
  devices,
  setupOTP,
  settings: preferences,
  brief,
  monthly,
  calculator,
  statement,
  slip,
  certificate,
  scheduleFile,
  ask,
  voice,
  remind,
  draft,
  copyDraft: async () => {
    await navigator.clipboard.writeText($("#draft").value);
    toast("Copied");
  },
  applyDates: () => {
    let a = $("#firstDay").value,
      b = $("#lastDay").value;
    if (!a || !b || a > b || b > today)
      return toast("Choose a valid past period.");
    fromDate = a;
    through = b;
    render();
  },
  expense: () => {
    if (admin())
      form(
        "Record operating cost",
        field("Description", "label") +
          amountField("Cost (₹)", "amount", 1000) +
          field("Date", "date", today, "date", 'required max="' + today + '"'),
        "Save expense",
        (x) => {
          db.expenses.unshift({ ...x, amount: +x.amount });
          return save("Cost recorded " + money(+x.amount));
        },
      );
  },
  submitDocument: (id) =>
    form(
      "Upload sample document",
      select("Document", "kind", checklist) +
        '<label>Fictional PDF, PNG or JPEG under 200 KB<input type="file" name="file" required accept="image/jpeg,image/png,application/pdf"></label>',
      "Submit for review",
      async (d) => {
        if (d.file.size > 200000) throw Error("Choose a smaller sample.");
        let file = await new Promise((resolve, reject) => {
          let reader = new FileReader();
          reader.onload = () => resolve(reader.result);
          reader.onerror = reject;
          reader.readAsDataURL(d.file);
        });
        await apiCall("request", {
          text: "Review " + d.kind + " for " + id,
          file,
          loan: id,
          kind: d.kind,
        });
        modal.close();
        await connectCloud();
      },
    ),
  ticket: () =>
    form(
      "Support request",
      field("Describe your request", "text"),
      "Submit request",
      (d) => {
        if (!d.text) throw Error("Enter a request.");
        if (role === "Customer")
          return apiCall("request", d).then(() => {
            modal.close();
            return connectCloud();
          });
        db.tickets.unshift({
          customer: viewCustomer,
          text: d.text,
          date: today,
          done: false,
        });
        return save("Customer request added");
      },
    ),
  resolve: (i) => {
    db.tickets[i].done = true;
    return save("Support ticket resolved");
  },
  collapse: () => {
    prefs.fold = !prefs.fold;
    applyStyle();
  },
  tilt: () => $(".india").classList.toggle("tilt"),
  revoke: async () => {
    await apiCall("revoke");
    await devices();
  },
  restore: () =>
    form(
      "Restore previous save",
      "<p>This will swap the current workspace with its previous cloud save for everyone in this workspace.</p>",
      "Restore previous save",
      async () => {
        await apiCall("restore", { version });
        modal.close();
        await connectCloud();
      },
    ),
  present: async () => {
    let on = document.body.classList.toggle("bigscreen");
    if (!on && document.fullscreenElement) await document.exitFullscreen();
    else if (on && document.documentElement.requestFullscreen)
      try {
        await document.documentElement.requestFullscreen();
      } catch {}
  },
});
document.addEventListener("fullscreenchange", () => {
  if (!document.fullscreenElement) document.body.classList.remove("bigscreen");
});
document.addEventListener("input", (e) => {
  if (["simRate", "simCost"].includes(e.target.id)) {
    targetRate = +$("#simRate").value;
    trialCost = Math.max(0, Math.min(1e8, +$("#simCost").value));
    $("#sim").innerHTML = scenario();
  }
});
document.addEventListener("change", (e) => {
  if (e.target.name === "previewCustomer") {
    viewCustomer = e.target.value;
    render();
  }
});
for (let name of ["pointerdown", "keydown", "touchstart"])
  document.addEventListener(name, () => (lastUse = Date.now()), {
    passive: true,
  });
setInterval(async () => {
  if (!cloud || !db || locked) return;
  if (Date.now() - lastUse > 1800000) {
    logout();
    return;
  }
  if (
    document.hidden ||
    modal.open ||
    document.activeElement?.matches("input,select,textarea") || page==="Import"
  )
    return;
  let who = cloud,
    v = version;
  try {
    let status = await apiCall("revision");
    if (status.version <= v) return;
    let state = await apiCall("read");
    if (
      state.version > v &&
      cloud === who &&
      version === v &&
      !locked &&
      !modal.open
    ) {
      db = state.db;
      version = state.version;
      initOps();
      render();
      toast("Workspace refreshed");
    }
  } catch (e) {
    if(cloud===who){if(e.message.includes("Session changed")){cloud="";sessionStorage.removeItem("studioUser");login()}toast(e.message)}
  }
}, 30000);
applyStyle();
window.addEventListener('DOMContentLoaded',boot.bind(null,undefined));
// A smoothed transition model using only completed observation windows.
function forecastPanel() {
  let groups = [
      [0, 0, 0],
      [0, 0, 0],
    ],
    observed = 0,
    late = 0;
  for (let l of funded()) {
    if (l.deal && ["Approved", "Completed"].includes(l.deal.state)) continue;
    let plan = schedule(l),
      lastLate = false;
    for (let x of plan) {
      if (day(x.due, 7) > today) break;
      let missed = !x.paid || x.paid > day(x.due, 7),
        g = groups[+lastLate];
      g[0]++;
      observed++;
      if (missed) {
        g[1]++;
        late++;
      }
      lastLate = missed;
    }
    if (l.status === "Active")
      groups[+lastLate][2] += plan.filter(
        (x) => !x.paid && x.due > today && x.due <= day(today, 30),
      ).length;
  }
  let expected = sum(
    groups,
    ([n, k, due]) => (due * (k + (10 * late) / (observed || 1))) / (n + 10),
  );
  return card(
    "Late-payment outlook",
    mini([
      ["Upcoming unpaid instalments", sum(groups, (g) => g[2])],
      [
        "Estimated over 7 days late",
        observed ? expected.toFixed(1) : "Insufficient data",
      ],
    ]) +
      "<p>Illustrative 30-day forecast. The model learns how often an instalment was over seven days late after a timely or late payment. It blends small groups with the overall rate. Sample records cannot validate default predictions.</p>" +
      table(
        [
          "Last observed instalment",
          "Historical dues",
          "Over 7 days late",
          "Upcoming",
        ],
        groups.map(([n, k, d], i) => [
          "",
          i ? "Late" : "On time or first due",
          n,
          k,
          d,
        ]),
      ),
  );
}
