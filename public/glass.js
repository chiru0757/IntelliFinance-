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
  if (page !== "Overview" || !$(".bookVisuals")) return;
  const grid = $(".bookVisuals");
  const amounts = bookView.locations().map(({branch}) => {
    const loans = funded().filter(l => l.branch === branch);
    return {branch,loans,total:sum(loans,l=>l.amount)};
  }).sort((a,b)=>b.total-a.total);
  const mapCard = document.createElement("section");
  mapCard.className="glass network";
  mapCard.innerHTML = `<div class="sectiontitle"><h2>Branch network</h2>
    <button class="link" data-act="bookMap" aria-label="Open India map">${icon("arrow-up-right")}</button></div>
    <small>Top branches by disbursement · city pins</small>
    <div class="sphere"><svg viewBox="0 0 612 696" aria-hidden="true"><defs>
      <pattern id="dotsIndia" patternUnits="userSpaceOnUse" width="12" height="12"><circle cx="6" cy="6" r="4.6" fill="white"/></pattern>
    </defs><g fill="url(#dotsIndia)">${indiaData.locations.map(s=>`<path d="${s.path}"/>`).join("")}</g></svg>
    <i></i><b></b></div><div class="cities">${amounts.slice(0,3).map(({branch,total})=>
    `<button data-act="bookBranch:${branch}">${branch}<strong>${compact(total)}</strong></button>`).join("")}</div>
    <a class="credit" href="lib/map-license.txt">MapSVG / SVG Maps · adapted · CC BY 4.0</a>`;
  const coords = {Bengaluru:[39,74],Mysuru:[37,76],Pune:[30,61],Chennai:[45,73],Hyderabad:[40,63],"New Delhi":[35,33],Kolkata:[62,50],Ahmedabad:[24,49]};
  function pin(branch) {
    const office = branches.find(b=>b.branch === branch);
    const [x,y]=coords[office.city];
    const sphere=mapCard.querySelector(".sphere");
    sphere.style.setProperty("--x",x+"%");
    sphere.style.setProperty("--y",y+"%");
    sphere.querySelector("b").textContent=office.area || office.city;
  }
  pin(amounts[0].branch);
  mapCard.querySelectorAll(".cities button").forEach((el,i)=>{
    el.onpointerenter=el.onfocus=()=>pin(amounts[i].branch);
  });
  grid.append(mapCard);
  grid.append($(".branchHeat"));
}
