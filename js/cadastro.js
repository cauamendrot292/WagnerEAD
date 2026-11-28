document.querySelectorAll('input[name="papel"]').forEach((radio) => {
  radio.addEventListener("change", () => {
    $("#campo-registro").hidden = radio.value !== "professor" || !radio.checked;
  });
});

$("#form-cadastro").addEventListener("submit", async (e) => {
  e.preventDefault();
  $("#erro").textContent = "";

  const nome = $("#nome").value.trim();
  const email = $("#email").value.trim();
  const senha = $("#senha").value;
  const papel = document.querySelector('input[name="papel"]:checked').value;
  const registro = $("#registro").value.trim();

  if (senha.length < 6) {
    $("#erro").textContent = "A senha precisa ter pelo menos 6 caracteres.";
    return;
  }
  if (senha !== $("#senha2").value) {
    $("#erro").textContent = "As senhas não conferem.";
    return;
  }
  if (papel === "professor" && !registro) {
    $("#erro").textContent = "Informe o registro profissional.";
    return;
  }

  const botao = $("#form-cadastro button");
  botao.disabled = true;

  const { data, error } = await sb.auth.signUp({
    email,
    password: senha,
    options: {
      data: { nome, papel, registro_profissional: registro || null },
      emailRedirectTo: location.href.replace("cadastro.html", "login.html"),
    },
  });

  if (error) {
    $("#erro").textContent =
      error.message === "User already registered" ? "Esse e-mail já está cadastrado." : error.message;
    botao.disabled = false;
    return;
  }

  if (data.session) {
    location.href = paginaInicial(papel);
    return;
  }

  $("#form-cadastro").innerHTML = `
    <p>Conta criada! Enviamos um link de confirmação para <b>${esc(email)}</b>.</p>
    <p>Depois de confirmar, é só <a href="login.html">entrar</a>.</p>`;
});

montarTopo();
