import { createClient } from "npm:@supabase/supabase-js@2";

const cabecalhos = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const admin = createClient(
  Deno.env.get("SUPABASE_URL")!,
  Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
);

const site = (Deno.env.get("SITE_URL") ?? "").replace(/\/$/, "");

type Dados = { id_usuario: string; id_curso: number; codigo?: string };

function responder(corpo: unknown, status = 200) {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { ...cabecalhos, "Content-Type": "application/json" },
  });
}

function esc(texto: string) {
  return String(texto).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]!));
}

async function enviarEmail(para: string, assunto: string, html: string) {
  const chave = Deno.env.get("RESEND_API_KEY");

  if (!chave) {
    console.log(`[email simulado] para ${para}: ${assunto}`);
    return;
  }

  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${chave}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: Deno.env.get("EMAIL_REMETENTE") ?? "Trilha EaD <onboarding@resend.dev>",
      to: [para],
      subject: assunto,
      html,
    }),
  });

  if (!r.ok) throw new Error("Falha ao enviar e-mail: " + (await r.text()));
}

async function avisar(idUsuario: string, titulo: string, mensagem: string) {
  const { error } = await admin.from("notificacao").insert({ id_usuario: idUsuario, titulo, mensagem });
  if (error) throw error;
}

async function buscarDados(dados: Dados) {
  const { data: usuario, error: e1 } = await admin
    .from("usuario")
    .select("nome, email")
    .eq("id_usuario", dados.id_usuario)
    .single();
  if (e1) throw e1;

  const { data: curso, error: e2 } = await admin
    .from("curso")
    .select("nome, id_professor")
    .eq("id_curso", dados.id_curso)
    .single();
  if (e2) throw e2;

  return { usuario, curso };
}

async function pagamentoAprovado(dados: Dados) {
  const { error } = await admin.rpc("liberar_curso", { p_usuario: dados.id_usuario, p_curso: dados.id_curso });
  if (error) throw error;

  const { usuario, curso } = await buscarDados(dados);

  await avisar(dados.id_usuario, "Curso liberado", `Seu pagamento foi aprovado e o curso ${curso.nome} já está no seu painel.`);
  await avisar(curso.id_professor, "Nova venda", `${usuario.nome} comprou o curso ${curso.nome}.`);

  await enviarEmail(
    usuario.email,
    `Curso liberado: ${curso.nome}`,
    `<p>Olá, ${esc(usuario.nome)}!</p>
     <p>Recebemos o seu pagamento e o curso <b>${esc(curso.nome)}</b> já está liberado.</p>
     <p><a href="${site}/painel.html">Acessar meus cursos</a></p>`,
  );
}

async function matriculaGratuita(dados: Dados) {
  const { usuario, curso } = await buscarDados(dados);

  await avisar(dados.id_usuario, "Matrícula confirmada", `Você se matriculou no curso ${curso.nome}. Bons estudos!`);
  await avisar(curso.id_professor, "Novo aluno", `${usuario.nome} se matriculou no curso ${curso.nome}.`);

  await enviarEmail(
    usuario.email,
    `Bem-vindo ao curso ${curso.nome}`,
    `<p>Olá, ${esc(usuario.nome)}!</p>
     <p>Sua matrícula no curso <b>${esc(curso.nome)}</b> foi confirmada.</p>
     <p><a href="${site}/painel.html">Começar agora</a></p>`,
  );
}

async function certificadoEmitido(dados: Dados) {
  const { usuario, curso } = await buscarDados(dados);
  const link = `${site}/certificado.html?codigo=${dados.codigo}`;

  await avisar(dados.id_usuario, "Certificado disponível", `Parabéns! Você concluiu ${curso.nome}. Código do certificado: ${dados.codigo}`);

  await enviarEmail(
    usuario.email,
    `Seu certificado de ${curso.nome}`,
    `<p>Parabéns, ${esc(usuario.nome)}!</p>
     <p>Você concluiu o curso <b>${esc(curso.nome)}</b>.</p>
     <p>Código de validação: <b>${dados.codigo}</b></p>
     <p><a href="${link}">Ver certificado</a></p>`,
  );
}

const acoes: Record<string, (dados: Dados) => Promise<void>> = {
  pagamento_aprovado: pagamentoAprovado,
  matricula_gratuita: matriculaGratuita,
  certificado_emitido: certificadoEmitido,
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cabecalhos });

  const { data: mensagens, error } = await admin.rpc("ler_eventos", { p_qtd: 20 });
  if (error) return responder({ erro: error.message }, 500);

  let processados = 0;
  const falhas: number[] = [];

  for (const m of mensagens ?? []) {
    const acao = acoes[m.message?.tipo];
    try {
      if (acao) await acao(m.message.dados);
      await admin.rpc("arquivar_evento", { p_id: m.msg_id });
      processados++;
    } catch (e) {
      console.error(`Erro no evento ${m.msg_id} (${m.message?.tipo}):`, e);
      falhas.push(m.msg_id);
    }
  }

  return responder({ processados, falhas });
});
