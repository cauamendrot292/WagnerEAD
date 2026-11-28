let usuario = null;
let idCurso = null;
let matricula = null;
let modulos = [];
let concluidas = new Set();
let notas = {};
let player = null;
let aulaAtual = null;

function todasAsAulas() {
  return modulos.flatMap((m) => m.aula);
}

function atualizarProgresso() {
  if (!matricula) return;
  const atividades = modulos.flatMap((m) => m.atividade);
  const aprovadas = atividades.filter((t) => notas[t.id_atividade] >= Number(t.nota_minima)).length;
  const total = todasAsAulas().length + atividades.length;
  const feito = concluidas.size + aprovadas;
  const percentual = total ? Math.round((feito / total) * 100) : 0;
  $("#barra-progresso").style.width = percentual + "%";
  $("#texto-progresso").textContent = `${percentual}% concluído`;
}

function desenharMenu(curso) {
  const topoMenu = matricula
    ? '<div class="barra"><span id="barra-progresso"></span></div><p class="meta" id="texto-progresso"></p>'
    : '<p class="meta">Visualizando como professor</p>';

  const listaModulos = modulos
    .map((m) => {
      const aulas = m.aula
        .map(
          (a) => `
          <li><a href="#" data-aula="${a.id_aula}" class="${concluidas.has(a.id_aula) ? "feita" : ""}">
            ${esc(a.titulo)} <span class="tipo">${a.tipo_midia}</span>
          </a></li>`
        )
        .join("");

      const atividades = m.atividade
        .map((t) => {
          const nota = notas[t.id_atividade];
          const aprovado = nota !== undefined && nota >= Number(t.nota_minima);
          return `
          <li><a href="atividade.html?id=${t.id_atividade}" class="${aprovado ? "feita" : ""}">
            ${esc(t.titulo)} <span class="tipo">exercício</span>
            ${nota !== undefined ? `<small>nota ${formatarNota(nota)}</small>` : ""}
          </a></li>`;
        })
        .join("");

      return `<div class="modulo-menu"><h3>${esc(m.nome)}</h3><ul>${aulas}${atividades}</ul></div>`;
    })
    .join("");

  $("#menu-curso").innerHTML = `
    <h2><a href="curso.html?id=${curso.id_curso}">${esc(curso.nome)}</a></h2>
    ${topoMenu}
    ${listaModulos}`;

  document.querySelectorAll("[data-aula]").forEach((link) => {
    link.addEventListener("click", (e) => {
      e.preventDefault();
      abrirAula(Number(link.dataset.aula));
    });
  });

  atualizarProgresso();
}

function iniciarPlayer(url) {
  const video = $("#video");
  const seletor = $("#qualidade");

  if (url.includes(".m3u8") && window.Hls && Hls.isSupported()) {
    player = new Hls();
    player.loadSource(url);
    player.attachMedia(video);

    player.on(Hls.Events.MANIFEST_PARSED, () => {
      if (player.levels.length < 2) return;
      seletor.innerHTML =
        '<option value="-1">Automática</option>' +
        player.levels.map((nivel, i) => `<option value="${i}">${nivel.height}p</option>`).join("");
      $(".controle-qualidade").hidden = false;
    });

    player.on(Hls.Events.LEVEL_SWITCHED, (evento, dados) => {
      const nivel = player.levels[dados.level];
      if (nivel) $("#nivel-atual").textContent = `Tocando em ${nivel.height}p`;
    });

    seletor.addEventListener("change", () => {
      player.currentLevel = Number(seletor.value);
    });
  } else {
    video.src = url;
  }

  video.addEventListener("ended", () => {
    if ($("#concluir")) concluirAula();
  });
}

