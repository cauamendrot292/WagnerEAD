let idCurso = null;
let curso = null;
let modulos = [];

function situacaoVideo(aula) {
  if (aula.tipo_midia !== "video") return "";
  if (!aula.url_video) return '<span class="tag erro">sem vídeo</span>';
  if (aula.url_video.includes(".m3u8")) return '<span class="tag ok">HLS</span>';
  if (aula.url_video.includes("/videos/originais/")) return '<span class="tag alerta">aguardando conversão</span>';
  return '<span class="tag">link externo</span>';
}

async function enviarVideo(idAula, arquivo) {
  const extensao = arquivo.name.split(".").pop().toLowerCase();
  const caminho = `originais/${idAula}-${Date.now()}.${extensao}`;

  const { error } = await sb.storage.from("videos").upload(caminho, arquivo, {
    upsert: true,
    contentType: arquivo.type || "video/mp4",
  });
  if (error) throw error;

  const { data } = sb.storage.from("videos").getPublicUrl(caminho);
  return data.publicUrl;
}

function formAula(aula, idModulo) {
  const a = aula || { titulo: "", tipo_midia: "video", texto: "", url_video: "", ordem: "" };
  return `
    <form class="form-aula" data-aula="${aula ? aula.id_aula : ""}" data-modulo="${idModulo}">
      <div class="linha">
        <label>Título <input name="titulo" required value="${esc(a.titulo)}"></label>
        <label style="flex:0 0 120px">Tipo
          <select name="tipo_midia">
            <option value="video" ${a.tipo_midia === "video" ? "selected" : ""}>Vídeo</option>
            <option value="texto" ${a.tipo_midia === "texto" ? "selected" : ""}>Texto</option>
          </select>
        </label>
        <label style="flex:0 0 80px">Ordem <input name="ordem" type="number" min="1" value="${a.ordem}"></label>
      </div>
      <div class="campos-video" ${a.tipo_midia === "texto" ? "hidden" : ""}>
        <label>Arquivo de vídeo (MP4)
          <input name="arquivo" type="file" accept="video/*">
        </label>
        <label>ou link do vídeo (.mp4 ou .m3u8)
          <input name="url_video" value="${esc(a.url_video || "")}" placeholder="https://...">
        </label>
      </div>
      <div class="campos-texto" ${a.tipo_midia === "video" ? "hidden" : ""}>
        <label>Conteúdo <textarea name="texto" rows="6">${esc(a.texto || "")}</textarea></label>
      </div>
      <button class="btn btn-pequeno" type="submit">${aula ? "Salvar aula" : "Adicionar aula"}</button>
      <span class="meta status-envio"></span>
    </form>`;
}

function desenharConteudo() {
  if (modulos.length === 0) {
    $("#modulos").innerHTML = '<p class="vazio">Nenhum módulo ainda. Comece criando o primeiro.</p>';
    return;
  }

  $("#modulos").innerHTML = modulos
    .map(
      (m) => `
      <section class="modulo-edicao">
        <header>
          <input type="number" min="1" value="${m.ordem}" data-ordem-modulo="${m.id_modulo}" title="Ordem">
          <input value="${esc(m.nome)}" data-nome-modulo="${m.id_modulo}">
          <button class="btn-sec btn-pequeno" data-salvar-modulo="${m.id_modulo}">Salvar</button>
          <button class="btn-perigo btn-pequeno" data-apagar-modulo="${m.id_modulo}">Excluir</button>
        </header>
        <div class="dentro">
          ${m.aula
            .map(
              (a) => `
            <details class="item-edicao">
              <summary>
                <span class="meta">${a.ordem}.</span>
                <span class="titulo-item">${esc(a.titulo)} <span class="tipo">${a.tipo_midia}</span></span>
                ${situacaoVideo(a)}
                <button class="btn-perigo btn-pequeno" data-apagar-aula="${a.id_aula}">Excluir</button>
              </summary>
              ${formAula(a, m.id_modulo)}
            </details>`
            )
            .join("")}

          ${m.atividade
            .map(
              (t) => `
            <div class="item-edicao">
              <div class="item-linha">
                <span class="titulo-item">${esc(t.titulo)} <span class="tipo">exercício · nota mínima ${formatarNota(t.nota_minima)}</span></span>
                <a class="btn-sec btn-pequeno" href="editar-atividade.html?id=${t.id_atividade}">Questões</a>
                <button class="btn-perigo btn-pequeno" data-apagar-atividade="${t.id_atividade}">Excluir</button>
              </div>
            </div>`
            )
            .join("")}

          <details class="novo-item">
            <summary>+ Nova aula</summary>
            ${formAula(null, m.id_modulo)}
          </details>

          <details class="novo-item">
            <summary>+ Novo exercício</summary>
            <form class="form-atividade" data-modulo="${m.id_modulo}">
              <div class="linha">
                <label>Título <input name="titulo" required></label>
                <label style="flex:0 0 140px">Nota mínima <input name="nota_minima" type="number" min="0" max="10" step="0.5" value="6"></label>
              </div>
              <button class="btn btn-pequeno" type="submit">Adicionar exercício</button>
            </form>
          </details>
        </div>
      </section>`
    )
    .join("");

  ligarEventos();
}

