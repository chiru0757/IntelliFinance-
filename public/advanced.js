"use strict";
// Operational metrics are calculated from loan schedules and posted journal entries.
const offices=branches.slice(),teamRolesUI=["Executive","Zonal Manager","Regional Manager","Branch Manager","Credit Officer","Collection Officer","Sales Officer"];
let scopeGrant=null, windowKey="MTD", tourTimer, teamList=[], rankedPair=[];
function setGrant(g){
  scopeGrant=g||null;
  branches.splice(0,branches.length,...offices.filter(b=>!g||g.offices.includes(b.branch)));
  rankedPair=[];windowKey="MTD";teamList=[];clearInterval(tourTimer);
}
const canCheck=()=>admin()||role==="Branch Manager";
const uid=(pre,n)=>pre+(scopeGrant?crypto.getRandomValues(new Uint32Array(1))[0]+100000:n);
const maskPhone=c=>"••••••"+String(c.phone||"").slice(-4);
const byDate=(a,b)=>String(b.date).localeCompare(String(a.date));
const monthStart=today.slice(0,8)+"01";
const starts={Today:today,MTD:monthStart,QTD:month(monthStart,-((+today.slice(5,7)-1)%3)),YTD:today.slice(0,4)+"-01-01"};
const netEMI=e=>["EMI","EMI reversal"].includes(e.kind);
const distinctVals=xs=>[...new Set(xs)];
const promisesFor=ls=>(db.promises||[]).filter(p=>ls.some(l=>l.id===p.loan));
const textHint=s=>'<p class="bookHint">'+esc(s)+'</p>';
const metric=(s,v,sub)=>'<div class="axStat"><small>'+esc(s)+'</small><strong>'+esc(v)+'</strong><small>'+esc(sub)+'</small></div>';
const metrics=(...a)=>'<div class="axStats">'+a.join("")+'</div>';
const paymentsFor=ls=>journal(ls).filter(netEMI);
function flowDays(ls,start,end){
  const rows=new Map();
  for(let d=start;d<=end;d=day(d,1))rows.set(d,{date:d,issued:0,emi:0});
  for(const l of ls){
    if(rows.has(l.start))rows.get(l.start).issued+=l.amount;
    for(const e of l.entries||[])if(rows.has(e.date)&&netEMI(e))rows.get(e.date).emi+=e.cash;
  }
  return [...rows.values()];
}
const issueGoal=b=>db.issueGoals?.[b.branch]||400000;
const totalKey=(rows,k)=>sum(rows,r=>r[k]);
function delta(a,b){return !b?"No prior base":(a>b?"+":"")+pct(a-b,b)+" vs prior month"}
function dailyChart(rows){
  const peak=Math.max(1,...rows.flatMap(r=>[r.issued,Math.abs(r.emi)]));
  return '<div class="axLegend">'+dot(0)+' Disbursed '+dot(1)+' Net EMI · red indicates net reversals</div><div class="axScroll"><div class="axChart" style="min-width:'+Math.max(210,rows.length*27)+'px">'+rows.map((r,i)=>
    '<button data-act="daily:'+r.date+'" title="'+fmt(r.date)+' · '+money(r.issued)+' / '+money(r.emi)+'"><i style="height:'+r.issued*100/peak+'%"></i><i class="'+(r.emi<0?"axNeg":"")+'" style="height:'+Math.abs(r.emi)*100/peak+'%"></i><small>'+(i%3===0?fmt(r.date,false):"")+'</small></button>').join("")+'</div></div>';
}
function snapshotPanel(ls){
  const rows=flowDays(ls,starts[windowKey],today),mtd=flowDays(ls,monthStart,today),prev=flowDays(ls,month(monthStart,-1),month(today,-1));
  const goal=sum(bookView.locations(),issueGoal),issued=totalKey(mtd,"issued");
  return card("Daily movement",line(...Object.keys(starts).map(k=>btn(k,"windowPick:"+k,"",windowKey===k?"primary":"")),btn("Expand","zoomDaily","maximize-2"),btn("Arrange","widgets","sliders-horizontal"),btn("Present","startTour","play"))+
    textHint(fmt(starts[windowKey])+" – "+fmt(today)+" · selected offices")+
    metrics(metric("Disbursed · "+windowKey,compact(totalKey(rows,"issued")),rows.length+" days"),metric("Net EMI · "+windowKey,compact(totalKey(rows,"emi")),"After reversals"),
    metric("MTD disbursed",compact(issued),delta(issued,totalKey(prev,"issued"))),metric("Disbursement target",pct(issued,goal),compact(goal)+" planned"))+
    dailyChart(rows.slice(-31))+textHint("Latest "+Math.min(31,rows.length)+" days shown. Expand for the full period. Monthly comparison runs through the same day last month."));
}
const widgetsUI={"totals":"Portfolio totals","movement":"Daily movement","offices":"Geographic breakdown","mix":"Risk, promises and payments","pipeline":"Pipeline and activity","recent":"Recently added"};
function dashboardBlocks(parts){
  const order=distinctVals([...(prefs.blocks||[]),...Object.keys(widgetsUI)]);
  return '<div class="axBoard">'+line(btn("Executive view","go:Insights","chart-column"),btn("Collection desk","go:Collection desk","headphones"),btn("Early warnings","go:Early warnings","bell"),btn("Customise","widgets","settings-2"))+
    order.filter(k=>Object.hasOwn(parts,k)).map(k=>'<div class="axBlock" data-part="'+k+'" '+(prefs.hideBlocks?.includes(k)?"hidden":"")+'>'+parts[k]+'</div>').join("")+'</div>';
}
function recentPeople(ls){
  const newest=a=>a.sort((x,y)=>(y.created||"").localeCompare(x.created||"")).slice(0,4);
  const customers=db.customers.filter(c=>bookView.locations().some(b=>c.branch===b.branch));
  return '<div class="axGrid">'+card("Recent customers",choices(newest(customers).map(c=>choice(c.name,fmt(c.created)+" · "+c.branch,"customer:"+c.id))))+
    card("Recent loans",choices(newest(ls).map(l=>choice(l.id+" · "+borrower(l).name,fmt(l.created)+" · "+l.status,"loan:"+l.id)))+btn("View all applications","bookDetail:applications","","link"))+'</div>';
}
function branchRows(){
  return branches.map(b=>{
    const ls=db.loans.filter(l=>l.branch===b.branch),s=summary(ls);
    const issued=sum(ls.filter(l=>l.start>=monthStart&&l.start<=today),l=>l.amount),goal=issueGoal(b);
    const live=ls.filter(l=>l.status==="Active"),count=new Set(live.map(l=>l.customer)).size;
    const par=sum(live.filter(l=>stats(l).days>30),l=>stats(l).pending);
    const score=s.pending&&s.due?Math.round(40*Math.min(1,s.applied/s.due)+35*(1-par/s.pending)+25*Math.min(1,issued/goal)):null;
    return {b,s,count,goal,issued,par,score,ach:issued/goal};
  });
}
const branchHead=["Branch","Customers · active","Outstanding","MTD issued","Target","Achieved","EMI efficiency","PAR >30","Health /100"];
const branchCells=r=>["bookBranch:"+r.b.branch,esc(r.b.branch),r.count,money(r.s.pending),money(r.issued),money(r.goal),pct(r.issued,r.goal),r.s.eff,pct(r.par,r.s.pending),r.score??"—"];
function insightsPage(){
  const rows=branchRows(),rated=rows.filter(r=>r.s.count).sort((a,b)=>b.ach-a.ach);
  const top=rated.slice(0,5),bottom=rated.slice(-5).reverse();
  const rank=(title,rs)=>card(title,choices(rs.map(r=>choice(r.b.branch+" · "+pct(r.issued,r.goal),money(r.issued)+" of "+money(r.goal),"bookBranch:"+r.b.branch))));
  const s=summary(funded()),broken=promisesFor(active()).filter(p=>bookView.ptpState(p).status==="Broken");
  const todayFlow=flowDays(funded(),today,today)[0];
  const cohort=distinctVals(funded().map(l=>l.start.slice(0,7))).sort().reverse();
  const repeat=db.customers.filter(c=>funded().filter(l=>l.customer===c.id).length>1);
  const total=distinctVals(funded().map(l=>l.customer)).length;
  const pair=(rankedPair.length?rankedPair:[...rated,...rows].map(r=>r.b.branch)).filter((v,i,a)=>a.indexOf(v)===i).slice(0,2);
  return wrap(card("Daily briefing · "+fmt(today),textHint("All accessible offices · "+money(todayFlow.issued)+" disbursed today and "+money(todayFlow.emi)+" in net EMI receipts. "+(top.length?top[0].b.branch+" leads monthly target achievement.":"No funded branches yet."))+
    line(btn(broken.length+" broken promises","go:Collection desk"),btn(overdue().length+" overdue loans","go:Collections"),btn("Review signals","go:Early warnings"),btn("Portfolio simulator","stress","sliders-horizontal"))+
    metrics(metric("Active portfolio",compact(s.pending),active().length+" loans"),metric("EMI efficiency",s.eff,"Due to date"),metric("Repeat borrowers",pct(repeat.length,total),repeat.length+" of "+total+" funded customers"),metric("Over 90 days",overdue().filter(l=>stats(l).days>90).length,"Active accounts")))+
    card("Branch comparison",line(branches.length>1?btn("Choose branches","compareOffices","columns-2"):"",admin()?btn("Disbursement targets","issueTargets","target"):"")+table(branchHead,pair.map(n=>branchCells(rows.find(r=>r.b.branch===n))))+
    textHint("Health combines EMI efficiency (40%), the share of principal outside PAR >30 (35%) and monthly target progress capped at 100% (25%). Requires both dues and an outstanding balance. Illustrative only."))+
    '<div class="axGrid">'+rank("Top five · target achieved",top)+rank("Bottom five · target achieved",bottom)+'</div>'+
    card("Loan vintages",textHint("Loans grouped by disbursement month. Current performance is shown at each cohort’s present age.")+table(["Vintage","Funded","Issued","Outstanding","DPD >30","Closed"],cohort.map(m=>{
      const ls=funded().filter(l=>l.start.startsWith(m)),v=summary(ls);
      return ["",m,ls.length,money(v.out),money(v.pending),ls.filter(l=>stats(l).days>30).length,ls.filter(l=>l.status==="Closed").length];
    })))+card("Customer retention · repeat borrowing",table(["Customer","Funded loans","Latest disbursement"],repeat.map(c=>{
      const ls=funded().filter(l=>l.customer===c.id);
      return ["customer:"+c.id,esc(c.name),ls.length,fmt(ls.map(l=>l.start).sort().at(-1))];
    })))+card("Branch health",table(branchHead,rows.map(branchCells))));
}

