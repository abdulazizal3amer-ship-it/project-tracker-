import { useEffect, useState } from 'react';
import * as api from '../lib/api.js';
import { PROJECT_HEALTH, todayISO, weekStartISO } from '../lib/logic.js';
import { useAsync } from '../lib/useAsync.js';
import { useUsers } from '../lib/users.jsx';
import { useI18n } from '../i18n/index.jsx';
import { ErrorBox, Field, HealthBadge, Modal, Spinner } from './ui.jsx';

const SECTIONS = ['achievements', 'next_steps', 'risks'];

// Body of one update; also used by the printable report.
export function UpdateBody({ update }) {
  const { t } = useI18n();
  return (
    <div className="space-y-2 text-sm">
      <p className="whitespace-pre-wrap text-slate-800">{update.summary}</p>
      {SECTIONS.map((key) =>
        update[key] ? (
          <div key={key}>
            <div className="text-xs font-semibold text-slate-500">{t(`updates.${key}`)}</div>
            <p className="whitespace-pre-wrap text-slate-700">{update[key]}</p>
          </div>
        ) : null,
      )}
    </div>
  );
}

export function UpdateMeta({ update }) {
  const { t, formatDate } = useI18n();
  const { nameOf } = useUsers();
  return (
    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
      <HealthBadge health={update.health} />
      <span className="font-medium text-slate-700">{t('updates.weekOf', { date: formatDate(update.week_start) })}</span>
      <span>·</span>
      <span>{t('updates.progressAt', { pct: update.progress, done: update.tasks_done, total: update.tasks_total })}</span>
      <span>·</span>
      <span>{nameOf(update.updated_by ?? update.created_by)}</span>
    </div>
  );
}