async function abrirAula(id) {
  if (player) {
    player.destroy();
    player = null;
  }

  const { data: aula, error } = await sb.from("aula").select("*").eq("id_aula", id).single();
  if (error) {
    $("#area-aula").innerHTML = `<p class="vazio">Não foi possível abrir a aula.</p>`;
    return;
  }

  aulaAtual = aula;
  history.replaceState(null, "", `aula.html?curso=${idCurso}&aula=${id}`);

  document.querySelectorAll("[data-aula]").forEach((link) => {
    link.classList.toggle("ativa", Number(link.dataset.aula) === id);
  });

  const lista = todasAsAulas();
  const posicao = lista.findIndex((a) => a.id_aula === id);
  const anterior = lista[posicao - 1];
  const proxima = lista[posicao + 1];

  let midia = "";
  if (aula.tipo_midia === "video") {
    midia = aula.url_video
      ? `<div class="player"><video id="video" controls playsinline></video></div>
         <div class="controle-qualidade" hidden>
           <span id="nivel-atual"></span>
           <select id="qualidade"></select>
         </div>`
      : '<p class="vazio">O vídeo desta aula ainda não foi enviado.</p>';
  } else {
    midia = `<div class="texto-aula">${paragrafos(aula.texto)}</div>`;
  }

  let botaoConcluir = "";
  if (matricula) {
    botaoConcluir = concluidas.has(id)
      ? '<span class="tag ok">Aula concluída</span>'
      : '<button class="btn" id="concluir">Marcar como concluída</button>';
  }

  $("#area-aula").innerHTML = `
    <p class="meta">Aula ${posicao + 1} de ${lista.length}</p>
    <h1>${esc(aula.titulo)}</h1>
    ${midia}
    <div class="acoes-aula">
      ${anterior ? `<button class="btn-sec" data-ir="${anterior.id_aula}">Anterior</button>` : "<span></span>"}
      <span id="area-concluir">${botaoConcluir}</span>
      ${proxima ? `<button class="btn-sec" data-ir="${proxima.id_aula}">Próxima</button>` : "<span></span>"}
    </div>`;

  if (aula.tipo_midia === "video" && aula.url_video) iniciarPlayer(aula.url_video);

  $("#concluir")?.addEventListener("click", concluirAula);
  document.querySelectorAll("[data-ir]").forEach((b) => {
    b.addEventListener("click", () => abrirAula(Number(b.dataset.ir)));
  });

  if (matricula) {
    registrarAcesso(usuario, { tipo: "aula_aberta", id_curso: idCurso, id_aula: id });
  }
}

async function concluirAula() {
  const botao = $("#concluir");
  if (!botao || botao.disabled) return;
  botao.disabled = true;

  const { data, error } = await sb.rpc("concluir_aula", { p_aula: aulaAtual.id_aula });

  if (error) {
    aviso(error.message, "erro");
    botao.disabled = false;
    return;
  }

  concluidas.add(aulaAtual.id_aula);
  document.querySelector(`[data-aula="${aulaAtual.id_aula}"]`)?.classList.add("feita");
  $("#area-concluir").innerHTML = '<span class="tag ok">Aula concluída</span>';
  atualizarProgresso();

  if (data.certificado) {
    processarEventos();
    $("#area-concluir").innerHTML = `<a class="btn" href="certificado.html?codigo=${data.certificado}">Ver meu certificado</a>`;
    aviso("Parabéns! Você concluiu o curso.");
  }
}

async function iniciar() {
  usuario = await exigirLogin();
  if (!usuario) return;
  await montarTopo();

  idCurso = Number(param("curso"));

  const { data: curso } = await sb.from("curso").select("id_curso, nome").eq("id_curso", idCurso).maybeSingle();
  if (!curso) {
    $("#area-aula").innerHTML = '<p class="vazio">Curso não encontrado.</p>';
    return;
  }

  if (usuario.papel === "aluno") {
    const { data } = await sb
      .from("matricula")
      .select("id_matricula, status")
      .eq("id_curso", idCurso)
      .eq("id_aluno", usuario.id_usuario)
      .neq("status", "cancelada")
      .maybeSingle();

    matricula = data;
    if (!matricula) {
      location.href = `curso.html?id=${idCurso}`;
      return;
    }
  }

  const { data: mods, error } = await sb
    .from("modulo")
    .select("id_modulo, nome, ordem, aula(id_aula, titulo, tipo_midia, ordem), atividade(id_atividade, titulo, nota_minima)")
    .eq("id_curso", idCurso)
    .order("ordem");

  if (error) {
    $("#area-aula").innerHTML = `<p class="vazio">Você não tem acesso a este curso.</p>`;
    return;
  }

  modulos = mods.map((m) => ({
    ...m,
    aula: m.aula.sort((a, b) => a.ordem - b.ordem),
    atividade: m.atividade.sort((a, b) => a.id_atividade - b.id_atividade),
  }));

  if (matricula) {
    const { data: feitas } = await sb
      .from("progresso_aula")
      .select("id_aula")
      .eq("id_matricula", matricula.id_matricula);
    concluidas = new Set(feitas.map((p) => p.id_aula));

    const { data: tentativas } = await sb
      .from("progresso_atividade")
      .select("id_atividade, nota_obtida")
      .eq("id_matricula", matricula.id_matricula);
    for (const t of tentativas) {
      notas[t.id_atividade] = Math.max(notas[t.id_atividade] ?? 0, Number(t.nota_obtida));
    }
  }

  desenharMenu(curso);

  const lista = todasAsAulas();
  const pedida = Number(param("aula"));
  const primeiraPendente = lista.find((a) => !concluidas.has(a.id_aula)) || lista[0];
  const idAula = lista.some((a) => a.id_aula === pedida) ? pedida : primeiraPendente?.id_aula;

  if (idAula) {
    abrirAula(idAula);
  } else {
    $("#area-aula").innerHTML = '<p class="vazio">Este curso ainda não tem aulas.</p>';
  }
}

iniciar();
