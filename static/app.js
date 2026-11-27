"use strict";

const byId = id => document.getElementById(id);
const set = (id, value) => { byId(id).textContent = value; };
const element = (tag, className, value) => {
  const item = document.createElement(tag);
  if (className) item.className = className;
  if (value !== undefined) item.textContent = value;
  return item;
};
const timeRange = (start, end) => start + "–" + end;
let plan;
let loading = false;
let activeDutyStart = "";
let copyTimer;

function drawConnections() {
  if (byId("app").hidden) return;
  const canvas = byId("wires");
  const bounds = canvas.getBoundingClientRect();
  if (!bounds.width || !bounds.height) return;
  const scale = window.devicePixelRatio || 1;
  canvas.width = Math.round(bounds.width * scale);
  canvas.height = Math.round(bounds.height * scale);
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);
  ctx.strokeStyle = "#b6c39f";
  ctx.fillStyle = "#c4c9a0";
  ctx.lineWidth = 1.35;
  function port(node, side) {
    const rect = node.getBoundingClientRect();
    return {x: rect[side] - bounds.left, y: rect.top + rect.height / 2 - bounds.top};
  }
  function connect(a, b, branch) {
    const middle = a.x + (b.x - a.x) * .48;
    ctx.beginPath();
    ctx.moveTo(a.x, a.y);
    if (branch) {
      ctx.lineTo(middle, a.y);
      ctx.lineTo(middle, b.y);
    }
    ctx.lineTo(b.x, b.y);
    ctx.stroke();
    ctx.beginPath();ctx.arc(b.x - 2, b.y, 2, 0, 2 * Math.PI);ctx.fill();
  }
  const role = byId("g-role");
  if (plan.recommended) connect(port(byId("g-cover"), "right"), port(role, "left"), false);
  for (const cue of byId("g-cues").children) connect(port(role, "right"), port(cue, "left"), true);
}

function drawPlot(data) {
  set("g-cover", data.recommended?.name || "Open call");
  set("g-role", data.role);
  byId("g-cues").replaceChildren(...data.cues.map(cue => {
    const node = element("div", "plot-cue");
    node.append(element("b", "", cue.id), element("span", "", cue.name));
    return node;
  }));
  set("plot-count", data.cues.length + " called cues");
  byId("graph").setAttribute("aria-label", [data.recommended?.name || "Open call", data.role, ...data.cues.map(c => c.id + " " + c.name)].join(" → "));
  set("g-booth", data.boothOperator);
  set("g-duty", data.duty.name);
  const overlaps = data.cues.filter(cue => cue.start < data.duty.end && data.duty.start < cue.end);
  const overlapLabels = overlaps.map(cue => {
    const start = cue.start > data.duty.start ? cue.start : data.duty.start;
    const end = cue.end < data.duty.end ? cue.end : data.duty.end;
    return cue.id + " · " + timeRange(start, end);
  });
  set("g-overlap", overlaps.length ? "Timing overlap with " + overlapLabels.join(", ") : "Booth duty clears the full cue sequence.");
}

function drawChecks(data) {
  byId("candidates").replaceChildren(...data.candidates.map(candidate => {
    const row = element("div", "candidate");
    const head = element("div", "candidate-head");
    head.append(element("span", "candidate-name", candidate.name), element("span", "candidate-status" + (candidate.eligible ? "" : " busy"), candidate.clearCount + "/" + data.cues.length + " cues clear"));
    const issues = candidate.conflicts.map(fact => fact.duty + " overlaps " + fact.cueId + " " + fact.cueName);
    const description = issues.length ? issues.join(" · ") : candidate.eligible ? "Available for every called cue." : "Unavailable for this performance.";
    row.append(head, element("p", "", "Cover " + candidate.rank + " · " + description));
    return row;
  }));
  byId("cue-rows").replaceChildren(...data.cues.map(cue => {
    const row = element("tr");
    const name = element("td");
    name.append(element("span", "cue-id", cue.id), element("span", "cue-name", cue.name));
    row.append(name, element("td", "cue-time", timeRange(cue.start, cue.end)), element("td", "cue-loc", cue.location));
    return row;
  }));
}

function drawQueries(data) {
  const parameters = element("p", "params", "Query parameters · " + JSON.stringify(data.parameters || {}));
  byId("query-list").replaceChildren(parameters, ...data.queries.map(query => {
    const details = element("details", "query-details");
    details.append(
      element("summary", "", query.name + " · " + query.rows.length + (query.rows.length === 1 ? " row" : " rows")),
      element("pre", "", query.cypher),
      element("pre", "", JSON.stringify(query.rows, null, 2))
    );
    return details;
  }));
}

