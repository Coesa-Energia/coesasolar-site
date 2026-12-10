# Consulta de leads pendentes

Um administrador precisa cadastrar na Vercel a variável `LEADS_PENDENTES_TOKEN`
com um token de pelo menos 32 caracteres. A configuração do token fica fora deste PR.

```sh
curl -H "Authorization: Bearer $LEADS_PENDENTES_TOKEN" "https://<site>/api/lead/pendentes"
```

A resposta contém até 200 leads, do mais recente ao mais antigo. Os registros
expiram após 30 dias.
