/* Controle de CNH integrado ao estado e à sessão Supabase do app principal. */
const cnhState = {
  page: "viaturas",
  rows: [],
  query: "",
  filter: "",
  category: "",
  loading: false,
  error: "",
  sequence: 0
};

const cnhFields = {
  militar: "Militar",
  rg: "RG",
  qualificacoes: "Qualificações",
  cursos: "Cursos",
  cnh: "CNH",
  id_funcional: "ID Funcional",
  categoria: "Categoria",
  validade: "Validade"
};
const cnhStatuses = {
  vencida: "Vencida",
  proxima: "A vencer",
  atencao: "Atenção",
  em_dia: "Em dia",
  pendente: "Pendente"
};

const cnhStyle = document.createElement("style");
cnhStyle.textContent = "[hidden]{display:none!important}";
document.head.append(cnhStyle);

const renderViaturas = render;
render = function renderComCondutores() {
  if (!state.user) {
    cnhState.page = "viaturas";
    cnhState.rows = [];
    cnhState.query = "";
    cnhState.filter = "";
    cnhState.category = "";
    cnhState.sequence++;
    printArea.innerHTML = "";
    renderViaturas();
    return;
  }
  if (cnhState.page === "adm") return;
  if (cnhState.page === "cnh") {
    renderCNH();
    return;
  }
  renderViaturas();
  renderSectionNav();
};

function renderSectionNav() {
  const main = screen.querySelector("main");
  if (!main) return;
  const nav = document.createElement("nav");
  nav.className = "section-nav";
  nav.setAttribute("aria-label", "Seções do sistema");
  nav.innerHTML = `
    <button type="button" class="${cnhState.page === "viaturas" ? "active" : ""}" data-section="viaturas">
      <i data-lucide="truck"></i><span>Viaturas</span>
    </button>
    <button type="button" class="${cnhState.page === "cnh" ? "active" : ""}" data-section="cnh">
      <i data-lucide="contact"></i><span>Controle de CNH</span>
    </button>`;
  if (souAdm()) nav.insertAdjacentHTML("beforeend", `<button type="button" class="${cnhState.page==="adm"?"active":""}" data-section="adm"><i data-lucide="shield-check"></i><span>ADM</span></button>`);
  main.before(nav);
  nav.querySelectorAll("[data-section]").forEach(button => {
    button.onclick = () => {
      cnhState.page = button.dataset.section;
      if (cnhState.page === "adm") return mostrarADM();
      if (cnhState.page === "cnh") {
        cnhState.rows = [];
        cnhState.error = "";
        cnhState.loading = true;
        renderCNH();
        carregarCNH();
      } else {
        cnhState.sequence++;
        state.error = "";
        carregar();
      }
    };
  });
  if (window.lucide) lucide.createIcons({ root: nav });
}