function UpdateForm({ open, onClose, project, existing, onSaved }) {
  const { t, formatDate } = useI18n();
  const blank = () => ({
    week_start: existing?.week_start ?? weekStartISO(todayISO()),
    health: existing?.health ?? 'on_track',
    summary: existing?.summary ?? '',
    achievements: existing?.achievements ?? '',
    next_steps: existing?.next_steps ?? '',
    risks: existing?.risks ?? '',
  });
  const [form, setForm] = useState(blank);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [missing, setMissing] = useState(false);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  useEffect(() => {
    if (open) {
      setForm(blank());
      setError(null);
      setMissing(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, existing?.id]);

  const submit = async (e) => {
    e.preventDefault();
    if (!form.summary.trim()) return setMissing(true);
    setSaving(true);
    setError(null);
    try {
      await api.saveProjectUpdate({ ...form, week_start: weekStartISO(form.week_start), project_id: project.id });
      await onSaved();
      onClose();
    } catch (err) {
      setError(err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={existing ? t('updates.edit') : t('updates.new')} wide>
      <form onSubmit={submit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('updates.week')} htmlFor="u-week">
            <input
              id="u-week"
              type="date"
              className="input"
              value={form.week_start}
              disabled={Boolean(existing)}
              onChange={set('week_start')}
            />
            <p className="mt-1 text-xs text-slate-500">{t('updates.weekOf', { date: formatDate(weekStartISO(form.week_start || todayISO())) })}</p>
          </Field>
          <Field label={t('updates.health')} htmlFor="u-health">
            <select id="u-health" className="input" value={form.health} onChange={set('health')}>
              {PROJECT_HEALTH.map((h) => (
                <option key={h} value={h}>
                  {t(`health.${h}`)}
                </option>
              ))}
            </select>
          </Field>
        </div>
        <Field label={t('updates.summary')} error={missing ? 'required' : null} htmlFor="u-summary">
          <textarea id="u-summary" className="input min-h-24" value={form.summary} onChange={set('summary')} autoFocus maxLength={5000} />
        </Field>
        {SECTIONS.map((key) => (
          <Field key={key} label={t(`updates.${key}`)} htmlFor={`u-${key}`}>
            <textarea id={`u-${key}`} className="input min-h-20" value={form[key]} onChange={set(key)} maxLength={5000} />
          </Field>
        ))}
        <p className="text-xs text-slate-500">{t('updates.progressNote')}</p>
        <ErrorBox error={error} />
        <div className="flex justify-end gap-2">
          <button type="button" className="btn-secondary" onClick={onClose}>
            {t('common.cancel')}
          </button>
          <button className="btn-primary" disabled={saving}>
            {saving ? t('common.saving') : t('common.save')}
          </button>
        </div>
      </form>
    </Modal>
  );
}

// Weekly updates on the project page: the latest one, then the history.
export default function ProjectUpdates({ project, canManage }) {
  const { t } = useI18n();
  const [editing, setEditing] = useState(null); // null | 'new' | update
  const [showHistory, setShowHistory] = useState(false);
  const [error, setError] = useState(null);
  const { data: updates, loading, error: loadError, reload } = useAsync(() => api.listProjectUpdates(project.id), [project.id]);

  const thisWeek = weekStartISO(todayISO());
  const latest = updates?.[0];
  const previous = updates?.slice(1) ?? [];
  const hasThisWeek = latest?.week_start === thisWeek;
  const writable = canManage && project.status !== 'archived';

  const remove = async (u) => {
    if (!window.confirm(t('updates.confirmDelete'))) return;
    setError(null);
    try {
      await api.deleteProjectUpdate(u.id);
      await reload({ silent: true });
    } catch (err) {
      setError(err);
    }
  };

  return (
    <section className="card space-y-4 p-4">
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="font-semibold">{t('updates.title')}</h2>
        {!loading && !hasThisWeek && <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs text-amber-800">{t('updates.missingThisWeek')}</span>}
        {writable && (
          <button className="btn-primary ms-auto" onClick={() => setEditing(hasThisWeek ? latest : 'new')}>
            {hasThisWeek ? t('updates.editThisWeek') : `+ ${t('updates.addThisWeek')}`}
          </button>
        )}
      </div>

      <ErrorBox error={error || loadError} />
      {loading && !updates ? (
        <Spinner />
      ) : !latest ? (
        <p className="text-sm text-slate-500">{t('updates.empty')}</p>
      ) : (
        <>
          <div className="space-y-2 rounded-lg border border-brand-100 bg-brand-50/40 p-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <UpdateMeta update={latest} />
              {writable && (
                <div className="flex gap-1">
                  <button className="btn-ghost text-xs" onClick={() => setEditing(latest)}>
                    {t('common.edit')}
                  </button>
                  <button className="btn-ghost text-xs text-red-600 hover:bg-red-50" onClick={() => remove(latest)}>
                    {t('common.delete')}
                  </button>
                </div>
              )}
            </div>
            <UpdateBody update={latest} />
          </div>

          {previous.length > 0 && (
            <div>
              <button className="text-sm font-medium text-brand-700 hover:underline" onClick={() => setShowHistory((s) => !s)}>
                {showHistory ? t('updates.hideHistory') : t('updates.showHistory', { count: previous.length })}
              </button>
              {showHistory && (
                <ol className="mt-3 space-y-3 border-s-2 border-slate-200 ps-4">
                  {previous.map((u) => (
                    <li key={u.id} className="space-y-2">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <UpdateMeta update={u} />
                        {writable && (
                          <div className="flex gap-1">
                            <button className="btn-ghost text-xs" onClick={() => setEditing(u)}>
                              {t('common.edit')}
                            </button>
                            <button className="btn-ghost text-xs text-red-600 hover:bg-red-50" onClick={() => remove(u)}>
                              {t('common.delete')}
                            </button>
                          </div>
                        )}
                      </div>
                      <UpdateBody update={u} />
                    </li>
                  ))}
                </ol>
              )}
            </div>
          )}
        </>
      )}

      <UpdateForm
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        project={project}
        existing={editing && editing !== 'new' ? editing : null}
        onSaved={() => reload({ silent: true })}
      />
    </section>
  );
}
