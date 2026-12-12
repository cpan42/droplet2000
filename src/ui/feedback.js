import { isDailyOnlineEnabled } from '../core/dailyApi.js';

export function initFeedback(t) {
  if (!isDailyOnlineEnabled()) return () => {};
  const form = document.getElementById('feedback-form');
  const field = document.getElementById('feedback-message');
  const email = document.getElementById('feedback-email');
  const send = document.getElementById('feedback-send');
  const status = document.getElementById('feedback-status');
  const counter = document.getElementById('feedback-count');
  let sending = false;
  let submissionId = '';
  let notice = '';

  function render() {
    const length = Array.from(field.value).length;
    counter.textContent = length + ' / 300';
    send.disabled = sending || !field.value.trim() || length > 300;
    send.textContent = t.t(sending ? 'feedbackSending' : 'feedbackSend');
    field.readOnly = sending;
    email.readOnly = sending;
    document.getElementById('feedback-email-label').textContent = t.t('feedbackEmail');
    field.placeholder = t.t('feedbackPlaceholder');
    document.getElementById('feedback-label').textContent = t.t('feedbackLabel');
    document.getElementById('feedback-hint').textContent = t.t('feedbackHint');
    status.textContent = notice ? t.t(notice) : '';
  }

  function edit(event) {
    if (event.isComposing) return;
    submissionId = '';
    notice = '';
    // Count Unicode code points like the Worker. Native maxlength counts UTF-16 units.
    const chars = Array.from(field.value);
    if (chars.length > 300) {
      field.value = chars.slice(0, 300).join('');
      notice = 'feedbackLimit';
    }
    render();
  }

  document.getElementById('btn-about').addEventListener('click', () => {
    if (notice === 'feedbackThanks') {
      notice = '';
      render();
    }
  });
  email.addEventListener('input', edit);
  email.addEventListener('invalid', () => {
    notice = 'feedbackEmailError';
    render();
  });
  field.addEventListener('input', edit);
  field.addEventListener('compositionend', edit);
  form.addEventListener('submit', async event => {
    event.preventDefault();
    if (sending || send.disabled) return;
    sending = true;
    notice = '';
    render();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 10000);
    try {
      // Reuse this ID on timeout until the draft changes.
      submissionId ||= crypto.randomUUID().replaceAll('-', '');
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ submissionId, message: field.value, email: email.value.trim() }),
        signal: controller.signal,
      });
      if (response.status === 429) {
        notice = 'feedbackSlow';
      } else if (response.status === 400 && (await response.json()).error === 'Invalid email') {
        notice = 'feedbackEmailError';
      } else if (response.ok && (await response.json()).ok) {
        field.value = '';
        email.value = '';
        submissionId = '';
        notice = 'feedbackThanks';
      } else {
        notice = 'feedbackError';
      }
    } catch {
      notice = 'feedbackError';
    } finally {
      clearTimeout(timer);
      sending = false;
      render();
    }
  });
  form.classList.remove('hidden');
  return render;
}