function render(data) {
  plan = data;
  const pick = data.recommended;
  set("show", data.show);
  document.title = data.show + " · CueWeave";
  set("absent-name", data.absent);
  set("absent-role", data.role);
  set("rank", pick ? "Cover " + String(pick.rank).padStart(2, "0") : "Casting open");
  set("cover", pick?.name || "Open call");
  const picked = data.candidates.find(c => c.id === pick?.id);
  set("reason", picked ? picked.clearCount + " of " + data.cues.length + " cues clear for the " + data.role + "." : "Review the cover checks and change the booth assignment.");
  set("duty-name", data.duty.name);
  set("operator", data.boothOperator);
  set("duty-time", timeRange(data.duty.start, data.duty.end));
  const transfer = byId("transfer");
  const target = data.transferTarget;
  transfer.disabled = !target;
  if (target) {
    transfer.dataset.target = target.id;
    transfer.textContent = (target.id === data.defaultBooth ? "Return booth to " : "Transfer booth to ") + target.name + " →";
  } else {
    delete transfer.dataset.target;
    transfer.textContent = "No trained relief available";
  }
  drawPlot(data);
  drawChecks(data);
  drawQueries(data);
  const [title, call, booth, ...lines] = data.handoff.split("\n");
  set("handoff-title", title?.split(" | ")[0] + " · Handoff");
  set("handoff-summary", [call, booth].filter(Boolean).join(" "));
  byId("handoff-lines").replaceChildren(...lines.map(line => element("p", "", line)));
  set("copy", "Copy handoff");
  byId("absence").hidden = false;
  byId("app").hidden = false;
  byId("load").hidden = true;
  drawConnections();
}

async function loadPlan(booth, updateURL = false, dutyStart = activeDutyStart) {
  if (loading) return;
  loading = true;
  byId("transfer").disabled = true;
  try {
    const params = new URLSearchParams();
    if (booth) params.set("booth", booth);
    if (dutyStart) params.set("dutyStart", dutyStart);
    const response = await fetch("/api/plan?" + params, {cache:"no-store"});
    if (response.status === 400 || response.status === 422) {
      const {error} = await response.json();
      if (plan) {
        set(byId("adjust").open ? "time-feedback" : "plan-feedback", error);
      } else {
        const state = byId("load");
        state.replaceChildren(document.createTextNode(error + " "));
        if (booth || dutyStart) {
          const restore = element("button", "retry", "Open original call");
          restore.type = "button";
          restore.addEventListener("click", () => loadPlan(null, true, ""));
          state.append(restore);
        }
        state.hidden = false;
      }
      return;
    }
    if (!response.ok) throw new Error("status " + response.status);
    const result = await response.json();
    activeDutyStart = dutyStart;
    render(result);
    set("plan-feedback", "");
    byId("duty-start").value = result.duty.start;
    byId("reset-time").disabled = !activeDutyStart;
    set("time-feedback", updateURL ? "Current duty " + timeRange(result.duty.start, result.duty.end) + "." : "");
    if (updateURL) {
      const url = new URL(location.href);
      if (booth) url.searchParams.set("booth", result.booth);
      else url.searchParams.delete("booth");
      if (dutyStart) url.searchParams.set("dutyStart", dutyStart);
      else url.searchParams.delete("dutyStart");
      history.replaceState(null, "", url);
      set("announce", "Booth assigned to " + plan.boothOperator + ". " + (plan.recommended?.name || "An open call") + " is recommended.");
    }
  } catch {
    const state = byId("load");
    const retry = element("button", "retry", "Retry");
    retry.type = "button";
    retry.addEventListener("click", () => loadPlan(booth, updateURL, dutyStart));
    state.replaceChildren(document.createTextNode("The graph could not be reached. "), retry);
    state.hidden = false;
  } finally {
    loading = false;
    byId("transfer").disabled = !plan?.transferTarget;
  }
}

byId("transfer").addEventListener("click", e => loadPlan(e.currentTarget.dataset.target, true));
byId("time-form").addEventListener("submit", event => {
  event.preventDefault();
  const start = byId("duty-start").value;
  if (start && plan) loadPlan(plan.booth, true, start);
});
byId("reset-time").addEventListener("click", () => {
  if (plan) loadPlan(plan.booth, true, "");
});
document.querySelector('nav a[href="#traces"]').addEventListener("click", () => { byId("traces").open = true; });
byId("print").addEventListener("click", () => window.print());
byId("copy").addEventListener("click", async () => {
  try {
    if (!plan) return;
    await navigator.clipboard.writeText(plan.handoff);
    set("copy", "Handoff copied ✓");
    set("announce", "Performance handoff copied.");
    clearTimeout(copyTimer);
    copyTimer = setTimeout(() => set("copy", "Copy handoff"), 2300);
  } catch {
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(byId("handoff"));
    selection.removeAllRanges();
    selection.addRange(range);
    set("announce", "Handoff selected. Use your device’s copy command.");
  }
});
new ResizeObserver(drawConnections).observe(byId("graph"));
const initial = new URLSearchParams(location.search);
loadPlan(initial.get("booth"), false, initial.get("dutyStart") || "");
