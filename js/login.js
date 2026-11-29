const mensagensErro = {
  "Invalid login credentials": "E-mail ou senha incorretos.",
  "Email not confirmed": "Confirme seu e-mail antes de entrar. Verifique sua caixa de entrada.",
};

$("#form-login").addEventListener("submit", async (e) => {
  e.preventDefault();
  const botao = $("#form-login button");
  botao.disabled = true;
  $("#erro").textContent = "";

  const { error } = await sb.auth.signInWithPassword({
    email: $("#email").value.trim(),
    password: $("#senha").value,
  });

  if (error) {
    $("#erro").textContent = mensagensErro[error.message] || error.message;
    botao.disabled = false;
    return;
  }

  cache.limpar();
  const usuario = await usuarioAtual();
  await registrarAcesso(usuario, { tipo: "login", navegador: navigator.userAgent.slice(0, 120) });

  const voltar = param("voltar");
  location.href = voltar && !voltar.includes("//") ? voltar : paginaInicial(usuario.papel);
});

async function iniciar() {
  const usuario = await montarTopo();
  if (usuario) location.href = paginaInicial(usuario.papel);
}

iniciar();
