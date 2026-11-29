let cursos = [];

function desenharCursos(lista) {
  const area = $("#cursos");

  if (lista.length === 0) {
    area.innerHTML = '<p class="vazio">Nenhum curso encontrado.</p>';
    return;
  }

  area.innerHTML = lista
    .map(
      (c) => `
      <a class="card-curso" href="curso.html?id=${c.id_curso}">
        <div class="capa" style="background:${corDoCurso(c.id_curso)}">${esc(iniciais(c.nome))}</div>
        <div class="card-corpo">
          <h3>${esc(c.nome)}</h3>
          <p class="meta">${esc(c.professor)}</p>
          <p class="meta">${c.carga_horaria}h · ${c.total_aulas} ${c.total_aulas === 1 ? "aula" : "aulas"}</p>
          <p class="preco">${dinheiro(c.preco)}</p>
        </div>
      </a>`
    )
    .join("");
}

async function carregarCursos() {
  cursos = cache.ler("catalogo");

  if (!cursos) {
    const { data, error } = await sb.from("vw_catalogo").select("*").order("nome");
    if (error) {
      $("#cursos").innerHTML = `<p class="vazio">Erro ao carregar os cursos: ${esc(error.message)}</p>`;
      return;
    }
    cursos = data;
    cache.salvar("catalogo", cursos, 5);
  }

  desenharCursos(cursos);
}

$("#busca").addEventListener("input", (e) => {
  const termo = e.target.value.toLowerCase().trim();
  const filtrados = cursos.filter(
    (c) =>
      c.nome.toLowerCase().includes(termo) ||
      (c.descricao || "").toLowerCase().includes(termo) ||
      c.professor.toLowerCase().includes(termo)
  );
  desenharCursos(filtrados);
});

montarTopo();
carregarCursos();
