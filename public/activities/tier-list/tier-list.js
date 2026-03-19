const TIERS = [
  { id: "s", label: "S", color: "#ff7f7f" },
  { id: "a", label: "A", color: "#ffbf7f" },
  { id: "b", label: "B", color: "#ffdf7f" },
  { id: "c", label: "C", color: "#ffff7f" },
  { id: "d", label: "D", color: "#bfff7f" },
  { id: "f", label: "F", color: "#7fbfff" },
];

const courseId = new URLSearchParams(location.search).get("course") || "apush";
const courseData = (typeof COURSE_DATA !== "undefined" && COURSE_DATA[courseId]) || null;

if (!courseData) {
  location.href = "/";
}

const FIGURES = courseData ? courseData.figures : [];
window.FIGURES = FIGURES;

const explanations = {};
window.explanations = explanations;

let draggedEl = null;

function init() {
  document.getElementById("topbarCourse").textContent = courseData.name + " — Tier List";
  document.title = `${courseData.name} Tier List — AP History Prep`;

  const backLink = document.getElementById("backLink");
  backLink.href = `/course.html?id=${courseId}`;
  backLink.textContent = `\u2190 ${courseData.name}`;

  buildTierBoard();
  buildFigureBank();
  setupExport();
}

function buildTierBoard() {
  const board = document.getElementById("tierBoard");
  TIERS.forEach((tier) => {
    const row = document.createElement("div");
    row.className = "tier-row";

    const label = document.createElement("div");
    label.className = "tier-label";
    label.textContent = tier.label;
    label.style.background = tier.color;

    const drop = document.createElement("div");
    drop.className = "tier-drop";
    drop.dataset.tier = tier.id;
    setupDropZone(drop);

    row.appendChild(label);
    row.appendChild(drop);
    board.appendChild(row);
  });
}

function buildFigureBank() {
  const bank = document.getElementById("figureBank");
  setupDropZone(bank);
  FIGURES.forEach((fig) => bank.appendChild(createFigureCard(fig)));
}

function createFigureCard(fig) {
  const card = document.createElement("div");
  card.className = "figure-card";
  card.draggable = true;
  card.dataset.id = fig.id;

  const img = document.createElement("img");
  img.src = fig.img;
  img.alt = fig.name;
  img.loading = "lazy";

  const name = document.createElement("div");
  name.className = "fig-name";
  name.textContent = fig.name;
  name.title = fig.name;

  card.appendChild(img);
  card.appendChild(name);

  card.addEventListener("dragstart", onDragStart);
  card.addEventListener("dragend", onDragEnd);
  setupTouchDrag(card);

  return card;
}

/* ── Drag & Drop (mouse) ───────────────────── */

function onDragStart(e) {
  draggedEl = e.currentTarget;
  draggedEl.classList.add("dragging");
  e.dataTransfer.effectAllowed = "move";
  e.dataTransfer.setData("text/plain", draggedEl.dataset.id);
}

function onDragEnd() {
  if (draggedEl) draggedEl.classList.remove("dragging");
  draggedEl = null;
  clearAllDragOver();
}

function setupDropZone(zone) {
  zone.addEventListener("dragover", (e) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    zone.classList.add("drag-over");
  });

  zone.addEventListener("dragleave", (e) => {
    if (!zone.contains(e.relatedTarget)) {
      zone.classList.remove("drag-over");
    }
  });

  zone.addEventListener("drop", (e) => {
    e.preventDefault();
    zone.classList.remove("drag-over");
    if (!draggedEl || zone === draggedEl.parentNode) return;

    const fromBank = draggedEl.parentNode.classList.contains("figure-bank");
    const fromTierZone = draggedEl.parentNode.classList.contains("tier-drop");
    const fromTier = fromTierZone ? draggedEl.parentNode.dataset.tier.toUpperCase() : null;

    if (fromBank && window.isBankLocked && window.isBankLocked()) return;

    zone.appendChild(draggedEl);

    if (zone.classList.contains("tier-drop")) {
      const fig = FIGURES.find((f) => f.id === draggedEl.dataset.id);
      const toTier = zone.dataset.tier.toUpperCase();
      if (fig && fromBank && window.onFigureDropped) {
        window.onFigureDropped(fig.name, toTier, true);
      } else if (fig && fromTierZone && fromTier !== toTier && window.onFigureMoved) {
        window.onFigureMoved(fig.name, fromTier, toTier);
      }
    }
  });
}

