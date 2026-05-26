const app = document.querySelector("#app");

let requests = [];
let activeId = undefined;
let selectedOption = undefined;
let status = "Disconnected";
let events;

render();
loadRequests();

async function loadRequests() {
  const response = await fetch("/api/requests");
  if (response.status === 401) {
    renderUnlock();
    return;
  }
  const body = await response.json();
  requests = body.requests ?? [];
  if (!activeId || !requests.some((request) => request.request_id === activeId)) {
    activeId = requests[0]?.request_id;
  }
  status = "Connected";
  connectEvents();
  render();
}

function connectEvents() {
  if (events) return;
  events = new EventSource("/api/events");
  events.addEventListener("open", () => loadRequests());
  events.addEventListener("request_created", () => loadRequests());
  events.addEventListener("request_resolved", () => loadRequests());
  events.addEventListener("request_cancelled", () => loadRequests());
  events.addEventListener("thread_updated", () => loadRequests());
  events.addEventListener("error", () => {
    status = "Reconnecting";
    render();
  });
}

function renderUnlock() {
  app.innerHTML = `
    <main class="screen unlock">
      <form class="unlock-card" id="unlock-form">
        <h1>Trebuchet</h1>
        <p>Unlock this iPad decision surface with the shared secret from <code>trebuchet serve</code>.</p>
        <input name="secret" type="password" autocomplete="current-password" placeholder="Shared secret">
        <button>Unlock</button>
        <p class="status">${escapeHtml(status)}</p>
      </form>
    </main>
  `;
  document.querySelector("#unlock-form").addEventListener("submit", async (event) => {
    event.preventDefault();
    const secret = new FormData(event.currentTarget).get("secret");
    const response = await fetch("/api/unlock", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ secret }),
    });
    status = response.ok ? "Connected" : "Unlock failed";
    if (response.ok) await loadRequests();
    else renderUnlock();
  });
}

function render() {
  const active = requests.find((request) => request.request_id === activeId);
  if (!active) {
    app.innerHTML = `
      <main class="screen empty">
        <section class="empty-card">
          <h1>Trebuchet is listening</h1>
          <p>No pending decisions. Keep this iPad open and agents can send decisions here.</p>
          <p class="status">${escapeHtml(status)}</p>
        </section>
      </main>
    `;
    return;
  }

  selectedOption ??= active.options[0]?.id;
  app.innerHTML = `
    <main class="screen app">
      ${renderQueue()}
      ${renderBrief(active)}
      ${renderResponsePanel(active)}
    </main>
  `;
  bindActiveControls(active);
}

function renderQueue() {
  return `
    <nav class="queue" aria-label="Pending decision queue">
      ${
    requests.map((request, index) => `
        <button class="${
      request.request_id === activeId ? "active" : ""
    }" data-queue-id="${request.request_id}" title="${escapeHtml(request.title)}">
          ${index + 1}
        </button>
      `).join("")
  }
    </nav>
  `;
}

function renderBrief(request) {
  const tradeoffLabels = collectTradeoffLabels(request);
  return `
    <section class="brief">
      <div class="source">${escapeHtml(request.source.agent_name)} · ${
    escapeHtml(request.source.cwd)
  }${request.source.session_id ? ` · ${escapeHtml(request.source.session_id)}` : ""}</div>
      <h1>${escapeHtml(request.title)}</h1>
      <section class="context">
        <h2>Context</h2>
        <div>${escapeHtml(request.context)}</div>
      </section>
      <table>
        <thead>
          <tr>
            <th>Option</th>
            ${tradeoffLabels.map((label) => `<th>${escapeHtml(label)}</th>`).join("")}
            <th>Notes</th>
          </tr>
        </thead>
        <tbody>
          ${
    request.options.map((option) => renderOptionRow(request, option, tradeoffLabels)).join("")
  }
        </tbody>
      </table>
    </section>
  `;
}

function renderOptionRow(request, option, labels) {
  const tradeoffs = new Map((option.tradeoffs ?? []).map((tradeoff) => [tradeoff.label, tradeoff]));
  const recommended = request.recommendation.option_id === option.id;
  return `
    <tr class="${selectedOption === option.id ? "selected" : ""}">
      <td class="option-cell">
        <button data-option-id="${escapeHtml(option.id)}">
          <strong>${escapeHtml(option.id)}. ${escapeHtml(option.label)}</strong>
          ${recommended ? `<span class="chip">Recommended</span>` : ""}
        </button>
      </td>
      ${
    labels.map((label) => {
      const tradeoff = tradeoffs.get(label);
      return `<td class="${tradeoff ? `tone-${tradeoff.tone}` : ""}">${
        tradeoff ? escapeHtml(tradeoff.text) : "—"
      }</td>`;
    }).join("")
  }
      <td>${escapeHtml(option.description ?? "")}${
    recommended ? `<br><br>${escapeHtml(request.recommendation.reason)}` : ""
  }</td>
    </tr>
  `;
}

function renderResponsePanel(request) {
  return `
    <aside class="response-panel">
      <div>
        <h2>Your response</h2>
        <p class="status">Thread ${escapeHtml(request.thread_id)}</p>
      </div>
      <section class="thread">
        ${
    request.response?.status === "needs_more_info"
      ? `<p><strong>Sam:</strong> ${
        escapeHtml(request.response.comment)
      }</p><p><strong>Agent:</strong> Waiting to send more context.</p>`
      : "<p>No clarification thread yet.</p>"
  }
      </section>
      <label>
        <span>${escapeHtml(request.comment_prompt ?? "Add a note or ask for more context…")}</span>
        <textarea id="comment"></textarea>
      </label>
      <div class="actions">
        <button id="send-choice">Send choice</button>
        <button class="secondary" id="need-more-info">Need more info</button>
      </div>
      <p class="status">${escapeHtml(status)}</p>
    </aside>
  `;
}

function bindActiveControls(request) {
  document.querySelectorAll("[data-queue-id]").forEach((button) => {
    button.addEventListener("click", () => {
      activeId = button.dataset.queueId;
      selectedOption = undefined;
      render();
    });
  });
  document.querySelectorAll("[data-option-id]").forEach((button) => {
    button.addEventListener("click", () => {
      selectedOption = button.dataset.optionId;
      render();
    });
  });
  document.querySelector("#send-choice").addEventListener("click", () => {
    answer(request, {
      status: "answered",
      choice: selectedOption,
      comment: document.querySelector("#comment").value,
      source: "ipad",
    });
  });
  document.querySelector("#need-more-info").addEventListener("click", () => {
    const comment = document.querySelector("#comment").value.trim();
    if (!comment) {
      status = "Need more info requires a comment.";
      render();
      return;
    }
    answer(request, { status: "needs_more_info", comment, source: "ipad" });
  });
}

async function answer(request, body) {
  const response = await fetch(`/api/requests/${request.request_id}/answer`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  status = response.ok ? "Response sent" : `Response failed (${response.status})`;
  await loadRequests();
}

function collectTradeoffLabels(request) {
  const labels = [];
  for (const option of request.options) {
    for (const tradeoff of option.tradeoffs ?? []) {
      if (!labels.includes(tradeoff.label)) labels.push(tradeoff.label);
    }
  }
  return labels.length ? labels : ["Tradeoff"];
}

function escapeHtml(value) {
  return String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;",
  }[char]));
}
