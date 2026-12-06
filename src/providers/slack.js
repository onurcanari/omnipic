import { t } from '../lib/i18n.js';
// https://api.slack.com/methods/users.setPhoto — needs a user token (xoxp-)
// with the users.profile:write scope.
export async function sync({ blob, settings }) {
  const form = new FormData();
  form.append('image', blob, 'avatar.jpg');
  const res = await fetch('https://slack.com/api/users.setPhoto', {
    method: 'POST',
    headers: { Authorization: `Bearer ${settings.slackToken}` },
    body: form,
  });
  const json = await res.json();
  if (!json.ok) throw new Error(`Slack: ${json.error}`);
  return t('photoUpdated', { name: 'Slack' });
}
