-- Desfaz 20261225000000_rpc_pj_por_token.sql: devolve as 4 regras a {public} (estado do recibo TEC-01 de 24/12) e remove as 2 funções.
begin;
alter policy "Public can view PJ data for proposals" on public.dados_empresa_pj to public;
alter policy "Public can insert PJ data for proposals" on public.dados_empresa_pj to public;
alter policy "Public can view proposal by id for acceptance" on public.propostas_assinantes to public;
alter policy "Public can update proposal status for acceptance" on public.propostas_assinantes to public;
drop function if exists public.salvar_dados_pj(uuid, jsonb);
drop function if exists public.vincular_dados_pj(uuid, uuid);
commit;
