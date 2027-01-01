// Headless DOM test of the SPA: loads index.html + data.js + app.js in jsdom,
// drives the hash router, and asserts each view renders expected content.
const fs = require("fs");
const path = require("path");
const { JSDOM } = require("jsdom");

const ROOT = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(ROOT, "index.html"), "utf8");
const dataJs = fs.readFileSync(path.join(ROOT, "js/data.js"), "utf8");
const appJs = fs.readFileSync(path.join(ROOT, "js/app.js"), "utf8");

const dom = new JSDOM(html, {
  runScripts: "outside-only",
  pretendToBeVisual: true,
  url: "http://localhost/index.html",
});
const { window } = dom;
const { document } = window;

// shims jsdom lacks
window.IntersectionObserver = class {
  observe() {} unobserve() {} disconnect() {}
};
window.HTMLMediaElement.prototype.play = () => Promise.resolve();
window.HTMLMediaElement.prototype.pause = () => {};
window.HTMLMediaElement.prototype.load = () => {};
window.scrollTo = () => {};

const errors = [];
window.addEventListener("error", (e) => errors.push(String(e.error || e.message)));

// execute scripts in the window context
const vm = require("vm");
const ctx = dom.getInternalVMContext();
vm.runInContext(dataJs, ctx);
vm.runInContext(appJs, ctx);

const app = document.getElementById("app");
let pass = 0, fail = 0;
function check(name, cond, extra = "") {
  if (cond) { pass++; console.log("  ok  -", name); }
  else { fail++; console.log("  FAIL-", name, extra); }
}

function setHash(h) {
  window.location.hash = h;
  window.dispatchEvent(new window.Event("hashchange"));
}

// ---- HOME ----
check("home: hero heading", /right exercise for every muscle/i.test(app.textContent));
check("home: muscle cards rendered", app.querySelectorAll(".muscle-card").length >= 20);
check("home: region tabs present", app.querySelectorAll(".region-tab[data-region]").length === 5);
check("home: stat shows 143", /143/.test(app.textContent));

// region filter narrows cards
const allCards = app.querySelectorAll(".muscle-card").length;
app.querySelector('.region-tab[data-region="lower"]').dispatchEvent(new window.Event("click"));
const lowerCards = app.querySelectorAll(".muscle-card").length;
check("home: region tab filters muscle cards", lowerCards > 0 && lowerCards < allCards, `all=${allCards} lower=${lowerCards}`);

// ---- LIST (all) ----
setHash("browse/");
const total = app.querySelectorAll(".ex-card").length;
check("list: all exercises rendered", total === 143, `got ${total}`);
check("list: filter groups present", app.querySelectorAll("#filtersPanel h4").length === 4);
check("list: videos lazy (data-src, no src)", app.querySelector(".ex-card video").getAttribute("data-src") &&
  !app.querySelector(".ex-card video").getAttribute("src"));

// ---- LIST filtered by muscle via hash ----
setHash("browse/muscle=chest");
const chestCount = app.querySelectorAll(".ex-card").length;
const chestHeading = app.querySelector(".section-title").textContent;
check("list: muscle=chest heading", /chest/i.test(chestHeading));
check("list: chest count 10", chestCount === 10, `got ${chestCount}`);
check("list: active pill shown", /Chest/.test(app.querySelector("#pillsWrap").textContent));

// toggle an equipment checkbox -> result count drops
function resCount() { return app.querySelectorAll(".ex-card").length; }
const before = resCount();
const barbell = [...app.querySelectorAll('#filtersPanel input[data-group="equipment"]')]
  .find((i) => i.value === "barbell");
barbell.checked = true;
barbell.dispatchEvent(new window.Event("change"));
const afterBarbell = resCount();
check("list: equipment filter reduces results", afterBarbell < before && afterBarbell > 0, `before=${before} after=${afterBarbell}`);

// clear filters -> back to full 143 (muscle pill also cleared)
app.querySelector("#clearFilters").dispatchEvent(new window.Event("click"));
check("list: clear resets to 143", resCount() === 143, `got ${resCount()}`);

// level filter
const adv = [...app.querySelectorAll('#filtersPanel input[data-group="level"]')].find((i) => i.value === "advanced");
adv.checked = true; adv.dispatchEvent(new window.Event("change"));
const advCount = resCount();
check("list: advanced-level filter works", advCount > 0 && advCount < 143, `got ${advCount}`);
app.querySelector("#clearFilters").dispatchEvent(new window.Event("click"));

// type=recovery (the bug we fixed) should be selectable and yield 9
const rec = [...app.querySelectorAll('#filtersPanel input[data-group="type"]')].find((i) => i.value === "recovery");
check("list: recovery type option exists", !!rec);
if (rec) { rec.checked = true; rec.dispatchEvent(new window.Event("change"));
  check("list: recovery yields 9", resCount() === 9, `got ${resCount()}`);
  app.querySelector("#clearFilters").dispatchEvent(new window.Event("click"));
}

// ---- DETAIL ----
setHash("exercise/barbell-back-squat");
check("detail: title", /Barbell Back Squat/i.test(app.querySelector("h1").textContent));
check("detail: video has CDN src", /cdn\.jsdelivr\.net/.test(app.querySelector(".detail-video video").getAttribute("src")));
check("detail: form cues listed", app.querySelectorAll(".cues li").length >= 1);
check("detail: instructions listed", app.querySelectorAll("ol.steps li").length >= 1);
check("detail: tips listed", app.querySelectorAll("ul.tips li").length >= 1);
check("detail: related exercises shown", app.querySelectorAll("#relGrid .ex-card").length >= 1);

// bad slug -> graceful not-found
setHash("exercise/does-not-exist");
check("detail: unknown slug handled", /not found/i.test(app.textContent));

// ---- console/errors ----
check("no uncaught JS errors", errors.length === 0, errors.join(" | "));

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
