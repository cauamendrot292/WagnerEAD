let usuario = null;
let curso = null;

function agruparModulos(grade) {
  const modulos = [];
  for (const linha of grade) {
    let modulo = modulos.find((m) => m.id_modulo === linha.id_modulo);
    if (!modulo) {
      modulo = { id_modulo: linha.id_modulo, nome: linha.modulo, aulas: [] };
      modulos.push(modulo);
    }
    if (linha.id_aula) modulo.aulas.push(linha);
  }
  return modulos;
}

async function buscarMatricula() {
  if (!usuario || usuario.papel !== "aluno") return null;
  const { data } = await sb
    .from("matricula")
    .select("id_matricula, status")
    .eq("id_curso", curso.id_curso)
    .eq("id_aluno", usuario.id_usuario)
    .neq("status", "cancelada")
    .maybeSingle();
  return data;
}

function botaoDeAcao(matricula) {
  if (!usuario) {
    const voltar = encodeURIComponent(`curso.html?id=${curso.id_curso}`);
    return `<a class="btn" href="login.html?voltar=${voltar}">Entrar para se matricular</a>`;
  }
  if (matricula) {
    return `<a class="btn" href="aula.html?curso=${curso.id_curso}">Continuar curso</a>`;
  }
  if (usuario.id_usuario === curso.id_professor) {
    return `<a class="btn" href="editar-curso.html?id=${curso.id_curso}">Editar curso</a>`;
  }
  if (usuario.papel !== "aluno") {
    return '<p class="meta">Somente alunos podem se matricular.</p>';
  }
  if (Number(curso.preco) === 0) {
    return '<button class="btn" id="matricular">Matricular-se grátis</button>';
  }
  return `<button class="btn" id="comprar">Comprar por ${dinheiro(curso.preco)}</button>`;
}

async function matricularGratis() {
  const botao = $("#matricular");
  botao.disabled = true;

  const { error } = await sb.rpc("matricular_gratis", { p_curso: curso.id_curso });
  if (error) {
    aviso(error.message, "erro");
    botao.disabled = false;
    return;
  }

  await processarEventos();
  location.href = `aula.html?curso=${curso.id_curso}`;
}

function abrirPagamento() {
  $("#pag-resumo").textContent = `${curso.nome} — ${dinheiro(curso.preco)}`;
  $("#pag-erro").textContent = "";
  $("#modal-pagamento").hidden = false;
}

async function esperarLiberacao() {
  for (let i = 0; i < 8; i++) {
    const matricula = await buscarMatricula();
    if (matricula) {
      location.href = `aula.html?curso=${curso.id_curso}`;
      return;
    }
    await new Promise((r) => setTimeout(r, 1000));
  }
  location.href = "painel.html";
}

async function pagar() {
  const metodo = document.querySelector('input[name="metodo"]:checked').value;
  const cartao = $("#cartao").value;

  if (metodo === "cartao" && cartao.replace(/\D/g, "").length < 13) {
    $("#pag-erro").textContent = "Número do cartão inválido.";
    return;
  }

  const botao = $("#pagar");
  botao.disabled = true;
  botao.textContent = "Processando...";
  $("#pag-erro").textContent = "";

  const { data, error } = await sb.functions.invoke("pagamentos", {
    body: { id_curso: curso.id_curso, metodo, cartao },
  });

  botao.disabled = false;
  botao.textContent = "Pagar";

  if (error) {
    let mensagem = "Não foi possível processar o pagamento.";
    try {
      mensagem = (await error.context.json()).erro || mensagem;
    } catch (e) {}
    $("#pag-erro").textContent = mensagem;
    return;
  }

  if (data.status === "recusado") {
    $("#pag-erro").textContent = "Pagamento recusado. Confira os dados do cartão.";
    return;
  }

  $("#modal-pagamento").hidden = true;
  aviso("Pagamento aprovado! Liberando o curso...");
  esperarLiberacao();
}

async function iniciar() {
  usuario = await montarTopo();
  const id = Number(param("id"));

  const { data } = await sb.from("vw_catalogo").select("*").eq("id_curso", id).maybeSingle();
  curso = data;

  if (!curso) {
    $("#conteudo").innerHTML = '<p class="vazio">Curso não encontrado ou ainda não publicado.</p>';
    return;
  }

  document.title = `${curso.nome} - Trilha EaD`;

  const { data: grade } = await sb
    .from("vw_grade")
    .select("*")
    .eq("id_curso", id)
    .order("ordem_modulo")
    .order("ordem");

  const modulos = agruparModulos(grade || []);
  const matricula = await buscarMatricula();

  $("#conteudo").innerHTML = `
    <div class="cabecalho-curso">
      <div>
        <div class="capa" style="background:${corDoCurso(curso.id_curso)}">${esc(iniciais(curso.nome))}</div>
        <h1>${esc(curso.nome)}</h1>
        <p class="meta">Professor(a) ${esc(curso.professor)} · ${curso.carga_horaria} horas · ${curso.total_aulas} aulas</p>
        <p>${esc(curso.descricao || "")}</p>
      </div>
      <div class="caixa caixa-compra">
        <p class="preco-grande">${dinheiro(curso.preco)}</p>
        ${botaoDeAcao(matricula)}
        <p class="meta" style="margin-top:14px">Certificado ao concluir todas as aulas e exercícios.</p>
      </div>
    </div>
    <div class="caixa">
      <h2>Conteúdo do curso</h2>
      <ul class="lista-modulos">
        ${modulos
          .map(
            (m) => `
          <li>
            <b>${esc(m.nome)}</b>
            <ol>${m.aulas.map((a) => `<li>${esc(a.titulo)} <span class="tipo">${a.tipo_midia}</span></li>`).join("")}</ol>
          </li>`
          )
          .join("")}
      </ul>
    </div>`;

  $("#matricular")?.addEventListener("click", matricularGratis);
  $("#comprar")?.addEventListener("click", abrirPagamento);
}

document.querySelectorAll('input[name="metodo"]').forEach((radio) => {
  radio.addEventListener("change", () => {
    $("#area-cartao").hidden = radio.value === "pix" && radio.checked;
    $("#area-pix").hidden = !$("#area-cartao").hidden;
  });
});

$("#cancelar").addEventListener("click", () => ($("#modal-pagamento").hidden = true));
$("#pagar").addEventListener("click", pagar);

iniciar();
