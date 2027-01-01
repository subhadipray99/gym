/* MuscleLibrary — vanilla SPA over embedded exercise data */
(function () {
  "use strict";

  const EX = window.EXERCISES;
  const MUS = window.MUSCLES;
  const EQ = window.EQUIPMENT;
  const app = document.getElementById("app");
  const searchInput = document.getElementById("globalSearch");

  const REGIONS = [
    { key: "all", label: "All" },
    { key: "upper", label: "Upper body" },
    { key: "core", label: "Core" },
    { key: "lower", label: "Lower body" },
    { key: "mobility", label: "Mobility & recovery" },
  ];
  const REGION_ICON = { upper: "💪", core: "🎯", lower: "🦵", mobility: "🧘" };
  const LEVELS = ["beginner", "intermediate", "advanced"];
  const TYPES = ["compound", "isolation", "mobility", "recovery"];

  /* ---------- helpers ---------- */
  const muscleLabel = (k) => (MUS[k] && MUS[k].label.en) || k;
  const equipLabel = (k) => (EQ[k] && EQ[k].label.en) || k;
  const esc = (s) =>
    String(s).replace(/[&<>"']/g, (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c])
    );
  const byId = (slug) => EX.find((e) => e.slug === slug);
  const count = (arr) => arr.length;

  // muscles that actually have exercises, grouped by region
  function musclesWithCounts() {
    const map = {};
    EX.forEach((e) => {
      map[e.primaryMuscle] = (map[e.primaryMuscle] || 0) + 1;
    });
    return Object.keys(MUS)
      .filter((k) => map[k])
      .map((k) => ({ key: k, region: MUS[k].region, label: muscleLabel(k), n: map[k] }));
  }

  /* ---------- lazy video: only load when scrolled into view ---------- */
  const io = new IntersectionObserver(
    (entries) => {
      entries.forEach((ent) => {
        const v = ent.target;
        if (ent.isIntersecting) {
          if (!v.src && v.dataset.src) {
            v.src = v.dataset.src;
            v.load();
          }
          v.play().catch(() => {});
        } else {
          v.pause();
        }
      });
    },
    { rootMargin: "200px" }
  );
  function observeVideos(root) {
    root.querySelectorAll("video[data-src]").forEach((v) => io.observe(v));
  }

  /* ---------- routing (hash based) ---------- */
  function parseHash() {
    const h = location.hash.replace(/^#/, "");
    if (!h || h === "/" || h === "home") return { view: "home" };
    const parts = h.split("/").filter(Boolean);
    if (parts[0] === "exercise" && parts[1]) return { view: "detail", slug: parts[1] };
    if (parts[0] === "browse") {
      const params = new URLSearchParams(parts.slice(1).join("/"));
      return { view: "list", params };
    }
    return { view: "home" };
  }

  function go(hash) {
    location.hash = hash;
  }

  // Set when we rewrite the hash only to keep the URL shareable (filter changes),
  // so the resulting hashchange does not trigger a full teardown/re-render.
  let suppressRender = false;

  window.addEventListener("hashchange", () => {
    if (suppressRender) {
      suppressRender = false;
      return;
    }
    render();
  });

  /* ---------- HOME ---------- */
  function renderHome() {
    const total = EX.length;
    const nMuscles = musclesWithCounts().length;
    const nEquip = Object.keys(EQ).length;

    let activeRegion = "all";

    const muscles = musclesWithCounts();

    function muscleGrid(region) {
      const list = region === "all" ? muscles : muscles.filter((m) => m.region === region);
      return list
        .map(
          (m) => `
        <div class="muscle-card" data-muscle="${m.key}">
          <span class="m-region">${esc(m.region)}</span>
          <div class="m-icon">${REGION_ICON[m.region] || "🏋️"}</div>
          <h3>${esc(m.label)}</h3>
          <div class="m-meta">${m.n} exercise${m.n === 1 ? "" : "s"}</div>
        </div>`
        )
        .join("");
    }

    app.innerHTML = `
      <section class="hero">
        <h1>Find the right exercise for every muscle</h1>
        <p>Browse a library of strength, mobility and recovery movements. Pick a muscle group, filter by the equipment you have, and watch a short video for each one.</p>
        <div class="stat-row">
          <div class="stat"><b>${total}</b><span>Exercises</span></div>
          <div class="stat"><b>${nMuscles}</b><span>Muscle groups</span></div>
          <div class="stat"><b>${nEquip}</b><span>Equipment types</span></div>
        </div>
      </section>

      <h2 class="section-title">Browse by muscle</h2>
      <div class="region-tabs">
        ${REGIONS.map(
          (r) => `<button class="region-tab${r.key === "all" ? " active" : ""}" data-region="${r.key}">${esc(r.label)}</button>`
        ).join("")}
      </div>
      <div class="muscle-grid" id="muscleGrid">${muscleGrid("all")}</div>

      <div style="margin:36px 0;">
        <button class="region-tab active" id="browseAll" style="background:var(--accent);border-color:var(--accent);color:#fff;">
          Browse all ${total} exercises →
        </button>
      </div>
    `;

    const grid = app.querySelector("#muscleGrid");
    app.querySelectorAll(".region-tab[data-region]").forEach((btn) => {
      btn.addEventListener("click", () => {
        app.querySelectorAll(".region-tab[data-region]").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        activeRegion = btn.dataset.region;
        grid.innerHTML = muscleGrid(activeRegion);
        bindMuscleCards();
      });
    });
    function bindMuscleCards() {
      grid.querySelectorAll(".muscle-card").forEach((c) => {
        c.addEventListener("click", () => go(`browse/muscle=${c.dataset.muscle}`));
      });
    }
    bindMuscleCards();
    app.querySelector("#browseAll").addEventListener("click", () => go("browse/"));
  }

  /* ---------- LIST / FILTER ---------- */
  function renderList(params) {
    // selected filters as Sets
    const sel = {
      muscle: new Set((params.get("muscle") || "").split(",").filter(Boolean)),
      equipment: new Set((params.get("equipment") || "").split(",").filter(Boolean)),
      level: new Set((params.get("level") || "").split(",").filter(Boolean)),
      type: new Set((params.get("type") || "").split(",").filter(Boolean)),
    };
    let sort = params.get("sort") || "name";
    const q = (searchInput.value || "").trim().toLowerCase();

    function writeHash() {
      const p = new URLSearchParams();
      Object.keys(sel).forEach((k) => {
        if (sel[k].size) p.set(k, [...sel[k]].join(","));
      });
      if (sort !== "name") p.set("sort", sort);
      const s = p.toString();
      // keep the URL shareable, but never let a history failure break filtering
      try {
        history.replaceState(null, "", "#browse/" + s);
      } catch (_) {
        suppressRender = true;
        location.hash = "browse/" + s;
      }
    }

    function matches(e) {
      if (sel.muscle.size && !sel.muscle.has(e.primaryMuscle)) return false;
      if (sel.equipment.size && !e.equipment.some((q2) => sel.equipment.has(q2))) return false;
      if (sel.level.size && !sel.level.has(e.level)) return false;
      if (sel.type.size && !sel.type.has(e.type)) return false;
      if (q) {
        const hay = (e.name + " " + muscleLabel(e.primaryMuscle) + " " + e.equipment.map(equipLabel).join(" ")).toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    }

    function results() {
      const r = EX.filter(matches);
      if (sort === "name") r.sort((a, b) => a.name.localeCompare(b.name));
      else if (sort === "level") r.sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || a.name.localeCompare(b.name));
      else if (sort === "muscle") r.sort((a, b) => muscleLabel(a.primaryMuscle).localeCompare(muscleLabel(b.primaryMuscle)) || a.name.localeCompare(b.name));
      return r;
    }

    // facet option counts (count over everything except its own group's filter)
    function facetCount(group, value) {
      const saved = sel[group];
      sel[group] = new Set([value]);
      const merged = EX.filter((e) => {
        const tmp = { ...sel };
        return matchesWith(e, tmp);
      });
      sel[group] = saved;
      return merged.length;
    }
    function matchesWith(e, s) {
      if (s.muscle.size && !s.muscle.has(e.primaryMuscle)) return false;
      if (s.equipment.size && !e.equipment.some((x) => s.equipment.has(x))) return false;
      if (s.level.size && !s.level.has(e.level)) return false;
      if (s.type.size && !s.type.has(e.type)) return false;
      return true;
    }

    const muscleOpts = musclesWithCounts();
    const equipOpts = Object.keys(EQ).filter((k) => EX.some((e) => e.equipment.includes(k)));

    function checkbox(group, value, label) {
      const checked = sel[group].has(value) ? "checked" : "";
      const n = facetCount(group, value);
      return `<label class="chk">
        <input type="checkbox" data-group="${group}" value="${esc(value)}" ${checked}>
        <span>${esc(label)}</span><span class="c-count">${n}</span>
      </label>`;
    }

    function filtersHTML() {
      return `
        <h4>Muscle group</h4>
        <div class="filter-group">
          ${muscleOpts.map((m) => checkbox("muscle", m.key, m.label)).join("")}
        </div>
        <h4>Equipment</h4>
        <div class="filter-group">
          ${equipOpts.map((k) => checkbox("equipment", k, equipLabel(k))).join("")}
        </div>
        <h4>Difficulty</h4>
        <div class="filter-group">
          ${LEVELS.map((l) => checkbox("level", l, l[0].toUpperCase() + l.slice(1))).join("")}
        </div>
        <h4>Type</h4>
        <div class="filter-group">
          ${TYPES.map((t) => checkbox("type", t, t[0].toUpperCase() + t.slice(1))).join("")}
        </div>
        <button class="clear-btn" id="clearFilters">Clear all filters</button>
        <button class="close-filters">Show results</button>
      `;
    }

    function pillsHTML() {
      const pills = [];
      sel.muscle.forEach((v) => pills.push(["muscle", v, muscleLabel(v)]));
      sel.equipment.forEach((v) => pills.push(["equipment", v, equipLabel(v)]));
      sel.level.forEach((v) => pills.push(["level", v, v]));
      sel.type.forEach((v) => pills.push(["type", v, v]));
      if (!pills.length) return "";
      return `<div class="pills">${pills
        .map(
          ([g, v, l]) =>
            `<span class="pill">${esc(l)} <button data-rm-group="${g}" data-rm-value="${esc(v)}" aria-label="Remove">×</button></span>`
        )
        .join("")}</div>`;
    }

    function cardHTML(e) {
      const secs = e.secondaryMuscles.map(muscleLabel).slice(0, 2);
      return `<article class="ex-card" data-slug="${e.slug}">
        <div class="thumb">
          <span class="lvl ${e.level}">${esc(e.level)}</span>
          <video muted loop playsinline preload="none" data-src="${esc(e.video)}"></video>
        </div>
        <div class="ex-body">
          <h3>${esc(e.name)}</h3>
          <div class="ex-muscle">${esc(muscleLabel(e.primaryMuscle))}</div>
          <div class="ex-tags">
            ${e.equipment.map((q2) => `<span class="tag">${esc(equipLabel(q2))}</span>`).join("")}
          </div>
        </div>
      </article>`;
    }

    function paint() {
      const r = results();
      const gridEl = app.querySelector("#exGrid");
      const pillsEl = app.querySelector("#pillsWrap");
      const countEl = app.querySelector("#resultCount");
      countEl.textContent = `${r.length} exercise${r.length === 1 ? "" : "s"}`;
      pillsEl.innerHTML = pillsHTML();
      bindPills();
      if (!r.length) {
        gridEl.innerHTML = `<div class="empty"><b>No exercises match</b>Try removing a filter or searching for something else.</div>`;
        return;
      }
      gridEl.innerHTML = r.map(cardHTML).join("");
      gridEl.querySelectorAll(".ex-card").forEach((c) =>
        c.addEventListener("click", () => go("exercise/" + c.dataset.slug))
      );
      observeVideos(gridEl);
      // refresh facet counts in sidebar
      app.querySelector("#filtersPanel").innerHTML = filtersHTML();
      bindFilters();
    }

    function bindPills() {
      app.querySelectorAll("#pillsWrap .pill button").forEach((b) =>
        b.addEventListener("click", () => {
          sel[b.dataset.rmGroup].delete(b.dataset.rmValue);
          writeHash();
          paint();
        })
      );
    }
    function bindFilters() {
      const panel = app.querySelector("#filtersPanel");
      panel.querySelectorAll('input[type="checkbox"]').forEach((cb) =>
        cb.addEventListener("change", () => {
          if (cb.checked) sel[cb.dataset.group].add(cb.value);
          else sel[cb.dataset.group].delete(cb.value);
          writeHash();
          paint();
        })
      );
      const clear = panel.querySelector("#clearFilters");
      if (clear)
        clear.addEventListener("click", () => {
          Object.values(sel).forEach((s) => s.clear());
          writeHash();
          paint();
        });
      const close = panel.querySelector(".close-filters");
      if (close) close.addEventListener("click", () => app.querySelector("#filtersPanel").classList.remove("open"));
    }

    const heading = sel.muscle.size === 1 ? muscleLabel([...sel.muscle][0]) + " exercises" : "All exercises";

    app.innerHTML = `
      <a class="back-link" data-home href="#"><span>←</span> Home</a>
      <h2 class="section-title">${esc(heading)}</h2>
      <div class="list-layout">
        <aside class="filters" id="filtersPanel">${filtersHTML()}</aside>
        <div>
          <div class="toolbar">
            <button class="mobile-filter-btn" id="openFilters">⚙ Filters</button>
            <span class="result-count" id="resultCount"></span>
            <select id="sortSel">
              <option value="name">Sort: A–Z</option>
              <option value="level">Sort: Difficulty</option>
              <option value="muscle">Sort: Muscle group</option>
            </select>
          </div>
          <div id="pillsWrap"></div>
          <div class="ex-grid" id="exGrid"></div>
        </div>
      </div>
    `;

    app.querySelector("#sortSel").value = sort;
    app.querySelector("#sortSel").addEventListener("change", (e) => {
      sort = e.target.value;
      writeHash();
      paint();
    });
    app.querySelector("[data-home]").addEventListener("click", (e) => {
      e.preventDefault();
      go("home");
    });
    app.querySelector("#openFilters").addEventListener("click", () =>
      app.querySelector("#filtersPanel").classList.add("open")
    );

    bindFilters();
    paint();

    // live search drives this view
    searchInput.oninput = () => {
      if (parseHash().view === "list") paint();
    };
  }

  /* ---------- DETAIL ---------- */
  function renderDetail(slug) {
    const e = byId(slug);
    if (!e) {
      app.innerHTML = `<div class="empty"><b>Exercise not found</b><a href="#browse/" style="color:var(--accent)">Back to library</a></div>`;
      return;
    }
    const allMuscles = [e.primaryMuscle, ...e.secondaryMuscles];
    const related = EX.filter(
      (x) => x.slug !== e.slug && x.primaryMuscle === e.primaryMuscle
    ).slice(0, 4);

    app.innerHTML = `
      <a class="back-link" id="backBtn" href="#"><span>←</span> Back to ${esc(muscleLabel(e.primaryMuscle))}</a>
      <div class="detail">
        <div class="detail-video">
          <video muted loop playsinline autoplay controls src="${esc(e.video)}"></video>
        </div>
        <div class="detail-info">
          <h1>${esc(e.name)}</h1>
          <p class="sub">${esc(muscleLabel(e.primaryMuscle))} · ${esc(e.type || "")}</p>
          <div class="badges">
            <span class="badge accent">${esc(e.level)}</span>
            ${e.equipment.map((q) => `<span class="badge">${esc(equipLabel(q))}</span>`).join("")}
          </div>

          <h3>Target muscles</h3>
          <div class="muscle-map">
            ${allMuscles
              .map(
                (m, i) =>
                  `<span class="badge mm-chip" data-muscle="${m}">${esc(muscleLabel(m))}${i === 0 ? " (primary)" : ""}</span>`
              )
              .join("")}
          </div>

          ${
            e.cues.length
              ? `<div class="cues"><h4>Form cues</h4><ul>${e.cues.map((c) => `<li>${esc(c)}</li>`).join("")}</ul></div>`
              : ""
          }

          ${e.overview ? `<h3>Overview</h3><p class="overview">${esc(e.overview)}</p>` : ""}

          ${
            e.instructions.length
              ? `<h3>How to perform</h3><ol class="steps">${e.instructions.map((s) => `<li>${esc(s)}</li>`).join("")}</ol>`
              : ""
          }

          ${
            e.tips.length
              ? `<h3>Tips</h3><ul class="tips">${e.tips.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>`
              : ""
          }

          ${
            e.jointStress.length
              ? `<h3>Joint stress</h3><div class="badges">${e.jointStress
                  .map((j) => `<span class="badge">${esc(j)}</span>`)
                  .join("")}</div>`
              : ""
          }
        </div>
      </div>

      ${
        related.length
          ? `<h2 class="section-title related">More ${esc(muscleLabel(e.primaryMuscle))} exercises</h2>
             <div class="ex-grid" id="relGrid">
               ${related
                 .map(
                   (r) => `<article class="ex-card" data-slug="${r.slug}">
                     <div class="thumb">
                       <span class="lvl ${r.level}">${esc(r.level)}</span>
                       <video muted loop playsinline preload="none" data-src="${esc(r.video)}"></video>
                     </div>
                     <div class="ex-body"><h3>${esc(r.name)}</h3>
                       <div class="ex-muscle">${esc(muscleLabel(r.primaryMuscle))}</div></div>
                   </article>`
                 )
                 .join("")}
             </div>`
          : ""
      }
    `;

    app.querySelector("#backBtn").addEventListener("click", (ev) => {
      ev.preventDefault();
      go("browse/muscle=" + e.primaryMuscle);
    });
    app.querySelectorAll(".mm-chip").forEach((c) =>
      c.addEventListener("click", () => go("browse/muscle=" + c.dataset.muscle))
    );
    const rel = app.querySelector("#relGrid");
    if (rel) {
      rel.querySelectorAll(".ex-card").forEach((c) =>
        c.addEventListener("click", () => go("exercise/" + c.dataset.slug))
      );
      observeVideos(rel);
    }
    window.scrollTo(0, 0);
  }

  /* ---------- render dispatch ---------- */
  function render() {
    const route = parseHash();
    io.disconnect();
    if (route.view === "detail") renderDetail(route.slug);
    else if (route.view === "list") renderList(route.params);
    else renderHome();
  }

  // global search: if not already on list view, jump to browse
  searchInput.addEventListener("input", () => {
    if (parseHash().view !== "list") {
      go("browse/");
    }
  });

  render();
})();
