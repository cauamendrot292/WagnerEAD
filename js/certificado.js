function mostrarCertificado(c) {
  const emissao = new Date(c.data_emissao).toLocaleDateString("pt-BR", {
    day: "numeric",
    month: "long",
    year: "numeric",
  });

  const validar = location.origin + location.pathname;

  $("#conteudo").innerHTML = `
    <div class="certificado">
      <p class="cert-marca">trilha EaD</p>
      <h1>Certificado de Conclusão</h1>
      <p>Certificamos que</p>
      <p class="cert-nome">${esc(c.aluno)}</p>
      <p class="cert-texto">
        concluiu o curso <b>${esc(c.curso)}</b>, com carga horária de ${c.carga_horaria} horas,
        ministrado por ${esc(c.professor)} na plataforma Trilha EaD.
      </p>
      <div class="cert-rodape">
        <span>Emitido em ${emissao}</span>
        <span>Código de validação: <b>${esc(c.codigo)}</b><br>Confira em ${esc(validar)}</span>
      </div>
    </div>
    <p class="centro nao-imprimir">
      <button class="btn" onclick="window.print()">Imprimir / salvar em PDF</button>
    </p>`;
}

function mostrarFormulario(mensagem = "") {
  $("#conteudo").innerHTML = `
    <div class="caixa caixa-estreita">
      <h1>Validar certificado</h1>
      <p class="meta">Digite o código que aparece no certificado.</p>
      <form id="form-validar">
        <label>Código <input id="codigo" required maxlength="20"></label>
        <p class="msg-erro">${esc(mensagem)}</p>
        <button class="btn" type="submit">Validar</button>
      </form>
    </div>`;

  $("#form-validar").addEventListener("submit", (e) => {
    e.preventDefault();
    location.href = "certificado.html?codigo=" + encodeURIComponent($("#codigo").value.trim());
  });
}

async function iniciar() {
  montarTopo();
  const codigo = param("codigo");

  if (!codigo) {
    mostrarFormulario();
    return;
  }

  const { data, error } = await sb.rpc("validar_certificado", { p_codigo: codigo });

  if (error || !data || data.length === 0) {
    mostrarFormulario("Certificado não encontrado. Confira o código.");
    return;
  }

  document.title = `Certificado - ${data[0].aluno}`;
  mostrarCertificado(data[0]);
}

iniciar();
