create extension if not exists pgmq;

create table usuario (
  id_usuario uuid primary key references auth.users (id) on delete cascade,
  nome text not null,
  email text not null unique,
  papel text not null default 'aluno' check (papel in ('aluno', 'professor', 'admin')),
  criado_em timestamptz not null default now()
);

create table professor (
  id_usuario uuid primary key references usuario (id_usuario) on delete cascade,
  registro_profissional text
);

create table aluno (
  id_usuario uuid primary key references usuario (id_usuario) on delete cascade
);

create table curso (
  id_curso bigint generated always as identity primary key,
  nome text not null,
  descricao text,
  carga_horaria int not null default 0,
  preco numeric(10, 2) not null default 0,
  publicado boolean not null default false,
  id_professor uuid not null references professor (id_usuario),
  criado_em timestamptz not null default now()
);

create table modulo (
  id_modulo bigint generated always as identity primary key,
  id_curso bigint not null references curso (id_curso) on delete cascade,
  nome text not null,
  ordem int not null default 1
);

create table aula (
  id_aula bigint generated always as identity primary key,
  id_modulo bigint not null references modulo (id_modulo) on delete cascade,
  titulo text not null,
  tipo_midia text not null default 'video' check (tipo_midia in ('video', 'texto')),
  url_video text,
  texto text,
  ordem int not null default 1
);

create table atividade (
  id_atividade bigint generated always as identity primary key,
  id_modulo bigint not null references modulo (id_modulo) on delete cascade,
  titulo text not null,
  nota_minima numeric(4, 2) not null default 6
);

create table questao (
  id_questao bigint generated always as identity primary key,
  id_atividade bigint not null references atividade (id_atividade) on delete cascade,
  enunciado text not null,
  tipo_questao text not null default 'multipla' check (tipo_questao in ('multipla', 'dissertativa'))
);

create table alternativa (
  id_alternativa bigint generated always as identity primary key,
  id_questao bigint not null references questao (id_questao) on delete cascade,
  texto text not null,
  is_correta boolean not null default false
);

create table matricula (
  id_matricula bigint generated always as identity primary key,
  id_aluno uuid not null references aluno (id_usuario) on delete cascade,
  id_curso bigint not null references curso (id_curso) on delete cascade,
  data_inicio date not null default current_date,
  status text not null default 'ativa' check (status in ('ativa', 'concluida', 'cancelada')),
  unique (id_aluno, id_curso)
);

create table progresso_aula (
  id_progresso_aula bigint generated always as identity primary key,
  id_matricula bigint not null references matricula (id_matricula) on delete cascade,
  id_aula bigint not null references aula (id_aula) on delete cascade,
  data_conclusao timestamptz not null default now(),
  unique (id_matricula, id_aula)
);

create table progresso_atividade (
  id_progresso_atividade bigint generated always as identity primary key,
  id_matricula bigint not null references matricula (id_matricula) on delete cascade,
  id_atividade bigint not null references atividade (id_atividade) on delete cascade,
  nota_obtida numeric(4, 2) not null default 0,
  data_tentativa timestamptz not null default now(),
  numero_tentativa int not null default 1
);

create table resposta_questao (
  id_resposta bigint generated always as identity primary key,
  id_progresso_atividade bigint not null references progresso_atividade (id_progresso_atividade) on delete cascade,
  id_questao bigint not null references questao (id_questao) on delete cascade,
  id_alternativa_escolhida bigint references alternativa (id_alternativa) on delete set null,
  resposta_texto text
);

create table certificacao (
  id_certificacao bigint generated always as identity primary key,
  id_matricula bigint not null unique references matricula (id_matricula) on delete cascade,
  data_emissao timestamptz not null default now(),
  url_pdf text,
  codigo_validacao text not null unique default upper(substr(md5(random()::text), 1, 10))
);

create table pagamento (
  id_pagamento bigint generated always as identity primary key,
  id_usuario uuid not null references usuario (id_usuario) on delete cascade,
  id_curso bigint not null references curso (id_curso) on delete cascade,
  valor numeric(10, 2) not null,
  metodo text not null default 'cartao' check (metodo in ('cartao', 'pix')),
  status text not null default 'pendente' check (status in ('pendente', 'aprovado', 'recusado')),
  criado_em timestamptz not null default now()
);

