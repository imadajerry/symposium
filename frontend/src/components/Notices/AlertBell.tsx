import React, { useEffect, useRef, useState } from 'react';
import { Bell } from 'lucide-react';
import { api } from '../../utils/api';
import type { AlertItem } from './types';

/** Bell in the top bar: a dot when something is new, a short list when opened. Checks once a minute. */
const AlertBell: React.FC = () => {
  const [alerts, setAlerts] = useState<AlertItem[]>([]);
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const unread = alerts.filter((a) => !a.read).length;

  useEffect(() => {
    let live = true;
    const load = () => api.alerts().then((a) => live && setAlerts(a)).catch(() => undefined);
    void load();
    const timer = setInterval(load, 60_000);
    return () => { live = false; clearInterval(timer); };
  }, []);

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', away);
    return () => document.removeEventListener('mousedown', away);
  }, [open]);

  const toggle = () => {
    const next = !open;
    setOpen(next);
    // Opening counts as reading; the list keeps its unread look until it is closed.
    if (!next && unread > 0) {
      setAlerts((a) => a.map((x) => ({ ...x, read: true })));
      void api.markAlertsRead().catch(() => undefined);
    }
  };

  return (
    <div ref={box} className="relative">
      <button onClick={toggle} aria-label={unread ? `${unread} new alerts` : 'Alerts'} title="Alerts" className="relative p-1.5 rounded-ctl text-ink-muted hover:bg-surface-muted hover:text-ink">
        <Bell className="w-4 h-4" />
        {unread > 0 && <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-danger" />}
      </button>
      {open && (
        <div role="dialog" aria-label="Alerts" className="absolute right-0 mt-2 w-80 max-w-[85vw] bg-surface border-ui border-line rounded-card shadow-pop p-5 animate-fade-in">
          {alerts.length === 0 ? (
            <p className="text-sm text-ink-muted">Nothing new.</p>
          ) : (
            <ul className="space-y-group max-h-96 overflow-y-auto">
              {alerts.map((a) => (
                <li key={a.id}>
                  <p className={a.read ? 'text-ink-muted' : 'font-semibold'}>{a.message}</p>
                  <p className="text-xs text-ink-subtle">{a.subjectTitle} · {a.kind === 'answer' ? 'answer' : a.kind}</p>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};

export default AlertBell;
