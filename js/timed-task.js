import { t } from "./i18n.js?v=1.5.7";
export function timedTaskDuration(answer) {
  return Number.isSafeInteger(answer?.durationMs) && answer.durationMs >= 0 ? answer.durationMs : null;
}

export function timedTaskResultLabel(answer) {
  if (answer?.result === "success") return t("成功");
  if (answer?.result === "failure") return t("失败");
  return "";
}

export function timedTaskValidation(field, answer) {
  if (answer?.interrupted) return t("计时已中断，请启动计时或复位。");
  const hasNotes = typeof answer?.notes === "string" && answer.notes.trim() !== "";
  if (!field.required && timedTaskDuration(answer) === null && !answer?.result && !hasNotes) return "";
  if (timedTaskDuration(answer) === null) return t("请先完成本题计时。");
  if (!timedTaskResultLabel(answer)) return t("请选择成功或失败。");
  return "";
}

export function formatTaskClock(milliseconds) {
  const centiseconds = Math.floor(milliseconds / 10);
  const pad = (number) => String(number).padStart(2, "0");
  return `${pad(Math.floor(centiseconds / 6000))}:${pad(Math.floor(centiseconds / 100) % 60)}.${pad(centiseconds % 100)}`;
}

export function bindTimedTask(root, initialAnswer, { save, confirmReset }) {
  const clock = root.querySelector("[data-task-clock]");
  const status = root.querySelector("[data-task-status]");
  const toggle = root.querySelector("[data-task-toggle]");
  const reset = root.querySelector("[data-task-reset]");
  const notes = root.querySelector("[data-task-notes]");
  const results = [...root.querySelectorAll("[data-task-result]")];
  const events = [...root.querySelectorAll("[data-task-event]")];
  const validation = root.querySelector("[data-validation-for]");
  let answer = {
    durationMs: timedTaskDuration(initialAnswer),
    result: timedTaskResultLabel(initialAnswer) ? initialAnswer.result : "",
    notes: typeof initialAnswer?.notes === "string" ? initialAnswer.notes : "",
    interrupted: initialAnswer?.interrupted === true
  };
  let startedAt = null;
  let interval;

  function elapsed() {
    const accumulated = answer.durationMs ?? 0;
    if (startedAt === null) return accumulated;
    return accumulated + Math.floor(performance.now() - startedAt);
  }

  function paintClock() {
    const [time, fraction] = formatTaskClock(elapsed()).split(".");
    clock.firstChild.nodeValue = time;
    clock.lastElementChild.textContent = `.${fraction}`;
  }

  function paintControls() {
    const running = startedAt !== null;
    const hasTime = answer.durationMs !== null;
    paintClock();
    status.hidden = running || !answer.interrupted;
    status.textContent = status.hidden ? "" : t("计时中断");
    toggle.textContent = running ? t("结束") : t("启动");
    toggle.closest(".timed-task-card").classList.toggle("is-running", running);
    reset.disabled = !running && !hasTime && !answer.interrupted;
    for (const input of results) {
      input.disabled = running || !hasTime || answer.interrupted;
      input.checked = answer.result === input.value;
    }
  }

  function update(changes) {
    answer = { ...answer, ...changes };
    save(answer);
  }

  toggle.addEventListener("click", () => {
    validation.textContent = "";
    if (startedAt === null) {
      startedAt = performance.now();
      interval = setInterval(paintClock, 40);
      update({ interrupted: true });
    } else {
      const durationMs = elapsed();
      clearInterval(interval);
      startedAt = null;
      update({ durationMs, interrupted: false });
    }
    paintControls();
  });

  reset.addEventListener("click", async () => {
    if (!(await confirmReset()) || !root.isConnected) return;
    clearInterval(interval);
    startedAt = null;
    update({ durationMs: null, result: "", interrupted: false });
    validation.textContent = "";
    paintControls();
  });

  for (const input of results) {
    input.addEventListener("change", () => {
      update({ result: input.value });
      validation.textContent = "";
    });
  }
  function paintEvents() {
    const entries = new Set(notes.value.split("\n").map((line) => line.replace(/^\[\d+:\d{2}\.\d{2}\]\s+/, "").trim()));
    for (const button of events) button.disabled = entries.has(button.dataset.taskEvent);
  }

  function saveNotes() {
    paintEvents();
    update({ notes: notes.value });
  }

  notes.addEventListener("input", saveNotes);
  for (const button of events) {
    button.addEventListener("click", () => {
      const separator = notes.value && !notes.value.endsWith("\n") ? "\n" : "";
      const timestamp = startedAt === null ? "" : `[${formatTaskClock(elapsed())}] `;
      notes.value += `${separator}${timestamp}${button.dataset.taskEvent}`;
      saveNotes();
    });
  }
  notes.value = answer.notes;
  paintEvents();
  paintControls();
  return {
    isRunning: () => startedAt !== null,
    cleanup: () => clearInterval(interval)
  };
}
