const fs = require("node:fs"),
  vm = require("node:vm"),
  assert = require("node:assert/strict");
const storage = new Map();
const sandbox = {
  innerWidth: 1280,
  console,
  assert,
  document: {
    querySelector: () => ({ addEventListener() {} }),
    addEventListener() {},
    documentElement: { classList: { toggle() {} } },
  },
  window: { addEventListener() {} },
  navigator: { onLine: true },
  localStorage: {
    setItem: (k, v) => storage.set(k, v),
    getItem: (k) => storage.get(k) || null,
  },
  sessionStorage: { getItem: () => null },
  setInterval: () => 0,
  clearInterval,
  setTimeout,
  clearTimeout,
  crypto,
};
const source = [
  "model",
  "app",
  "actions",
  "enterprise",
  "glass",
  "portfolio",
  "advanced",
  "studio",
  "next",
]
  .map((f) => fs.readFileSync("public/" + f + ".js", "utf8"))
  .join("\n");
vm.runInNewContext(
  source +
    `
role="Administrator";username="test";db=seed();initOps();
const snap=Next.snapshot(db.loans,today);
assert.equal(snap.value,sum(active(),l=>stats(l).pending));
assert.equal(snap.bad(90),sum(active().filter(l=>stats(l).days>90),l=>stats(l).pending));
const hist=Next.snapshot(db.loans,day(today,-30));
assert.ok(hist.bal.every(x=>x.l.start<=hist.d));
for(const level of levels)assert.equal(sum(Next.buildReport(today,level,["Balance"]).rows,r=>r[1]),snap.value);
for(const name of ["Command centre","Field desk","Review centre","Report builder","Overview"]){
 const html=name==="Overview"?overview():extraPages[name]();
 assert.ok(!/\\bNaN\\b|\\[object Object\\]/.test(html),name);
 for(const [,k] of html.matchAll(/data-act="([^":]+)/g))assert.equal(typeof handlers[k],"function",k);
}
assert.ok(Next.explain("DPD > 90").includes("loans over 90"));
assert.ok(Next.explain("Compare Bengaluru and Hyderabad").includes("Hyderabad"));
assert.ok(Next.notices().length);
for(const l of active()){let n=Next.score([l]).value;assert.ok(n>=0&&n<=100)}
let l=overdue()[0],before=stats(l).pending,due=stats(l).next;
receipt(l,due.total-(l.partial||0),today,"FD-test","Cash");
assert.ok(stats(l).pending<before);
assert.throws(()=>receipt(l,1,today,"FD-test","Cash"));
let stored=db.customers[1].phone;db.customers[1].phone=db.customers[0].phone;
assert.ok(Next.cases().some(x=>x.label==="Shared contact"));db.customers[1].phone=stored;
console.log("V2 charts, historical balances, reports, command handlers, risk thresholds, exceptions and duplicate receipt checks passed");
`,
  sandbox,
);