function ligarEventos() {
  document.querySelectorAll('.form-aula select[name="tipo_midia"]').forEach((select) => {
    select.addEventListener("change", () => {
      const form = select.closest("form");
      form.querySelector(".campos-video").hidden = select.value !== "video";
      form.querySelector(".campos-texto").hidden = select.value !== "texto";
    });
  });

  document.querySelectorAll(".form-aula").forEach((form) => form.addEventListener("submit", salvarAula));
  document.querySelectorAll(".form-atividade").forEach((form) => form.addEventListener("submit", criarAtividade));

  document.querySelectorAll("[data-salvar-modulo]").forEach((b) => {
    b.addEventListener("click", async () => {
      const id = b.dataset.salvarModulo;
      const { error } = await sb
        .from("modulo")
        .update({
          nome: $(`[data-nome-modulo="${id}"]`).value.trim(),
          ordem: Number($(`[data-ordem-modulo="${id}"]`).value),
        })
        .eq("id_modulo", id);
      if (error) return aviso(error.message, "erro");
      aviso("Módulo salvo.");
      carregarConteudo();
    });
  });

  document.querySelectorAll("[data-apagar-modulo]").forEach((b) => {
    b.addEventListener("click", () => apagar("modulo", "id_modulo", b.dataset.apagarModulo, "Excluir o módulo e todas as aulas dele?"));
  });

  document.querySelectorAll("[data-apagar-aula]").forEach((b) => {
    b.addEventListener("click", (e) => {
      e.preventDefault();
      apagar("aula", "id_aula", b.dataset.apagarAula, "Excluir esta aula?");
    });
  });

  document.querySelectorAll("[data-apagar-atividade]").forEach((b) => {
    b.addEventListener("click", () => apagar("atividade", "id_atividade", b.dataset.apagarAtividade, "Excluir este exercício?"));
  });
}

async function apagar(tabela, coluna, id, pergunta) {
  if (!confirm(pergunta)) return;
  const { error } = await sb.from(tabela).delete().eq(coluna, id);
  if (error) return aviso(error.message, "erro");
  aviso("Excluído.");
  carregarConteudo();
}

async function salvarAula(e) {
  e.preventDefault();
  const form = e.target;
  const botao = form.querySelector("button");
  const status = form.querySelector(".status-envio");
  const idAula = form.dataset.aula;
  const idModulo = Number(form.dataset.modulo);
  const modulo = modulos.find((m) => m.id_modulo === idModulo);

  const dados = {
    titulo: form.titulo.value.trim(),
    tipo_midia: form.tipo_midia.value,
    ordem: Number(form.ordem.value) || modulo.aula.length + 1,
    texto: form.tipo_midia.value === "texto" ? form.texto.value : null,
    url_video: form.tipo_midia.value === "video" ? form.url_video.value.trim() || null : null,
  };

  botao.disabled = true;
  let id = idAula;

  if (idAula) {
    const { error } = await sb.from("aula").update(dados).eq("id_aula", idAula);
    if (error) {
      botao.disabled = false;
      return aviso(error.message, "erro");
    }
  } else {
    const { data, error } = await sb
      .from("aula")
      .insert({ ...dados, id_modulo: idModulo })
      .select("id_aula")
      .single();
    if (error) {
      botao.disabled = false;
      return aviso(error.message, "erro");
    }
    id = data.id_aula;
  }

  const arquivo = form.arquivo.files[0];
  if (dados.tipo_midia === "video" && arquivo) {
    status.textContent = "Enviando vídeo, aguarde...";
    try {
      const url = await enviarVideo(id, arquivo);
      await sb.from("aula").update({ url_video: url }).eq("id_aula", id);
    } catch (erro) {
      botao.disabled = false;
      status.textContent = "";
      return aviso("Erro ao enviar o vídeo: " + erro.message, "erro");
    }
  }

  aviso("Aula salva.");
  carregarConteudo();
}

