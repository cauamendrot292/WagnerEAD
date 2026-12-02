do $$
declare
  v_prof uuid;
  v_curso bigint;
  v_mod bigint;
  v_ativ bigint;
  v_q bigint;
begin
  select id_usuario into v_prof from professor order by id_usuario limit 1;
  if v_prof is null then
    raise exception 'Cadastre pelo menos um professor no site antes de rodar este script';
  end if;

  insert into curso (nome, descricao, carga_horaria, preco, publicado, id_professor)
  values ('Lógica de Programação com JavaScript',
          'Curso introdutório para quem nunca programou. Variáveis, condições, repetições e funções usando JavaScript no navegador.',
          20, 0, true, v_prof)
  returning id_curso into v_curso;

  insert into modulo (id_curso, nome, ordem) values (v_curso, 'Primeiros passos', 1) returning id_modulo into v_mod;

  insert into aula (id_modulo, titulo, tipo_midia, url_video, ordem)
  values (v_mod, 'Boas-vindas ao curso', 'video', 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8', 1);

  insert into aula (id_modulo, titulo, tipo_midia, texto, ordem)
  values (v_mod, 'O que é um algoritmo', 'texto',
'Um algoritmo é uma sequência de passos para resolver um problema. Uma receita de bolo é um exemplo de algoritmo: tem os ingredientes (entrada), o modo de preparo (processamento) e o bolo pronto (saída).

No computador acontece a mesma coisa. O programa recebe dados, faz alguma coisa com eles e mostra um resultado.

Antes de escrever código vale a pena escrever os passos em português mesmo. Isso ajuda a pensar na lógica sem se preocupar com a sintaxe.', 2);

  insert into atividade (id_modulo, titulo, nota_minima) values (v_mod, 'Exercício: conceitos básicos', 6)
  returning id_atividade into v_ativ;

  insert into questao (id_atividade, enunciado) values (v_ativ, 'O que é um algoritmo?') returning id_questao into v_q;
  insert into alternativa (id_questao, texto, is_correta) values
    (v_q, 'Uma linguagem de programação', false),
    (v_q, 'Uma sequência de passos para resolver um problema', true),
    (v_q, 'Um tipo de computador', false);

  insert into questao (id_atividade, enunciado) values (v_ativ, 'Em uma receita de bolo, os ingredientes representam:') returning id_questao into v_q;
  insert into alternativa (id_questao, texto, is_correta) values
    (v_q, 'A saída', false),
    (v_q, 'O processamento', false),
    (v_q, 'A entrada', true);

  insert into questao (id_atividade, enunciado, tipo_questao)
  values (v_ativ, 'Escreva com suas palavras os passos para trocar uma lâmpada.', 'dissertativa');

  insert into modulo (id_curso, nome, ordem) values (v_curso, 'Variáveis e condições', 2) returning id_modulo into v_mod;

  insert into aula (id_modulo, titulo, tipo_midia, texto, ordem)
  values (v_mod, 'Variáveis com let e const', 'texto',
'Variável é um espaço na memória onde guardamos um valor. Em JavaScript usamos let quando o valor pode mudar e const quando ele não muda.

Exemplo: let idade = 18; const nome = "Ana";

Uma dica é sempre começar com const e só trocar para let quando precisar alterar o valor depois.', 1);

  insert into aula (id_modulo, titulo, tipo_midia, texto, ordem)
  values (v_mod, 'Tomando decisões com if e else', 'texto',
'O if executa um bloco de código só quando a condição é verdadeira. O else é o caminho contrário.

Exemplo: if (idade >= 18) { console.log("Maior de idade"); } else { console.log("Menor de idade"); }

Também dá para encadear várias condições usando else if.', 2);

  insert into atividade (id_modulo, titulo, nota_minima) values (v_mod, 'Exercício: variáveis e if', 7)
  returning id_atividade into v_ativ;

  insert into questao (id_atividade, enunciado) values (v_ativ, 'Qual palavra usamos para declarar um valor que não muda?') returning id_questao into v_q;
  insert into alternativa (id_questao, texto, is_correta) values
    (v_q, 'let', false),
    (v_q, 'const', true),
    (v_q, 'var', false);

  insert into questao (id_atividade, enunciado) values (v_ativ, 'O bloco else é executado quando:') returning id_questao into v_q;
  insert into alternativa (id_questao, texto, is_correta) values
    (v_q, 'A condição do if é falsa', true),
    (v_q, 'A condição do if é verdadeira', false),
    (v_q, 'Sempre', false);

  insert into curso (nome, descricao, carga_horaria, preco, publicado, id_professor)
  values ('Banco de Dados com PostgreSQL',
          'Modelagem, SQL e consultas com PostgreSQL. Do DER até as consultas com JOIN e agrupamentos.',
          40, 49.90, true, v_prof)
  returning id_curso into v_curso;

  insert into modulo (id_curso, nome, ordem) values (v_curso, 'Modelagem', 1) returning id_modulo into v_mod;

  insert into aula (id_modulo, titulo, tipo_midia, texto, ordem)
  values (v_mod, 'Entidades e relacionamentos', 'texto',
'Uma entidade é algo do mundo real que queremos guardar no banco, como Aluno ou Curso. Os relacionamentos mostram como elas se ligam, por exemplo um aluno faz várias matrículas.

No DER cada entidade vira uma tabela e cada relacionamento de um para muitos vira uma chave estrangeira.', 1);

  insert into aula (id_modulo, titulo, tipo_midia, url_video, ordem)
  values (v_mod, 'Chaves primárias e estrangeiras', 'video', 'https://test-streams.mux.dev/x36xhzz/x36xhzz.m3u8', 2);

  insert into modulo (id_curso, nome, ordem) values (v_curso, 'Consultas SQL', 2) returning id_modulo into v_mod;

  insert into aula (id_modulo, titulo, tipo_midia, texto, ordem)
  values (v_mod, 'SELECT, WHERE e ORDER BY', 'texto',
'O SELECT busca dados de uma tabela. O WHERE filtra as linhas e o ORDER BY ordena o resultado.

Exemplo: select nome from curso where preco = 0 order by nome;', 1);

  insert into atividade (id_modulo, titulo, nota_minima) values (v_mod, 'Exercício de SQL', 6)
  returning id_atividade into v_ativ;

  insert into questao (id_atividade, enunciado) values (v_ativ, 'Qual comando filtra as linhas de uma consulta?') returning id_questao into v_q;
  insert into alternativa (id_questao, texto, is_correta) values
    (v_q, 'ORDER BY', false),
    (v_q, 'WHERE', true),
    (v_q, 'FROM', false);
end;
$$;
