-- COESA site (Supabase sapsikmekwfwcnpyvzed) · COESA-SITE-RPC-PJ-TOKEN-2412 · TEC-18, 24/12/2026. RASCUNHO: não aplicar sem laudo TEC-11 e visto do CTO (banco e permissão); aplica o TEC-01.
-- Objetivo: o navegador anônimo deixa de ler/alterar propostas_assinantes e dados_empresa_pj diretamente; só entra por 2 RPCs que exigem o id (uuid v4) da proposta como capacidade secreta.
-- Não mexe em cobrança, valores ou dados de cliente. Tabelas têm 0 linhas hoje. Fechar as regras SÓ junto com o deploy do site novo (que usa as RPCs); antes disso o fluxo PJ do site atual quebra.
-- Down: ver 20261225000000_rpc_pj_por_token.down.sql (devolve as 4 regras a {public} e remove as funções).
begin;

create or replace function public.salvar_dados_pj(p_proposta uuid, p_dados jsonb)
returns uuid
language plpgsql
security definer
set search_path = public, pg_temp
as $$
declare
  v_rec public.dados_empresa_pj;
  v_id uuid;
begin
  if p_proposta is null or p_dados is null or jsonb_typeof(p_dados) <> 'object' then
    raise exception 'dados_invalidos' using errcode = '22023';
  end if;
  if not exists (select 1 from public.propostas_assinantes where id = p_proposta) then
    raise exception 'proposta_invalida' using errcode = '22023';
  end if;
  -- teto contra abuso: no máximo 5 cadastros PJ por proposta (o fluxo regrava ao retificar)
  if (select count(*) from public.dados_empresa_pj where proposta_id = p_proposta) >= 5 then
    raise exception 'limite_de_cadastros_pj' using errcode = '54000';
  end if;
  v_rec := jsonb_populate_record(null::public.dados_empresa_pj, p_dados);
  insert into public.dados_empresa_pj (
    proposta_id, razao_social, cnpj, nire, inscricao_estadual, natureza_juridica, objeto_social, data_constituicao,
    sede_logradouro, sede_numero, sede_complemento, sede_bairro, sede_cidade, sede_uf, sede_cep, quadro_societario,
    admin_nome_completo, admin_cpf, admin_rg, admin_rg_orgao, admin_data_nascimento, admin_estado_civil, admin_profissao,
    admin_nacionalidade, admin_endereco, admin_cidade, admin_uf, admin_cep, contrato_social_url
  ) values (
    p_proposta, v_rec.razao_social, v_rec.cnpj, v_rec.nire, v_rec.inscricao_estadual, v_rec.natureza_juridica, v_rec.objeto_social, v_rec.data_constituicao,
    v_rec.sede_logradouro, v_rec.sede_numero, v_rec.sede_complemento, v_rec.sede_bairro, v_rec.sede_cidade, v_rec.sede_uf, v_rec.sede_cep, v_rec.quadro_societario,
    v_rec.admin_nome_completo, v_rec.admin_cpf, v_rec.admin_rg, v_rec.admin_rg_orgao, v_rec.admin_data_nascimento, v_rec.admin_estado_civil, v_rec.admin_profissao,
    v_rec.admin_nacionalidade, v_rec.admin_endereco, v_rec.admin_cidade, v_rec.admin_uf, v_rec.admin_cep, v_rec.contrato_social_url
  ) returning id into v_id;
  return v_id;  -- só o id volta ao navegador, nunca os dados
end;
$$;

create or replace function public.vincular_dados_pj(p_proposta uuid, p_dados_pj uuid)
returns void
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  update public.propostas_assinantes p
     set dados_pj_id = p_dados_pj
   where p.id = p_proposta
     and exists (select 1 from public.dados_empresa_pj d where d.id = p_dados_pj and d.proposta_id = p_proposta);
  if not found then
    raise exception 'vinculo_invalido' using errcode = '22023';
  end if;
end;
$$;

revoke all on function public.salvar_dados_pj(uuid, jsonb) from public;
revoke all on function public.vincular_dados_pj(uuid, uuid) from public;
grant execute on function public.salvar_dados_pj(uuid, jsonb) to anon, authenticated, service_role;
grant execute on function public.vincular_dados_pj(uuid, uuid) to anon, authenticated, service_role;

-- Fecha o acesso direto (mesmo método do TEC-01 nas 13 regras: o papel passa a service_role, que ainda ignora RLS).
alter policy "Public can view PJ data for proposals" on public.dados_empresa_pj to service_role;
alter policy "Public can insert PJ data for proposals" on public.dados_empresa_pj to service_role;
alter policy "Public can view proposal by id for acceptance" on public.propostas_assinantes to service_role;
alter policy "Public can update proposal status for acceptance" on public.propostas_assinantes to service_role;

commit;