const ageLabels=["Current","1–30","31–60","61–90","91+"];
const bucketFor=d=>d<=0?0:d<=30?1:d<=60?2:d<=90?3:4;
const dpdPill=d=>'<span class="axAge level'+bucketFor(d)+'">'+d+' DPD</span>';
const closedLoan=l=>["Closed","Settled"].includes(l.status);
const officerFor=l=>l.officer||branchOf(l).owner;
function priorDays(l,d){
  const missed=schedule(l).find(x=>x.due<d&&(!x.paid||x.paid>d));
  return missed?diff(missed.due,d):0;
}
function rollTable(){
  const start=day(monthStart,-1),rows=ageLabels.map(()=>[0,0,0,0,0,0]);
  for(const l of funded()){
    if(l.start>start||l.deal?.state==="Approved"||closedLoan(l)&&l.entries.at(-1)?.date<=start)continue;
    rows[bucketFor(priorDays(l,start))][closedLoan(l)?5:bucketFor(stats(l).days)]++;
  }
  return textHint("From "+fmt(start)+" (rows) to today (columns). Excludes open settlements and loans issued this month.")+
    table(["From / to",...ageLabels,"Closed","Worsened"],rows.map((xs,i)=>["",ageLabels[i],...xs,pct(sum(xs.slice(i+1,5),x=>x),sum(xs,x=>x))]));
}
function behaviour(l){
  const dues=schedule(l).filter(x=>x.due<=today),late=dues.filter(x=>x.paid?x.paid>x.due:x.due<today);
  return {late:late.length,dues:dues.length,onTime:dues.filter(x=>x.paid&&x.paid<=x.due).length};
}
function officerTable(){
  const entries=paymentsFor(funded()),owners=distinctVals([...active().map(officerFor),...entries.filter(e=>e.date===today&&e.by).map(e=>e.by),...db.notes.filter(n=>n.visit).map(n=>n.owner)]);
  return [["Officer","Assigned","Due today","Net today","Daily goal","Achieved","EMI efficiency","Visits today"],owners.map(name=>{
    const ls=active().filter(l=>officerFor(l)===name),s=summary(ls);
    const due=sum(ls,l=>sum(schedule(l).filter(x=>x.due===today),x=>x.total));
    const total=sum(entries.filter(e=>e.date===today&&(e.by||officerFor(loan(e.loan)))===name),e=>e.cash);
    const goal=db.dailyGoals?.[name]||due;
    return ["",esc(name),ls.length,money(due),money(total),money(goal),pct(total,goal),s.eff,db.notes.filter(n=>n.visit&&n.owner===name&&n.date===today).length];
  })];
}
function deskPage(){
  const broken=promisesFor(active()).filter(p=>bookView.ptpState(p).status==="Broken").sort((a,b)=>a.due.localeCompare(b.due));
  const visits=db.notes.filter(n=>n.visit).sort(byDate);
  return wrap(card("Collection desk · "+fmt(today),line(btn("All collections","go:Collections"),btn("Promise history","ptpDesk"),admin()?btn("Daily goals","dailyGoal","target"):"")+
    metrics(metric("Overdue",compact(summary(active()).late),overdue().length+" loans"),metric("Broken promises",broken.length,"Active loans"),metric("Visits today",visits.filter(n=>n.date===today).length,"Field notes"),metric("Due today",promisesFor(active()).filter(p=>bookView.ptpState(p).status==="Due today").length,"Promises")))+
    card("Broken promises · escalation queue",textHint("Oldest first. Escalating creates a follow-up task and a dated note. No messages are sent.")+
      table(["Borrower","Loan","Due","Promised","Received by due date","Officer","Action"],broken.map(p=>{
        const l=loan(p.loan),t=db.tasks.find(t=>t.escalation===l.id+"-"+p.due);
        return ["",btn(borrower(l).name,"customer:"+l.customer),l.id,fmt(p.due),money(p.value),money(bookView.ptpState(p).received),esc(officerFor(l)),t?btn(t.done?"Completed":"Assigned","task:"+t.id):btn("Escalate","escalate:"+db.promises.indexOf(p))];
      })))+
    card("Officer performance",textHint("Goals default to today’s scheduled EMIs. Unassigned loans use the branch lead. Efficiency covers all instalments due to date on active loans.")+table(...officerTable()))+
    card("Roll rates · days past due",rollTable())+
    card("Priority visits",table(["Borrower","Branch","Officer","Days past due","Overdue","Paid on time","Next step"],overdue().map(l=>{
      const b=behaviour(l);return ["",btn(borrower(l).name,"customer:"+l.customer),esc(l.branch),esc(officerFor(l)),dpdPill(stats(l).days),money(stats(l).overdue),pct(b.onTime,b.dues),line(btn("Visit","visit:"+l.id),btn("Loan","loan:"+l.id))];
    })))+card("Visit history",table(["Date","Loan","Officer","Remarks"],visits.map(n=>["loan:"+n.loan,fmt(n.date),n.loan,esc(n.owner),esc(n.text)]))));
}
function signalsForBook(){
  const signals=[];
  for(const l of db.loans){
    const flag=s=>signals.push(["loan:"+l.id,esc(borrower(l).name),l.id,esc(l.branch),esc(s)]);
    if(l.status==="Active"){
      const b=behaviour(l),d=stats(l).days,prev=priorDays(l,day(today,-30));
      if(b.late>=2)flag(b.late+" late or missed instalments out of "+b.dues+" due");
      if(d-prev>=15)flag("DPD rose from "+prev+" to "+d+" in 30 days");
      if(d>90)flag("Over 90 days past due · review outstanding principal");
    }
    if(!closedLoan(l))for(const f of db.files.filter(f=>f.loan===l.id&&f.expiry&&f.expiry<=day(today,30)))
      flag(f.kind+(f.expiry<today?" expired ":" expires ")+fmt(f.expiry));
  }
  const keys=new Map();
  for(const c of db.customers){
    const match=[c.name.replace(/\s/g,"")+"|"+c.city,...(/^\d{10}$/.test(c.phone)?[c.phone]:[]),...(c.email?.includes("@")?[c.email]:[])].map(k=>k.toLowerCase());
    const dup=match.map(k=>keys.get(k)).find(Boolean);
    if(dup)signals.push(["customer:"+c.id,esc(c.name),c.id,esc(c.branch),"Possible duplicate of "+dup+" · check details"]);
    match.forEach(k=>keys.set(k,c.id));
  }
  return signals;
}
function warningPage(){
  const ls=active(),s=summary(ls);
  return wrap(card("Portfolio at risk",metrics(...[30,60,90].map(n=>{
    const loans=ls.filter(l=>stats(l).days>n),value=sum(loans,l=>stats(l).pending);
    return metric("PAR > "+n+" days",pct(value,s.pending),money(value)+" · "+loans.length+" loans");
  }))+textHint("Share of outstanding principal on active loans past the stated DPD threshold."))+
  card("Review queue",textHint("Signals support staff review only. A possible match uses shared contact details or the same name and city. No decision is made automatically.")+table(["Customer","Record","Branch","Reason"],signalsForBook())));
}
function customer360(c){
  const ls=db.loans.filter(l=>l.customer===c.id),ids=ls.map(l=>l.id),s=summary(ls),ps=promisesFor(ls);
  const act=[...ls.map(l=>({date:l.created,loan:l.id,kind:"Application",text:l.product+" · "+money(l.amount),owner:l.maker||"—"})),
    ...db.files.filter(f=>ids.includes(f.loan)).map(f=>({date:f.created,loan:f.loan,kind:"KYC · "+f.status,text:f.kind,owner:f.reviewedBy||"—"})),
    ...db.notes.filter(n=>ids.includes(n.loan)).map(n=>({...n,kind:n.visit?"Field visit":"Follow-up"})),
    ...journal(ls).map(e=>({...e,owner:e.by||"—",text:money(Math.abs(e.cash))})),
    ...ps.map(p=>({...p,date:p.created,kind:"PTP · "+bookView.ptpState(p).status,text:money(p.value)+" by "+fmt(p.due)}))].sort(byDate);
  const portrait=/^data:image\/(png|jpeg);base64,[\w+/=]+$/.test(c.photo||"")?'<img class="axPortrait" alt="Profile" src="'+esc(c.photo)+'">':avatar(c.name);
  show("Customer 360° · "+c.name,line(portrait,btn("Risk history","custRisk:"+c.id,"activity"),btn("ID & statement","custID:"+c.id,"contact"),btn(c.photo?"Change photo":"Add photo","portrait:"+c.id),btn("Edit profile","edit:"+c.id),btn("New loan","newloan:"+c.id,"plus","primary"))+
    mini([["Customer",c.id],["Branch",c.branch],["Mobile",maskPhone(c)],["Email",c.email?.includes("@")?c.email[0]+"•••@"+c.email.split("@").pop():"Masked"],["Outstanding",money(s.pending)],["Overdue",money(s.late)]])+
    "<h3>Loans and verification</h3>"+table(["Loan","Status","Officer","KYC checks","Balance","Arrears"],ls.map(l=>["loan:"+l.id,l.id,tag(l.status),esc(officerFor(l)),checklist.filter(k=>doc(l,k)?.status==="Verified").length+"/"+checklist.length,l.start?money(stats(l).pending):"—",l.start?dpdPill(stats(l).days):"—"]))+
    "<h3>Instalments and DPD history</h3>"+table(["Loan","Due","EMI","Paid on","Days late"],ls.flatMap(l=>l.start?schedule(l).filter(x=>x.paid||!closedLoan(l)&&x.due<=today&&l.deal?.state!=="Approved").map(x=>["loan:"+l.id,l.id,fmt(x.due),money(x.total),fmt(x.paid),dpdPill(Math.max(0,diff(x.due,x.paid||today)))]):[]))+
    "<h3>Account timeline</h3>"+table(["Date","Loan","Activity","Notes","Staff"],act.map(a=>["loan:"+a.loan,fmt(a.date),a.loan,esc(a.kind),esc(a.text),esc(a.owner)])),true);
}
function journey(id){
  const l=loan(id),c=borrower(l),files=checklist.map(k=>doc(l,k)),verified=files.every(f=>f?.status==="Verified");
  const missing=checklist.filter(k=>doc(l,k)?.status!=="Verified"),closed=closedLoan(l),fund=!!l.start,refused=l.status==="Declined";
  const steps=[
    ["Lead",c.created,null,true],["Application login",l.created,l.maker,true],
    ["KYC verification",verified?files.map(f=>f.created).sort().at(-1):null,files.find(f=>f?.reviewedBy)?.reviewedBy,verified],
    ["Credit review",l.review?.date,l.review?.owner,l.review?.result==="Ready for decision"||fund],
    [refused?"Declined":"Approval",l.approved||l.rejected,l.approvedBy||l.rejectedBy,refused||fund||l.status==="Approved"],
    ["Disbursement",l.start,l.disbursedBy,fund],["Repayment",l.entries?.find(netEMI)?.date,officerFor(l),closed],
    ["Closure",closed?l.entries?.at(-1)?.date:null,null,closed]];
  const pending=refused||closed?l.status:fund?"Next EMI · "+fmt(stats(l).next?.due):l.status==="Draft"?"Submit application":missing.length?"Verify "+missing.join(" and "):!l.review?"Complete eligibility review":l.review.result!=="Ready for decision"?"Review credit notes":l.status==="Approved"?"Record disbursement":"Independent decision";
  show(id+" · Loan journey",textHint(pending)+'<div class="axJourney">'+steps.map(([name,date,who,done],i)=>'<div class="'+(done?"axDone":"")+'"><b>'+esc(name)+'</b><span>'+esc(done?"Recorded":refused?"Stopped":i===6&&fund?"In progress":"Pending")+'</span><small>'+fmt(date)+' · '+esc(who||"Staff not recorded")+'</small></div>').join("")+'</div>'+textHint("Lead date uses customer registration. A dash indicates an unavailable date.")+btn("Customer 360°","customer:"+c.id));
}

