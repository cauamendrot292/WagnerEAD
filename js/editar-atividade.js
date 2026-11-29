let atividade = null;

async function carregarQuestoes() {
  const { data, error } = await sb
    .from("questao")
    .select("id_questao, enunciado, tipo_questao, alternativa(id_alternativa, texto, is_correta)")
    .eq("id_atividade", atividade.id_atividade)
    .order("id_questao");

  if (error) {
    $("#questoes").innerHTML = `<p class="vazio">Erro: ${esc(error.message)}</p>`;
    return;
  }

  if (data.length === 0) {
    $("#questoes").innerHTML = '<p class="vazio">Nenhuma questão cadastrada.</p>';
    return;
  }

  $("#questoes").innerHTML = data
    .map(
      (q, i) => `
      <div class="questao">
        <div style="display:flex;justify-content:space-between;gap:10px">
          <b>${i + 1}. ${esc(q.enunciado)}</b>
          <button class="btn-perigo btn-pequeno" data-apagar="${q.id_questao}">Excluir</button>
        </div>
        ${
          q.tipo_questao === "multipla"
            ? `<ul class="lista-alternativas">
                ${q.alternativa
                  .sort((a, b) => a.id_alternativa - b.id_alternativa)
                  .map((a) => `<li class="${a.is_correta ? "correta" : ""}">${esc(a.texto)}</li>`)
                  .join("")}
              </ul>`
            : '<p class="meta">Dissertativa</p>'
        }
      </div>`
    )
    .join("");

  document.querySelectorAll("[data-apagar]").forEach((b) => {
    b.addEventListener("click", async () => {
      if (!confirm("Excluir esta questão?")) return;
      const { error } = await sb.from("questao").delete().eq("id_questao", b.dataset.apagar);
      if (error) return aviso(error.message, "erro");
      carregarQuestoes();
    });
  });
}

$("#tipo").addEventListener("change", () => {
  $("#campos-alternativas").hidden = $("#tipo").value !== "multipla";
});

$("#form-questao").addEventListener("submit", async (e) => {
  e.preventDefault();
  const tipo = $("#tipo").value;
  const alternativas = [];

  if (tipo === "multipla") {
    document.querySelectorAll(".campo-alternativa").forEach((campo, i) => {
      const texto = campo.querySelector('input[type="text"]').value.trim();
      if (texto) {
        alternativas.push({ texto, is_correta: campo.querySelector('input[type="radio"]').checked });
      }
    });

    if (alternativas.length < 2) return aviso("Preencha pelo menos duas alternativas.", "erro");
    if (!alternativas.some((a) => a.is_correta)) return aviso("Marque qual alternativa é a correta.", "erro");
  }

  const { data: questao, error } = await sb
    .from("questao")
    .insert({ id_atividade: atividade.id_atividade, enunciado: $("#enunciado").value.trim(), tipo_questao: tipo })
    .select("id_questao")
    .single();

  if (error) return aviso(error.message, "erro");

  if (alternativas.length) {
    const { error: erroAlt } = await sb
      .from("alternativa")
      .insert(alternativas.map((a) => ({ ...a, id_questao: questao.id_questao })));
    if (erroAlt) return aviso(erroAlt.message, "erro");
  }

  $("#form-questao").reset();
  $("#campos-alternativas").hidden = false;
  aviso("Questão adicionada.");
  carregarQuestoes();
});

$("#form-dados").addEventListener("submit", async (e) => {
  e.preventDefault();
  const { error } = await sb
    .from("atividade")
    .update({ titulo: $("#titulo").value.trim(), nota_minima: Number($("#nota").value) })
    .eq("id_atividade", atividade.id_atividade);
  if (error) return aviso(error.message, "erro");
  $("#titulo-pagina").textContent = $("#titulo").value.trim();
  aviso("Exercício salvo.");
});

async function iniciar() {
  const usuario = await exigirLogin("professor", "admin");
  if (!usuario) return;
  await montarTopo();

  const { data } = await sb
    .from("atividade")
    .select("id_atividade, titulo, nota_minima, modulo(id_curso, nome)")
    .eq("id_atividade", Number(param("id")))
    .maybeSingle();

  if (!data) {
    document.querySelector("main").innerHTML = '<p class="vazio">Exercício não encontrado.</p>';
    return;
  }

  atividade = data;
  $("#titulo-pagina").textContent = atividade.titulo;
  $("#modulo").textContent = `Módulo: ${atividade.modulo.nome}`;
  $("#voltar").href = `editar-curso.html?id=${atividade.modulo.id_curso}`;
  $("#titulo").value = atividade.titulo;
  $("#nota").value = atividade.nota_minima;

  carregarQuestoes();
}

iniciar();
