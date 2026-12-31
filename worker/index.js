// Existing customer IDs always start with C. An @ grant is a staff account
// linked by the workspace owner, stored independently of editable book data.
const teamRoles = [
  "Zonal Manager",
  "Regional Manager",
  "Executive",
  "Branch Manager",
  "Credit Officer",
  "Collection Officer",
  "Sales Officer",
];
function grantFor(v) {
  if (
    !v ||
    !teamRoles.includes(v.role) ||
    !Array.isArray(v.offices) ||
    !v.offices.length ||
    v.offices.length > 100 ||
    v.offices.some(
      (b) => typeof b !== "string" || !b || b.length > 90 || /[<>"&:]/.test(b),
    )
  )
    return null;
  if (!teamRoles.slice(0, 3).includes(v.role) && v.offices.length !== 1)
    return null;
  return { role: v.role, offices: [...new Set(v.offices)] };
}
function sliceBook(full, g, user) {
  const collector = g.role === "Collection Officer";
  const loans = full.loans.filter(
    (l) =>
      g.offices.includes(l.branch) &&
      (!collector || (l.start && (!l.officer || l.officer === user))),
  );
  const ids = new Set(loans.map((l) => l.id)),
    linked = new Set(loans.map((l) => l.customer));
  const customers = full.customers.filter(
    (c) => linked.has(c.id) || (!collector && g.offices.includes(c.branch)),
  );
  const data = {
    loans,
    customers,
    targets: {},
    goal: full.goal,
    imports: [],
    expenses: [],
    tickets: [],
    audit: [],
  };
  for (const key of ["files", "tasks", "notes", "promises"])
    data[key] = (full[key] || []).filter((r) => ids.has(r.loan));
  data.issueGoals = {};
  data.dailyGoals = {};
  for (const b of g.offices) {
    if (full.targets?.[b]) data.targets[b] = full.targets[b];
    if (full.issueGoals?.[b]) data.issueGoals[b] = full.issueGoals[b];
  }
  for (const name of new Set([
    user,
    ...loans.map((l) => l.officer).filter(Boolean),
  ]))
    if (full.dailyGoals?.[name]) data.dailyGoals[name] = full.dailyGoals[name];
  if (g.role !== "Credit Officer" && g.role !== "Sales Officer")
    data.files = data.files.map(({ data, text, ...f }) => f);
  if (g.role !== "Sales Officer" && g.role !== "Credit Officer")
    data.customers = customers.map(({ phone, email, photo, ...c }) => ({
      ...c,
      phone: "••••" + String(phone || "").slice(-4),
      email: "Masked",
    }));
  return data;
}
const equal = (x, y) => JSON.stringify(x) === JSON.stringify(y);
// Check a collection receipt against the next unpaid instalment before merging.
function receiptMatches(old, l, e) {
  if (
    ["Pending", "Approved"].includes(old.deal?.state) ||
    old.payments.length >= old.term
  )
    return false;
  const r = old.rate / 1200,
    n = old.term;
  const emi = Math.round(
    r ? (old.amount * r) / (1 - (1 + r) ** -n) : old.amount / n,
  );
  let balance = old.amount;
  for (let i = 0; i < old.payments.length; i++)
    balance -= Math.min(balance, emi - Math.round(balance * r));
  const prev = old.partial || 0,
    interest = Math.round(balance * r);
  const due =
    interest +
    (old.payments.length === n - 1
      ? balance
      : Math.min(balance, emi - interest));
  const cut = prev + e.cash,
    paid = cut === due,
    now = new Date(Date.now() + 19800000).toISOString().slice(0, 10);
  return (
    ["Cash", "Digital", "RTGS", "Cheque"].includes(e.mode) &&
    e.date >= old.entries.at(-1).date &&
    e.date <= now &&
    e.prev === prev &&
    cut <= due &&
    e.full === paid &&
    e.interest === Math.min(e.cash, Math.max(0, interest - prev)) &&
    e.principal === e.cash - e.interest &&
    l.partial === (paid ? 0 : cut) &&
    equal(l.payments, paid ? [...old.payments, e.date] : old.payments) &&
    l.status === (l.payments.length === n ? "Closed" : "Active")
  );
}
function mergeGrant(full, edited, g, user) {
  const orig = sliceBook(full, g, user);
  const sales = g.role === "Sales Officer",
    credit = g.role === "Credit Officer",
    collect = g.role === "Collection Officer";
  const manager = g.role === "Branch Manager";
  if (!sales && !credit && !collect && !manager) return null;
  const out = structuredClone(full);
  const except = (o, keys) =>
    Object.fromEntries(Object.entries(o).filter(([k]) => !keys.includes(k)));
  const ids = new Set(orig.loans.map((l) => l.id));
  if (!equal(orig.customers, edited.customers)) {
    if (!sales) return null;
    for (const c of edited.customers) {
      const old = orig.customers.find((x) => x.id === c.id);
      if (old && equal(c, old)) continue;
      if (
        !g.offices.includes(c.branch) ||
        (old && !g.offices.includes(old.branch))
      )
        return null;
      if (!old && out.customers.some((x) => x.id === c.id)) return null;
      if (
        out.customers.some(
          (x) =>
            x.id !== c.id &&
            (x.phone === c.phone ||
              x.email.toLowerCase() === c.email.toLowerCase()),
        )
      )
        return null;
      if (old)
        Object.assign(
          out.customers.find((x) => x.id === c.id),
          c,
        );
      else out.customers.unshift(c);
    }
  }
  for (const l of edited.loans) {
    const old = orig.loans.find((x) => x.id === l.id);
    if (old && equal(old, l)) continue;
    if (!g.offices.includes(l.branch)) return null;
    if (!old) {
      if (
        !sales ||
        l.officer ||
        out.loans.some((x) => x.id === l.id) ||
        l.status !== "Draft" ||
        l.start ||
        l.deal ||
        l.entries ||
        !out.customers.some(
          (c) => c.id === l.customer && g.offices.includes(c.branch),
        )
      )
        return null;
      out.loans.unshift({ ...l, maker: user });
      ids.add(l.id);
      continue;
    }
    if (manager) {
      const to =
        old.status === "In review"
          ? ["Approved", "Declined"]
          : old.status === "Approved"
            ? ["Active", "Declined"]
            : [];
      if (
        !to.includes(l.status) ||
        !equal(
          except(old, [
            "status",
            "start",
            "entries",
            "approved",
            "approvedBy",
            "disbursed",
            "disbursedBy",
            "rejected",
            "rejectedBy",
            "declineReason",
          ]),
          except(l, [
            "status",
            "start",
            "entries",
            "approved",
            "approvedBy",
            "disbursed",
            "disbursedBy",
            "rejected",
            "rejectedBy",
          ]),
        )
      )
        return null;
      const stamp = new Date(Date.now() + 19800000).toISOString().slice(0, 10);
      const record = out.loans.find((x) => x.id === l.id);
      record.status = l.status;
      if (l.status === "Active") {
        record.start = stamp;
        record.disbursed = stamp;
        record.disbursedBy = user;
        record.entries = [
          {
            kind: "Disbursement",
            date: stamp,
            cash: -record.amount,
            principal: -record.amount,
            interest: 0,
          },
        ];
      } else {
        const key = l.status === "Approved" ? "approved" : "rejected";
        if (key === "rejected")
          record.declineReason = String(l.declineReason || "Other").slice(
            0,
            90,
          );
        record[key] = stamp;
        record[key + "By"] = user;
      }
      continue;
    }
    const permitted = sales
      ? ["status", "submitted", "submittedBy", "review"]
      : credit
        ? ["review"]
        : ["payments", "partial", "entries", "status"];
    if (!equal(except(old, permitted), except(l, permitted))) return null;
    if (
      sales &&
      ((l.review && !equal(l.review, old.review)) ||
        (l.status !== old.status &&
          !(old.status === "Draft" && l.status === "In review")))
    )
      return null;
    if (
      sales &&
      old.status === l.status &&
      (!equal(old.submitted, l.submitted) ||
        !equal(old.submittedBy, l.submittedBy))
    )
      return null;
    if (credit && l.review) l.review.owner = user;
    if (collect) {
      const added = l.entries?.slice(old.entries.length);
      if (
        old.status !== "Active" ||
        !["Active", "Closed"].includes(l.status) ||
        !equal(l.entries.slice(0, old.entries.length), old.entries) ||
        added.length !== 1 ||
        added[0].kind !== "EMI" ||
        !Number.isInteger(added[0].cash) ||
        added[0].cash <= 0
      )
        return null;
      if (!receiptMatches(old, l, added[0])) return null;
      added[0].by = user;
    }
    const pos = out.loans.findIndex((x) => x.id === l.id);
    out.loans[pos] = l;
  }
  if (!equal(orig.files, edited.files)) {
    if (!credit) return null;
    for (const f of edited.files) {
      if (!ids.has(f.loan)) return null;
      const i = out.files.findIndex(
        (x) => x.loan === f.loan && x.kind === f.kind,
      );
      if (i < 0 || !equal(f, out.files[i])) {
        const linked = out.loans.find((l) => l.id === f.loan);
        if (
          ["Approved", "In review"].includes(linked.status) &&
          equal(linked.review, orig.loans.find((l) => l.id === f.loan)?.review)
        )
          delete linked.review;
        f.reviewedBy = user;
        if (i < 0) out.files.push(f);
        else out.files[i] = f;
      }
    }
  }
  for (const k of ["tasks", "notes", "promises"]) {
    const rows = edited[k] || [];
    if (equal(orig[k], rows)) continue;
    if (!collect || rows.some((r) => !ids.has(r.loan))) return null;
    if (k !== "tasks") {
      if (
        rows.length < orig[k].length ||
        !equal(rows.slice(rows.length - orig[k].length), orig[k])
      )
        return null;
      for (const r of rows.slice(0, rows.length - orig[k].length))
        r.owner = user;
    }
    out[k] = [...rows, ...(out[k] || []).filter((r) => !ids.has(r.loan))];
  }
  return out;
}
function checkedDecisions(old, next, user) {
  for (const l of next.loans) {
    const before = old?.loans.find((x) => x.id === l.id);
    if (!before) {
      if (old && l.status !== "Draft") return false;
      continue;
    }
    if (before.maker && l.maker !== before.maker) return false;
    if (before.submittedBy && l.submittedBy !== before.submittedBy)
      return false;
    if (l.status === before.status) continue;
    if (l.status === "Approved" || (l.status === "Active" && !before.start)) {
      if (
        [before.maker, before.submittedBy, before.review?.owner].includes(user)
      )
        return false;
      if (
        before.status !==
          (l.status === "Approved" ? "In review" : "Approved") ||
        before.review?.result !== "Ready for decision" ||
        !["Identity proof", "Income proof"].every((k) =>
          old.files.some(
            (f) => f.kind === k && f.loan === l.id && f.status === "Verified",
          ),
        )
      )
        return false;
    }
  }
  return true;
}

const enc = new TextEncoder();
const hex = (b) =>
  Array.from(new Uint8Array(b), (x) => x.toString(16).padStart(2, "0")).join(
    "",
  );
const random = () => hex(crypto.getRandomValues(new Uint8Array(24)));
const hash = async (text) =>
  hex(await crypto.subtle.digest("SHA-256", enc.encode(text)));
async function digest(pass, salt) {
  let key = await crypto.subtle.importKey(
    "raw",
    enc.encode(pass),
    "PBKDF2",
    false,
    ["deriveBits"],
  );
  return hex(
    await crypto.subtle.deriveBits(
      {
        name: "PBKDF2",
        salt: enc.encode(salt),
        iterations: 100000,
        hash: "SHA-256",
      },
      key,
      256,
    ),
  );
}
const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
async function otp(secret, code, now) {
  if (!/^\d{6}$/.test(code)) return false;
  let bits = Array.from(secret, (x) =>
    alphabet.indexOf(x).toString(2).padStart(5, "0"),
  ).join("");
  let key = await crypto.subtle.importKey(
    "raw",
    new Uint8Array(bits.match(/.{8}/g).map((x) => parseInt(x, 2))),
    { name: "HMAC", hash: "SHA-1" },
    false,
    ["sign"],
  );
  for (let shift of [0, -1, 1]) {
    let buf = new ArrayBuffer(8);
    new DataView(buf).setUint32(4, Math.floor(now / 30000) + shift);
    let bytes = new Uint8Array(await crypto.subtle.sign("HMAC", key, buf));
    if (
      (new DataView(bytes.buffer).getUint32(bytes[19] & 15) & 2147483647) %
        1000000 ===
      Number(code)
    )
      return true;
  }
  return false;
}
function response(data, status = 200, cookie) {
  let headers = { "Cache-Control": "no-store" };
  if (cookie !== undefined)
    headers["Set-Cookie"] =
      "__Host-fin=" +
      cookie +
      "; Max-Age=" +
      (cookie ? 28800 : 0) +
      "; Path=/; HttpOnly; Secure; SameSite=Strict";
  return Response.json(data, { status, headers });
}
const fail = (error, status = 400) => response({ error }, status);
async function api(req, env, url) {
  if (
    req.method !== "POST" ||
    req.headers.get("origin") !== url.origin ||
    req.headers.get("content-type") !== "application/json"
  )
    return fail("Invalid request", 403);
  const db = env.DB,
    stmt = (q, ...a) => db.prepare(q).bind(...a),
    now = Date.now();
  const action = url.pathname.slice(5),
    raw = await req.text();
  if (raw.length > 1400000)
    return fail("Workspace too large. Keep attachments in the local demo.");
  const v = JSON.parse(raw),
    token = await hash(
      (req.headers.get("cookie") || "").match(
        /(?:^|;\s*)__Host-fin=([a-f0-9]+)/,
      )?.[1] || "",
    );
  const session = await stmt(
    "SELECT s.*,a.owner,a.otp,a.customer FROM sessions s JOIN accounts a ON a.name=s.name WHERE token=? AND expires>?",
    token,
    now,
  ).first();
  let user = session?.name,
    owner = session?.owner;
  let isAdmin = user && user === owner;
  let grant = null;
  if (session?.customer?.startsWith("@")) {
    grant = grantFor(JSON.parse(session.customer.slice(1)));
    if (!grant) return fail("Invalid access assignment", 403);
    session.customer = null;
  }
  if (action === "logout") {
    await stmt("DELETE FROM sessions WHERE token=?", token).run();
    return response({}, 200, "");
  }
  if (["register", "login", "recover", "invite"].includes(action)) {
    let name = String(v.name || "").toLowerCase(),
      pass = v.pass;
    if (
      !/^[a-z0-9_]{4,30}$/.test(name) ||
      typeof pass !== "string" ||
      pass.length < 12 ||
      pass.length > 128
    )
      return fail(
        "Use 4–30 letters, numbers or underscores and a password of 12–128 characters.",
      );
    let a = await stmt("SELECT * FROM accounts WHERE name=?", name).first(),
      salt = random(),
      recovery = random();
    if (action === "register" || action === "invite") {
      if (action === "invite" && !isAdmin)
        return fail("Administrator required", 403);
      if (a) return fail("Choose another username.");
      let customer =
        action === "invite" && v.customer && v.customer !== "staff"
          ? v.customer
          : null;
      if (customer) {
        let book = JSON.parse(
          (await stmt("SELECT data FROM books WHERE owner=?", owner).first())
            .data,
        );
        if (!book?.customers.some((c) => c.id === customer))
          return fail("Choose a customer.");
      }
      if (action === "invite" && v.scope) {
        const assigned = grantFor(v.scope);
        if (!assigned || customer)
          return fail("Check role and office assignment.");
        customer = "@" + JSON.stringify(assigned);
      }
      let batch = [
        stmt(
          "INSERT INTO accounts(name,salt,digest,recovery,owner,customer) VALUES (?,?,?,?,?,?)",
          name,
          salt,
          await digest(pass, salt),
          await hash(recovery),
          action === "invite" ? owner : name,
          customer,
        ),
      ];
      if (action === "register")
        batch.push(stmt("INSERT INTO books(owner) VALUES (?)", name));
      await db.batch(batch);
      return response({ recovery });
    }
    if (!a || a.retry > now)
      return fail("Check credentials or retry in 5 minutes.", 403);
    if (
      action === "recover"
        ? (await hash(String(v.key))) !== a.recovery
        : (await digest(pass, a.salt)) !== a.digest ||
          (a.otp && !(await otp(a.otp, v.code, now)))
    ) {
      await stmt(
        "UPDATE accounts SET failures=failures+1,retry=CASE WHEN failures>=4 THEN ? ELSE 0 END WHERE name=?",
        now + 300000,
        name,
      ).run();
      return fail(
        "Check credentials and authenticator code. Five failures pause sign-in for five minutes.",
        403,
      );
    }
    if (action === "recover") {
      await db.batch([
        stmt(
          "UPDATE accounts SET salt=?,digest=?,recovery=?,otp=NULL,failures=0,retry=0 WHERE name=?",
          salt,
          await digest(pass, salt),
          await hash(recovery),
          name,
        ),
        stmt("DELETE FROM sessions WHERE name=?", name),
      ]);
      return response({ recovery });
    }
    await stmt(
      "CREATE TABLE IF NOT EXISTS login_log (name TEXT, stamp INTEGER, device TEXT)",
    ).run();
    let t = random();
    await db.batch([
      stmt(
        "INSERT INTO login_log(name,stamp,device) VALUES(?,?,?)",
        name,
        now,
        (req.headers.get("user-agent") || "Browser").slice(0, 160),
      ),
      stmt(
        "DELETE FROM login_log WHERE name=? AND stamp<?",
        name,
        now - 30 * 86400000,
      ),
      stmt("UPDATE accounts SET failures=0,retry=0 WHERE name=?", name),
      stmt("DELETE FROM sessions WHERE expires<? OR token=?", now, token),
      stmt(
        "INSERT INTO sessions(token,name,created,expires,device) VALUES (?,?,?,?,?)",
        await hash(t),
        name,
        now,
        now + 28800000,
        (req.headers.get("user-agent") || "Browser").slice(0, 160),
      ),
    ]);
    return response({ name }, 200, t);
  }
  if (!session || v.user !== user)
    return fail("Session changed. Sign in again.", 401);
  if (action === "team" && isAdmin) {
    const rows = await stmt(
      "SELECT name,customer FROM accounts WHERE owner=? AND name<>?",
      owner,
      owner,
    ).all();
    return response({
      members: rows.results.map((a) => ({
        name: a.name,
        scope: a.customer?.startsWith("@")
          ? JSON.parse(a.customer.slice(1))
          : null,
        kind: a.customer ? "Customer" : "Employee",
      })),
    });
  }
  if (action === "assign" && isAdmin) {
    const assigned = grantFor(v.scope);
    if (!assigned) return fail("Choose one staff role and its locations.");
    const account = await stmt(
      "SELECT customer FROM accounts WHERE name=? AND owner=? AND name<>?",
      v.name,
      owner,
      owner,
    ).first();
    if (!account || (account.customer && !account.customer.startsWith("@")))
      return fail("Choose a linked staff member.");
    await db.batch([
      stmt(
        "UPDATE accounts SET customer=? WHERE name=? AND owner=?",
        "@" + JSON.stringify(assigned),
        v.name,
        owner,
      ),
      stmt("DELETE FROM sessions WHERE name=?", v.name),
    ]);
    return response({});
  }
  if (action === "revision")
    return response(
      await stmt("SELECT version FROM books WHERE owner=?", owner).first(),
    );
  if (action === "read") {
    let b = await stmt(
      "SELECT data,version FROM books WHERE owner=?",
      owner,
    ).first();
    let data = JSON.parse(b.data);
    if (grant) data = sliceBook(data, grant, user);
    if (session.customer) {
      const id = session.customer,
        customers = data.customers.filter((c) => c.id === id);
      if (customers.length !== 1)
        return fail("Customer record unavailable.", 403);
      data = {
        customers,
        loans: data.loans
          .filter((l) => l.customer === id)
          .map(
            ({
              review,
              maker,
              submittedBy,
              approvedBy,
              rejectedBy,
              disbursedBy,
              officer,
              ...l
            }) => ({
              ...l,
              entries: l.entries?.map(({ reason, ref, by, ...e }) => e),
            }),
          ),
        tickets: data.tickets.filter((t) => t.customer === id),
        notes: [],
        tasks: [],
        files: [],
      };
    }
    return response({
      user,
      grant,
      isAdmin,
      customer: session.customer,
      version: b.version,
      db: data,
      otp: !!session.otp,
    });
  }
  if (action === "loginLog") {
    await stmt(
      "CREATE TABLE IF NOT EXISTS login_log (name TEXT, stamp INTEGER, device TEXT)",
    ).run();
    const log = await stmt(
      "SELECT stamp,device FROM login_log WHERE name=? AND stamp>=? ORDER BY stamp DESC LIMIT 30",
      user,
      now - 30 * 86400000,
    ).all();
    return response({ rows: log.results });
  }
  if (action === "devices") {
    let list = await stmt(
      "SELECT created,device,token=? AS current FROM sessions WHERE name=? AND expires>? ORDER BY created DESC",
      token,
      user,
      now,
    ).all();
    return response({ list: list.results });
  }
  if (action === "endDevice" && Number.isSafeInteger(v.since)) {
    await stmt(
      "DELETE FROM sessions WHERE name=? AND created=? AND token<>?",
      user,
      v.since,
      token,
    ).run();
    return response({});
  }
  if (action === "revoke") {
    await stmt(
      "DELETE FROM sessions WHERE name=? AND token<>?",
      user,
      token,
    ).run();
    return response({});
  }
  if (action === "setup" && !session.otp) {
    const secret = Array.from(
      crypto.getRandomValues(new Uint8Array(32)),
      (x) => alphabet[x % 32],
    ).join("");
    await stmt(
      "UPDATE sessions SET pending=? WHERE token=?",
      secret,
      token,
    ).run();
    return response({ secret });
  }
  if (action === "confirm" && !session.otp && session.pending) {
    if (!(await otp(session.pending, v.code, now)))
      return fail("Enter the current six-digit code.");
    await db.batch([
      stmt("UPDATE accounts SET otp=? WHERE name=?", session.pending, user),
      stmt("DELETE FROM sessions WHERE name=? AND token<>?", user, token),
      stmt("UPDATE sessions SET pending=NULL WHERE token=?", token),
    ]);
    return response({});
  }
  // Three owner-specific rollback points. A stale writer cannot overwrite newer records.
  const ensureArchive = () =>
    stmt(
      "CREATE TABLE IF NOT EXISTS book_history (owner TEXT, revision INTEGER, saved INTEGER, data TEXT NOT NULL, PRIMARY KEY(owner,revision))",
    ).run();
  async function writeVersion(data, expected) {
    await ensureArchive();
    const result = await db.batch([
      stmt(
        "INSERT OR IGNORE INTO book_history(owner,revision,saved,data) SELECT owner,version,?,data FROM books WHERE owner=? AND version=? AND data IS NOT NULL",
        now,
        owner,
        expected,
      ),
      stmt(
        "UPDATE books SET previous=data,data=?,version=version+1 WHERE owner=? AND version=?",
        data,
        owner,
        expected,
      ),
      stmt(
        "DELETE FROM book_history WHERE owner=? AND revision NOT IN (SELECT revision FROM book_history WHERE owner=? ORDER BY revision DESC LIMIT 3)",
        owner,
        owner,
      ),
    ]);
    return result[1];
  }
  if (action === "history" && isAdmin) {
    await ensureArchive();
    const a = await stmt(
      "SELECT revision,saved FROM book_history WHERE owner=? ORDER BY revision DESC LIMIT 3",
      owner,
    ).all();
    return response({ items: a.results });
  }
  if (action === "rollBack" && isAdmin) {
    await ensureArchive();
    const item = await stmt(
      "SELECT data FROM book_history WHERE owner=? AND revision=?",
      owner,
      v.revision,
    ).first();
    if (!item) return fail("Snapshot unavailable.", 404);
    const previous = JSON.parse(item.data);
    previous.audit = [
      [
        new Date(now).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }),
        user,
        "Administrator",
        "Restored revision " + v.revision,
        "Settings",
      ],
      ...(previous.audit || []),
    ];
    if (enc.encode(JSON.stringify(previous)).length > 900000)
      return fail("Snapshot too large.");
    const result = await writeVersion(JSON.stringify(previous), v.version);
    return result.meta.changes
      ? response({})
      : fail("Refresh before restoring.", 409);
  }
  if (action === "restore" && isAdmin) {
    let r = await stmt(
      "UPDATE books SET data=previous,previous=data,version=version+1 WHERE owner=? AND version=? AND previous IS NOT NULL",
      owner,
      v.version,
    ).run();
    return r.meta.changes
      ? response({})
      : fail("No previous save or a newer change exists.");
  }
  if (action === "request" && session.customer) {
    const b = await stmt(
        "SELECT data,version FROM books WHERE owner=?",
        owner,
      ).first(),
      record = JSON.parse(b.data);
    if (
      typeof v.text !== "string" ||
      !v.text.trim() ||
      v.text.length > 200 ||
      /[<>]/.test(v.text) ||
      !record.customers.some((c) => c.id === session.customer)
    )
      return fail("Check request details.");
    let date = new Date(now + 19800000).toISOString().slice(0, 10);
    if (v.file) {
      if (
        !/^data:(image\/(png|jpeg)|application\/pdf);base64,[a-zA-Z0-9+/=]+$/.test(
          v.file,
        ) ||
        v.file.length > 300000 ||
        !["Identity proof", "Income proof"].includes(v.kind) ||
        !record.loans.some(
          (l) =>
            l.customer === session.customer &&
            l.id === v.loan &&
            ["Draft", "In review"].includes(l.status),
        )
      )
        return fail("Use a small sample document for a pending application.");
      let item = {
        kind: v.kind,
        loan: v.loan,
        status: "Pending",
        name: "Borrower sample",
        text: "",
        created: date,
        data: v.file,
      };
      record.files = record.files.filter(
        (f) => f.loan !== v.loan || f.kind !== v.kind,
      );
      record.files.push(item);
      delete record.loans.find((l) => l.id === v.loan).review;
    }
    record.tickets.unshift({
      customer: session.customer,
      text: v.text,
      date,
      done: false,
    });
    record.audit.unshift([date, user, "Customer", v.text, "Customer portal"]);
    const payload = JSON.stringify(record);
    if (enc.encode(payload).length > 900000) return fail("Workspace full.");
    const r = await writeVersion(payload, b.version);
    return r.meta.changes ? response({}) : fail("Please retry.");
  }
  if (action === "save" && !session.customer) {
    let data = JSON.stringify(v.db);
    if (
      !data ||
      enc.encode(data).length > 900000 ||
      !Array.isArray(v.db.loans) ||
      !Array.isArray(v.db.customers)
    )
      return fail(
        "Workspace too large or invalid. Use small fictional records.",
      );
    if (!safeBook(v.db))
      return fail(
        "Check special characters, attachment type and loan details.",
      );
    const old = JSON.parse(
      (await stmt("SELECT data FROM books WHERE owner=?", owner).first()).data,
    );
    let changed = v.db;
    if (grant) {
      changed = mergeGrant(old, v.db, grant, user);
      if (!changed) return fail("Outside the assigned role or branch.", 403);
    } else if (!isAdmin && (!old || !staffAllowed(old, v.db)))
      return fail("Administrator approval required.", 403);
    if (!checkedDecisions(old, changed, user))
      return fail(
        "A different checker and completed reviews are required.",
        403,
      );
    if (old) {
      for (const l of changed.loans) {
        const before = old.loans.find((x) => x.id === l.id);
        if (!before) l.maker = user;
        else if (before.status === "Draft" && l.status === "In review")
          l.submittedBy = user;
      }
      const event = v.db.audit?.[0] || [];
      changed.audit = [
        [
          new Date(now).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" }),
          user,
          isAdmin ? "Administrator" : grant?.role || "Employee",
          String(event[3] || "Updated book").slice(0, 240),
          String(event[4] || "Workspace").slice(0, 64),
        ],
        ...(old.audit || []),
      ];
    }
    data = JSON.stringify(changed);
    if (!safeBook(changed) || enc.encode(data).length > 900000)
      return fail("Workspace full or invalid.");
    let r = await writeVersion(data, v.version);
    return r.meta.changes
      ? response({ db: grant ? sliceBook(changed, grant, user) : changed })
      : fail(
          "Newer records were found. Reloaded the latest version. Retry the change.",
          409,
        );
  }
  return fail("Unavailable", 403);
}
function safeBook(data) {
  function clean(obj) {
    if (typeof obj === "string") return !/[<>"`]/.test(obj);
    if (obj && typeof obj === "object")
      return Object.keys(obj).every(
        (k) =>
          !["__proto__", "constructor", "prototype"].includes(k) &&
          clean(obj[k]),
      );
    return true;
  }
  return (
    clean(data) &&
    new Set(data.loans.map((x) => x.id)).size === data.loans.length &&
    new Set(data.customers.map((x) => x.id)).size === data.customers.length &&
    data.loans.every(
      (l) =>
        /^LN-\d+$/.test(l.id) &&
        l.term >= 1 &&
        l.term <= 120 &&
        Number.isInteger(l.term),
    ) &&
    data.customers.every((c) => /^C\d+$/.test(c.id)) &&
    (data.files || []).every(
      (f) =>
        !f.data ||
        /^data:(image\/(png|jpeg)|application\/pdf);base64,/.test(f.data),
    )
  );
}
function staffAllowed(old, next) {
  const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  if (
    ![
      "targets",
      "goal",
      "imports",
      "expenses",
      "issueGoals",
      "dailyGoals",
      "casesV2",
      "reconciliations",
    ].every((k) => eq(old[k], next[k]))
  )
    return false;
  let rows = new Map(next.loans.map((l) => [l.id, l]));
  if (rows.size !== next.loans.length || old.loans.some((l) => !rows.has(l.id)))
    return false;
  for (let l of next.loans) {
    const o = old.loans.find((x) => x.id === l.id);
    if (!o) {
      if (l.status !== "Draft" || l.start || l.entries || l.deal) return false;
      continue;
    }
    if (
      ![
        "branch",
        "amount",
        "term",
        "rate",
        "start",
        "customer",
        "officer",
        "product",
      ].every((k) => eq(o[k], l[k]))
    )
      return false;
    if (
      o.status !== l.status &&
      !(
        (o.status === "Draft" && l.status === "In review") ||
        (o.status === "Active" && ["Closed", "Settled"].includes(l.status))
      )
    )
      return false;
    if (
      (l.deal?.state === "Approved" && o.deal?.state !== "Approved") ||
      (l.deal?.state === "Completed" &&
        o.deal?.state !== "Approved" &&
        o.deal?.state !== "Completed")
    )
      return false;
    if (
      o.deal?.state === "Approved" &&
      (l.deal?.amount !== o.deal.amount || l.deal?.waiver !== o.deal.waiver)
    )
      return false;
    if (
      o.entries &&
      (!eq(o.entries, l.entries?.slice(0, o.entries.length)) ||
        l.entries
          .slice(o.entries.length)
          .some((e) => !["Settlement", "Waiver", "EMI"].includes(e.kind)))
    )
      return false;
  }
  return true;
}
export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname.startsWith("/api/")) {
      try {
        return await api(req, env, url);
      } catch {
        return fail("The workspace could not complete this request.", 500);
      }
    }
    const key = url.pathname === "/" ? "/index.html" : url.pathname;
    if (!Object.hasOwn(files, key))
      return new Response("Not found", { status: 404 });
    const [type, data] = files[key];
    let bytes = atob(data),
      arr = new Uint8Array(bytes.length);
    for (let i = 0; i < arr.length; i++) arr[i] = bytes.charCodeAt(i);
    let body = new Blob([arr])
      .stream()
      .pipeThrough(new DecompressionStream("gzip"));
    return new Response(body, {
      headers: {
        "Content-Type": type,
        "X-Content-Type-Options": "nosniff",
        "Content-Security-Policy":
          "default-src 'self'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self' blob: data:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; object-src 'none'; base-uri 'none'; form-action 'self'",
        "Cache-Control": key.startsWith("/lib/")
          ? "public,max-age=86400"
          : "no-cache",
      },
    });
  },
};
