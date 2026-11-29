function cardDoCurso(c) {
  const link = c.ultima_aula ? `aula.html?curso=${c.id_curso}&aula=${c.ultima_aula}` : `aula.html?curso=${c.id_curso}`;
  const texto = c.percentual === 0 ? "Começar" : c.status === "concluida" ? "Rever aulas" : "Continuar";
  const situacao =
    c.status === "concluida" ? '<span class="tag ok">Concluído</span>' : '<span class="tag">Em andamento</span>';

  return `
    <div class="card-curso">
      <div class="capa" style="background:${corDoCurso(c.id_curso)};height:80px;font-size:26px">${esc(iniciais(c.nome))}</div>
      <div class="card-corpo">
        <h3>${esc(c.nome)}</h3>
        <p class="meta">${esc(c.professor)} · desde ${dataBR(c.data_inicio)}</p>
        <div class="barra"><span style="width:${c.percentual}%"></span></div>
        <p class="meta">${c.percentual}% concluído ${situacao}</p>
        <div class="card-acoes">
          <a class="btn btn-pequeno" href="${link}">${texto}</a>
          ${c.codigo_certificado ? `<a class="btn-sec btn-pequeno" href="certificado.html?codigo=${c.codigo_certificado}">Certificado</a>` : ""}
        </div>
      </div>
    </div>`;
}

async function carregarCursos() {
  const { data, error } = await sb.rpc("meus_cursos");

  if (error) {
    $("#meus-cursos").innerHTML = `<p class="vazio">Erro: ${esc(error.message)}</p>`;
    return;
  }

  if (data.length === 0) {
    $("#meus-cursos").innerHTML =
      '<p class="vazio">Você ainda não está em nenhum curso. <a href="index.html">Ver catálogo</a></p>';
    return;
  }

  $("#meus-cursos").innerHTML = data.map(cardDoCurso).join("");

  const certificados = data.filter((c) => c.codigo_certificado);
  $("#qtd-cursos").textContent = data.length;
  $("#qtd-concluidos").textContent = certificados.length;
}

async function carregarPagamentos() {
  const { data } = await sb
    .from("pagamento")
    .select("id_pagamento, valor, metodo, status, criado_em, curso(nome)")
    .order("criado_em", { ascending: false });

  if (!data || data.length === 0) {
    $("#pagamentos").innerHTML = '<p class="vazio">Nenhuma compra realizada.</p>';
    return;
  }

  const classes = { aprovado: "ok", recusado: "erro", pendente: "alerta" };

  $("#pagamentos").innerHTML = `
    <table class="tabela">
      <thead><tr><th>Data</th><th>Curso</th><th>Forma</th><th>Valor</th><th>Situação</th></tr></thead>
      <tbody>
        ${data
          .map(
            (p) => `
          <tr>
            <td>${dataBR(p.criado_em, true)}</td>
            <td>${esc(p.curso?.nome)}</td>
            <td>${p.metodo === "pix" ? "Pix" : "Cartão"}</td>
            <td>${dinheiro(p.valor)}</td>
            <td><span class="tag ${classes[p.status]}">${p.status}</span></td>
          </tr>`
          )
          .join("")}
      </tbody>
    </table>`;
}

async function iniciar() {
  const usuario = await exigirLogin("aluno");
  if (!usuario) return;
  await montarTopo();

  $("#saudacao").textContent = `Olá, ${usuario.nome.split(" ")[0]}!`;

  carregarCursos();
  carregarPagamentos();
}

iniciar();
