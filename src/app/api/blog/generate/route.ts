export const dynamic = 'force-dynamic';

import { NextRequest, NextResponse } from 'next/server';
import { start } from 'workflow/api';
import {
  claimBlogRunToday,
  finishBlogAttempt,
  linkBlogAttemptWorkflow,
  markAlertedIfFirstFailureToday,
  startBlogAttempt,
} from '@/lib/blog/supabase-blog';
import { sendFailureAlertEmail } from '@/lib/blog/alert';
import { generateArticleWorkflow } from '@/workflows/generate-article';


async function alertOnFirstFailureToday(errorMsg: string): Promise<void> {
  const isFirstFailureToday = await markAlertedIfFirstFailureToday().catch(() => false);
  if (isFirstFailureToday) {
    const runDate = new Date().toISOString().slice(0, 10);
    await sendFailureAlertEmail({ keyword: undefined, error: errorMsg, runDate }).catch(() => {});
  }
}

export async function GET(request: NextRequest) {
  const authHeader = request.headers.get('authorization') ?? '';
  const cronSecret = process.env.CRON_SECRET;
  const isAuthorized = !!cronSecret && authHeader === `Bearer ${cronSecret}`;

  if (!isAuthorized) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const attemptId = await startBlogAttempt();
  const claim = await claimBlogRunToday();
  if (claim === 'already_run') {
    await finishBlogAttempt(attemptId, { status: 'already_run' });
    return NextResponse.json({ message: 'already_run_today' }, { status: 200 });
  }
  if (claim === 'error') {
    await finishBlogAttempt(attemptId, { status: 'claim_error', error: 'claim_failed' });
    await alertOnFirstFailureToday('claim_failed');
    return NextResponse.json({ error: 'claim_failed' }, { status: 500 });
  }

  try {
    const run = await start(generateArticleWorkflow, [attemptId]);
    await linkBlogAttemptWorkflow(attemptId, run.runId);
    return NextResponse.json({ ok: true, runId: run.runId }, { status: 202 });
  } catch (err) {
    const errorMsg = err instanceof Error ? err.message : String(err);
    console.error('[blog/generate] Crash ao disparar workflow:', errorMsg);
    await finishBlogAttempt(attemptId, { status: 'dispatch_error', error: errorMsg });
    await alertOnFirstFailureToday(errorMsg);
    return NextResponse.json({ error: errorMsg }, { status: 500 });
  }
}
