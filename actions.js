"use strict";
let delay,
  storeDb,
  locked = false;
const admin = () => role === "Administrator";

function toast(s) {
  clearTimeout(delay);
  $("#toast").textContent = s;
  delay = setTimeout(() => ($("#toast").textContent = ""), 3500);
}
function fault(e) {
  let n = $("#error");
  if (n && modal.open) n.textContent = e.message || e;
  else toast(e.message || e);
}
function show(title, body, wide = false) {
  workspaceTrail.enteringDialog();
  modal.className = wide ? "wide" : "";
  modal.innerHTML =
    '<div class="sectiontitle dialogHeading">' +
    btn("Back", "back", "arrow-left", "navBack") + '<h2>' +
    esc(title) +
    "</h2>" +
    btn("", "close", "x") +
    '</div><div class="body">' +
    body +
    '<p class="error" id="error" role="alert"></p></div>';
  applyPermissions(modal);
  if (!modal.open) modal.showModal();
  modal.scrollTop = 0;
  icons();
  modal.querySelector("form input,#find")?.focus();
}
function form(title, body, label, cb, wide = false) {
  show(
    title,
    "<form>" +
      body +
      '<button class="primary" type="submit">' +
      label +
      "</button></form>",
    wide,
  );
  $("dialog form").onsubmit = async (e) => {
    e.preventDefault();
    let f = e.target,
      submit = f.querySelector("[type=submit]");
    if (locked) return;
    submit.disabled = true;
    try {
      let data = Object.fromEntries(new FormData(f));
      for (let k in data)
        if (typeof data[k] === "string") data[k] = data[k].trim();
      await cb(data);
    } catch (e) {
      fault(e);
    } finally {
      submit.disabled = false;
    }
  };
}
const field = (label, name, val = "", type = "text", extra = "required") =>
  "<label>" +
  label +
  '<input name="' +
  name +
  '" value="' +
  esc(val) +
  '" type="' +
  type +
  '" maxlength="96" ' +
  extra +
  "></label>";
const select = (label, name, options, val) =>
  "<label>" +
  label +
  '<select required name="' +
  name +
  '">' +
  options
    .map((item) => {
      let [v, t] = Array.isArray(item) ? item : [item, item];
      return (
        '<option value="' +
        esc(v) +
        '" ' +
        (val === v ? "selected" : "") +
        ">" +
        esc(t) +
        "</option>"
      );
    })
    .join("") +
  "</select></label>";
const mini = (arr) =>
  '<div class="mini">' +
  arr
    .map(
      ([label, val]) =>
        "<div><small>" + label + "</small><b>" + esc(val) + "</b></div>",
    )
    .join("") +
  "</div>";
const choices = (arr) =>
  '<div class="stack">' +
  (arr.join("") || "<p>No matching records</p>") +
  "</div>";
const choice = (title, sub, act) =>
  '<button type="button" class="choice" data-act="' +
  act +
  '"><span>' +
  esc(title) +
  "</span><small>" +
  esc(sub) +
  "</small></button>";
const options = (ls) =>
  ls.map((l) => [l.id, l.id + " · " + borrower(l).name + " · " + l.product]);
