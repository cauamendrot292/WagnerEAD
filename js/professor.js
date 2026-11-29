let usuario = null;

async function carregarCursos() {
  const { data: cursos, error } = await sb
    .from("curso")
    .select("id_curso, nome, publicado, preco, carga_horaria, criado_em")
    .eq("id_professor", usuario.id_usuario)
    .order("criado_em", { ascending: false });

  if (error) {
    $("#lista-cursos").innerHTML = `<p class="vazio">Erro: ${esc(error.message)}</p>`;
    return;
  }

  if (cursos.length === 0) {
    $("#lista-cursos").innerHTML = '<p class="vazio">Você ainda não criou nenhum curso.</p>';
    return;
  }

  const { data: matriculas } = await sb
    .from("matricula")
    .select("id_curso")
    .in("id_curso", cursos.map((c) => c.id_curso))
    .neq("status", "cancelada");

  const alunosPorCurso = {};
  for (const m of matriculas || []) {
    alunosPorCurso[m.id_curso] = (alunosPorCurso[m.id_curso] || 0) + 1;
  }

  const totalAlunos = Object.values(alunosPorCurso).reduce((s, n) => s + n, 0);
  $("#qtd-cursos").textContent = cursos.length;
  $("#qtd-publicados").textContent = cursos.filter((c) => c.publicado).length;
  $("#qtd-alunos").textContent = totalAlunos;

  $("#lista-cursos").innerHTML = `
    <table class="tabela">
      <thead><tr><th>Curso</th><th>Situação</th><th>Preço</th><th>Alunos</th><th></th></tr></thead>
      <tbody>
        ${cursos
          .map(
            (c) => `
          <tr>
            <td><b>${esc(c.nome)}</b><br><span class="meta">${c.carga_horaria}h · criado em ${dataBR(c.criado_em)}</span></td>
            <td>${c.publicado ? '<span class="tag ok">Publicado</span>' : '<span class="tag alerta">Rascunho</span>'}</td>
            <td>${dinheiro(c.preco)}</td>
            <td>${alunosPorCurso[c.id_curso] || 0}</td>
            <td style="text-align:right">
              <a class="btn btn-pequeno" href="editar-curso.html?id=${c.id_curso}">Editar</a>
              <a class="btn-sec btn-pequeno" href="aula.html?curso=${c.id_curso}">Ver aulas</a>
            </td>
          </tr>`
          )
          .join("")}
      </tbody>
    </table>`;
}

$("#form-curso").addEventListener("submit", async (e) => {
  e.preventDefault();
  const botao = $("#form-curso button");
  botao.disabled = true;

  const { data, error } = await sb
    .from("curso")
    .insert({
      nome: $("#nome").value.trim(),
      descricao: $("#descricao").value.trim(),
      carga_horaria: Number($("#carga").value),
      preco: Number($("#preco").value || 0),
      id_professor: usuario.id_usuario,
    })
    .select("id_curso")
    .single();

  if (error) {
    aviso(error.message, "erro");
    botao.disabled = false;
    return;
  }

  location.href = `editar-curso.html?id=${data.id_curso}`;
});

async function iniciar() {
  usuario = await exigirLogin("professor");
  if (!usuario) return;
  await montarTopo();
  $("#saudacao").textContent = `Olá, prof. ${usuario.nome.split(" ")[0]}`;
  carregarCursos();
}

iniciar();
