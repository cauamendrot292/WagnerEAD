import { createClient } from "npm:@supabase/supabase-js@2";

const cabecalhos = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function responder(corpo: unknown, status = 200) {
  return new Response(JSON.stringify(corpo), {
    status,
    headers: { ...cabecalhos, "Content-Type": "application/json" },
  });
}

function aprovar(metodo: string, cartao?: string) {
  if (metodo === "pix") return true;
  const numero = (cartao ?? "").replace(/\D/g, "");
  if (numero.length < 13 || numero.length > 19) return false;
  return !numero.endsWith("0000");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cabecalhos });
  if (req.method !== "POST") return responder({ erro: "Método não permitido" }, 405);

  const admin = createClient(
    Deno.env.get("SUPABASE_URL")!,
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!,
  );

  const token = (req.headers.get("Authorization") ?? "").replace("Bearer ", "");
  const { data: auth } = await admin.auth.getUser(token);
  if (!auth?.user) return responder({ erro: "Faça login para comprar" }, 401);

  let corpo;
  try {
    corpo = await req.json();
  } catch {
    return responder({ erro: "Dados inválidos" }, 400);
  }

  const idCurso = Number(corpo.id_curso);
  const metodo = corpo.metodo === "pix" ? "pix" : "cartao";

  const { data: usuario } = await admin
    .from("usuario")
    .select("papel")
    .eq("id_usuario", auth.user.id)
    .single();

  if (usuario?.papel !== "aluno") {
    return responder({ erro: "Só alunos podem comprar cursos" }, 403);
  }

  const { data: curso } = await admin
    .from("curso")
    .select("id_curso, nome, preco, publicado")
    .eq("id_curso", idCurso)
    .maybeSingle();

  if (!curso || !curso.publicado) return responder({ erro: "Curso não encontrado" }, 404);

  const { data: jaTem } = await admin
    .from("matricula")
    .select("id_matricula")
    .eq("id_aluno", auth.user.id)
    .eq("id_curso", idCurso)
    .neq("status", "cancelada")
    .maybeSingle();

  if (jaTem) return responder({ erro: "Você já tem esse curso" }, 409);

  const aprovado = aprovar(metodo, corpo.cartao);

  const { data: pagamento, error } = await admin
    .from("pagamento")
    .insert({
      id_usuario: auth.user.id,
      id_curso: idCurso,
      valor: curso.preco,
      metodo,
      status: aprovado ? "aprovado" : "recusado",
    })
    .select()
    .single();

  if (error) return responder({ erro: error.message }, 500);

  if (!aprovado) {
    return responder({ status: "recusado", id_pagamento: pagamento.id_pagamento });
  }

  const { error: erroEvento } = await admin.rpc("publicar_evento", {
    p_tipo: "pagamento_aprovado",
    p_dados: { id_pagamento: pagamento.id_pagamento, id_usuario: auth.user.id, id_curso: idCurso },
  });

  if (erroEvento) return responder({ erro: erroEvento.message }, 500);

  await admin.functions.invoke("processar-eventos");

  return responder({ status: "aprovado", id_pagamento: pagamento.id_pagamento });
});