function cnhToday() {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit"
  }).formatToParts(new Date());
  const values = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${values.year}-${values.month}-${values.day}`;
}

function cnhDaysRemaining(value) {
  if (!value) return Infinity;
  const [year, month, day] = value.split("-").map(Number);
  const [todayYear, todayMonth, todayDay] = cnhToday().split("-").map(Number);
  const target = Date.UTC(year, month - 1, day);
  const today = Date.UTC(todayYear, todayMonth - 1, todayDay);
  return Math.round((target - today) / 86400000);
}

function cnhStatus(value) {
  if (!value) return "pendente";
  const days = cnhDaysRemaining(value);
  if (days < 0) return "vencida";
  if (days <= 30) return "proxima";
  if (days <= 60) return "atencao";
  return "em_dia";
}

function cnhDateLabel(value) {
  return value ? value.split("-").reverse().join("/") : "Não informada";
}

function cnhParseDate(value) {
  if (value == null || String(value).trim() === "") return null;
  let year, month, day;
  if (typeof value === "number") {
    const parsed = XLSX.SSF.parse_date_code(value);
    if (!parsed) throw new Error("Data inválida");
    ({ y: year, m: month, d: day } = parsed);
  } else {
    const input = String(value).trim();
    let match = input.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
    if (match) {
      [, day, month, year] = match.map(Number);
    } else {
      match = input.match(/^(\d{4})-(\d{2})-(\d{2})$/);
      if (!match) throw new Error("Data inválida; use DD/MM/AAAA");
      [, year, month, day] = match.map(Number);
    }
  }
  const date = new Date(Date.UTC(year, month - 1, day));
  if (year < 1900 || year > 9999 ||
      date.getUTCFullYear() !== year ||
      date.getUTCMonth() !== month - 1 ||
      date.getUTCDate() !== day) {
    throw new Error("Data inválida");
  }
  return date.toISOString().slice(0, 10);
}

async function carregarCNH() {
  const sequence = ++cnhState.sequence;
  const userId = state.user?.id;
  if (!userId) return;
  cnhState.loading = true;
  cnhState.error = "";
  renderCNH();
  const { data, error } = await sb
    .from("condutores")
    .select("*")
    .eq("user_id", baseId)
    .order("militar", { ascending: true });
  if (sequence !== cnhState.sequence || state.user?.id !== userId || cnhState.page !== "cnh") return;
  cnhState.loading = false;
  if (error) {
    cnhState.rows = [];
    cnhState.error = error.message;
  } else {
    cnhState.rows = data || [];
  }
  renderCNH();
}

function filteredCNH() {
  const query = normalizarTexto(cnhState.query);
  return cnhState.rows
    .filter(row =>
      (!query || normalizarTexto(row.militar).includes(query) ||
        normalizarTexto(row.rg).includes(query) ||
        normalizarTexto(row.id_funcional).includes(query)) &&
      (!cnhState.filter || cnhStatus(row.validade) === cnhState.filter) &&
      (!cnhState.category || row.categoria === cnhState.category))
    .sort((a, b) =>
      cnhDaysRemaining(a.validade) - cnhDaysRemaining(b.validade) ||
      String(a.militar || "").localeCompare(String(b.militar || ""), "pt-BR")
    );
}

function cnhSummary() {
  const counts = Object.fromEntries(
    Object.keys(cnhStatuses).map(status => [
      status,
      cnhState.rows.filter(row => cnhStatus(row.validade) === status).length
    ])
  );
  const cards = [
    ["Total de condutores", cnhState.rows.length, "users"],
    ["Vencidas", counts.vencida, "triangle-alert"],
    ["Vencem em 30 dias", counts.proxima, "clock-3"],
    ["Atenção · 31 a 60 dias", counts.atencao, "calendar-days"],
    ["Em dia", counts.em_dia, "badge-check"]
  ];
  return `<section class="cnh-summary" aria-label="Resumo das habilitações">
    ${cards.map(([label, count, icon]) => `<div class="card">
      <div class="summary-icon"><i data-lucide="${icon}"></i></div>
      <div class="stat"><span>${label}</span><strong>${count}</strong></div>
    </div>`).join("")}
  </section>`;
}

function cnhTable() {
  const rows = filteredCNH();
  if (cnhState.loading) {
    return `<div class="cnh-empty">Carregando condutores...</div>`;
  }
  if (cnhState.error) {
    return `<div class="cnh-empty"><i data-lucide="cloud-off"></i><p>Não foi possível carregar os condutores.</p></div>`;
  }
  if (!rows.length) {
    return `<div class="cnh-empty"><i data-lucide="contact-round"></i>
      <p>${cnhState.rows.length ? "Nenhum resultado para os filtros atuais." : "Nenhum condutor cadastrado ainda."}</p>
    </div>`;
  }
  return `<table class="cnh-table">
    <thead><tr><th>Condutor</th><th>Categoria</th><th>CNH</th><th>Validade</th><th>Situação</th><th></th></tr></thead>
    <tbody>${rows.map(row => {
      const status = cnhStatus(row.validade);
      return `<tr>
        <td><div class="cnh-person"><strong>${esc(row.militar)}</strong>
          <small>RG ${esc(row.rg)}${row.id_funcional ? ` · ID ${esc(row.id_funcional)}` : ""}</small>
        </div></td>
        <td>${esc(row.categoria || "—")}</td>
        <td>${esc(row.cnh || "—")}</td>
        <td>${cnhDateLabel(row.validade)}</td>
        <td><span class="pill cnh-status-${status}">${cnhStatuses[status]}</span></td>
        <td><div class="cnh-actions">
          <button type="button" class="icon" data-cnh-edit="${esc(row.rg)}" title="Editar ${esc(row.militar)}" aria-label="Editar condutor">
            <i data-lucide="pencil"></i>
          </button>
          <button type="button" class="icon" data-cnh-delete="${esc(row.rg)}" title="Excluir ${esc(row.militar)}" aria-label="Excluir condutor">
            <i data-lucide="trash-2"></i>
          </button>
        </div></td>
      </tr>`;
    }).join("")}</tbody>
  </table>`;
}

function renderCNH() {
  screen.innerHTML = `
    <header>
      <div class="brand">
        <div class="logo"><i data-lucide="flame"></i></div>
        <div><h1>SSMT — 7º GBM</h1><p class="sub">Gestão de viaturas e condutores</p></div>
      </div>
      <button id="cnh-sign-out" style="background:transparent;border-color:#44403c;color:#d6d3d1">Sair</button>
    </header>
    <main>
      <div class="bar">
        <div><h2>Controle de CNH</h2><p>Acompanhe categorias e prazos de validade</p></div>
        <div class="actions">
          <button type="button" id="cnh-import" ${cnhState.loading ? "disabled" : ""}><i class="ui-icon" data-lucide="upload"></i> Importar planilha</button>
          <button type="button" id="cnh-print" ${cnhState.loading || !cnhState.rows.length ? "disabled" : ""}><i class="ui-icon" data-lucide="printer"></i> Imprimir</button>
          <button type="button" class="primary" id="cnh-add" ${cnhState.loading ? "disabled" : ""}><i class="ui-icon" data-lucide="plus"></i> Adicionar condutor</button>
          <input type="file" id="cnh-file" accept=".xlsx,.xls,.csv" hidden>
        </div>
      </div>
      ${cnhState.error ? `<div class="err cnh-feedback">${esc(cnhState.error)} <button type="button" id="cnh-retry">Tentar novamente</button></div>` : ""}
      ${cnhSummary()}
      <div class="cnh-toolbar">
        <label class="cnh-search">
          <i data-lucide="search"></i>
          <input id="cnh-query" type="search" placeholder="Buscar por nome, RG ou ID funcional" value="${esc(cnhState.query)}" aria-label="Buscar condutor">
        </label>
        <select id="cnh-status" aria-label="Filtrar por validade">
          <option value="">Todas as situações</option>
          ${Object.entries(cnhStatuses).map(([key, label]) => `<option value="${key}" ${cnhState.filter === key ? "selected" : ""}>${label}</option>`).join("")}
        </select>
        <select id="cnh-category" aria-label="Filtrar por categoria">
          <option value="">Todas as categorias</option>
          ${[...new Set(cnhState.rows.map(row => row.categoria).filter(Boolean))]
            .sort((a, b) => a.localeCompare(b, "pt-BR"))
            .map(category => `<option value="${esc(category)}" ${cnhState.category === category ? "selected" : ""}>${esc(category)}</option>`).join("")}
        </select>
      </div>
      <div class="cnh-table-wrap" id="cnh-table">${cnhTable()}</div>
    </main>`;

  renderSectionNav();
  if (window.lucide) lucide.createIcons({ root: screen });
  document.getElementById("cnh-query").oninput = event => {
    cnhState.query = event.target.value;
    atualizarTabelaCNH();
  };
  document.getElementById("cnh-status").onchange = event => {
    cnhState.filter = event.target.value;
    atualizarTabelaCNH();
  };
  document.getElementById("cnh-category").onchange = event => {
    cnhState.category = event.target.value;
    atualizarTabelaCNH();
  };
  document.getElementById("cnh-import").onclick = () => document.getElementById("cnh-file").click();
  document.getElementById("cnh-file").onchange = event => {
    const file = event.target.files[0];
    event.target.value = "";
    if (file) importarCNH(file);
  };
  document.getElementById("cnh-add").onclick = () => abrirFormularioCNH({});
  document.getElementById("cnh-print").onclick = imprimirCNH;
  const retry = document.getElementById("cnh-retry");
  if (retry) retry.onclick = carregarCNH;
  document.getElementById("cnh-sign-out").onclick = async () => {
    const { error } = await sb.auth.signOut();
    if (error) {
      alert("Não foi possível sair: " + error.message);
      return;
    }
    baseId=null; ingresso++;
    state.user = null;
    state.items = [];
    state.error = "";
    render();
  };
  atualizarTabelaCNH();
}

function atualizarTabelaCNH() {
  const table = document.getElementById("cnh-table");
  if (!table) return;
  table.innerHTML = cnhTable();
  table.querySelectorAll("[data-cnh-edit]").forEach(button => {
    button.onclick = () => {
      const row = cnhState.rows.find(item => item.rg === button.dataset.cnhEdit);
      if (row) abrirFormularioCNH(row);
    };
  });
  table.querySelectorAll("[data-cnh-delete]").forEach(button => {
    button.onclick = () => excluirCNH(button.dataset.cnhDelete);
  });
  if (window.lucide) lucide.createIcons({ root: table });
}

function abrirModalCNH(content) {
  const modal = document.createElement("div");
  modal.className = "modal";
  modal.innerHTML = `<div class="sheet" style="max-width:760px">${content}</div>`;
  screen.append(modal);
  modal.addEventListener("click", event => {
    if (event.target === modal) modal.remove();
  });
  return modal;
}

function abrirFormularioCNH(row) {
  const editing = Boolean(row.rg);
  const modal = abrirModalCNH(`
    <div class="cnh-modal-title"><div>
      <h3>${editing ? "Editar condutor" : "Novo condutor"}</h3>
      <p>Preencha os dados de identificação e habilitação.</p>
    </div></div>
    <form class="form" id="cnh-form">
      ${Object.entries(cnhFields).map(([key, label]) => `<div ${["qualificacoes", "cursos"].includes(key) ? 'class="full"' : ""}>
        <label for="cnh-${key}">${label}</label>
        ${["qualificacoes", "cursos"].includes(key)
          ? `<textarea id="cnh-${key}" name="${key}" rows="2">${esc(row[key] || "")}</textarea>`
          : `<input id="cnh-${key}" name="${key}" type="${key === "validade" ? "date" : "text"}"
              value="${esc(row[key] || "")}" ${["rg", "militar"].includes(key) ? "required" : ""}
              ${key === "rg" && editing ? "readonly" : ""}>`}
      </div>`).join("")}
      <div class="full cnh-modal-actions">
        <button type="submit" class="primary">${editing ? "Salvar alterações" : "Cadastrar condutor"}</button>
        <button type="button" data-cnh-cancel>Cancelar</button>
      </div>
    </form>`);
  const form = modal.querySelector("#cnh-form");
  modal.querySelector("[data-cnh-cancel]").onclick = () => modal.remove();
  form.onsubmit = async event => {
    event.preventDefault();
    const submit = form.querySelector('[type="submit"]');
    submit.disabled = true;
    const payload = Object.fromEntries(new FormData(form));
    payload.rg = String(payload.rg || "").trim();
    payload.militar = String(payload.militar || "").trim();
    if (!payload.rg || !payload.militar) {
      alert("Informe o RG e o nome do militar.");
      submit.disabled = false;
      return;
    }
    payload.validade = payload.validade || null;
    payload.user_id = baseId;
    const query = editing
      ? sb.from("condutores").update(payload).eq("user_id", baseId).eq("rg", row.rg)
      : sb.from("condutores").insert(payload);
    const { error } = await query;
    if (error) {
      alert("Não foi possível salvar o condutor: " + error.message);
      submit.disabled = false;
      return;
    }
    modal.remove();
    await carregarCNH();
  };
}

async function excluirCNH(rg) {
  const row = cnhState.rows.find(item => item.rg === rg);
  if (!row || !confirm(`Excluir o cadastro de ${row.militar}?`)) return;
  const { error } = await sb.from("condutores")
    .delete()
    .eq("user_id", baseId)
    .eq("rg", rg);
  if (error) {
    alert("Não foi possível excluir o condutor: " + error.message);
    return;
  }
  await carregarCNH();
}

function imprimirCNH() {
  const rows = filteredCNH();
  const count = status => rows.filter(row => cnhStatus(row.validade) === status).length;
  printArea.innerHTML = `
    <div class="p-head">
      <div style="display:flex;align-items:center;gap:12px">
        <div style="color:var(--red);display:grid;place-items:center"><i data-lucide="flame" style="width:30px;height:30px"></i></div>
        <div>
          <h1>Controle de CNH dos Condutores</h1>
          <p style="margin:2px 0 0;font-size:13px;color:#78716c">Relação de habilitações · ${new Date().toLocaleDateString("pt-BR")}</p>
        </div>
      </div>
      <div style="text-align:right;font-size:11px;color:#78716c">SSMT — 7º GBM<br/>Gestão de viaturas e condutores</div>
    </div>
    <div class="p-sum">
      <div><strong>${rows.length}</strong><span>Condutores</span></div>
      <div><strong>${count("vencida")}</strong><span>CNHs vencidas</span></div>
      <div><strong>${count("proxima")}</strong><span>Vencem em até 30 dias</span></div>
      <div><strong>${count("em_dia")}</strong><span>Em dia</span></div>
    </div>
    <table class="cnh-print-table">
      <thead><tr><th>Condutor</th><th>Qualificações e cursos</th><th>Habilitação</th><th>Validade</th><th>Situação</th></tr></thead>
      <tbody>${rows.map(row => {
        const status = cnhStatus(row.validade);
        return `<tr>
          <td><b>${esc(row.militar)}</b><div class="cnh-print-meta">RG ${esc(row.rg)}${row.id_funcional ? ` · ID ${esc(row.id_funcional)}` : ""}</div></td>
          <td>${row.qualificacoes ? `<div><b>Qualificações:</b> ${esc(row.qualificacoes)}</div>` : ""}
            ${row.cursos ? `<div class="cnh-print-meta"><b>Cursos:</b> ${esc(row.cursos)}</div>` : ""}
            ${!row.qualificacoes && !row.cursos ? "—" : ""}</td>
          <td>${esc(row.cnh || "—")}<div class="cnh-print-meta">Categoria ${esc(row.categoria || "—")}</div></td>
          <td>${cnhDateLabel(row.validade)}</td>
          <td><span class="cnh-print-status cnh-status-${status}">${cnhStatuses[status]}</span></td>
        </tr>`;
      }).join("")}</tbody>
    </table>
    <p class="cnh-print-footer">Documento gerado pelo SSMT — 7º GBM</p>`;
  if (window.lucide) lucide.createIcons({ root: printArea });
  window.print();
}

async function importarCNH(file) {
  if (cnhState.loading) return;
  try {
    if (typeof XLSX === "undefined") throw new Error("Leitor de planilhas indisponível. Atualize a página e tente novamente.");
    const workbook = XLSX.read(await file.arrayBuffer(), { type: "array" });
    const sheet = workbook.Sheets[workbook.SheetNames[0]];
    if (!sheet) throw new Error("A planilha não contém uma aba para leitura.");
    const lines = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: null, raw: true });
    const headerIndex = lines.findIndex(line => {
      const headers = line.map(normalizarTexto);
      return headers.includes("MILITAR") && headers.includes("RG") && headers.includes("VALIDADE");
    });
    if (headerIndex < 0) throw new Error("Cabeçalhos Militar, RG e Validade não encontrados na primeira aba.");
    const headers = lines[headerIndex].map(normalizarTexto);
    const existing = new Map(cnhState.rows.map(row => [row.rg, row]));
    const seen = new Set();
    const records = [];
    const errors = [];
    for (let index = headerIndex + 1; index < lines.length; index++) {
      const line = lines[index];
      if (!line.some(value => value != null && String(value).trim())) continue;
      try {
        const incoming = {};
        for (const [key, label] of Object.entries(cnhFields)) {
          const column = headers.indexOf(normalizarTexto(label));
          if (column < 0) continue;
          const value = line[column];
          incoming[key] = key === "validade"
            ? cnhParseDate(value)
            : String(value ?? "").trim();
        }
        incoming.rg = String(incoming.rg || "").trim();
        incoming.militar = String(incoming.militar || "").trim();
        if (!incoming.rg || !incoming.militar || seen.has(incoming.rg)) {
          throw new Error("RG ausente, nome ausente ou RG duplicado");
        }
        seen.add(incoming.rg);
        const previous = existing.get(incoming.rg);
        const merged = { ...(previous || {}) };
        for (const [key, value] of Object.entries(incoming)) {
          if (value !== "" && value !== null) merged[key] = value;
        }
        merged.user_id = baseId;
        records.push({ payload: merged, previous });
      } catch (error) {
        errors.push(`Linha ${index + 1}: ${error.message}`);
      }
    }
    if (!records.length) throw new Error(errors.length ? errors.join("\n") : "Nenhum registro válido encontrado.");
    confirmarImportacaoCNH(records, errors);
  } catch (error) {
    alert("Erro na importação: " + error.message);
  }
}

function confirmarImportacaoCNH(records, errors) {
  const modal = abrirModalCNH(`
    <div class="cnh-modal-title"><div>
      <h3>Conferir importação</h3>
      <p>${records.length} registro(s) válidos. Campos vazios preservam os dados existentes; cadastros ausentes não serão excluídos.</p>
    </div></div>
    <p class="cnh-import-help">Validades anteriores à cadastrada vêm desmarcadas. Confirme os dados antes de salvar.</p>
    ${errors.length ? `<div class="err">${errors.map(esc).join("<br>")}</div>` : ""}
    <div class="cnh-table-wrap"><table class="cnh-table"><thead><tr>
      <th></th><th>Militar</th><th>RG</th><th>Validade atual</th><th>Nova validade</th>
    </tr></thead><tbody>${records.map(({ payload, previous }, index) => {
      const older = previous?.validade && payload.validade && payload.validade < previous.validade;
      return `<tr>
        <td><input type="checkbox" data-import-row="${index}" ${older ? "" : "checked"} style="width:16px;height:16px;accent-color:var(--red)"></td>
        <td>${esc(payload.militar)}${previous ? "" : " <span class='cnh-secondary'>(novo)</span>"}</td>
        <td>${esc(payload.rg)}</td><td>${cnhDateLabel(previous?.validade)}</td><td>${cnhDateLabel(payload.validade)}</td>
      </tr>`;
    }).join("")}</tbody></table></div>
    <div class="cnh-modal-actions">
      <button type="button" class="primary" id="cnh-import-confirm">Salvar selecionados</button>
      <button type="button" data-cnh-cancel>Cancelar</button>
    </div>`);
  modal.querySelector("[data-cnh-cancel]").onclick = () => modal.remove();
  modal.querySelector("#cnh-import-confirm").onclick = async event => {
    const selected = [...modal.querySelectorAll("[data-import-row]:checked")]
      .map(checkbox => records[Number(checkbox.dataset.importRow)].payload);
    if (!selected.length) {
      alert("Selecione ao menos um registro para importar.");
      return;
    }
    const button = event.currentTarget;
    button.disabled = true;
    const payload = selected.map(row => Object.fromEntries(
      ["user_id", ...Object.keys(cnhFields)].map(key => [key, row[key] ?? null])
    ));
    const { error } = await sb.from("condutores").upsert(payload, { onConflict: "user_id,rg" });
    if (error) {
      alert("Não foi possível importar os condutores: " + error.message);
      button.disabled = false;
      return;
    }
    modal.remove();
    await carregarCNH();
    alert(`${payload.length} registro(s) importado(s).`);
  };
}