const advancedReports={
  "Daily collections":()=>[["Date","Branch","Loan","Net received","Mode","Officer"],paymentsFor(funded()).map(e=>["",e.date,esc(loan(e.loan).branch),e.loan,money(e.cash),esc(e.mode||"Unrecorded"),esc(e.by||officerFor(loan(e.loan)))])],
  "Monthly disbursements":()=>[["Month","Branch","Loans","Amount"],Object.values(funded().reduce((o,l)=>{
    const m=l.start.slice(0,7),key=m+l.branch;
    const a=o[key]??=["",m,esc(l.branch),0,0];a[3]++;a[4]+=l.amount;return o;
  },{})).map(a=>[...a.slice(0,4),money(a[4])])],
  "Branch performance":()=>[branchHead,branchRows().map(branchCells)],
  "Outstanding portfolio":()=>[["Loan","Customer","Branch","Principal","DPD"],active().map(l=>["",l.id,esc(borrower(l).name),esc(l.branch),money(stats(l).pending),stats(l).days])],
  "PTP achievement":()=>[["Loan","Due","Promised","Received on time","Result","Officer"],promisesFor(db.loans).map(p=>["",p.loan,p.due,money(p.value),money(bookView.ptpState(p).received),bookView.ptpState(p).status,esc(p.owner)])],
  "Payment modes":()=>{
    const a=paymentsFor(funded());
    return [["Method","Entries","Net EMI","Share"],[...bookView.modes,"Unrecorded"].map(mode=>{
      const rows=a.filter(e=>(bookView.modes.includes(e.mode)?e.mode:"Unrecorded")===mode),val=totalKey(rows,"cash");
      return ["",mode,rows.length,money(val),pct(val,totalKey(a,"cash"))];
    })];
  },
  "Overdue ageing":()=>[["Loan","Branch","DPD","Bucket","Overdue"],overdue().map(l=>["",l.id,esc(l.branch),stats(l).days,ageLabels[bucketFor(stats(l).days)],money(stats(l).overdue)])],
  "Loan closures":()=>[["Loan","Customer","Office","Status","Last transaction"],db.loans.filter(closedLoan).map(l=>["",l.id,esc(borrower(l).name),esc(l.branch),l.status,l.entries.at(-1)?.date||"—"])],
  "Employee productivity":officerTable,
  "Management MIS":()=>[["Month","Branch","Disbursed","Net EMI","Overdue now","Broken PTP","Active customers"],branchRows().map(r=>{
    const ls=funded().filter(l=>l.branch===r.b.branch);
    return ["",monthStart.slice(0,7),esc(r.b.branch),money(r.issued),money(totalKey(paymentsFor(ls).filter(e=>e.date>=monthStart),"cash")),money(r.s.late),promisesFor(ls).filter(p=>bookView.ptpState(p).status==="Broken").length,r.count];
  })]
};
Object.assign(nav,{"Collection desk":"headphones",Insights:"chart-column","Early warnings":"bell"});
Object.keys(advancedReports).forEach(k=>nav[k]="file-spreadsheet");
Object.assign(extraPages,{"Collection desk":deskPage,Insights:insightsPage,"Early warnings":warningPage});
function teamEditor(name){
  const current=teamList.find(a=>a.name===name)?.scope, group=r=>r==="Zonal Manager"?"zone":r==="Regional Manager"?"region":"branch";
  form(name?"Change access · "+name:"New staff account",
    (name?textHint("Changing access signs this user out on all devices."):field("Username","name","","text",'required pattern="[A-Za-z0-9_]{4,30}"')+field("Temporary password","pass","","password",'required minlength="12" autocomplete="new-password"'))+
    select("Role","access",teamRolesUI,current?.role)+'<div id="axOffice"></div>'+
    textHint("Zone and region managers can view reports. Branch managers check decisions. Sales handles applications, credit reviews documents and collections records repayments and visits."),
    name?"Update access":"Create account",async d=>{
      const scope={role:d.access,offices:d.access==="Executive"?offices.map(b=>b.branch):offices.filter(b=>b[group(d.access)]===d.location).map(b=>b.branch)};
      const r=await apiCall(name?"assign":"invite",{name:name||d.name,pass:d.pass,scope,customer:"staff"});
      if(name){modal.close();toast("Access updated");return;}
      show("Save the recovery key",textHint("Keep this one-time key private for "+d.name)+ "<code>"+esc(r.recovery)+"</code>");
    });
  const sel=$("dialog [name=access]");
  sel.onchange=()=>{
    if(sel.value==="Executive"){$("#axOffice").innerHTML=textHint("Read-only access to all branches with masked customer contacts.");return;} const k=group(sel.value);
    $("#axOffice").innerHTML=select("Assigned "+k,"location",distinctVals(offices.map(b=>b[k])),offices.find(b=>b.branch===current?.offices[0])?.[k]);
  };
  sel.onchange();
}
function stopTour(){
  clearInterval(tourTimer);tourTimer=null;document.querySelector("#axStop")?.remove();
}
function startTour(){
  stopTour();
  const blocks=Array.from(document.querySelectorAll(".overviewCharts,.axBlock,.recent")).filter(n=>!n.hidden&&n.offsetHeight);
  if(!blocks.length)return;
  let i=0;
  const step=()=>{if(modal.open||!blocks[0].isConnected)return stopTour();blocks[i++%blocks.length].scrollIntoView({behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth",block:"center"});};
  shell.insertAdjacentHTML("beforeend",'<div id="axStop">'+btn("Stop presentation","stopTour","square","primary")+'</div>');
  icons();step();tourTimer=setInterval(step,6500);
}
document.addEventListener("keydown",e=>{if(e.key==="Escape"&&tourTimer)stopTour()});
Object.assign(handlers,{
  journey,stopTour,startTour,teamEditor,
  team:async()=>{
    teamList=(await apiCall("team")).members;
    show("Team access",textHint("Super Admin · "+username+" · all offices")+
      line(btn("New staff account","teamEditor","plus","primary"),btn("Link customer","accountForm:invite"))+
      choices(teamList.map(a=>choice(a.name+" · "+(a.scope?.role||a.kind),a.scope?.offices.join(", ")||a.kind,a.scope||a.kind==="Employee"?"teamEditor:"+a.name:"close"))),true);
  },
  undoLocal:()=>form("Restore previous save",textHint("The previous snapshot will replace the current browser demo."),"Restore",async()=>{
    const state=await new Promise((resolve,reject)=>{const r=storeDb.transaction("workspace").objectStore("workspace").get("backup");r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)});
    if(!state)throw Error("No previous save yet.");
    db=state.db;await save("Previous snapshot restored");
  }),
  issueTargets:()=>form("Monthly disbursement targets",textHint("These targets apply to monthly disbursements. Set collection targets under Performance.")+branches.map((b,i)=>amountField(b.branch+" (₹)","b"+i,issueGoal(b))).join(""),"Save targets",d=>{
    db.issueGoals=Object.fromEntries(branches.map((b,i)=>[b.branch,+d["b"+i]]));
    return save("Disbursement targets updated");
  }),
  dailyGoal:()=>form("Daily collection goal",select("Officer","owner",distinctVals(active().map(officerFor)))+field("Daily goal in rupees","value",10000,"number",'required min="1" max="100000000"'),"Save goal",async d=>{
    db.dailyGoals??={};db.dailyGoals[d.owner]=+d.value;await save("Daily goal updated");
  }),
  assignOfficer:async id=>{
    const l=loan(id);
    const options=cloud?(await apiCall("team")).members.filter(a=>a.scope?.role==="Collection Officer"&&a.scope.offices.includes(l.branch)).map(a=>a.name):distinctVals([...staff,...branches.map(b=>b.owner)]);
    form("Assign officer · "+id,select("Officer","name",[["auto","Branch lead · unassigned"],...options],l.officer)+textHint("Cloud options include collection officers assigned to this loan’s branch."),"Save assignment",async d=>{
      if(d.name==="auto")delete l.officer;else l.officer=d.name;await save(id+" · Officer updated",()=>loanView(id));
    });
  },
  visit:id=>form("Field visit · "+id,field("Visit date","date",today,"date",'required max="'+today+'" min="'+loan(id).created+'"')+field("Remarks","text"),"Log visit",async d=>{
    if(!d.text)throw Error("Enter visit remarks.");
    db.notes.unshift({...d,loan:id,owner:username,visit:true});await save("Visit logged");
  }),
  escalate:i=>{
    const p=db.promises[i],l=loan(p.loan);
    form("Escalate · "+l.id,field("Assigned to","owner",officerFor(l))+field("Follow-up date","date",today,"date",'required min="'+today+'"'),"Create task",async d=>{
      const escalation=l.id+"-"+p.due;
      if(db.tasks.some(t=>t.escalation===escalation))throw Error("Already assigned.");
      db.tasks.unshift({...d,loan:l.id,id:uid("T",1000+db.tasks.length),done:false,escalation,title:"Broken PTP · "+money(p.value)});
      db.notes.unshift({loan:l.id,owner:username,date:today,text:"Broken promise escalated to "+d.owner+" for "+d.date});
      await save("Follow-up assigned");
    });
  },
  portrait:id=>form("Fictional profile photo",'<label>JPEG or PNG, up to 50 KB<input required type="file" id="axPhoto" accept="image/jpeg,image/png"></label>',"Save photo",async()=>{
    const f=$("#axPhoto").files[0];
    if(!["image/png","image/jpeg"].includes(f.type)||f.size>50000)throw Error("Choose a JPEG or PNG under 50 KB.");
    customer(id).photo=await new Promise((resolve,reject)=>{const r=new FileReader();r.onload=()=>resolve(r.result);r.onerror=()=>reject(r.error);r.readAsDataURL(f)});
    await save("Profile photo saved",()=>customer360(customer(id)));
  }),
  windowPick:k=>{windowKey=k;render()},
  daily:d=>{
    const ls=bookView.loans(),xs=flowDays(ls,d,d)[0];
    show(fmt(d)+" · Movement",mini([["Disbursed",money(xs.issued)],["Net EMI",money(xs.emi)]])+table(["Loan","Entry","Amount"],journal(ls).filter(e=>e.date===d&&(netEMI(e)||e.kind==="Disbursement")).map(e=>["loan:"+e.loan,e.loan,e.kind,money(e.kind==="Disbursement"?-e.cash:e.cash)])));
  },
  zoomDaily:()=>show("Daily movement · "+windowKey,dailyChart(flowDays(bookView.loans(),starts[windowKey],today)),true),
  zoomTrend:()=>show("Loan activity · "+range+" months",'<div class="trend axZoom">'+trend().replace('id="range"','disabled').replaceAll("id=\"g","id=\"big").replaceAll("url(#g","url(#big")+'</div>',true),
  widgets:()=>{
    const order=distinctVals([...(prefs.blocks||[]),...Object.keys(widgetsUI)]).filter(k=>Object.hasOwn(widgetsUI,k));
    form("Arrange dashboard",textHint("Set display order or hide panels. Portfolio charts stay first.")+order.map((k,i)=>select(widgetsUI[k],k,["Hidden",...order.map((_,j)=>String(j+1))],prefs.hideBlocks?.includes(k)?"Hidden":String(i+1))).join(""),"Save layout",d=>{
      prefs.hideBlocks=order.filter(k=>d[k]==="Hidden");prefs.blocks=order.sort((a,b)=>(+d[a]||99)-(+d[b]||99));applyStyle();modal.close();render();
    });
  },
  shortcuts:()=>{
    const fav=prefs.savedPages||[];
    show("Shortcuts",line(btn(fav.includes(page)?"Remove favourite":"Favourite this page","fav","star"),btn("Customers","go:Customers"),btn("Loans","go:Loans"),btn("Reports","go:Reports"))+"<h3>Favourites</h3>"+choices(fav.filter(p=>menuItems().includes(p)).map(p=>choice(p,"Open page","go:"+p))));
  },
  fav:()=>{const a=prefs.savedPages||[];prefs.savedPages=a.includes(page)?a.filter(p=>p!==page):[...a,page];applyStyle();handlers.shortcuts()},
  compareOffices:()=>{
    const bs=branches.map(b=>b.branch);
    form("Compare offices",select("First branch","a",bs,rankedPair[0])+select("Second branch","b",bs,rankedPair[1]||bs[1]),"Compare",d=>{
      if(d.a===d.b)throw Error("Choose two different branches.");rankedPair=[d.a,d.b];modal.close();render();
    });
  },
  stress:()=>{
    const s=summary(active()),base=s.pending-s.par;
    form("Portfolio simulator",textHint("What if a share of principal currently outside PAR >30 rolls into it? Total principal stays fixed.")+field("Share moving into PAR (%)","shift",5,"number",'required min="0" max="100" step="0.1"'),"Simulate",d=>{
      const added=base*d.shift/100;
      show("Illustrative scenario",mini([["Current PAR >30",pct(s.par,s.pending)],["Newly at risk",money(added)],["Scenario PAR >30",pct(s.par+added,s.pending)],["Principal at risk",money(s.par+added)]])+textHint("No changes to loan records.")+btn("Try again","stress"));
    });
  }
});

function permittedUI(action){
  if(!scopeGrant)return true;
  const [k,arg,dest]=action.split(":");
  const collect=role==="Collection Officer",sales=role==="Sales Officer",credit=role==="Credit Officer";
  if(k==="go"&&arg==="Import")return false;
  if(["fieldEntry","postDraft"].includes(k))return collect;
  if(["resolveIssue","reconcileDay"].includes(k))return false;
  if(k==="stage")return dest==="In review"?sales:canCheck();
  if(k==="customer"&&arg)return true;
  if(["bookLead","newloan","customer","edit","portrait","addborrower"].includes(k))return sales;
  if(["eligibility","doc","pickdoc"].includes(k))return credit;
  if(["visit","task","taskfor","escalate","ptpNew","note","payment","pickpay"].includes(k))return collect;
  return !["issueTargets","deal","decide","newDeal","goals","reverse","entry","expense","ticket","resolve","submitDocument","remind","assignOfficer","dailyGoal"].includes(k);
}
function applyPermissions(root){
  if(!scopeGrant)return;
  root.querySelectorAll("[data-act]").forEach(n=>{
    if(!permittedUI(n.dataset.act)){
      if(n.tagName==="BUTTON")n.hidden=true;
      else {n.removeAttribute("data-act");n.removeAttribute("tabindex")}
    }
  });
}
function upgradeUIChart(){
  $(".overviewCharts .trend .sectiontitle")?.insertAdjacentHTML("beforeend",btn("","zoomTrend","maximize-2","link"));
  icons();
}
function upgradeUI(){
  if(tourTimer)stopTour();
  if(role!=="Customer"){
    const heading=$(".screenHeading");
    if(heading)heading.insertAdjacentHTML("beforeend",btn("Shortcuts","shortcuts","star","axStar"));
  }
  applyPermissions(shell);
  if(page==="Overview"){
    const row=$(".overviewCharts .trend .sectiontitle");
    row?.insertAdjacentHTML("beforeend",btn("","zoomTrend","maximize-2","link"));
    if(!matchMedia("(prefers-reduced-motion: reduce)").matches){
      for(const el of document.querySelectorAll(".axStat strong")){
        const target=el.textContent,match=target.match(/^(₹?)([0-9.]+)(.*)$/);
        if(!match||target.includes(","))continue;
        const t0=performance.now(),places=(match[2].split(".")[1]||"").length;
        const frame=t=>{if(!el.isConnected)return;const x=Math.min(1,(t-t0)/530);el.textContent=x>=1?target:match[1]+(+match[2]*(1-(1-Math.max(0,x))**3)).toFixed(places)+match[3];if(x<1)requestAnimationFrame(frame)};
        requestAnimationFrame(frame);
      }
    }
  }
}
