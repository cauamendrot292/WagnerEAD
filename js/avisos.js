async function carregarAvisos() {
  const { data, error } = await sb
    .from("notificacao")
    .select("*")
    .order("criado_em", { ascending: false })
    .limit(50);

  if (error) {
    $("#lista-avisos").innerHTML = `<p class="vazio">Erro: ${esc(error.message)}</p>`;
    return;
  }

  if (data.length === 0) {
    $("#lista-avisos").innerHTML = '<p class="vazio">Você não tem avisos.</p>';
    $("#marcar-lidas").hidden = true;
    return;
  }

  $("#marcar-lidas").hidden = !data.some((n) => !n.lida);

  $("#lista-avisos").innerHTML = data
    .map(
      (n) => `
      <div class="notificacao ${n.lida ? "" : "nova"}">
        <b>${esc(n.titulo)}</b> <span class="meta">${dataBR(n.criado_em, true)}</span>
        <p>${esc(n.mensagem || "")}</p>
      </div>`
    )
    .join("");
}

$("#marcar-lidas").addEventListener("click", async () => {
  const { error } = await sb.from("notificacao").update({ lida: true }).eq("lida", false);
  if (error) {
    aviso(error.message, "erro");
    return;
  }
  await carregarAvisos();
  atualizarContadorAvisos();
});

async function iniciar() {
  const usuario = await exigirLogin();
  if (!usuario) return;
  await montarTopo();
  await processarEventos();
  carregarAvisos();
}

iniciar();
