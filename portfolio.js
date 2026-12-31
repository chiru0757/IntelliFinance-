"use strict";

// All overview panels use the same service-branch scope. A month selects
// disbursements only. Outstanding balances are always today's snapshot.
const bookView = (() => {
  let scope = {}, group = "zone", period = today.slice(0,7);
  const reset = () => { scope = {}; group = "zone"; period = today.slice(0,7); };
  const cap = k => k[0].toUpperCase() + k.slice(1);
  const periodLabel = m => fmt(m+"-01").slice(3);
  const matches = (b,keys=levels) => keys.every(k => !scope[k] || b[k] === scope[k]);
  const locations = () => branches.filter(b=>matches(b));
  const loans = (bs=locations()) => db.loans.filter(l=>bs.includes(branchOf(l)));
  const distinct = ls => new Set(ls.map(l=>l.customer)).size;
  const modes = ["Cash","Digital","RTGS","Cheque"];
  const methodField = () => select("Payment method","mode",[["","Choose method"],...modes]);
  const isActive = l=>l.status==="Active";
  const principal = l=>Math.max(0,stats(l).pending);
  const late = l=>stats(l).overdue;
  const serious = l=>stats(l).days>90;
  const issuedIn = (ls,m)=>ls.filter(l=>l.start?.slice(0,7)===m);
  const cash = e=>e.cash;
  const amount = l=>l.amount;
  const emi = e=>e.kind==="EMI" || e.kind==="EMI reversal";
  const promises = ls=>(db.promises || []).filter(p=>ls.some(l=>l.id===p.loan));
  const chain = b=>levels.map(k=>b[k]).join(" › ");
  const short = v=>'<span title="'+money(v)+'">'+compact(v)+'</span>';
  const inset = (title,body,cls="")=>'<section class="glass bookBox '+cls+'"><h2>'+title+'</h2>'+body+'</section>';
  const text = str=>'<p class="bookHint">'+str+'</p>';
  function summaryFor(ls,m=period){
    const live=ls.filter(isActive), funded=ls.filter(l=>l.start), monthLoans=issuedIn(ls,m);
    const events=funded.flatMap(l=>l.entries||[]);
    const red=live.filter(serious);
    return {live, funded, monthLoans, events, red,
      customers:distinct(funded), borrowers:distinct(live), portfolio:sum(live,principal),
      out:sum(funded,amount), month:sum(monthLoans,amount),
      collected:sum(events.filter(emi),cash), overdue:sum(live,late),
      par:sum(red,principal), arrears:sum(red,late)};
  }
  function flow(n){
    const periods=Array.from({length:n},(_,i)=>month(today.slice(0,8)+"01",i-n+1).slice(0,7));
    const ls=loans(), events=ls.flatMap(l=>l.entries||[]).filter(emi);
    return {periods,a:periods.map(m=>sum(issuedIn(ls,m),amount)),
      b:periods.map(m=>sum(events.filter(e=>e.date.startsWith(m)),cash))};
  }
  function filters(){
    return '<section class="glass bookFilters">'+levels.map((k,i)=>{
      const bs=branches.filter(b=>matches(b,levels.slice(0,i)));
      return select(cap(k),"book_"+k,[["*","All "+(k==="branch"?"branches":k+"s")],...new Set(bs.map(b=>b[k]))],scope[k]||"*");
    }).join("")+btn("Reset","bookReset","rotate-ccw")+'</section>';
  }
  const metrics = [
    ["portfolio","Portfolio value","wallet","#baabff"],
    ["out","Total disbursed","banknote","#70d2fd"],
    ["active","Active loans","layers-3","#bda7ff"],
    ["collected","EMI collected","credit-card","#55e2ca"],
    ["overdue","Overdue EMI","clock-3","#ff94b6"]
  ];
  function cards(s){
    const low=s.live.filter(l=>late(l)>0).length;
    const sub=["Outstanding principal",s.customers+" unique customers",s.borrowers+" active customers","Net of reversals",low+" overdue accounts"];
    return '<div class="bookStats">'+metrics.map(([key,name,ic,color],i)=>{
      let value=key==="active"?s.live.length:s[key];
      return '<button class="glass bkMetric" style="--ink:'+color+'" data-act="bookDetail:'+key+'"><span>'+
       icon(ic,17)+name+'</span><strong title="'+(key==="active"?value:money(value))+'">'+
       (key==="active"?value:compact(value))+'</strong><small>'+sub[i]+'</small></button>';
    }).join("")+'</div>';
  }
  // Regions with identical names in different zones must not be merged.
  function groups(){
    const map=new Map();
    for(const b of locations()){
      const key=group==="region"?b.region+" · "+b.zone:b[group];
      if(!map.has(key))map.set(key,[]);
      map.get(key).push(b);
    }
    return Array.from(map,([name,bs])=>({name,bs,s:summaryFor(loans(bs))}))
      .sort((a,b)=>b.s.portfolio-a.s.portfolio);
  }
  const headers = ()=>[cap(group),"Portfolio","Active customers","Active loans","Disbursed",periodLabel(period),"EMI collected","Overdue","DPD > 90"];
  const values = s=>[s.portfolio,s.borrowers,s.live.length,s.out,s.month,s.collected,s.overdue,s.red.length];
  function split(s){
    const rows=groups(), peak=Math.max(1,...rows.map(r=>r.s.portfolio));
    const view=rows.map(({name,s},i)=>["bookGroup:"+i,
      '<b class="bkName">'+esc(name)+icon("chevron-right",14)+'</b>',
      ...values(s).map((v,j)=>j===0?'<span class="bkLine" style="--pct:'+100*v/peak+'%">'+short(v)+'</span>':[1,2,7].includes(j)?v:short(v))]);
    return '<section class="glass bkGeo"><div class="bkHead"><div><h2>Portfolio by '+group+'</h2>'+
      text("Select a row to drill down. Balances as of "+fmt(today)+".")+'</div><div class="bkMonth">'+
      '<button data-act="bookDetail:month"><small>Monthly disbursements</small><b>'+compact(s.month)+'</b></button>'+
      '<input name="bookMonth" aria-label="Disbursement month" type="month" min="1900-01" max="'+today.slice(0,7)+'" value="'+period+'">'+
      '<button data-act="bookCsv" title="Download this table as CSV" aria-label="Download portfolio CSV">'+icon("download",17)+'</button>'+'</div></div><div class="bkTabs">'+levels.map(k=>
      '<button data-act="bookLevel:'+k+'" aria-pressed="'+(k===group)+'">'+cap(k)+'</button>').join("")+'</div>'+
      table(headers(),view)+'</section>';
  }
  function stageLists(ls){
    const unlinked=db.customers.filter(c=>locations().some(b=>c.branch===b.branch)&&!db.loans.some(l=>l.customer===c.id));
    return [[...unlinked,...ls],ls.filter(l=>l.status!=="Draft"),ls.filter(l=>l.start||l.status==="Approved"),ls.filter(l=>l.start)];
  }
  const names=["Leads","Logins","Approved","Disbursed"];
  function funnel(ls){
    const steps=stageLists(ls), total=steps[0].length;
    return inset("Loan funnel",text("All time · share of leads")+'<div class="steps">'+steps.map((items,i)=>
      '<button data-act="bookStage:'+i+'"><span>'+names[i]+'</span><i style="--step:'+i+';--color:'+colors[i]+'"></i><b>'+items.length+'<small>'+pct(items.length,total)+'</small></b></button>'
    ).join("")+'</div>'+btn("Register lead","bookLead","user-plus"),"bkFunnel");
  }
  function heatmap(){
    const periods=flow(8).periods;
    const matrix=locations().map(b=>({b,values:periods.map(m=>sum(issuedIn(loans([b]),m),amount))}));
    const peak=Math.max(1,...matrix.flatMap(r=>r.values));
    return inset("Branch activity",text("Select a cell for branch details. Scroll for more branches.")+
      '<div class="cells"><span></span>'+periods.map(m=>'<span>'+periodLabel(m).slice(0,3)+'</span>').join("")+
      matrix.map(({b,values})=>'<button data-act="bookBranch:'+b.branch+'">'+(b.area||b.city)+'</button>'+
      values.map((v,i)=>{
        const label=b.branch+" · "+periodLabel(periods[i])+" · "+money(v);
        return '<button class="cell" data-act="bookBranch:'+b.branch+':'+periods[i]+'" title="'+label+'" aria-label="'+label+'" style="--power:'+v/peak+'"></button>';
      }).join("")).join("")+'</div><output>Disbursed · '+periodLabel(periods[0])+' – '+periodLabel(periods.at(-1))+'</output>',"branchHeat");
  }
  function mix(s){
    const receipts=s.events.filter(e=>emi(e)||e.kind==="Settlement");
    const total=sum(receipts,cash);
    const parts=[...modes,"Unrecorded"].map(k=>[k,sum(receipts.filter(e=>(modes.includes(e.mode)?e.mode:"Unrecorded")===k),cash)]);
    return inset("Payment mix",text("Share of net EMI and settlement receipts")+
      '<div class="bkBar">'+parts.map(([k,v],i)=>'<i style="background:'+(colors[i]||"#9195b5")+';width:'+(total?100*v/total:0)+'%"></i>').join("")+'</div>'+
      parts.map(([k,v],i)=>!v && i===4?"":'<button class="bkRow" data-act="bookMode:'+i+'"><i style="background:'+(colors[i]||"#9195b5")+'"></i>'+k+'<span>'+short(v)+'</span><b>'+pct(v,total)+'</b></button>').join("")+
      (receipts.some(e=>e.sampleMode)?text("Opening sample receipts use illustrative methods."):""));
  }
  function riskBox(s){
    return inset("DPD & portfolio at risk",text("Loans more than 90 days past due")+
      '<button class="riskTotal" data-act="bookDetail:red"><strong>'+s.red.length+'</strong> loans · '+distinct(s.red)+' customers '+icon("arrow-up-right",16)+'</button>'+
      '<div class="bkRow">Principal at risk<b>'+short(s.par)+'</b></div>'+
      '<div class="bkRow">PAR > 90<b>'+pct(s.par,s.portfolio)+'</b></div>'+
      '<div class="bkRow">Overdue EMIs<b>'+short(s.arrears)+'</b></div>'+
      '<div class="bkAges">'+[[1,30],[31,60],[61,90]].map(([from,to])=>
        '<button data-act="bookAges:'+from+':'+to+'">'+from+'–'+to+' days <b>'+s.live.filter(l=>stats(l).days>=from && stats(l).days<=to).length+'</b></button>'
      ).join("")+'</div>'+text("NPA review only · DPD starts at the oldest unpaid EMI."));
  }
  function ptpState(p){
    const l=loan(p.loan);
    const entries=(l.entries||[]).slice(p.from);
    // Each reversal immediately follows the receipt it cancels.
    const received=sum(entries.filter((e,i)=>e.kind==="EMI" && e.date>=p.created && e.date<=p.due &&
      entries[i+1]?.kind!=="EMI reversal"),cash);
    const status=received>=p.value?"Kept":p.due<today?"Broken":
      !isActive(l)||l.deal?.state==="Approved"?"Superseded":p.due===today?"Due today":"Upcoming";
    return {status,received};
  }
  const open=p=>["Due today","Upcoming"].includes(ptpState(p).status);
  function ptpBlock(ls){
    const list=promises(ls);
    return inset("Promise to pay · PTP",text("EMI commitments by promised date")+
      ["Due today","Upcoming","Kept","Broken","Superseded"].map(k=>{
        const records=list.filter(p=>ptpState(p).status===k);
        if(!records.length && k==="Superseded")return "";
        return '<button class="bkRow" data-act="ptpDesk:scope:'+k+'">'+k+'<span>'+compact(sum(records,p=>p.value))+'</span><b>'+records.length+'</b></button>';
      }).join("")+'<div class="ptpBtns">'+btn("New PTP","ptpNew","plus")+btn("History","ptpDesk:scope","history")+'</div>');
  }
  function overview(charts=""){
    const ls=loans(),s=summaryFor(ls);
    return filters()+charts+dashboardBlocks({
      movement:snapshotPanel(ls),totals:cards(s),offices:split(s),
      mix:'<div class="bkGrid">'+riskBox(s)+ptpBlock(ls)+mix(s)+'</div>',
      pipeline:'<div class="bkGrid bookVisuals">'+funnel(ls)+heatmap()+'</div>',
      recent:recentPeople(ls)
    });
  }
  function loanTable(ls){
    return table(["Customer","Loan","Branch","Disbursed","Balance","Overdue","DPD","Status"],
      ls.map(l=>["loan:"+l.id,esc(borrower(l).name),l.id,esc(l.branch),l.start?money(l.amount):"—",
        l.start?money(principal(l)):"—",l.start?money(late(l)):"—",l.start?stats(l).days:"—",tag(l.status)]));
  }
  function paymentList(ls,mode){
    const records=journal(ls).filter(e=>emi(e)|| (mode && e.kind==="Settlement"))
      .filter(e=>!mode||(modes.includes(e.mode)?e.mode:"Unrecorded")===mode);
    show(mode||"EMI collected",mini([["Net receipts",money(sum(records,cash))],["Entries",records.length]])+
      table(["Date","Loan","Branch","Type","Method","Amount"],records.map(e=>["entry:"+e.id,fmt(e.date),e.loan,
        esc(loan(e.loan).branch),esc(e.kind),esc(e.mode||"Unrecorded"),money(e.cash)])),true);
  }
  function details(key){
    const ls=loans(),s=summaryFor(ls);
    if(key==="collected")return paymentList(ls);
    const [title,rows,value]={
      portfolio:["Portfolio value",s.live,s.portfolio],
      active:["Active loans",s.live,s.portfolio],
      out:["Total disbursed",s.funded,s.out],
      month:["Disbursements · "+periodLabel(period),s.monthLoans,s.month],
      overdue:["Overdue EMIs",s.live.filter(l=>late(l)>0),s.overdue],
      red:["DPD > 90 · Review queue",s.red,s.par],
      applications:["Applications",ls,sum(ls,amount)]
    }[key];
    const label={applications:"Applied",overdue:"Unpaid EMIs",out:"Disbursed",month:"Disbursed"}[key]||"Outstanding principal";
    let extra="";
    if(key==="month"){
      const days=[...new Set(rows.map(l=>l.start))].sort();
      extra=table(["Disbursement date","Loans","Total"],days.map(d=>{
        const items=rows.filter(l=>l.start===d);
        return ["",fmt(d),items.length,money(sum(items,amount))];
      }));
    }
    if(key==="red")extra=text("Overdue EMIs "+money(s.arrears)+" · PAR > 90 is "+pct(s.par,s.portfolio)+" of outstanding principal. Flagged for NPA review only. No automatic classification.");
    show(title,mini([[label,money(value)],["Customers",distinct(rows)],["Loan accounts",rows.length]])+
      extra+loanTable(rows)+(key==="portfolio"?'<h3>Explore by location</h3>'+line(...levels.map(k=>btn(cap(k),"bookLevel:"+k))):""),true);
  }
  function branch(name,m=period){
    const b=branches.find(x=>x.branch===name),ls=loans([b]),s=summaryFor(ls,m);
    show(b.branch+" branch",text(esc(chain(b)))+mini([
      ["Branch contact",b.owner],["Portfolio value",money(s.portfolio)],["Active customers",s.borrowers],
      ["Active loans",s.live.length],["Total disbursed",money(s.out)],[periodLabel(m)+" disbursed",money(s.month)],
      ["EMI collected",money(s.collected)],["Overdue EMI",money(s.overdue)],["DPD > 90",s.red.length],
      ["Pending promises",promises(ls).filter(open).length]])+
      line(btn("View branch dashboard","bookFocus:"+name+":"+m,"filter","primary"),btn("Collections","officeDues:"+name,"wallet"),btn("India map","officer:"+name,"map"))+
      '<h3>Disbursements · '+periodLabel(m)+'</h3>'+
      table(["Date","Customer","Loan","Amount"],s.monthLoans.map(l=>["loan:"+l.id,fmt(l.start),esc(borrower(l).name),l.id,money(l.amount)]))+
      "<h3>Active accounts</h3>"+loanTable(s.live),true);
  }
  function selectGroup(k,b){
    const keys=levels.slice(0,levels.indexOf(k)+1);
    scope=Object.fromEntries(keys.map(j=>[j,b[j]]));
    group=levels[Math.min(keys.length,levels.length-1)];
  }
  function refresh(){
    workspaceTrail.leaveDialog();
    if(page!=="Overview")return go("Overview");
    render();
  }
  function newPTP(id){
    const eligible=(id?[loan(id)]:page==="Overview"?loans():page==="Collections"?db.loans.filter(collectionMatches):db.loans).filter(l=>l && isActive(l) &&
      late(l)>0 && !["Pending","Approved"].includes(l.deal?.state) && !promises([l]).some(open));
    if(!eligible.length)return show("Promise to pay",text("No eligible loans here. A promise needs an overdue EMI, no unsettled request and no other open promise.")+
      btn("View promises","ptpDesk:"+(page==="Overview"?"scope":"all")));
    const first=eligible[0];
    form("Record promise to pay",select("Overdue account","account",eligible.map(l=>[l.id,l.id+" · "+borrower(l).name+" · "+money(late(l))]),first.id)+
      amountField("Promised amount (₹)","value",late(first),late(first))+
      field("Promised by","due",today,"date",'required min="'+today+'"')+
      field("Follow-up note (optional)","note","","text","")+
      text("Only new EMI receipts posted by the promised date count. Reversals cancel the corresponding payment."),
      "Save promise",d=>{
        const l=eligible.find(l=>l.id===d.account);
        if(!l||!Number.isInteger(+d.value)||+d.value<1||+d.value>late(l)||!d.due||d.due<today)throw Error("Check the amount and date.");
        (db.promises??=[]).unshift({loan:l.id,created:today,due:d.due,from:l.entries.length,value:+d.value,note:d.note,owner:username});
        db.notes.unshift({loan:l.id,date:today,owner:username,text:"PTP · "+money(+d.value)+" by "+fmt(d.due)+" "+d.note});
        return save(l.id+" · Promise recorded",()=>desk("all"));
      });
    const f=$("dialog form");
    f.elements.account.onchange=()=>{f.elements.value.value=f.elements.value.max=late(loan(f.elements.account.value));};
  }
  function desk(which,status){
    const rows=promises(which==="scope"?loans():which==="office"?db.loans.filter(collectionMatches):db.loans).map(p=>({...p,...ptpState(p)}))
      .filter(p=>!status||p.status===status).sort((a,b)=>a.due.localeCompare(b.due));
    show("Promise to pay"+(status?" · "+status:""),line(btn("New PTP","ptpNew","plus","primary"),
      btn("All branches","ptpDesk:all","list"))+text("Select a loan to record an EMI. Paid shows qualifying receipts through the promised date.")+
      table(["Due date","Customer","Loan","Branch","Promised","Paid","Status","Owner","Note"],rows.map(p=>{
        const l=loan(p.loan);
        return ["loan:"+l.id,fmt(p.due),esc(borrower(l).name),l.id,esc(l.branch),money(p.value),money(p.received),p.status,esc(p.owner),esc(p.note)];
      })),true);
  }
  Object.assign(handlers,{
    bookReset(){reset();refresh();},
    bookDetail:details,bookBranch:branch,
    bookAges(from,to){
      const ls=loans().filter(l=>isActive(l)&&stats(l).days>=+from&&stats(l).days<=+to);
      show("Days past due · "+from+"–"+to,mini([["Accounts",ls.length],["Overdue EMI",money(sum(ls,late))]])+loanTable(ls),true);
    },
    bookFocus(name,m){selectGroup("branch",branches.find(b=>b.branch===name));period=m;refresh();window.scrollTo(0,0);},
    bookMap(){focusGeo={...scope};go("Geography");},
    bookLevel(k){
      const fromDialog=modal.open;
      group=k;refresh();
      if(fromDialog)$(".bkGeo").scrollIntoView({block:"start"});
    },
    bookGroup(i){
      const b=groups()[i].bs[0];
      if(group==="branch")return branch(b.branch);
      selectGroup(group,b);refresh();
    },
    bookCsv(){csvFile("Portfolio-"+group+"-"+period,[headers(),...groups().map(({name,s})=>[name,...values(s)])]);},
    bookMode(i){paymentList(loans(),modes[i]||"Unrecorded");},
    bookProduct(p){show(p+" · Active loans",loanTable(loans().filter(l=>isActive(l)&&l.product===p)),true);},
    bookLead(){
      customerForm();
      $("dialog h2").textContent="Register lead";
      const list=locations();
      $("dialog form").elements.branch.value=list[0].branch;
    },
    bookStage(i){
      const rows=stageLists(loans())[i];
      show(names[i]+" · "+rows.length,text("Each application starts as one lead. A registered prospect without an application counts once until their first loan draft. Logins are applications submitted for review. Approved includes disbursed loans.")+
        line(btn("Register lead","bookLead","user-plus"),btn("New loan","newloan","plus"))+
        table(["Customer","Branch","Application","Amount","Stage"],rows.map(r=>r.customer?
          ["loan:"+r.id,esc(borrower(r).name),esc(r.branch),r.id,money(r.amount),tag(r.status)]:
          ["newloan:"+r.id,esc(r.name),esc(r.branch),"Start application","—","New lead"])),true);
    },
    ptpNew:newPTP,ptpDesk:desk
  });
  document.addEventListener("change",e=>{
    const {name,value}=e.target;
    if(name==="bookMonth"){
      if(!/^\d{4}-\d{2}$/.test(value)||!e.target.validity.valid){e.target.value=period;return;}
      period=value;refresh();
    }else if(name?.startsWith("book_")){
      const k=name.slice(5),i=levels.indexOf(k);
      for(const key of levels.slice(i))delete scope[key];
      if(value!=="*")scope[k]=value;
      group=levels[Math.min(i+(value==="*"?0:1),4)];
      refresh();
    }
  });
  const inspect=e=>{
    if(e.target.matches(".branchHeat .cell"))$(".branchHeat output").textContent=e.target.title;
  };
  document.addEventListener("pointerover",inspect);
  document.addEventListener("focusin",inspect);
  function promiseLabel(l){
    const p=promises([l])[0];
    return p ? esc(ptpState(p).status+" · "+money(p.value)+" · "+fmt(p.due,false)) : "—";
  }
  const position = () => ({scope:{...scope}, group, period,windowKey});
  function restorePosition(state) {
    windowKey=state.windowKey||"MTD";
    scope = {...state.scope};
    group = state.group;
    period = state.period;
  }
  return {overview,loans,locations,flow,reset,modes,methodField,promiseLabel,position,restorePosition,ptpState};
})();

