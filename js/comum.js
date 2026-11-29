const sb = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);

if (SUPABASE_URL.includes("SEU-PROJETO")) {
  document.addEventListener("DOMContentLoaded", () => {
    document.body.insertAdjacentHTML(
      "afterbegin",
      '<div class="faixa-config">Configure o arquivo js/config.js com a URL e a chave do seu projeto Supabase.</div>'
    );
  });
}

function $(seletor) {
  return document.querySelector(seletor);
}

function param(nome) {
  return new URLSearchParams(location.search).get(nome);
}

function esc(texto) {
  const trocas = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  return String(texto ?? "").replace(/[&<>"']/g, (c) => trocas[c]);
}

function dinheiro(valor) {
  if (Number(valor) === 0) return "Grátis";
  return Number(valor).toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

function formatarNota(valor) {
  return Number(valor).toFixed(1).replace(".", ",");
}

function dataBR(data, comHora = false) {
  if (!data) return "";
  const d = data.length === 10 ? new Date(data + "T00:00:00") : new Date(data);
  if (comHora) {
    return d.toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit" });
  }
  return d.toLocaleDateString("pt-BR");
}

function aviso(texto, tipo = "ok") {
  const div = document.createElement("div");
  div.className = "aviso " + tipo;
  div.textContent = texto;
  document.body.appendChild(div);
  setTimeout(() => div.remove(), 4000);
}

function corDoCurso(id) {
  const cores = ["#1f6f4f", "#2f5d8a", "#9a4e2f", "#6b4c8a", "#7d6a1f", "#2f7f86"];
  return cores[id % cores.length];
}

function iniciais(nome) {
  const partes = nome.split(" ").filter((p) => p.length > 2);
  return partes.slice(0, 2).map((p) => p[0]).join("").toUpperCase();
}

function paragrafos(texto) {
  return String(texto || "")
    .split(/\n\s*\n/)
    .map((p) => `<p>${esc(p.trim()).replace(/\n/g, "<br>")}</p>`)
    .join("");
}

function paginaInicial(papel) {
  if (papel === "professor") return "professor.html";
  if (papel === "admin") return "admin.html";
  return "painel.html";
}

async function usuarioAtual() {
  const { data } = await sb.auth.getSession();
  if (!data.session) return null;

  const id = data.session.user.id;
  let perfil = cache.ler("perfil:" + id);

  if (!perfil) {
    const { data: u } = await sb
      .from("usuario")
      .select("id_usuario, nome, email, papel")
      .eq("id_usuario", id)
      .single();
    if (!u) return null;
    perfil = u;
    cache.salvar("perfil:" + id, perfil, 10);
  }

  return perfil;
}

async function exigirLogin(...papeis) {
  const usuario = await usuarioAtual();

  if (!usuario) {
    const pagina = location.pathname.split("/").pop() + location.search;
    location.href = "login.html?voltar=" + encodeURIComponent(pagina);
    return null;
  }

  if (papeis.length && !papeis.includes(usuario.papel)) {
    location.href = paginaInicial(usuario.papel);
    return null;
  }

  return usuario;
}

async function montarTopo() {
  const usuario = await usuarioAtual();
  let links = '<a href="index.html">Cursos</a>';

  if (usuario) {
    if (usuario.papel === "aluno") links += '<a href="painel.html">Meu painel</a>';
    if (usuario.papel === "professor") links += '<a href="professor.html">Meus cursos</a>';
    if (usuario.papel === "admin") links += '<a href="admin.html">Administração</a>';
    links += '<a href="avisos.html" id="link-avisos">Avisos</a>';
    links += `<span class="usuario">${esc(usuario.nome.split(" ")[0])}</span>`;
    links += '<a href="#" id="sair">Sair</a>';
  } else {
    links += '<a href="login.html">Entrar</a>';
    links += '<a href="cadastro.html" class="destaque">Criar conta</a>';
  }

  $("#topo").innerHTML = `
    <div class="container topo-conteudo">
      <a href="index.html" class="logo">trilha<span>EaD</span></a>
      <nav>${links}</nav>
    </div>`;

  if (usuario) {
    $("#sair").addEventListener("click", async (e) => {
      e.preventDefault();
      await sb.auth.signOut();
      cache.limpar();
      location.href = "index.html";
    });
    atualizarContadorAvisos();
  }

  return usuario;
}

async function atualizarContadorAvisos() {
  const link = $("#link-avisos");
  if (!link) return;
  const { count } = await sb
    .from("notificacao")
    .select("id_notificacao", { count: "exact", head: true })
    .eq("lida", false);
  link.innerHTML = count ? `Avisos <b class="contador">${count}</b>` : "Avisos";
}

async function registrarAcesso(usuario, dados) {
  if (!usuario) return;
  await sb.from("historico_acesso").insert({ id_usuario: usuario.id_usuario, dados });
}

function processarEventos() {
  return sb.functions.invoke("processar-eventos").catch(() => null);
}