function idb() {
  return new Promise((resolve, reject) => {
    let op = indexedDB.open("IntelliFinancePublicSamples", 1);
    op.onupgradeneeded = () => op.result.createObjectStore("workspace");
    op.onerror = () => reject(op.error);
    op.onsuccess = () => {
      storeDb = op.result;
      let req = storeDb
        .transaction("workspace")
        .objectStore("workspace")
        .get("state");
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    };
  });
}
function persist() {
  return new Promise((resolve, reject) => {
    let tx = storeDb.transaction("workspace", "readwrite"),
      storage = tx.objectStore("workspace"),
      r = storage.get("state");
    r.onsuccess = () => {
      if ((r.result?.version || 0) !== version) {
        tx.abort();
        return;
      }
      if(r.result)storage.put(r.result,"backup");
      storage.put({ db, version: version + 1 }, "state");
    };
    tx.oncomplete = resolve;
    tx.onabort = () =>
      reject(
        new Error(
          "Unable to save. Reload to check for changes in another tab or free up browser storage.",
        ),
      );
  });
}
async function save(message, next) {
  if (locked) return;
  locked = true;
  try {
    initOps();
    db.audit.unshift([
      new Date().toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }),
      username,
      role,
      message,
      page,
    ]);
    if (cloud) {
      const result=await apiCall("save", { db, version });
      if(result.db){db=result.db;initOps()}
    }
    else if (storeDb) await persist();
    version++;
    modal.close();
    render();
    toast(message);
    if (next) next();
  } catch (e) {
    modal.close();
    if (cloud) await connectCloud();
    else await boot();
    fault(e);
  } finally {
    locked = false;
  }
}
// These are public demo personas. Only the selected role is kept in the current tab.
// Both personas operate on the same sample records in this browser profile.
const sessionKey = "intellifinance-public-role";
const accounts = {
  admin: {
    name: staff[0],
    role: "Administrator",
    label: "Admin",
    icon: "shield-check",
    summary: "Review loans, approve applications and manage demo data.",
  },
  checker: {
    name: staff[2], role:"Branch Manager", label:"Checker", icon:"clipboard-check",
    summary:"Check applications prepared by another demo user."
  },
  employee: {
    name: staff[1],
    role: "Employee",
    label: "Employee",
    icon: "briefcase-business",
    summary: "Register customers, check documents and record repayments.",
  },
};
function login() {
  if(typeof Next!=="undefined")Next.clear();
  setGrant(null);
  workspaceTrail.reset();
  modal.close();
  modal.replaceChildren();
  bookView.reset();
  shell.classList.remove("open");
  db = null;
  role = username = null;
  page = "Overview";
  focusGeo = {};
  bookQuery = "";
  viewCustomer = "C1268";
  query = filter = "";
  limit = range = 12;
  storeDb?.close();
  storeDb = null;
  version = 0;
  clearTimeout(delay);
  $("#toast").textContent = "";
  document.title = "Sign in · IntelliFinance";
  shell.innerHTML = `
    <div class="gate">
      <section class="login-frame" aria-label="IntelliFinance sign in">
        <div class="login-art">
          <div class="brand"><img src="mark.svg" alt="">IntelliFinance</div>
          <img class="hero-chart" src="illustration.svg" alt="">
          <div class="login-caption">Loan management workspace</div>
        </div>
        <form id="signin" class="login-form">
          <div><h1>Sign in</h1><p>Choose a demo account to get started.</p></div>
          <fieldset aria-label="Demo account">
          ${Object.entries(accounts)
            .map(
              ([key, acct]) => `
          <label class="account-option">
            <input type="radio" required name="persona" value="${key}" ${key === "admin" ? "checked" : ""}>
            <span class="account-icon">${icon(acct.icon, 23)}</span>
            <span><b>${acct.label}</b><small>${acct.summary}</small></span>
            <span class="radio-mark"></span>
          </label>`,
            )
            .join("")}
          </fieldset>
          <button type="submit" class="primary enter">Sign in as Admin</button>
          <button type="button" id="cloudLogin">Personal workspace · Sign in or register</button><div class="privacy">${icon("monitor", 17)}<span>Use fictional data only. Changes stay in this browser.</span></div>
        </form>
      </section>
    </div>`;
  icons();
  if(location.hostname.endsWith(".github.io")){
    $("#cloudLogin").textContent="Open personal workspace ↗";
    $("#cloudLogin").onclick=()=>location.assign("https://intellifinance-kc.glassygoose4096.chatgpt.site/");
  }else $("#cloudLogin").onclick = () => accountForm("login");
  const f = $("#signin");
  f.onchange = () => {
    $(".enter").textContent = "Sign in as " + accounts[f.persona.value].label;
  };
  f.onsubmit = (e) => {
    e.preventDefault();
    const id = f.persona.value;
    $(".enter").disabled = true;
    try {
      sessionStorage.setItem(sessionKey, id);
    } catch {}
    boot(id);
  };
  window.scrollTo(0, 0);
}
function logout() {
  if (cloud) {
    apiCall("logout").catch(() => {});
    cloud = "";
  }
  sessionStorage.removeItem("studioUser");
  try {
    sessionStorage.removeItem(sessionKey);
  } catch {}
  login();
}
async function boot(id) {
  if (!id) {
    try {
      id = sessionStorage.getItem(sessionKey);
    } catch {}
  }
  if (cloud) return connectCloud();
  if (!Object.hasOwn(accounts, id)) return login();
  const account = accounts[id];
  let state;
  try {
    storeDb?.close();
    state = await idb();
  } catch {
    storeDb = null;
  }
  role = account.role;
  username = account.name;
  version = state?.version || 0;
  db = state?.db || seed();
  initOps();
  document.title = "IntelliFinance · Lending workspace";
  render();
  if (!storeDb)
    toast(
      "Browser storage unavailable. Changes only last until sign-out or reload.",
    );
}
function settings() {
  return preferences();
}
function oldSettings() {
  show(
    "Workspace settings",
    mini([
      ["Demo account", username],
      ["Access", role],
    ]) +
      "<p>This is a public simulation. Both accounts use the same sample records in this browser. Sign out to try the other role.</p>" +
      btn("Sign out", "logout", "log-out") +
      (admin()
        ? btn("Reset sample data", "reset", "rotate-ccw", "danger")
        : ""),
  );
}
function customerForm(id = "", start = false, edit = false) {
  let c = customer(id) || {};
  if (c.id && !edit) return customer360(c);
  form(
    id ? "Edit customer" : "New customer",
    "<p>Use sample details only.</p>" +
      field("Full name", "name", c.name) +
      field(
        "Mobile number",
        "phone",
        c.phone,
        "tel",
        'required pattern="[0-9]{10}" title="Enter 10 digits"',
      ) +
      field("Email", "email", c.email, "email") +
      field("City", "city", c.city) +
      select(
        "Service branch",
        "branch",
        branches.map((b) => b.branch),
        c.branch,
      ),
    start ? "Save and continue" : "Save customer",
    async (d) => {
      if (!d.name || !d.city) throw Error("Name and city are required.");
      if (
        db.customers.some(
          (x) =>
            x.id !== id &&
            (x.phone === d.phone ||
              x.email.toLowerCase() === d.email.toLowerCase()),
        )
      )
        throw Error("Another customer has this email or phone number.");
      if (id) {
        if (c.name !== d.name)
          for (let l of db.loans.filter(
            (l) =>
              l.customer === id && ["In review", "Approved"].includes(l.status),
          )) {
            delete l.review;
            for (let k of checklist)
              if (doc(l, k)) doc(l, k).status = "Pending";
          }
        Object.assign(c, d);
      } else {
        c = { ...d, id: uid("C",1201+db.customers.length), created: today };
        db.customers.unshift(c);
      }
      await save(c.id + " · Customer saved", () =>
        start ? newLoan(c.id) : customerForm(c.id),
      );
    },
  );
}
function newLoan(id) {
  form(
    "New loan application",
    select(
      "Customer",
      "customer",
      [
        ["", "Choose a customer"],
        ...db.customers.map((c) => [c.id, c.name + " · " + c.id]),
      ],
      id,
    ) +
      '<button type="button" data-act="addborrower">' +
      icon("user-plus", 16) +
      " Register a new customer</button>" +
      select("Loan type", "product", products) +
      field(
        "Loan amount (₹)",
        "amount",
        250000,
        "number",
        'required min="1000" max="100000000"',
      ) +
      '<div class="two">' +
      field(
        "Annual interest (%)",
        "rate",
        12,
        "number",
        'required min="0" max="40" step="0.01"',
      ) +
      field(
        "Term (months)",
        "term",
        24,
        "number",
        'required min="1" max="120"',
      ) +
      '</div><div id="estimate"></div><p>Illustrative reducing-balance EMI, rounded to rupees. The last payment adjusts for rounding.</p>',
    "Create application",
    async (d) => {
      let l = {
        ...d,
        id: uid("LN-",2401+db.loans.length), maker:username,
        rate: +d.rate,
        amount: +d.amount,
        term: +d.term,
        status: "Draft",
        created: today,
        start: null,
        payments: [],
      };
      db.loans.unshift(l);
      await save(l.id + " · Application created", () => loanView(l.id));
    },
  );
  let f = $("dialog form");
  f.oninput = () => {
    let amount = +f.amount.value,
      rate = +f.rate.value,
      term = +f.term.value;
    $("#estimate").innerHTML =
      amount >= 1000 && term >= 1 && term <= 120 && rate >= 0 && rate <= 40
        ? mini([
            [
              "Estimated EMI",
              money(schedule({ amount, rate, term, payments: [] })[0].total),
            ],
            ["First due if funded today", fmt(month(today, 1))],
          ])
        : "";
  };
  f.oninput();
}
function loanView(id) {
  let l = loan(id),
    c = borrower(l),
    s = stats(l),
    valid = checklist.every((k) => doc(l, k)?.status === "Verified");
  let actions = "",
    msg = "";
  if (["Approved", "In review"].includes(l.status))
    actions = btn("Eligibility review", "eligibility:" + id, "clipboard-check");
  if (l.status === "Draft")
    actions = btn(
      "Submit for review",
      "stage:" + id + ":In review",
      "send",
      "primary",
    );
  if (["In review", "Approved"].includes(l.status)) {
    if (!valid) msg = "Review both documents before approval or disbursement.";
    if (l.review?.result !== "Ready for decision")
      msg += " Complete the eligibility review after the document checks.";
    if (!canCheck()) msg += " A checker must record the lending decision.";
    if (canCheck())
      actions +=
        (valid && l.review?.result === "Ready for decision"
          ? l.status === "In review"
            ? btn("Approve", "stage:" + id + ":Approved", "check", "primary")
            : btn(
                "Mark disbursed",
                "stage:" + id + ":Active",
                "banknote",
                "primary",
              )
          : "") + btn("Decline", "stage:" + id + ":Declined", "x", "danger");
  }
  if (l.status === "Active")
    actions =
      btn("Record EMI", "payment:" + id, "wallet", "primary") +
      btn("Log follow-up", "note:" + id, "message-square") +
      (s.overdue ? btn("Promise to pay", "ptpNew:" + id, "calendar-check") : "");
  if (["Pending", "Approved"].includes(l.deal?.state) || l.status === "Settled")
    actions = btn("Settlement details", "deal:" + id);
  else if (l.status === "Active") actions += btn("Settlement", "deal:" + id);
  if (l.deal?.state === "Approved" || l.status === "Settled")
    msg = "Original schedule superseded by settlement.";
  let tasks = db.tasks.filter((t) => t.loan === id),
    notes = db.notes.filter((n) => n.loan === id);
  show(
    c.name + " · " + id,
    '<div class="row">' +
      tag(l.status) +
      "<span>" +
      l.product +
      ' loan</span><div class="spacer"></div>' +
      btn("Profile", "customer:" + c.id, "user", "link") +
      "</div>" +
      line(btn("Journey","journey:"+id,"route"),admin()?btn("Assign officer","assignOfficer:"+id):"",l.status==="Active"?btn("Field visit","visit:"+id):"")+
      mini([
        ["Officer",officerFor(l)],
        ["Principal", money(l.amount)],
        ["Annual rate", l.rate + "%"],
        ["Tenure", l.term + " months"],
        ["Monthly EMI", money(s.plan[0].total)],
        ...(l.start
          ? [
              ["Principal left", money(s.pending)],
              ["Next due", fmt(s.next?.due)],
              ["Overdue", money(s.overdue)],
              ["Partial payment", money(l.partial || 0)],
              ["Branch", l.branch],
              ["Paid", l.payments.length + " / " + l.term],
            ]
          : []),
      ]) +
      (l.review
        ? "<p>Eligibility review · " +
          esc(l.review.result) +
          "<br>" +
          esc(l.review.notes) +
          "</p>"
        : "") +
      (msg ? '<p class="warn">' + msg + "</p>" : "") +
      '<div class="actions">' +
      actions +
      btn("New task", "taskfor:" + id, "plus") +
      "</div>" +
      "<h3>Document review</h3>" +
      choices(
        checklist.map((k, i) =>
          choice(k, doc(l, k)?.status || "Missing", "doc:" + id + ":" + i),
        ),
      ) +
      "<details><summary>" +
      (l.start ? "Repayment schedule" : "Estimated schedule if funded today") +
      "</summary>" +
      table(
        ["Due", "Principal", "Interest", "EMI", "Paid on"],
        s.plan.map((x) => [
          "",
          fmt(x.due),
          money(x.principal),
          money(x.interest),
          money(x.total),
          x.paid
            ? fmt(x.paid)
            : l.status === "Settled"
              ? "Settled"
              : x === s.next && l.partial
                ? money(l.partial) + " paid"
                : "—",
        ]),
      ) +
      "</details>" +
      (tasks.length
        ? "<h3>Tasks</h3>" +
          choices(
            tasks.map((t) =>
              choice(
                t.title,
                t.done ? "Completed" : t.owner + " · " + fmt(t.date),
                "task:" + t.id,
              ),
            ),
          )
        : "") +
      (notes.length
        ? "<h3>Follow-up history</h3>" +
          notes
            .map(
              (n) =>
                "<p>" +
                fmt(n.date) +
                " · " +
                esc(n.owner) +
                "<br>" +
                esc(n.text) +
                "</p>",
            )
            .join("")
        : " "),
    true,
  );
}
function eligibility(id) {
  let l = loan(id);
  form(
    "Eligibility review",
    "<p>Check the sample income and obligations against the proposed EMI of " +
      money(stats(l).plan[0].total) +
      ". Record your assessment for the administrator.</p>" +
      select(
        "Review outcome",
        "result",
        ["Needs clarification", "Ready for decision"],
        l.review?.result,
      ) +
      '<label>Review notes<textarea required name="notes" maxlength="500">' +
      esc(l.review?.notes) +
      "</textarea></label>",
    "Save assessment",
    async (d) => {
      if (!d.notes) throw Error("Enter review notes.");
      l.review = { ...d, owner: username, date: today };
      await save("Assessment saved", () => loanView(id));
    },
  );
}
function stage(id, status) {
  let l = loan(id);
  if (status !== "In review" && !canCheck()) return;
  if (["Approved","Active"].includes(status)&&[l.maker,l.submittedBy,l.review?.owner].includes(username))
    return fault("A different checker must approve and disburse. Sign in with a separate checker account.");
  if (
    ["Approved", "Active"].includes(status) &&
    (!checklist.every((k) => doc(l, k)?.status === "Verified") ||
      l.review?.result !== "Ready for decision")
  )
    return;
  let label = {
    "In review": "Submit for review",
    Approved: "Approve application",
    Active: "Record disbursement",
    Declined: "Decline application",
  }[status];
  form(
    label,
    "<p>" +
      esc(borrower(l).name) +
      " · " +
      id +
      " · " +
      money(l.amount) +
      "</p><p>Confirm this demo status change. No funds will move.</p>" +
      (status==="Declined"?select("Reason","reason",["Incomplete documents","Unable to verify details","Duplicate application","Withdrawn","Other"]):""),
    label,
    async (v) => {
      if(status==="Declined")l.declineReason=v.reason;
      const stamp={"In review":"submitted",Approved:"approved",Active:"disbursed",Declined:"rejected"}[status];
      l[stamp]=today;l[stamp+"By"]=username;
      l.status = status;
      if (status === "Active") l.start = today;
      await save(id + " · " + status, () => loanView(id));
    },
  );
}
function note(id) {
  form(
    "Log follow-up",
    '<label>Contact outcome<textarea name="text" required maxlength="500" placeholder="Enter a short follow-up note"></textarea></label>',
    "Save note",
    async (d) => {
      if (!d.text) throw Error("Enter an outcome.");
      db.notes.unshift({ ...d, loan: id, date: today, owner: username });
      await save("Follow-up logged", () => loanView(id));
    },
  );
}
function task(id, link) {
  let t = db.tasks.find((t) => t.id === id) || {};
  form(
    id ? "Task details" : "New task",
    field("Task title", "title", t.title) +
      select("Loan", "loan", options(db.loans), link || t.loan) +
      select("Assigned to", "owner", distinctVals([...staff, username, t.owner].filter(Boolean)), t.owner || username) +
      field("Due date", "date", t.date || today, "date") +
      select(
        "Status",
        "done",
        ["Open", "Completed"],
        t.done ? "Completed" : "Open",
      ) +
      (id ? choice("Open linked loan", t.loan, "loan:" + t.loan) : ""),
    "Save task",
    async (d) => {
      if (!d.title) throw Error("Enter a title.");
      d.done = d.done === "Completed";
      if (id) Object.assign(t, d);
      else db.tasks.unshift({ ...d, id: uid("T",1000+db.tasks.length) });
      await save("Task saved", link ? () => loanView(link) : null);
    },
  );
}
function pick(pay) {
  let a = pay ? active().filter((l) => l.deal?.state !== "Approved") : db.loans;
  form(
    pay ? "Record payment" : "Upload document",
    select("Choose loan", "loan", options(a)) +
      (!pay ? select("Document", "kind", checklist) : ""),
    "Continue",
    (d) =>
      pay ? payment(d.loan) : fileForm(d.loan, checklist.indexOf(d.kind)),
  );
}
function loadScript(file, name) {
  if (window[name]) return Promise.resolve();
  return new Promise((resolve, reject) => {
    let script = document.createElement("script");
    script.src = "lib/" + file;
    script.onload = resolve;
    script.onerror = () => reject(Error("Could not load " + name));
    document.head.appendChild(script);
  });
}
function fileForm(id, i) {
  let l = loan(id),
    kind = checklist[i],
    d = doc(l, kind) || {},
    data = d.data,
    filename = d.name;
  form(
    kind,
    "<p>" +
      id +
      " · " +
      esc(borrower(l).name) +
      "<br>Choose a fictional PNG, JPEG or PDF up to 2 MB.</p>" +
      (filename
        ? "<p>Current file · " +
          esc(filename) +
          " " +
          (data
            ? '<a href="' +
              esc(data) +
              '" download="' +
              esc(filename) +
              '">Download</a>'
            : "") +
          "</p>"
        : "") +
      '<label>Sample document<input id="upload" type="file" accept="image/png,image/jpeg,application/pdf"></label><button type="button" id="sample">Use a generated sample image</button><button type="button" id="ocr">' +
      icon("scan-text") +
      ' Extract text from image</button><label>Document text<textarea maxlength="5000" name="text">' +
      esc(d.text) +
      '</textarea></label><p id="match"></p>' +
      field("Expiry date if applicable","expiry",d.expiry||"","date","")+
      select(
        "Staff review",
        "status",
        ["Pending", "Verified", "Mismatch"],
        d.status,
      ) +
      "<p>Verify details manually. Text recognition cannot establish authenticity.</p>",
    "Save review",
    async (v) => {
      if (cloud && data?.length > 480000)
        throw Error("Use a smaller sample file (under 350 KB) in cloud mode.");
      if (!filename) throw Error("Select a sample file first.");
      if (["Approved", "In review"].includes(l.status)) delete l.review;
      if (!d.name) db.files.unshift(d);
      Object.assign(d, v, {
        kind,
        name: filename, reviewedBy:username,
        loan: id,
        data,
        created: today,
      });
      await save("Review saved", () => loanView(id));
    },
  );
  let f = $("dialog form"),
    o = $("#ocr"),
    up = $("#upload"),
    check = () => {
      let t = f.text.value.trim().toLowerCase();
      $("#match").textContent = t
        ? t.includes(borrower(l).name.toLowerCase())
          ? "Applicant name found in text."
          : "Name not found exactly. Check for a mismatch."
        : "No text to compare.";
    };
  f.text.oninput = check;
  check();
  $("#sample").onclick = () => {
    let canvas = document.createElement("canvas");
    canvas.width = 1100;
    canvas.height = 370;
    let ctx = canvas.getContext("2d");
    ctx.fillStyle = "white";
    ctx.fillRect(0, 0, 1100, 370);
    ctx.fillStyle = "black";
    ctx.font = "42px Arial";
    ["IntelliFinance demo only", kind, borrower(l).name, id].forEach(
      (line, j) => ctx.fillText(line, 50, 72 + j * 76, 1000),
    );
    data = canvas.toDataURL();
    filename = "Sample-" + id + ".png";
    up.value = "";
    f.status.value = "Pending";
    f.text.value = "";
    check();
    $("#sample").textContent = "Sample image ready · " + filename;
  };
  up.onchange = () => {
    let file = up.files[0];
    if (!file) return;
    if (
      file.size > 2097152 ||
      !["image/png", "image/jpeg", "application/pdf"].includes(file.type)
    ) {
      up.value = "";
      fault("Select a PNG, JPEG or PDF up to 2 MB.");
      return;
    }
    let reader = new FileReader();
    f.querySelector("[type=submit]").disabled = o.disabled = true;
    reader.onload = () => {
      filename = file.name;
      data = reader.result;
      $("#sample").textContent = "Use a generated sample image";
      f.status.value = "Pending";
      f.text.value = "";
      check();
      f.querySelector("[type=submit]").disabled = o.disabled = false;
    };
    reader.onerror = () => fault("Could not read this file.");
    reader.readAsDataURL(file);
  };
  o.onclick = async () => {
    if (!data?.startsWith("data:image/")) {
      fault("Upload a PNG or JPEG for OCR. Review PDFs manually.");
      return;
    }
    let worker;
    let sample = $("#sample");
    sample.disabled =
      o.disabled =
      up.disabled =
      f.querySelector("[type=submit]").disabled =
        true;
    o.textContent = "Reading image…";
    try {
      await loadScript("tesseract.min.js", "Tesseract");
      let base = new URL("lib/", location.href).href;
      worker = await Tesseract.createWorker("eng", 1, {
        workerPath: base + "worker.min.js",
        corePath: base + "tesseract-core-lstm.wasm.js",
        langPath: base,
        workerBlobURL: false,
      });
      let result = await worker.recognize(data);
      if (!f.isConnected) return;
      f.text.value = result.data.text.slice(0, 5000);
      check();
      $("#error").textContent = "";
    } catch (e) {
      fault("Text extraction unavailable. Enter the text manually.");
    } finally {
      worker?.terminate();
      sample.disabled =
        o.disabled =
        up.disabled =
        f.querySelector("[type=submit]").disabled =
          false;
      o.textContent = "Extract text from image";
    }
  };
}
function search() {
  show(
    "Search workspace",
    '<input id="find" placeholder="Find a page, branch, customer or loan"><div id="matches"></div>',
  );
  let f = $("#find");
  f.oninput = () => {
    let q = f.value.trim().toLowerCase(),
      a = db.customers.filter((c) =>
        [c.name, c.id, c.phone, c.email].join(" ").toLowerCase().includes(q),
      ),
      b = db.loans.filter((l) =>
        (l.id + " " + borrower(l).name).toLowerCase().includes(q),
      );
    $("#matches").innerHTML = choices([
      ...[["New loan","newloan"],["Add customer","customer"],["Register customer","customer"],["EMI calculator","calculator"],["Record payment","pickpay"],["Presentation","showDeck"],["Settings","settings"],["Notifications","notifications"],["Ask IntelliFinance","ask"],["Upload document","pickdoc"]].filter(([p,k])=>q&&p.toLowerCase().includes(q)&&permittedUI(k)).map(([p,k])=>choice(p,"Run command",k)),
      ...menuItems().filter(p=>p.toLowerCase().includes(q)).slice(0,5).map(p=>choice(p,"Open workspace","go:"+p)),
      ...a.slice(0, 5).map((c) => choice(c.name, c.id, "customer:" + c.id)),
      ...branches.filter(x=>q&&x.branch.toLowerCase().includes(q)).slice(0,4).map(x=>choice(x.branch,"Branch","bookBranch:"+x.branch)),
      ...b
        .slice(0, 6)
        .map((l) =>
          choice(borrower(l).name, l.id + " · " + l.status, "loan:" + l.id),
        ),
    ]);
  };
  f.oninput();
}
function breakdown() {
  show(
    "Active loan portfolio",
    choices(
      products.map((p) => {
        let a = active().filter((l) => l.product === p);
        return choice(
          p + " · " + a.length + " loans",
          money(sum(a, (l) => stats(l).pending)) + " outstanding",
          "go:Loans:" + p,
        );
      }),
    ) +
      "<p>Balances exclude future interest. Select a loan type to see its active accounts.</p>",
  );
}
function notifications() {
  let ts = db.tasks.filter((t) => !t.done && t.date <= today);
  show(
    "Notifications",
    choices([
      choice(
        "Settlement queue",
        cases().filter((l) => l.deal.state === "Pending").length + " pending",
        "go:Settlements",
      ),
      choice(
        "Branch alerts",
        performances().filter((x) => 100 * x.ratio < db.goal).length +
          " below target threshold",
        "go:Performance",
      ),
      choice("Review alerts", risk().length + " open", "go:Risk alerts"),
      choice("Overdue loans", overdue().length + " accounts", "go:Collections"),
    ]) +
      "<h3>Tasks due by today</h3>" +
      choices(
        ts.map((t) =>
          choice(t.title + " · " + t.loan, fmt(t.date), "task:" + t.id),
        ),
      ),
  );
}
async function download(p, type) {
  let [head, rows] = dataset(p),
    data = [
      head,
      ...rows.map((row) =>
        row.slice(1).map((x) => (typeof x === "number" ? x : strip(x))),
      ),
    ],
    name = "IntelliFinance-" + p.replaceAll(" ", "-") + "-" + today;
  if (type === "csv") return csvFile(name, data);
  if (type === "xlsx") {
    await loadScript("xlsx.full.min.js", "XLSX");
    let book = XLSX.utils.book_new(),
      sheet = XLSX.utils.aoa_to_sheet(data);
    sheet["!cols"] = head.map((h, i) => ({
      wch: Math.min(
        50,
        Math.max(...data.map((row) => String(row[i]).length)) + 4,
      ),
    }));
    XLSX.utils.book_append_sheet(book, sheet, p);
    XLSX.writeFile(book, name + ".xlsx");
  } else {
    await loadScript("jspdf.umd.min.js", "jspdf");
    let pdf = new jspdf.jsPDF({
        orientation: "landscape",
        unit: "pt",
        format: "a4",
      }),
      w = 782 / head.length,
      y = 0;
    function begin() {
      pdf
        .setFillColor("#181935")
        .rect(0, 0, 842, 63, "F")
        .setFont("helvetica", "bold")
        .setTextColor("#ffffff")
        .setFontSize(17)
        .text("IntelliFinance   /   " + p, 30, 38)
        .setFontSize(10)
        .text("Sample data   |   " + fmt(today), 808, 37, { align: "right" });
      y = 90;
      head.forEach((x, i) =>
        pdf.setTextColor("#564396").text(x, 30 + i * w, y),
      );
      y += 22;
      pdf.setFont("helvetica", "normal").setFontSize(9);
    }
    begin();
    data.slice(1).forEach((row, j) => {
      let lines = row.map((x) =>
          pdf.splitTextToSize(
            String(x).replaceAll("₹", "INR ").replaceAll("—", "-"),
            w - 10,
          ),
        ),
        height = Math.max(...lines.map((x) => x.length)) * 11 + 12;
      if (y + height > 570) {
        pdf.addPage();
        begin();
      }
      if (j % 2 === 0)
        pdf.setFillColor("#f1f1fa").rect(24, y - 12, 792, height, "F");
      lines.forEach((x, i) =>
        pdf.setTextColor("#21243d").text(x, 30 + i * w, y),
      );
      y += height;
    });
    pdf.save(name + ".pdf");
  }
  modal.close();
  toast("Report generated");
}
function exportForm() {
  form(
    "Export report",
    select("Report", "report", reportNames(), "Loans") +
      select("File type", "type", [
        ["pdf", "PDF"],
        ["xlsx", "Excel workbook"],
      ]),
    "Download report",
    (d) => download(d.report, d.type),
  );
}
const handlers = {
  go,
  eligibility,
  loan: loanView,
  customer: customerForm,
  edit: (id) => customerForm(id, false, true),
  addborrower: () => customerForm("", true),
  newloan: newLoan,
  stage,
  note,
  doc: fileForm,
  task,
  taskfor: (id) => task("", id),
  pickpay: () => pick(true),
  pickdoc: () => pick(false),
  export: exportForm,
  download,
  search,
  breakdown,
  notifications,
  settings,
  logout,
  reset: () =>
    admin() &&
    form(
      "Reset demo workspace",
      "<p>All changes, uploaded files and new records will be replaced with the original sample data.</p>",
      "Reset sample data",
      () => {
        db = seed();
        initOps();
        return save("Demo restored", () => {Next.purgeDemo();go("Overview")});
      },
    ),
  menu: () => shell.classList.toggle("open"),
  close: workspaceTrail.dismiss,
  back: workspaceTrail.back,
  more: () => {
    limit += 24;
    workspaceTrail.sync();
    $("#results").innerHTML = results();
  },
};
document.addEventListener("click", async (e) => {
  let b = e.target.closest("[data-act]");
  if (!b || locked || (!db && !b.closest("dialog"))) return;
  let [act, ...args] = b.dataset.act.split(":");
  if(!permittedUI(b.dataset.act))return fault("This action is outside your role.");
  if (act !== "menu") shell.classList.remove("open");
  try {
    await handlers[act](...args);
  } catch (e) {
    fault(e);
  }
});
document.addEventListener("keydown", (e) => {
  if (!db) return;
  if (e.key === "Escape") shell.classList.remove("open");
  if (
    (e.ctrlKey || e.metaKey) &&
    e.key.toLowerCase() === "k" &&
    db &&
    !modal.open
  ) {
    e.preventDefault();
    if(role!=="Customer") handlers.search();
  }
  if (e.key === "Enter" && e.target.matches("tr[data-act]")) e.target.click();
});
document.addEventListener("input", (e) => {
  if (e.target.id === "filter") {
    query = e.target.value;
    limit = 12;
    workspaceTrail.sync();
    $("#results").innerHTML = results();
  }
});
document.addEventListener("change", (e) => {
  if (e.target.id === "status") {
    filter = e.target.value;
    limit = 12;
    workspaceTrail.sync();
    $("#results").innerHTML = results();
  }
  if (e.target.id === "range") {
    range = +e.target.value;
    workspaceTrail.sync();
    $(".trend").innerHTML = trend();
    upgradeUIChart();
  }
});

modal.addEventListener("cancel", (event) => {
  event.preventDefault();
  workspaceTrail.back();
});
