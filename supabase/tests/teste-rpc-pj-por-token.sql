-- Teste de banco (rodar DEPOIS da migração, numa transação que SEMPRE volta; dados fictícios, nada fica gravado).
-- Esperado: todas as asserções passam e o script termina em ROLLBACK.
begin;
-- user_id é NOT NULL com FK para auth.users: reaproveita um usuário existente (nada é criado em auth.users; o ROLLBACK desfaz as 2 propostas).
-- Se outra coluna NOT NULL sem default aparecer no erro, acrescente-a aqui (só colunas da tabela, valores fictícios).
insert into public.propostas_assinantes (id, cliente_nome, user_id) select '00000000-0000-4000-8000-0000000000a1', 'TESTE FICTICIO A', id from auth.users order by created_at limit 1;
insert into public.propostas_assinantes (id, cliente_nome, user_id) select '00000000-0000-4000-8000-0000000000b2', 'TESTE FICTICIO B', id from auth.users order by created_at limit 1;
do $$ begin assert (select count(*) from public.propostas_assinantes where id in ('00000000-0000-4000-8000-0000000000a1','00000000-0000-4000-8000-0000000000b2')) = 2, 'sem usuário em auth.users para o user_id das propostas de teste'; end $$;
do $$
declare v_id uuid; v_n int; v_ok boolean;
begin
  set local role anon;
  -- 1) acesso direto fechado
  select count(*) into v_n from public.propostas_assinantes;                   assert v_n = 0, 'anon ainda lê propostas_assinantes';
  select count(*) into v_n from public.dados_empresa_pj;                       assert v_n = 0, 'anon ainda lê dados_empresa_pj';
  update public.propostas_assinantes set status = 'x' where id = '00000000-0000-4000-8000-0000000000a1';
  get diagnostics v_n = row_count;                                            assert v_n = 0, 'anon ainda atualiza propostas_assinantes';
  begin
    insert into public.dados_empresa_pj (proposta_id, razao_social, cnpj, admin_nome_completo, admin_cpf) values ('00000000-0000-4000-8000-0000000000a1','F','0','F','0');
    assert false, 'anon ainda insere em dados_empresa_pj';
  exception when insufficient_privilege or others then
    if sqlerrm like 'anon ainda%' then raise; end if;
  end;
  -- 2) RPC com o id certo grava e devolve só o id
  v_id := public.salvar_dados_pj('00000000-0000-4000-8000-0000000000a1', '{"razao_social":"EMPRESA FICTICIA","cnpj":"00","admin_nome_completo":"FICTICIO","admin_cpf":"00"}'::jsonb);
  assert v_id is not null, 'salvar_dados_pj não devolveu id';
  -- 3) id inexistente falha
  begin perform public.salvar_dados_pj('00000000-0000-4000-8000-0000000000ff', '{"razao_social":"X","cnpj":"0","admin_nome_completo":"X","admin_cpf":"0"}'::jsonb); assert false, 'aceitou proposta inexistente';
  exception when sqlstate '22023' then null; end;
  -- 4) vincular só se o PJ for da mesma proposta
  begin perform public.vincular_dados_pj('00000000-0000-4000-8000-0000000000b2', v_id); assert false, 'vinculou PJ de outra proposta';
  exception when sqlstate '22023' then null; end;
  perform public.vincular_dados_pj('00000000-0000-4000-8000-0000000000a1', v_id);
  -- 5) teto de 5 cadastros
  for i in 1..4 loop perform public.salvar_dados_pj('00000000-0000-4000-8000-0000000000a1', '{"razao_social":"E","cnpj":"0","admin_nome_completo":"X","admin_cpf":"0"}'::jsonb); end loop;
  begin perform public.salvar_dados_pj('00000000-0000-4000-8000-0000000000a1', '{"razao_social":"E","cnpj":"0","admin_nome_completo":"X","admin_cpf":"0"}'::jsonb); assert false, 'passou do teto';
  exception when sqlstate '54000' then null; end;
  reset role;
  -- 6) vínculo gravado
  select (dados_pj_id = v_id) into v_ok from public.propostas_assinantes where id = '00000000-0000-4000-8000-0000000000a1';
  assert v_ok, 'dados_pj_id não gravado';
end $$;
rollback;