create table notificacao (
  id_notificacao bigint generated always as identity primary key,
  id_usuario uuid not null references usuario (id_usuario) on delete cascade,
  titulo text not null,
  mensagem text,
  lida boolean not null default false,
  criado_em timestamptz not null default now()
);

create table historico_acesso (
  id_historico bigint generated always as identity primary key,
  id_usuario uuid not null references usuario (id_usuario) on delete cascade,
  dados jsonb not null default '{}',
  criado_em timestamptz not null default now()
);

create index on modulo (id_curso);
create index on aula (id_modulo);
create index on atividade (id_modulo);
create index on questao (id_atividade);
create index on alternativa (id_questao);
create index on matricula (id_curso);
create index on progresso_atividade (id_matricula, id_atividade);
create index on notificacao (id_usuario, lida);
create index on historico_acesso (id_usuario, criado_em desc);
create index on historico_acesso using gin (dados);


create or replace function papel_atual() returns text
language sql stable security definer set search_path = public as $$
  select papel from usuario where id_usuario = auth.uid()
$$;

create or replace function eh_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from usuario where id_usuario = auth.uid() and papel = 'admin')
$$;

create or replace function pode_editar_curso(p_curso bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select eh_admin() or exists (select 1 from curso where id_curso = p_curso and id_professor = auth.uid())
$$;

create or replace function pode_ver_curso(p_curso bigint) returns boolean
language sql stable security definer set search_path = public as $$
  select pode_editar_curso(p_curso)
      or exists (select 1 from matricula where id_curso = p_curso and id_aluno = auth.uid() and status <> 'cancelada')
$$;

create or replace function curso_do_modulo(p_modulo bigint) returns bigint
language sql stable security definer set search_path = public as $$
  select id_curso from modulo where id_modulo = p_modulo
$$;

create or replace function curso_da_atividade(p_atividade bigint) returns bigint
language sql stable security definer set search_path = public as $$
  select m.id_curso from atividade a join modulo m on m.id_modulo = a.id_modulo where a.id_atividade = p_atividade
$$;

create or replace function curso_da_questao(p_questao bigint) returns bigint
language sql stable security definer set search_path = public as $$
  select m.id_curso
  from questao q
  join atividade a on a.id_atividade = q.id_atividade
  join modulo m on m.id_modulo = a.id_modulo
  where q.id_questao = p_questao
$$;

create or replace function percentual_curso(p_matricula bigint) returns int
language sql stable security definer set search_path = public as $$
  with mat as (select id_curso from matricula where id_matricula = p_matricula),
  total as (
    select (select count(*) from aula a join modulo m on m.id_modulo = a.id_modulo where m.id_curso = (select id_curso from mat))
         + (select count(*) from atividade t join modulo m on m.id_modulo = t.id_modulo where m.id_curso = (select id_curso from mat)) as qtd
  ),
  feito as (
    select (select count(*) from progresso_aula where id_matricula = p_matricula)
         + (select count(distinct p.id_atividade)
              from progresso_atividade p
              join atividade t on t.id_atividade = p.id_atividade
             where p.id_matricula = p_matricula and p.nota_obtida >= t.nota_minima) as qtd
  )
  select case when total.qtd = 0 then 0 else least(100, round(100.0 * feito.qtd / total.qtd))::int end
  from total, feito
$$;


create or replace function novo_usuario() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  v_papel text := coalesce(new.raw_user_meta_data ->> 'papel', 'aluno');
begin
  if v_papel not in ('aluno', 'professor') then
    v_papel := 'aluno';
  end if;

  insert into usuario (id_usuario, nome, email, papel)
  values (new.id, coalesce(nullif(new.raw_user_meta_data ->> 'nome', ''), split_part(new.email, '@', 1)), new.email, v_papel);

  if v_papel = 'professor' then
    insert into professor (id_usuario, registro_profissional)
    values (new.id, new.raw_user_meta_data ->> 'registro_profissional');
  else
    insert into aluno (id_usuario) values (new.id);
  end if;

  return new;
end;
$$;

create trigger ao_criar_usuario
after insert on auth.users
for each row execute function novo_usuario();


select pgmq.create('eventos')
where not exists (select 1 from pgmq.list_queues() where queue_name = 'eventos');

create or replace function publicar_evento(p_tipo text, p_dados jsonb) returns bigint
language sql security definer set search_path = public, pgmq as $$
  select pgmq.send(queue_name => 'eventos', msg => jsonb_build_object('tipo', p_tipo, 'dados', p_dados))
$$;

create or replace function ler_eventos(p_qtd int default 10)
returns table (msg_id bigint, message jsonb)
language sql security definer set search_path = public, pgmq as $$
  select r.msg_id, r.message from pgmq.read(queue_name => 'eventos', vt => 30, qty => p_qtd) r
$$;

create or replace function arquivar_evento(p_id bigint) returns boolean
language sql security definer set search_path = public, pgmq as $$
  select pgmq.archive(queue_name => 'eventos', msg_id => p_id)
$$;


create or replace function verificar_conclusao(p_matricula bigint) returns text
language plpgsql security definer set search_path = public as $$
declare
  v_mat matricula;
  v_total_aulas int;
  v_feitas int;
  v_pendentes int;
  v_codigo text;
begin
  select * into v_mat from matricula where id_matricula = p_matricula;

  select count(*) into v_total_aulas
  from aula a join modulo m on m.id_modulo = a.id_modulo
  where m.id_curso = v_mat.id_curso;

  select count(*) into v_feitas from progresso_aula where id_matricula = p_matricula;

  select count(*) into v_pendentes
  from atividade t join modulo m on m.id_modulo = t.id_modulo
  where m.id_curso = v_mat.id_curso
    and not exists (
      select 1 from progresso_atividade p
      where p.id_matricula = p_matricula and p.id_atividade = t.id_atividade and p.nota_obtida >= t.nota_minima
    );

  if v_total_aulas = 0 or v_feitas < v_total_aulas or v_pendentes > 0 then
    return null;
  end if;

  select codigo_validacao into v_codigo from certificacao where id_matricula = p_matricula;
  if v_codigo is not null then
    return v_codigo;
  end if;

  update matricula set status = 'concluida' where id_matricula = p_matricula;

  insert into certificacao (id_matricula) values (p_matricula)
  returning codigo_validacao into v_codigo;

  update certificacao set url_pdf = 'certificado.html?codigo=' || v_codigo where id_matricula = p_matricula;

  perform publicar_evento('certificado_emitido', jsonb_build_object(
    'id_usuario', v_mat.id_aluno, 'id_curso', v_mat.id_curso, 'codigo', v_codigo));

  return v_codigo;
end;
$$;

create or replace function matricular_gratis(p_curso bigint) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v_curso curso;
  v_id bigint;
begin
  select * into v_curso from curso where id_curso = p_curso and publicado;
  if not found then
    raise exception 'Curso não encontrado';
  end if;
  if v_curso.preco > 0 then
    raise exception 'Esse curso é pago';
  end if;
  if not exists (select 1 from aluno where id_usuario = auth.uid()) then
    raise exception 'Só alunos podem se matricular';
  end if;

  insert into matricula (id_aluno, id_curso) values (auth.uid(), p_curso)
  on conflict (id_aluno, id_curso) do update
    set status = case when matricula.status = 'cancelada' then 'ativa' else matricula.status end
  returning id_matricula into v_id;

  perform publicar_evento('matricula_gratuita', jsonb_build_object('id_usuario', auth.uid(), 'id_curso', p_curso));

  return v_id;
end;
$$;

create or replace function liberar_curso(p_usuario uuid, p_curso bigint) returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v_id bigint;
begin
  insert into aluno (id_usuario) values (p_usuario) on conflict do nothing;

  insert into matricula (id_aluno, id_curso) values (p_usuario, p_curso)
  on conflict (id_aluno, id_curso) do update
    set status = case when matricula.status = 'cancelada' then 'ativa' else matricula.status end
  returning id_matricula into v_id;

  return v_id;
end;
$$;

create or replace function concluir_aula(p_aula bigint) returns json
language plpgsql security definer set search_path = public as $$
declare
  v_curso bigint;
  v_mat bigint;
  v_codigo text;
begin
  select m.id_curso into v_curso from aula a join modulo m on m.id_modulo = a.id_modulo where a.id_aula = p_aula;

  select id_matricula into v_mat from matricula
  where id_aluno = auth.uid() and id_curso = v_curso and status <> 'cancelada';

  if v_mat is null then
    raise exception 'Você não está matriculado nesse curso';
  end if;

  insert into progresso_aula (id_matricula, id_aula) values (v_mat, p_aula)
  on conflict (id_matricula, id_aula) do nothing;

  insert into historico_acesso (id_usuario, dados)
  values (auth.uid(), jsonb_build_object('tipo', 'aula_concluida', 'id_curso', v_curso, 'id_aula', p_aula));

  v_codigo := verificar_conclusao(v_mat);

  return json_build_object('percentual', percentual_curso(v_mat), 'certificado', v_codigo);
end;
$$;

create or replace function responder_atividade(p_atividade bigint, p_respostas jsonb) returns json
language plpgsql security definer set search_path = public as $$
declare
  v_ativ atividade;
  v_curso bigint;
  v_mat bigint;
  v_prog bigint;
  v_tentativa int;
  v_total int := 0;
  v_acertos int := 0;
  v_nota numeric(4, 2);
  v_q questao;
  v_resp jsonb;
  v_alt bigint;
  v_certa boolean;
  v_codigo text;
begin
  select * into v_ativ from atividade where id_atividade = p_atividade;
  if not found then
    raise exception 'Atividade não encontrada';
  end if;

  select id_curso into v_curso from modulo where id_modulo = v_ativ.id_modulo;

  select id_matricula into v_mat from matricula
  where id_aluno = auth.uid() and id_curso = v_curso and status <> 'cancelada';

  if v_mat is null then
    raise exception 'Você não está matriculado nesse curso';
  end if;

  select count(*) + 1 into v_tentativa
  from progresso_atividade where id_matricula = v_mat and id_atividade = p_atividade;

  insert into progresso_atividade (id_matricula, id_atividade, numero_tentativa)
  values (v_mat, p_atividade, v_tentativa)
  returning id_progresso_atividade into v_prog;

  for v_q in select * from questao where id_atividade = p_atividade order by id_questao loop
    v_alt := null;
    v_certa := null;

    select r.value into v_resp
    from jsonb_array_elements(coalesce(p_respostas, '[]')) r
    where (r.value ->> 'id_questao')::bigint = v_q.id_questao
    limit 1;

    if v_q.tipo_questao = 'multipla' then
      v_total := v_total + 1;

      select id_alternativa, is_correta into v_alt, v_certa
      from alternativa
      where id_alternativa = (v_resp ->> 'id_alternativa')::bigint and id_questao = v_q.id_questao;

      if v_certa then
        v_acertos := v_acertos + 1;
      end if;
    end if;

    insert into resposta_questao (id_progresso_atividade, id_questao, id_alternativa_escolhida, resposta_texto)
    values (v_prog, v_q.id_questao, v_alt, v_resp ->> 'texto');
  end loop;

  v_nota := case when v_total = 0 then 10 else round(10.0 * v_acertos / v_total, 2) end;

  update progresso_atividade set nota_obtida = v_nota where id_progresso_atividade = v_prog;

  insert into historico_acesso (id_usuario, dados)
  values (auth.uid(), jsonb_build_object(
    'tipo', 'atividade_respondida', 'id_curso', v_curso, 'id_atividade', p_atividade, 'nota', v_nota));

  v_codigo := verificar_conclusao(v_mat);

  return json_build_object(
    'nota', v_nota,
    'nota_minima', v_ativ.nota_minima,
    'aprovado', v_nota >= v_ativ.nota_minima,
    'acertos', v_acertos,
    'total', v_total,
    'tentativa', v_tentativa,
    'certificado', v_codigo
  );
end;
$$;

create or replace function meus_cursos()
returns table (
  id_matricula bigint, id_curso bigint, nome text, professor text, status text,
  data_inicio date, percentual int, ultima_aula bigint, codigo_certificado text
)
language sql stable security definer set search_path = public as $$
  select m.id_matricula, c.id_curso, c.nome, u.nome, m.status, m.data_inicio,
         percentual_curso(m.id_matricula),
         (select (h.dados ->> 'id_aula')::bigint
            from historico_acesso h
           where h.id_usuario = m.id_aluno
             and h.dados ->> 'tipo' = 'aula_aberta'
             and (h.dados ->> 'id_curso')::bigint = c.id_curso
           order by h.criado_em desc
           limit 1),
         ce.codigo_validacao
  from matricula m
  join curso c on c.id_curso = m.id_curso
  join usuario u on u.id_usuario = c.id_professor
  left join certificacao ce on ce.id_matricula = m.id_matricula
  where m.id_aluno = auth.uid() and m.status <> 'cancelada'
  order by m.data_inicio desc, m.id_matricula desc
$$;

create or replace function alunos_do_curso(p_curso bigint)
returns table (nome text, email text, data_inicio date, status text, percentual int)
language plpgsql stable security definer set search_path = public as $$
begin
  if not pode_editar_curso(p_curso) then
    raise exception 'Acesso negado';
  end if;

  return query
    select u.nome, u.email, m.data_inicio, m.status, percentual_curso(m.id_matricula)
    from matricula m join usuario u on u.id_usuario = m.id_aluno
    where m.id_curso = p_curso
    order by u.nome;
end;
$$;

create or replace function validar_certificado(p_codigo text)
returns table (aluno text, curso text, carga_horaria int, professor text, data_emissao timestamptz, codigo text)
language sql stable security definer set search_path = public as $$
  select ua.nome, c.nome, c.carga_horaria, up.nome, ce.data_emissao, ce.codigo_validacao
  from certificacao ce
  join matricula m on m.id_matricula = ce.id_matricula
  join usuario ua on ua.id_usuario = m.id_aluno
  join curso c on c.id_curso = m.id_curso
  join usuario up on up.id_usuario = c.id_professor
  where ce.codigo_validacao = upper(trim(p_codigo))
$$;

create or replace function alterar_papel(p_usuario uuid, p_papel text) returns void
language plpgsql security definer set search_path = public as $$
begin
  if not eh_admin() then
    raise exception 'Acesso negado';
  end if;
  if p_usuario = auth.uid() then
    raise exception 'Você não pode alterar o seu próprio papel';
  end if;
  if p_papel not in ('aluno', 'professor', 'admin') then
    raise exception 'Papel inválido';
  end if;

  update usuario set papel = p_papel where id_usuario = p_usuario;

  if p_papel = 'professor' then
    insert into professor (id_usuario) values (p_usuario) on conflict do nothing;
  elsif p_papel = 'aluno' then
    insert into aluno (id_usuario) values (p_usuario) on conflict do nothing;
  end if;
end;
$$;

create or replace function resumo_admin() returns json
language plpgsql stable security definer set search_path = public as $$
begin
  if not eh_admin() then
    raise exception 'Acesso negado';
  end if;

  return json_build_object(
    'usuarios', (select count(*) from usuario),
    'alunos', (select count(*) from usuario where papel = 'aluno'),
    'professores', (select count(*) from usuario where papel = 'professor'),
    'cursos', (select count(*) from curso),
    'publicados', (select count(*) from curso where publicado),
    'matriculas', (select count(*) from matricula where status <> 'cancelada'),
    'certificados', (select count(*) from certificacao),
    'faturamento', (select coalesce(sum(valor), 0) from pagamento where status = 'aprovado')
  );
end;
$$;

create or replace function eventos_recentes()
returns table (id bigint, tipo text, dados jsonb, criado_em timestamptz, situacao text)
language plpgsql stable security definer set search_path = public, pgmq as $$
begin
  if not eh_admin() then
    raise exception 'Acesso negado';
  end if;

  return query
    select x.msg_id, x.message ->> 'tipo', x.message -> 'dados', x.enqueued_at, x.situacao
    from (
      select q.msg_id, q.message, q.enqueued_at, 'na fila'::text as situacao from pgmq.q_eventos q
      union all
      select a.msg_id, a.message, a.enqueued_at, 'processado'::text from pgmq.a_eventos a
    ) x
    order by x.enqueued_at desc
    limit 30;
end;
$$;


create view vw_catalogo as
select c.id_curso, c.nome, c.descricao, c.carga_horaria, c.preco, c.id_professor,
       u.nome as professor,
       (select count(*) from aula a join modulo m on m.id_modulo = a.id_modulo where m.id_curso = c.id_curso) as total_aulas
from curso c
join usuario u on u.id_usuario = c.id_professor
where c.publicado;

create view vw_grade as
select m.id_curso, m.id_modulo, m.nome as modulo, m.ordem as ordem_modulo,
       a.id_aula, a.titulo, a.tipo_midia, a.ordem
from modulo m
join curso c on c.id_curso = m.id_curso
left join aula a on a.id_modulo = m.id_modulo
where c.publicado;

create view vw_alternativas as
select id_alternativa, id_questao, texto
from alternativa
where pode_ver_curso(curso_da_questao(id_questao));


alter table usuario enable row level security;
alter table professor enable row level security;
alter table aluno enable row level security;
alter table curso enable row level security;
alter table modulo enable row level security;
alter table aula enable row level security;
alter table atividade enable row level security;
alter table questao enable row level security;
alter table alternativa enable row level security;
alter table matricula enable row level security;
alter table progresso_aula enable row level security;
alter table progresso_atividade enable row level security;
alter table resposta_questao enable row level security;
alter table certificacao enable row level security;
alter table pagamento enable row level security;
alter table notificacao enable row level security;
alter table historico_acesso enable row level security;

create policy "ver proprio usuario" on usuario for select
  using (id_usuario = auth.uid() or eh_admin());
create policy "editar proprio nome" on usuario for update
  using (id_usuario = auth.uid()) with check (id_usuario = auth.uid());

create policy "ver professor" on professor for select
  using (id_usuario = auth.uid() or eh_admin());
create policy "editar registro" on professor for update
  using (id_usuario = auth.uid()) with check (id_usuario = auth.uid());

create policy "ver aluno" on aluno for select
  using (id_usuario = auth.uid() or eh_admin());

create policy "ver cursos" on curso for select
  using (publicado or id_professor = auth.uid() or pode_ver_curso(id_curso));
create policy "professor cria curso" on curso for insert
  with check (id_professor = auth.uid() and papel_atual() = 'professor');
create policy "dono altera curso" on curso for update
  using (pode_editar_curso(id_curso)) with check (id_professor = auth.uid() or eh_admin());
create policy "dono apaga curso" on curso for delete
  using (pode_editar_curso(id_curso));

create policy "ver modulos" on modulo for select using (pode_ver_curso(id_curso));
create policy "criar modulos" on modulo for insert with check (pode_editar_curso(id_curso));
create policy "alterar modulos" on modulo for update using (pode_editar_curso(id_curso)) with check (pode_editar_curso(id_curso));
create policy "apagar modulos" on modulo for delete using (pode_editar_curso(id_curso));

create policy "ver aulas" on aula for select using (pode_ver_curso(curso_do_modulo(id_modulo)));
create policy "criar aulas" on aula for insert with check (pode_editar_curso(curso_do_modulo(id_modulo)));
create policy "alterar aulas" on aula for update using (pode_editar_curso(curso_do_modulo(id_modulo))) with check (pode_editar_curso(curso_do_modulo(id_modulo)));
create policy "apagar aulas" on aula for delete using (pode_editar_curso(curso_do_modulo(id_modulo)));

create policy "ver atividades" on atividade for select using (pode_ver_curso(curso_do_modulo(id_modulo)));
create policy "criar atividades" on atividade for insert with check (pode_editar_curso(curso_do_modulo(id_modulo)));
create policy "alterar atividades" on atividade for update using (pode_editar_curso(curso_do_modulo(id_modulo))) with check (pode_editar_curso(curso_do_modulo(id_modulo)));
create policy "apagar atividades" on atividade for delete using (pode_editar_curso(curso_do_modulo(id_modulo)));

create policy "ver questoes" on questao for select using (pode_ver_curso(curso_da_atividade(id_atividade)));
create policy "criar questoes" on questao for insert with check (pode_editar_curso(curso_da_atividade(id_atividade)));
create policy "alterar questoes" on questao for update using (pode_editar_curso(curso_da_atividade(id_atividade))) with check (pode_editar_curso(curso_da_atividade(id_atividade)));
create policy "apagar questoes" on questao for delete using (pode_editar_curso(curso_da_atividade(id_atividade)));

create policy "ver alternativas" on alternativa for select using (pode_editar_curso(curso_da_questao(id_questao)));
create policy "criar alternativas" on alternativa for insert with check (pode_editar_curso(curso_da_questao(id_questao)));
create policy "alterar alternativas" on alternativa for update using (pode_editar_curso(curso_da_questao(id_questao))) with check (pode_editar_curso(curso_da_questao(id_questao)));
create policy "apagar alternativas" on alternativa for delete using (pode_editar_curso(curso_da_questao(id_questao)));

create policy "ver matriculas" on matricula for select
  using (id_aluno = auth.uid() or pode_editar_curso(id_curso));
create policy "admin altera matricula" on matricula for update
  using (eh_admin()) with check (eh_admin());

create policy "ver progresso aula" on progresso_aula for select
  using (exists (select 1 from matricula m where m.id_matricula = progresso_aula.id_matricula
                 and (m.id_aluno = auth.uid() or pode_editar_curso(m.id_curso))));

create policy "ver progresso atividade" on progresso_atividade for select
  using (exists (select 1 from matricula m where m.id_matricula = progresso_atividade.id_matricula
                 and (m.id_aluno = auth.uid() or pode_editar_curso(m.id_curso))));

create policy "ver respostas" on resposta_questao for select
  using (exists (select 1 from progresso_atividade p
                 join matricula m on m.id_matricula = p.id_matricula
                 where p.id_progresso_atividade = resposta_questao.id_progresso_atividade
                 and (m.id_aluno = auth.uid() or pode_editar_curso(m.id_curso))));

create policy "ver certificados" on certificacao for select
  using (exists (select 1 from matricula m where m.id_matricula = certificacao.id_matricula
                 and (m.id_aluno = auth.uid() or pode_editar_curso(m.id_curso))));

create policy "ver pagamentos" on pagamento for select
  using (id_usuario = auth.uid() or eh_admin());

create policy "ver notificacoes" on notificacao for select using (id_usuario = auth.uid());
create policy "marcar como lida" on notificacao for update
  using (id_usuario = auth.uid()) with check (id_usuario = auth.uid());

create policy "registrar acesso" on historico_acesso for insert with check (id_usuario = auth.uid());
create policy "ver historico" on historico_acesso for select using (id_usuario = auth.uid() or eh_admin());


grant usage on schema public to anon, authenticated, service_role;
grant select on all tables in schema public to anon;
grant select, insert, update, delete on all tables in schema public to authenticated, service_role;
grant usage, select on all sequences in schema public to authenticated, service_role;
revoke update on usuario from authenticated;
grant update (nome) on usuario to authenticated;
revoke update on notificacao from authenticated;
grant update (lida) on notificacao to authenticated;

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on all functions in schema public to service_role;

grant execute on function papel_atual(), eh_admin(), pode_editar_curso(bigint), pode_ver_curso(bigint),
  curso_do_modulo(bigint), curso_da_atividade(bigint), curso_da_questao(bigint) to anon, authenticated;
grant execute on function percentual_curso(bigint) to authenticated;
grant execute on function validar_certificado(text) to anon, authenticated;
grant execute on function matricular_gratis(bigint), concluir_aula(bigint), responder_atividade(bigint, jsonb),
  meus_cursos(), alunos_do_curso(bigint), alterar_papel(uuid, text), resumo_admin(), eventos_recentes() to authenticated;


insert into storage.buckets (id, name, public)
values ('videos', 'videos', true)
on conflict (id) do nothing;

create policy "videos publicos" on storage.objects for select
  using (bucket_id = 'videos');
create policy "professor envia video" on storage.objects for insert to authenticated
  with check (bucket_id = 'videos' and public.papel_atual() in ('professor', 'admin'));
create policy "professor troca video" on storage.objects for update to authenticated
  using (bucket_id = 'videos' and public.papel_atual() in ('professor', 'admin'));
create policy "professor apaga video" on storage.objects for delete to authenticated
  using (bucket_id = 'videos' and public.papel_atual() in ('professor', 'admin'));
