const BASE_URL = 'https://todoapitest.juansegaliz.com/todos';

async function fetchTodoById(id) {
  const url = `${BASE_URL}/${id}`;
  const resp = await fetch(url, { headers: { "Accept": "application/json" } });
  if (!resp.ok) {
    const txt = await resp.text();
    throw new Error(`No se pudo obtener el todo ${id}. Status ${resp.status}. Respuesta: ${txt}`);
  }
  let data = await resp.json().catch(() => ({}));

  const unwrapKeys = ["data", "result", "value", "item", "todo", "request"];
  while (data && typeof data === "object" && !Array.isArray(data)) {
    const keys = Object.keys(data);
    const hit = unwrapKeys.find(k => k in data && typeof data[k] === "object");
    if (!hit) break;
    data = data[hit];
  }

  if (Array.isArray(data)) data = data[0] ?? {};

  const Title =
    data.Title ?? data.title ?? data.Name ?? data.name ?? data.Titulo ?? data.titulo ?? "";
  const Description =
    data.Description ?? data.description ?? data.Details ?? data.details ?? data.Descripcion ?? data.descripcion ?? "";
  const PriorityNum =
    data.Priority ?? data.priority ?? data.prioridad ?? data.Prioridad ?? null;
  const IsCompletedBool =
    (typeof data.IsCompleted === "boolean") ? data.IsCompleted
      : (typeof data.isCompleted === "boolean") ? data.isCompleted
      : (typeof data.completed === "boolean") ? data.completed
      : (typeof data.IsDone === "boolean") ? data.IsDone
      : false;

  const Priority = (PriorityNum == null || Number.isNaN(Number(PriorityNum)))
    ? 0
    : Number(PriorityNum);

  return { Title, Description, Priority, IsCompleted: IsCompletedBool };
}


const $ = (sel) => document.querySelector(sel);

function setResult({ status, data, curl, durationMs, ok }) {
  const $status = $("#status");
  $status.textContent = `status: ${status}`;
  $status.className = `badge ${ok ? "ok" : "err"}`;

  $("#timing").textContent = durationMs != null ? `(${durationMs} ms)` : "";

  const $out = $("#output");
  try {
    $out.textContent = typeof data === "string" ? data : JSON.stringify(data, null, 2);
  } catch (e) {
    $out.textContent = data;
  }

  $("#curl").textContent = curl;
}

function buildCurl({ method = "GET", url, body }) {
  let parts = [`curl -i -X ${method} "${url}"`];
  if (body != null) {
    parts.push(`-H "Content-Type: application/json"`);
    parts.push(`-d '${JSON.stringify(body)}'`);
  }
  return parts.join(" \\\n  ");
}

async function request({ method = "GET", path = "", body }) {
  const url = path ? `${BASE_URL}/${path.replace(/^\/+/, "")}` : BASE_URL;

  const init = {
    method,
    headers: { "Accept": "application/json" }
  };

  let parsedBody;
  if (body != null) {
    if (typeof body === "string") {
      try { parsedBody = JSON.parse(body); }
      catch (e) {
        setResult({
          status: "JSON inválido",
          data: `Error al parsear el body: ${e.message}`,
          curl: "",
          durationMs: null,
          ok: false
        });
        throw e;
      }
    } else {
      parsedBody = body;
    }
    init.headers["Content-Type"] = "application/json";
    init.body = JSON.stringify(parsedBody);
  }

  const started = performance.now();
  let resp, data;

  try {
    resp = await fetch(url, init);
  } catch (networkErr) {
    setResult({
      status: "Network error",
      data: String(networkErr),
      curl: buildCurl({ method, url, body: parsedBody }),
      durationMs: Math.round(performance.now() - started),
      ok: false
    });
    throw networkErr;
  }

  const durationMs = Math.round(performance.now() - started);
  const contentType = resp.headers.get("content-type") || "";

  if (contentType.includes("application/json")) {
    try { data = await resp.json(); }
    catch { data = await resp.text(); }
  } else {
    data = await resp.text();
  }

  setResult({
    status: resp.status,
    data,
    curl: buildCurl({ method, url, body: parsedBody }),
    durationMs,
    ok: resp.ok
  });

  return { resp, data };
}

$("#btnList").addEventListener("click", () => {
  request({ method: "GET" });
});

$("#btnGet").addEventListener("click", () => {
  const id = $("#getId").value.trim();
  if (!id) return alert("Escribe un ID");
  request({ method: "GET", path: id });
});

$("#btnCreate").addEventListener("click", () => {
  const title = $("#createTitle").value.trim();
  const description = $("#createDescription").value.trim();
  const priorityRaw = $("#createPriority").value.trim();

  if (!title) return alert("Por favor escribe un título.");
  if (!description) return alert("Por favor escribe una descripción.");
  if (!priorityRaw) return alert("Por favor escribe la prioridad (número).");

  const priority = Number(priorityRaw);
  if (!Number.isFinite(priority)) {
    return alert("La prioridad debe ser un número válido.");
  }

  const body = {
    Title: title,
    Description: description,
    Priority: priority,
    IsCompleted: false
  };

  request({ method: "POST", body });
});





$("#btnUpdate").addEventListener("click", async () => {
  const id = $("#updateId").value.trim();
  if (!id) return alert("Escribe un ID");

  const title = $("#updateTitle").value.trim();
  const description = $("#updateDescription").value.trim();
  const isCompletedSel = $("#updateIsCompleted").value; 
  const priorityRaw = $("#updatePriority").value.trim(); 

  try {
    const current = await fetchTodoById(id);

    const body = {
      Title: title || current.Title,
      Description: description || current.Description,
      IsCompleted: (isCompletedSel !== "__nochange__")
        ? (isCompletedSel === "true")
        : current.IsCompleted,
      Priority: (priorityRaw !== "")
        ? Number(priorityRaw)
        : Number(current.Priority)
    };

    if (!body.Title) return alert("El backend requiere Title y no se pudo determinar (ni lo enviaste ni existe en el recurso actual).");
    if (!body.Description) return alert("El backend requiere Description y no se pudo determinar.");
    if (!Number.isFinite(body.Priority)) return alert("Priority debe ser un número válido.");

    request({ method: "PUT", path: id, body });

  } catch (err) {
    setResult({
      status: "Error previo a PUT",
      data: String(err),
      curl: "",
      durationMs: null,
      ok: false
    });
  }
});





$("#btnDelete").addEventListener("click", () => {
  const id = $("#deleteId").value.trim();
  if (!id) return alert("Escribe un ID");
  request({ method: "DELETE", path: id });
});

document.querySelectorAll(".tpl").forEach(btn => {
  btn.addEventListener("click", () => {
    $("#createBody").value = btn.dataset.tpl;
  });
});
