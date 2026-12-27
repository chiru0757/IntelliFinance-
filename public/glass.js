"use strict";
prefsDefault();
function prefsDefault() {
  const saved = JSON.parse(localStorage.getItem("ifStyle") || "{}");
  // Replace the previous automatic light default once, then respect theme changes.
  if (!localStorage.getItem("ifOriginalPalette")) {
    localStorage.setItem("ifStyle", JSON.stringify({...saved, theme:"Dark"}));
    localStorage.setItem("ifOriginalPalette", "1");
  }
}

function glassDashboard() {
  const toggle = document.createElement("button");
  toggle.className = "switchTheme";
  function label() {
    const light = prefs.theme === "Light";
    toggle.title = "Switch to " + (light ? "dark" : "light") + " mode";
    toggle.setAttribute("aria-label", toggle.title);
    toggle.innerHTML = icon(light ? "moon" : "sun",18);
  }
  label();
  toggle.onclick = () => {
    prefs.theme = prefs.theme === "Light" ? "Dark" : "Light";
    applyStyle();
    label();
    icons();
  };
  $("header .profile").before(toggle);
  if (page !== "Overview") return;
  const grid = $(".metrics");
  const links = $(".content > .opsLine");
  if (links) $(".panels").after(links);
  if (prefs.layout === "Metrics and loans") return;
  grid.classList.add("matrixGrid");
  const amounts = branches.map(({branch}) => {
    const loans = funded().filter(l=>l.branch===branch);
    return {branch,loans,total:sum(loans,l=>l.amount)};
  }).sort((a,b)=>b.total-a.total);
  const mapCard = document.createElement("section");
  mapCard.className="glass network";
  mapCard.innerHTML = `<div class="sectiontitle"><h2>Branch network</h2>
    <button class="link" data-act="go:Geography" aria-label="Open India map">${icon("arrow-up-right")}</button></div>
    <small>Top branches by disbursement</small>
    <div class="sphere"><svg viewBox="0 0 612 696" aria-hidden="true"><defs>
      <pattern id="dotsIndia" patternUnits="userSpaceOnUse" width="12" height="12"><circle cx="6" cy="6" r="4.6" fill="white"/></pattern>
    </defs><g fill="url(#dotsIndia)">${indiaData.locations.map(s=>`<path d="${s.path}"/>`).join("")}</g></svg>
    <i></i><b></b></div><div class="cities">${amounts.slice(0,3).map(({branch,total})=>
    `<button data-act="officer:${branch}">${branch}<strong>${compact(total)}</strong></button>`).join("")}</div>
    <a class="credit" href="lib/map-license.txt">MapSVG / SVG Maps · adapted · CC BY 4.0</a>`;
  const coords = {Bengaluru:[39,74],Mysuru:[37,76],Pune:[30,61],Chennai:[45,73],Hyderabad:[40,63],"New Delhi":[35,33],Kolkata:[62,50],Ahmedabad:[24,49]};
  function pin(branch) {
    const [x,y]=coords[branch];
    const sphere=mapCard.querySelector(".sphere");
    sphere.style.setProperty("--x",x+"%");
    sphere.style.setProperty("--y",y+"%");
    sphere.querySelector("b").textContent=branch;
  }
  pin(amounts[0].branch);
  mapCard.querySelectorAll(".cities button").forEach((el,i)=>{
    el.onpointerenter=el.onfocus=()=>pin(amounts[i].branch);
  });
  grid.append(mapCard);
  const issued=funded(), total=db.loans.length;
  const stages=[
    ["Applications",total,"#ad91ff"],
    ["Submitted",db.loans.filter(l=>l.status!=="Draft").length,"#46e2d6"],
    ["Approved",db.loans.filter(l=>l.start || l.status==="Approved").length,"#64a6ff"],
    ["Funded",issued.length,"#ff91ae"],
    ["Repaid",issued.filter(l=>l.status==="Closed" && !l.deal?.closed).length,"#ffc37d"]
  ];
  grid.insertAdjacentHTML("beforeend",`<section class="glass funnel">
    <div class="sectiontitle"><h2>Loan funnel</h2><button class="link" data-act="go:Loans" aria-label="View loans">${icon("arrow-up-right")}</button></div>
    <small>Share of all applications</small>
    <div class="steps">${stages.map(([name,n,c],i)=>`<div><span>${name}</span><i style="--color:${c};--step:${i}"></i><b>${n}<small>${pct(n,total)}</small></b></div>`).join("")}</div></section>`);
  const months=flows(8).periods;
  const matrix=amounts.map(({loans})=>months.map(m=>sum(loans.filter(l=>l.start.slice(0,7)===m),l=>l.amount)));
  const peak=Math.max(1,...matrix.flat());
  $(".panels").insertAdjacentHTML("beforeend",`<section class="glass branchHeat"><h2>Branch activity</h2><small>Monthly disbursements</small>
    <div class="cells">${matrix.map((row,i)=>`<span>${amounts[i].branch}</span>`+row.map((v,j)=>
      `<i title="${amounts[i].branch} · ${months[j]} · ${money(v)}" style="--power:${v/peak}"></i>`).join("")).join("")}</div>
    <div class="heatKey"><span>${fmt(months[0]+"-01").slice(3)}</span><span>${fmt(months.at(-1)+"-01").slice(3)}</span></div>
    <output>Hover or tap a cell for details</output></section>`);
  const inspect=e=>{if(e.target.title) $(".branchHeat output").textContent=e.target.title};
  $(".cells").onpointerover=inspect;
  $(".cells").onclick=inspect;
}
