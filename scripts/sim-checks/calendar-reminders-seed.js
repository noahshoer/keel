// For calendar-reminders.js (HIG step 13): three tasks due today in the Inbox:
// one at 5 PM; one with no time that still has a "10 min before" (as if its
// time was removed after the reminder was set); one at 6 PM with a "2 days
// before" (as if it got its time after). calendar-reminders.js deletes them.
//   scripts/sim-check.sh <udid> scripts/sim-checks/calendar-reminders-seed.js end@8
const act = (action, temp_id = null) =>
  window.__TAURI__.core.invoke('dispatch', { args: { cmd: { uuid: crypto.randomUUID(), temp_id, action } } });
const now = new Date();
const ymd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
const projects = await window.__TAURI__.core.invoke('list_projects', { args: {} });
const inbox = projects.find((p) => p.is_inbox);
const due = (date, string) => ({ date, timezone: null, string, lang: 'en', is_recurring: false });
const timed = await act({ type: 'task_add', content: 'Zz13 timed', project_id: inbox.id, due: due(`${ymd}T17:00:00`, 'today 5pm') }, 'tmp-a');
const untimed = await act({ type: 'task_add', content: 'Zz13 untimed', project_id: inbox.id, due: due(ymd, 'today') }, 'tmp-b');
const untimedId = Object.values(untimed.id_mapping ?? {})[0];
await act({ type: 'reminder_add', task_id: untimedId, minute_offset: 10 });
const later = await act({ type: 'task_add', content: 'Zz13 later', project_id: inbox.id, due: due(`${ymd}T18:00:00`, 'today 6pm') }, 'tmp-c');
await act({ type: 'reminder_add', task_id: Object.values(later.id_mapping ?? {})[0], minute_offset: 2880 });
const tasks = await window.__TAURI__.core.invoke('list_tasks', { args: { project_id: inbox.id } });
const mine = tasks.filter((t) => t.content.startsWith('Zz13 '));
check(`seeded: ${mine.length === 3 ? 'PASS' : 'FAIL'} ${mine.map((t) => `${t.content}=${t.due?.date}`).join(', ')} (timed ${Object.values(timed.id_mapping ?? {})[0]})`);