function clearAllDragOver() {
  document.querySelectorAll(".drag-over").forEach((el) => el.classList.remove("drag-over"));
}

/* ── Touch Drag ────────────────────────────── */

function setupTouchDrag(card) {
  let clone = null;
  let offsetX = 0;
  let offsetY = 0;

  card.addEventListener("touchstart", (e) => {
    const touch = e.touches[0];
    const rect = card.getBoundingClientRect();
    offsetX = touch.clientX - rect.left;
    offsetY = touch.clientY - rect.top;

    clone = card.cloneNode(true);
    clone.style.position = "fixed";
    clone.style.zIndex = "9999";
    clone.style.pointerEvents = "none";
    clone.style.width = rect.width + "px";
    clone.style.opacity = "0.85";
    clone.style.transition = "none";
    document.body.appendChild(clone);
    moveClone(touch);

    card.classList.add("dragging");
    draggedEl = card;
  }, { passive: true });

  card.addEventListener("touchmove", (e) => {
    e.preventDefault();
    if (clone) moveClone(e.touches[0]);
    const target = getDropTarget(e.touches[0]);
    clearAllDragOver();
    if (target) target.classList.add("drag-over");
  }, { passive: false });

  card.addEventListener("touchend", (e) => {
    if (clone) { clone.remove(); clone = null; }
    card.classList.remove("dragging");
    const touch = e.changedTouches[0];
    const target = getDropTarget(touch);
    if (target && target !== card.parentNode) {
      const fromBank = card.parentNode.classList.contains("figure-bank");
      const fromTierZone = card.parentNode.classList.contains("tier-drop");
      const fromTier = fromTierZone ? card.parentNode.dataset.tier.toUpperCase() : null;

      if (fromBank && window.isBankLocked && window.isBankLocked()) {
        clearAllDragOver();
        draggedEl = null;
        return;
      }

      target.appendChild(card);

      if (target.classList.contains("tier-drop")) {
        const fig = FIGURES.find((f) => f.id === card.dataset.id);
        const toTier = target.dataset.tier.toUpperCase();
        if (fig && fromBank && window.onFigureDropped) {
          window.onFigureDropped(fig.name, toTier, true);
        } else if (fig && fromTierZone && fromTier !== toTier && window.onFigureMoved) {
          window.onFigureMoved(fig.name, fromTier, toTier);
        }
      }
    }
    clearAllDragOver();
    draggedEl = null;
  });

  function moveClone(touch) {
    clone.style.left = (touch.clientX - offsetX) + "px";
    clone.style.top = (touch.clientY - offsetY) + "px";
  }
}

function getDropTarget(touch) {
  const els = document.elementsFromPoint(touch.clientX, touch.clientY);
  return els.find((el) => el.classList.contains("tier-drop") || el.classList.contains("figure-bank"));
}

/* ── Export ─────────────────────────────────── */

function setupExport() {
  document.getElementById("btnExport").addEventListener("click", () => {
    let text = `AP HISTORY PREP — ${courseData.name.toUpperCase()} TIER LIST\n`;
    text += "=".repeat(50) + "\n\n";

    TIERS.forEach((tier) => {
      const zone = document.querySelector(`.tier-drop[data-tier="${tier.id}"]`);
      const cards = zone.querySelectorAll(".figure-card");
      if (cards.length === 0) return;

      text += `TIER ${tier.label}\n`;
      text += "-".repeat(30) + "\n";

      cards.forEach((card) => {
        const fig = FIGURES.find((f) => f.id === card.dataset.id);
        const reason = explanations[fig.id] || "(no explanation provided)";
        text += `  \u2022 ${fig.name}\n    Reasoning: ${reason}\n\n`;
      });
    });

    const blob = new Blob([text], { type: "text/plain" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${courseId}-tier-list.txt`;
    a.click();
    URL.revokeObjectURL(a.href);
  });
}

document.addEventListener("DOMContentLoaded", init);
