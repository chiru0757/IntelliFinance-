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
    let t = random();
    await db.batch([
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
    if (session.customer) {
      const id = session.customer,
        customers = data.customers.filter((c) => c.id === id);
      if (customers.length !== 1)
        return fail("Customer record unavailable.", 403);
      data = {
        customers,
        loans: data.loans
          .filter((l) => l.customer === id)
          .map(({ review, ...l }) => ({
            ...l,
            entries: l.entries?.map(({ reason, ref, ...e }) => e),
          })),
        tickets: data.tickets.filter((t) => t.customer === id),
        notes: [],
        tasks: [],
        files: [],
      };
    }
    return response({
      user,
      isAdmin,
      customer: session.customer,
      version: b.version,
      db: data,
      otp: !!session.otp,
    });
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
    const r = await stmt(
      "UPDATE books SET previous=data,data=?,version=version+1 WHERE owner=? AND version=?",
      payload,
      owner,
      b.version,
    ).run();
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
    if (!isAdmin) {
      let old = JSON.parse(
        (await stmt("SELECT data FROM books WHERE owner=?", owner).first())
          .data,
      );
      if (!old || !staffAllowed(old, v.db))
        return fail("Administrator approval required.", 403);
    }
    let r = await stmt(
      "UPDATE books SET previous=data,data=?,version=version+1 WHERE owner=? AND version=?",
      data,
      owner,
      v.version,
    ).run();
    return r.meta.changes
      ? response({})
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
    !["targets", "goal", "imports", "expenses"].every((k) =>
      eq(old[k], next[k]),
    )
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