// Collections has independent filters so opening it from a branch requires no
// changes to the dashboard selection.
let collectionOffice = {};
function selectCollectionOffice(name) {
  const b=branches.find(b=>b.branch===name);
  collectionOffice = {city:b?.city || "*", office:b?.branch || "*", age:"*"};
}
function collectionMatches(l) {
  const {city,office,age} = collectionOffice, b=branchOf(l);
  if(city && city!=="*" && b.city!==city) return false;
  if(office && office!=="*" && b.branch!==office) return false;
  if(!age || age==="*") return true;
  const d=stats(l).days;
  return age==="91" ? d>90 : d>Number(age)-30 && d<=Number(age);
}
function collectionFilters(){
  const {city,office,age}=collectionOffice;
  const choices=branches.filter(b=>!city || city==="*" || b.city===city);
  const rows=overdue().filter(collectionMatches);
  return '<section class="glass collectTools">'+
    line(select("City","duesCity",[["*","All cities"],...new Set(branches.map(b=>b.city))],city),
      select("Branch","duesBranch",[["*","All branches"],...choices.map(b=>[b.branch,
        b.area ? (city==="*"?b.branch:b.area) : b.city+" · Main"])],office),
      select("Days past due","duesAge",[["*","All overdue"],["30","1–30 days"],["60","31–60 days"],["90","61–90 days"],["91","Over 90 days"]],age),
      btn("Reset","resetDues","rotate-ccw"))+
    '<div class="collectTotals"><span><b>'+rows.length+'</b> overdue account'+(rows.length===1?"":"s")+'</span>'+
    '<span><b>'+money(sum(rows,l=>stats(l).overdue))+'</b> overdue EMI</span>'+
    '<span><b>'+rows.filter(l=>stats(l).days>90).length+'</b> over 90 days</span>'+
    btn("Promise to pay","ptpDesk:office","calendar-check")+'</div></section>';
}
Object.assign(handlers,{
  officeDues:name=>go("Collections",name),
  resetDues:()=>go("Collections"),
});
document.addEventListener("change",e=>{
  const {name,value}=e.target;
  if(page!=="Collections")return;
  if(name==="duesCity"){collectionOffice.city=value;collectionOffice.office="*";}
  else if(name==="duesBranch"){
    collectionOffice.office=value;
    if(value!=="*")collectionOffice.city=branches.find(b=>b.branch===value).city;
  }else if(name==="duesAge")collectionOffice.age=value;
  else return;
  limit=12;
  render();
});