async function criarAtividade(e) {
  e.preventDefault();
  const form = e.target;

  const { error } = await sb.from("atividade").insert({
    id_modulo: Number(form.dataset.modulo),
    titulo: form.titulo.value.trim(),
    nota_minima: Number(form.nota_minima.value),
  });

  if (error) return aviso(error.message, "erro");
  aviso("Exercício criado.");
  carregarConteudo();
}

async function carregarConteudo() {
  const { data, error } = await sb
    .from("modulo")
    .select("id_modulo, nome, ordem, aula(*), atividade(*)")
    .eq("id_curso", idCurso)
    .order("ordem");

  if (error) {
    $("#modulos").innerHTML = `<p class="vazio">Erro: ${esc(error.message)}</p>`;
    return;
  }

  modulos = data.map((m) => ({
    ...m,
    aula: m.aula.sort((a, b) => a.ordem - b.ordem),
    atividade: m.atividade.sort((a, b) => a.id_atividade - b.id_atividade),
  }));

  desenharConteudo();
}

async function carregarAlunos() {
  const { data, error } = await sb.rpc("alunos_do_curso", { p_curso: idCurso });

  if (error || data.length === 0) {
    $("#alunos").innerHTML = '<p class="vazio">Nenhum aluno matriculado ainda.</p>';
    return;
  }

  $("#alunos").innerHTML = `
    <table class="tabela">
      <thead><tr><th>Aluno</th><th>E-mail</th><th>Início</th><th>Progresso</th></tr></thead>
      <tbody>
        ${data
          .map(
            (a) => `
          <tr>
            <td>${esc(a.nome)}</td>
            <td>${esc(a.email)}</td>
            <td>${dataBR(a.data_inicio)}</td>
            <td>${a.percentual}% ${a.status === "concluida" ? '<span class="tag ok">concluiu</span>' : ""}</td>
          </tr>`
          )
          .join("")}
      </tbody>
    </table>`;
}

function preencherDados() {
  $("#titulo-curso").textContent = curso.nome;
  $("#nome").value = curso.nome;
  $("#descricao").value = curso.descricao || "";
  $("#carga").value = curso.carga_horaria;
  $("#preco").value = curso.preco;
  $("#publicado").checked = curso.publicado;
  $("#ver-aulas").href = `aula.html?curso=${idCurso}`;
  $("#ver-pagina").href = `curso.html?id=${idCurso}`;
}

$("#form-dados").addEventListener("submit", async (e) => {
  e.preventDefault();

  const { data, error } = await sb
    .from("curso")
    .update({
      nome: $("#nome").value.trim(),
      descricao: $("#descricao").value.trim(),
      carga_horaria: Number($("#carga").value),
      preco: Number($("#preco").value || 0),
      publicado: $("#publicado").checked,
    })
    .eq("id_curso", idCurso)
    .select()
    .single();

  if (error) return aviso(error.message, "erro");

  curso = data;
  cache.apagar("catalogo");
  preencherDados();
  aviso("Curso salvo.");
});

$("#excluir-curso").addEventListener("click", async () => {
  if (!confirm("Tem certeza? Isso apaga o curso, as aulas e as matrículas.")) return;
  const { error } = await sb.from("curso").delete().eq("id_curso", idCurso);
  if (error) return aviso(error.message, "erro");
  cache.apagar("catalogo");
  location.href = "professor.html";
});

$("#form-modulo").addEventListener("submit", async (e) => {
  e.preventDefault();
  const { error } = await sb.from("modulo").insert({
    id_curso: idCurso,
    nome: $("#nome-modulo").value.trim(),
    ordem: modulos.length + 1,
  });
  if (error) return aviso(error.message, "erro");
  $("#nome-modulo").value = "";
  carregarConteudo();
});

async function iniciar() {
  const usuario = await exigirLogin("professor", "admin");
  if (!usuario) return;
  await montarTopo();

  idCurso = Number(param("id"));
  const { data } = await sb.from("curso").select("*").eq("id_curso", idCurso).maybeSingle();

  if (!data || (data.id_professor !== usuario.id_usuario && usuario.papel !== "admin")) {
    document.querySelector("main").innerHTML = '<p class="vazio">Curso não encontrado.</p>';
    return;
  }

  curso = data;
  preencherDados();
  carregarConteudo();
  carregarAlunos();
}

iniciar();
