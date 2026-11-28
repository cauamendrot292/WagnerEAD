let usuarios = [];
let euMesmo = null;

const carregadores = {
  usuarios: carregarUsuarios,
  cursos: carregarCursos,
  pagamentos: carregarPagamentos,
  eventos: carregarEventos,
  acessos: carregarAcessos,
};

function trocarAba(nome) {
  document.querySelectorAll(".abas button").forEach((b) => b.classList.toggle("ativa", b.dataset.aba === nome));
  document.querySelectorAll(".aba").forEach((s) => (s.hidden = s.id !== "aba-" + nome));
  carregadores[nome]();
}

async function carregarResumo() {
  const { data, error } = await sb.rpc("resumo_admin");
  if (error) return aviso(error.message, "erro");

  $("#numeros").innerHTML = `
    <div class="numero"><b>${data.usuarios}</b><span>usuários · ${data.alunos} aluno(s), ${data.professores} professor(es)</span></div>
    <div class="numero"><b>${data.cursos}</b><span>cursos · ${data.publicados} publicado(s)</span></div>
    <div class="numero"><b>${data.matriculas}</b><span>matrículas · ${data.certificados} certificado(s)</span></div>
    <div class="numero"><b>${Number(data.faturamento).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })}</b><span>em vendas aprovadas</span></div>`;
}

function desenharUsuarios(lista) {
  $("#tabela-usuarios").innerHTML = lista
    .map(
      (u) => `
      <tr>
        <td>${esc(u.nome)}</td>
        <td>${esc(u.email)}</td>
        <td>${dataBR(u.criado_em)}</td>
        <td>
          <select data-papel="${u.id_usuario}" ${u.id_usuario === euMesmo.id_usuario ? "disabled" : ""}>
            ${["aluno", "professor", "admin"]
              .map((p) => `<option value="${p}" ${u.papel === p ? "selected" : ""}>${p}</option>`)
              .join("")}
          </select>
        </td>
      </tr>`
    )
    .join("");

  document.querySelectorAll("[data-papel]").forEach((select) => {
    select.addEventListener("change", async () => {
      const { error } = await sb.rpc("alterar_papel", { p_usuario: select.dataset.papel, p_papel: select.value });
      if (error) {
        aviso(error.message, "erro");
        carregarUsuarios();
        return;
      }
      aviso("Papel alterado.");
      carregarResumo();
    });
  });
}

async function carregarUsuarios() {
  const { data, error } = await sb
    .from("usuario")
    .select("id_usuario, nome, email, papel, criado_em")
    .order("criado_em", { ascending: false });
  if (error) return aviso(error.message, "erro");
  usuarios = data;
  desenharUsuarios(usuarios);
}

async function carregarCursos() {
  const { data, error } = await sb
    .from("curso")
    .select("id_curso, nome, publicado, preco, criado_em, professor(usuario(nome))")
    .order("criado_em", { ascending: false });
  if (error) return aviso(error.message, "erro");

  $("#tabela-cursos").innerHTML = data
    .map(
      (c) => `
      <tr>
        <td><a href="curso.html?id=${c.id_curso}">${esc(c.nome)}</a></td>
        <td>${esc(c.professor?.usuario?.nome)}</td>
        <td>${dinheiro(c.preco)}</td>
        <td>${c.publicado ? '<span class="tag ok">publicado</span>' : '<span class="tag alerta">rascunho</span>'}</td>
        <td style="text-align:right">
          <button class="btn-sec btn-pequeno" data-publicar="${c.id_curso}" data-valor="${!c.publicado}">
            ${c.publicado ? "Despublicar" : "Publicar"}
          </button>
          <a class="btn-sec btn-pequeno" href="editar-curso.html?id=${c.id_curso}">Editar</a>
        </td>
      </tr>`
    )
    .join("");

  document.querySelectorAll("[data-publicar]").forEach((b) => {
    b.addEventListener("click", async () => {
      const { error: e } = await sb
        .from("curso")
        .update({ publicado: b.dataset.valor === "true" })
        .eq("id_curso", b.dataset.publicar);
      if (e) return aviso(e.message, "erro");
      cache.apagar("catalogo");
      carregarCursos();
      carregarResumo();
    });
  });
}

async function carregarPagamentos() {
  const { data, error } = await sb
    .from("pagamento")
    .select("id_pagamento, valor, metodo, status, criado_em, usuario(nome), curso(nome)")
    .order("criado_em", { ascending: false })
    .limit(50);
  if (error) return aviso(error.message, "erro");

  const classes = { aprovado: "ok", recusado: "erro", pendente: "alerta" };

  $("#tabela-pagamentos").innerHTML =
    data
      .map(
        (p) => `
      <tr>
        <td>#${p.id_pagamento}</td>
        <td>${dataBR(p.criado_em, true)}</td>
        <td>${esc(p.usuario?.nome)}</td>
        <td>${esc(p.curso?.nome)}</td>
        <td>${p.metodo === "pix" ? "Pix" : "Cartão"}</td>
        <td>${dinheiro(p.valor)}</td>
        <td><span class="tag ${classes[p.status]}">${p.status}</span></td>
      </tr>`
      )
      .join("") || '<tr><td colspan="7" class="vazio">Nenhum pagamento.</td></tr>';
}

async function carregarEventos() {
  const { data, error } = await sb.rpc("eventos_recentes");
  if (error) return aviso(error.message, "erro");

  $("#tabela-eventos").innerHTML =
    data
      .map(
        (ev) => `
      <tr>
        <td>#${ev.id}</td>
        <td>${dataBR(ev.criado_em, true)}</td>
        <td><b>${esc(ev.tipo)}</b></td>
        <td><code>${esc(JSON.stringify(ev.dados))}</code></td>
        <td><span class="tag ${ev.situacao === "processado" ? "ok" : "alerta"}">${ev.situacao}</span></td>
      </tr>`
      )
      .join("") || '<tr><td colspan="5" class="vazio">Nenhum evento.</td></tr>';
}

async function carregarAcessos() {
  const { data, error } = await sb
    .from("historico_acesso")
    .select("id_historico, criado_em, dados, usuario(nome)")
    .order("criado_em", { ascending: false })
    .limit(40);
  if (error) return aviso(error.message, "erro");

  $("#tabela-acessos").innerHTML =
    data
      .map((h) => {
        const { tipo, ...resto } = h.dados;
        return `
        <tr>
          <td>${dataBR(h.criado_em, true)}</td>
          <td>${esc(h.usuario?.nome)}</td>
          <td>${esc(tipo)}</td>
          <td><code>${esc(JSON.stringify(resto))}</code></td>
        </tr>`;
      })
      .join("") || '<tr><td colspan="4" class="vazio">Nenhum acesso registrado.</td></tr>';
}

$("#busca-usuario").addEventListener("input", (e) => {
  const termo = e.target.value.toLowerCase();
  desenharUsuarios(usuarios.filter((u) => u.nome.toLowerCase().includes(termo) || u.email.toLowerCase().includes(termo)));
});

$("#processar").addEventListener("click", async () => {
  const resposta = await processarEventos();
  const data = resposta?.data;
  aviso(data ? `${data.processados} evento(s) processado(s).` : "Função processar-eventos indisponível.", data ? "ok" : "erro");
  carregarEventos();
});

document.querySelectorAll(".abas button").forEach((b) => {
  b.addEventListener("click", () => trocarAba(b.dataset.aba));
});

async function iniciar() {
  euMesmo = await exigirLogin("admin");
  if (!euMesmo) return;
  await montarTopo();
  carregarResumo();
  trocarAba("usuarios");
}

iniciar();
