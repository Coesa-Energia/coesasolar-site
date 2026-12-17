// src/lib/blog/alert.ts
// Alerta em tempo real na 1ª falha do dia (achado 02/09/2026): sem isso, uma falha só vira
// visível no relatório do Sentinel do dia SEGUINTE — tarde demais pra intervenção manual no
// mesmo dia útil (foi exatamente a intervenção manual do dono que salvou a publicação de
// hoje). Fail-open: erro no envio do e-mail NUNCA derruba o pipeline — só fica sem alerta.
const ALERT_TO = 'testroquette@gmail.com';
const ALERT_FROM = 'Coesa Solar Blog <alertas@coesaenergia.com.br>';

export interface FailureAlertInput {
  keyword: string | undefined;
  error: string;
  runDate: string;
}

export async function sendFailureAlertEmail(input: FailureAlertInput): Promise<void> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn('[alert] RESEND_API_KEY não configurada — alerta pulado (fail-open).');
    return;
  }
  let guidance: string[];
  if (input.error.includes('keyword_not_resolved: nenhuma pauta editorial aprovada elegível')) {
    guidance = [
      'Peça ao responsável editorial uma pauta inédita e elegível para o calendário da Coesa Solar.',
      'Depois de registrar a pauta aprovada, aguarde a próxima janela automática.',
    ];
  } else if (input.error.includes('gsc_invalid_grant_no_keyword')) {
    guidance = [
      'O Google rejeitou a credencial de leitura e o blog ficou sem pauta inédita de reserva.',
      'Renove a autorização de leitura do Search Console da Coesa Solar antes da próxima tentativa.',
    ];
  } else {
    guidance = [
      'Esta é a 1ª falha do dia. Não dispare o gerador à mão: aguarde a próxima janela automática.',
      'Se a falha se repetir, avise o responsável técnico.',
    ];
  }
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: ALERT_FROM,
        to: [ALERT_TO],
        subject: `⚠️ coesaenergia.com.br/blog não publicou hoje (${input.runDate})`,
        text: [
          `Keyword: ${input.keyword ?? '(não resolvida)'}`,
          `Erro: ${input.error}`,
          '',
          ...guidance,
        ].join('\n'),
      }),
    });
    if (!response.ok) {
      console.warn(`[alert] Resend respondeu ${response.status} — alerta pode não ter sido entregue.`);
    }
  } catch (err) {
    console.warn('[alert] Falha ao enviar alerta (fail-open, nunca derruba o pipeline):', err);
  }
}
