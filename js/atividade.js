let usuario = null;
let matricula = null;
let atividade = null;
let questoes = [];

async function carregarTentativas() {
  if (!matricula) return;

  const { data } = await sb
    .from("progresso_atividade")
    .select("numero_tentativa, nota_obtida, data_tentativa")
    .eq("id_matricula", matricula.id_matricula)
    .eq("id_atividade", atividade.id_atividade)
    .order("numero_tentativa", { ascending: false });

  if (!data || data.length === 0) {
    $("#tentativas").innerHTML = '<p class="meta">Nenhuma tentativa ainda.</p>';
    return;
  }

  $("#tentativas").innerHTML = `
    <table class="tabela">
      <thead><tr><th>Tentativa</th><th>Data</th><th>Nota</th></tr></thead>
      <tbody>
        ${data
          .map(
            (t) => `
          <tr>
            <td>${t.numero_tentativa}ª</td>
            <td>${dataBR(t.data_tentativa, true)}</td>
            <td>${formatarNota(t.nota_obtida)}
              ${Number(t.nota_obtida) >= Number(atividade.nota_minima) ? '<span class="tag ok">aprovado</span>' : ""}</td>
          </tr>`
          )
          .join("")}
      </tbody>
    </table>`;
}

function desenharQuestoes(alternativas) {
  const html = questoes
    .map((q, i) => {
      let campo = "";
      if (q.tipo_questao === "multipla") {
        campo = alternativas
          .filter((a) => a.id_questao === q.id_questao)
          .map(
            (a) => `
            <label class="alternativa">
              <input type="radio" name="q${q.id_questao}" value="${a.id_alternativa}"> ${esc(a.texto)}
            </label>`
          )
          .join("");
      } else {
        campo = `
          <textarea name="q${q.id_questao}" rows="3" placeholder="Escreva sua resposta"></textarea>
          <p class="meta">Questão dissertativa: fica registrada para o professor, mas não entra na nota automática.</p>`;
      }
      return `<fieldset class="questao"><legend>${i + 1}. ${esc(q.enunciado)}</legend>${campo}</fieldset>`;
    })
    .join("");

  $("#form-atividade").innerHTML =
    html + (matricula ? '<button class="btn" type="submit">Enviar respostas</button>' : "");

  if (!matricula) {
    $("#form-atividade").querySelectorAll("input, textarea").forEach((c) => (c.disabled = true));
  }
}

async function enviar(e) {
  e.preventDefault();
  const form = $("#form-atividade");
  const respostas = [];

  for (const q of questoes) {
    if (q.tipo_questao === "multipla") {
      const marcada = form.querySelector(`input[name="q${q.id_questao}"]:checked`);
      if (!marcada) {
        aviso("Responda todas as questões de múltipla escolha.", "erro");
        return;
      }
      respostas.push({ id_questao: q.id_questao, id_alternativa: Number(marcada.value) });
    } else {
      respostas.push({ id_questao: q.id_questao, texto: form.querySelector(`[name="q${q.id_questao}"]`).value });
    }
  }

  const botao = form.querySelector("button");
  botao.disabled = true;

  const { data, error } = await sb.rpc("responder_atividade", {
    p_atividade: atividade.id_atividade,
    p_respostas: respostas,
  });

  botao.disabled = false;

  if (error) {
    aviso(error.message, "erro");
    return;
  }

  const certificado = data.certificado
    ? `<p><a class="btn" href="certificado.html?codigo=${data.certificado}">Ver meu certificado</a></p>`
    : "";

  $("#resultado").innerHTML = `
    <div class="resultado ${data.aprovado ? "aprovado" : "reprovado"}">
      <p class="nota">${formatarNota(data.nota)}</p>
      <p>Você acertou ${data.acertos} de ${data.total} questões. Nota mínima: ${formatarNota(data.nota_minima)}.</p>
      <p><b>${data.aprovado ? "Aprovado!" : "Ainda não foi dessa vez. Você pode tentar de novo."}</b></p>
      ${certificado}
      <a class="btn-sec" href="aula.html?curso=${atividade.modulo.id_curso}">Voltar ao curso</a>
    </div>`;

  if (data.certificado) processarEventos();

  form.reset();
  window.scrollTo({ top: 0, behavior: "smooth" });
  carregarTentativas();
}

async function iniciar() {
  usuario = await exigirLogin();
  if (!usuario) return;
  await montarTopo();

  const id = Number(param("id"));

  const { data } = await sb
    .from("atividade")
    .select("id_atividade, titulo, nota_minima, modulo(id_curso, nome)")
    .eq("id_atividade", id)
    .maybeSingle();

  atividade = data;

  if (!atividade) {
    $("#conteudo").innerHTML = '<p class="vazio">Atividade não encontrada.</p>';
    return;
  }

  document.title = `${atividade.titulo} - Trilha EaD`;
  $("#titulo").textContent = atividade.titulo;
  $("#info").textContent = `${atividade.modulo.nome} · nota mínima ${formatarNota(atividade.nota_minima)}`;
  $("#voltar").href = `aula.html?curso=${atividade.modulo.id_curso}`;

  if (usuario.papel === "aluno") {
    const { data: m } = await sb
      .from("matricula")
      .select("id_matricula")
      .eq("id_curso", atividade.modulo.id_curso)
      .eq("id_aluno", usuario.id_usuario)
      .neq("status", "cancelada")
      .maybeSingle();
    matricula = m;
  }

  const { data: q } = await sb
    .from("questao")
    .select("id_questao, enunciado, tipo_questao")
    .eq("id_atividade", id)
    .order("id_questao");
  questoes = q || [];

  if (questoes.length === 0) {
    $("#form-atividade").innerHTML = '<p class="vazio">Esta atividade ainda não tem questões.</p>';
  } else {
    const { data: alternativas } = await sb
      .from("vw_alternativas")
      .select("*")
      .in("id_questao", questoes.map((x) => x.id_questao))
      .order("id_alternativa");
    desenharQuestoes(alternativas || []);
  }

  $("#form-atividade").addEventListener("submit", enviar);
  carregarTentativas();
}

iniciar();
