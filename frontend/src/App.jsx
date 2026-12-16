import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import interactionPlugin from '@fullcalendar/interaction';
import multiMonthPlugin from '@fullcalendar/multimonth';
import luxonPlugin from '@fullcalendar/luxon3';
import ukLocale from '@fullcalendar/core/locales/uk';
import { DateTime } from 'luxon';
import { api } from './api.js';

const Auth = createContext(null);
const Workspace = createContext(null);
const useAuth = () => useContext(Auth);
const useWorkspace = () => useContext(Workspace);
const types = { arrangement: 'Зустріч', reminder: 'Нагадування', task: 'Завдання' };
const permissionNames = { read: 'Читання', edit: 'Редагування подій', audit: 'Перегляд журналу' };
const timezones = [...new Set(['Europe/Kyiv', 'UTC', ...Intl.supportedValuesOf('timeZone')])];
const timeField = (type) => type === 'arrangement' ? 'start_at' : type === 'reminder' ? 'remind_at' : 'due_at';
function eventTextColor(hex) {
  const channels = hex.slice(1).match(/../g).map((value) => { const s = parseInt(value, 16) / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return channels[0] * 0.2126 + channels[1] * 0.7152 + channels[2] * 0.0722 > 0.179 ? '#203127' : '#ffffff';
}

function ErrorMessage({ error }) { return error ? <p className="error" role="alert">{error.message || error}</p> : null; }
function ZoneField({ value, onChange }) {
  return <label>Часовий пояс<select aria-label="Часовий пояс" required value={value} onChange={(event) => onChange(event.target.value)}><option value="">Оберіть часовий пояс</option>{timezones.map((zone) => <option key={zone}>{zone}</option>)}</select></label>;
}
function RegionField({ value, onChange }) {
  return <label>Країна (код)<input aria-label="Країна (код)" required list="regions" maxLength={2} pattern="[A-Z]{2}" placeholder="UA" value={value} onChange={(event) => onChange(event.target.value.toUpperCase())} /><datalist id="regions"><option value="UA">Україна</option><option value="PL">Польща</option><option value="DE">Німеччина</option><option value="GB">Велика Британія</option><option value="US">США</option><option value="FR">Франція</option></datalist></label>;
}

export default function App() {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const reload = useCallback(async () => {
    if (!localStorage.getItem('chronos.token')) { setUser(null); setLoading(false); return; }
    try { setUser((await api('/users/me')).data); setError(null); }
    catch (err) { if (err.status === 401) { localStorage.removeItem('chronos.token'); setUser(null); } else setError(err); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void reload(); }, [reload]);
  const logout = async () => { await api('/auth/logout', { method: 'POST' }); localStorage.removeItem('chronos.token'); setUser(null); };
  if (loading) return <div className="loading">Завантаження Chronos…</div>;
  if (error && !user) return <div className="auth-card"><ErrorMessage error={error} /><button onClick={reload}>Повторити</button></div>;
  return <Auth.Provider value={{ user, reload, logout }}><Routes>
    <Route path="/login" element={<AuthPage key="login" />} /><Route path="/register" element={<AuthPage key="register" register />} />
    <Route path="/password-reset" element={<ResetRequest />} /><Route path="/password-reset/:token" element={<TokenPage reset />} />
    <Route path="/confirm-email/:token" element={<TokenPage />} /><Route path="/invitations/:token" element={<InvitationPage />} />
    <Route path="/*" element={user ? <WorkspaceApp /> : <Navigate to="/login" replace />} />
  </Routes></Auth.Provider>;
}

function AuthPage({ register = false }) {
  const { user, reload } = useAuth();
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const next = search.get('next')?.startsWith('/') && !search.get('next').startsWith('//') ? search.get('next') : '/';
  const [region, setRegion] = useState('');
  const [timezone, setTimezone] = useState('');
  const [error, setError] = useState(null);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  if (user) return <Navigate to={next} replace />;
  async function submit(event) {
    event.preventDefault(); setError(null); setBusy(true);
    const values = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const result = await api(`/auth/${register ? 'register' : 'login'}`, { method: 'POST', body: register ? { ...values, region, timezone } : values });
      if (register) setMessage('Акаунт створено. Відкрийте лист і підтвердьте пошту перед входом.');
      else { localStorage.setItem('chronos.token', result.token); await reload(); navigate(next); }
    } catch (err) { setError(err); } finally { setBusy(false); }
  }
  return <div className="auth-layout"><div className="auth-art"><Link className="brand" to="/">◷ chronos.</Link><h1>Твій час.<br />Твій ритм.</h1><p>Зустрічі, завдання та важливі моменти.<br />Залиш місце для того, що має значення.</p><div className="orbit">✧</div></div><main className="auth-main"><div className="auth-card"><div className="eyebrow">ПРОСТІР ДЛЯ ТВОГО ЧАСУ</div><h1>{register ? 'Створити акаунт' : 'З поверненням'}</h1><p className="muted">{register ? 'Почнімо з особистого календаря.' : 'Твої плани вже чекають.'}</p><form onSubmit={submit}>
    <label>{register ? 'Логін' : 'Логін або email'}<input name="login" required maxLength={register ? 50 : 100} autoComplete="username" /></label>
    {register && <label>Email<input name="email" type="email" required maxLength={100} autoComplete="email" /></label>}
    <label>Пароль<input name="password" type="password" required autoComplete={register ? 'new-password' : 'current-password'} /></label>
    {register && <><label>Повторіть пароль<input name="password_confirmation" type="password" required autoComplete="new-password" /></label><div className="form-row"><RegionField value={region} onChange={setRegion} /><ZoneField value={timezone} onChange={setTimezone} /></div></>}
    <ErrorMessage error={error} />{message && <p className="success" role="status">{message}</p>}<button className="primary wide" disabled={busy || Boolean(message)}>{busy ? 'Зачекайте…' : register ? 'Зареєструватися' : 'Увійти'} <span>↗</span></button></form>
    <p className="auth-links"><Link to={`${register ? '/login' : '/register'}?next=${encodeURIComponent(next)}`}>{register ? 'Уже є акаунт? Увійти' : 'Створити акаунт'}</Link>{!register && <Link to="/password-reset">Забули пароль?</Link>}</p>
  </div></main></div>;
}

function ResetRequest() {
  const [error, setError] = useState(null); const [sent, setSent] = useState(false); const [busy, setBusy] = useState(false);
  return <div className="standalone"><div className="auth-card"><Link className="brand" to="/">◷ chronos.</Link><h1>Відновити пароль</h1><form onSubmit={async (event) => { event.preventDefault(); setBusy(true); setError(null); try { await api('/auth/password-reset', { method: 'POST', body: Object.fromEntries(new FormData(event.currentTarget)) }); setSent(true); } catch (err) { setError(err); } finally { setBusy(false); } }}><label>Email<input name="email" type="email" required /></label><ErrorMessage error={error} />{sent && <p className="success">Якщо акаунт існує, лист для відновлення вже надісланий.</p>}<button className="primary wide" disabled={busy || sent}>Надіслати лист</button></form><Link to="/login">Повернутися до входу</Link></div></div>;
}

function TokenPage({ reset = false }) {
  const { token } = useParams(); const [error, setError] = useState(null); const [done, setDone] = useState(false); const [busy, setBusy] = useState(false);
  return <div className="standalone"><div className="auth-card"><Link className="brand" to="/">◷ chronos.</Link><h1>{reset ? 'Новий пароль' : 'Підтвердження пошти'}</h1>{done ? <><p className="success">{reset ? 'Пароль змінено.' : 'Пошту підтверджено.'}</p><Link className="primary" to="/login">Увійти</Link></> : <form onSubmit={async (event) => { event.preventDefault(); setBusy(true); setError(null); const body = Object.fromEntries(new FormData(event.currentTarget)); try { await api(`/auth/${reset ? 'password-reset' : 'register'}/${token}`, { method: 'POST', body }); setDone(true); } catch (err) { setError(err); } finally { setBusy(false); } }}>{reset && <><label>Новий пароль<input name="password" type="password" required autoComplete="new-password" /></label><label>Повторіть пароль<input name="password_confirmation" type="password" required autoComplete="new-password" /></label></>}<ErrorMessage error={error} /><button className="primary wide" disabled={busy}>{reset ? 'Змінити пароль' : 'Підтвердити пошту'}</button></form>}</div></div>;
}

function InvitationPage() {
  const { token } = useParams(); const { user } = useAuth(); const [data, setData] = useState(null); const [error, setError] = useState(null); const [busy, setBusy] = useState(false); const navigate = useNavigate();
  useEffect(() => { api(`/invitations/${token}`).then((r) => setData(r.data)).catch(setError); }, [token]);
  return <div className="standalone"><div className="auth-card"><Link className="brand" to="/">◷ chronos.</Link><h1>Тебе запрошено</h1><ErrorMessage error={error} />{data && <><p><b>{data.inviter}</b> запрошує до {data.kind === 'event' ? 'події' : 'календаря'}:</p><h2>{data.name}</h2><p className="muted">Запрошення для {data.email}</p>{user ? <><p>Ви увійшли як {user.email}</p><button className="primary wide" disabled={busy || user.email !== data.email} onClick={async () => { setBusy(true); try { const r = await api(`/invitations/${token}/accept`, { method: 'POST' }); navigate(r.data.event_id ? `/events/${r.data.event_id}` : data.permissions.every((p) => p === 'audit') ? `/calendars/${r.data.calendar_id}/audit` : '/'); } catch (err) { setError(err); } finally { setBusy(false); } }}>Прийняти запрошення</button></> : <Link className="primary" to={`/login?next=${encodeURIComponent(`/invitations/${token}`)}`}>Увійти або зареєструватися</Link>}</>}</div></div>;
}

function WorkspaceApp() {
  const { user, logout } = useAuth(); const [calendars, setCalendars] = useState([]); const [error, setError] = useState(null); const [modal, setModal] = useState(null); const [search, setSearch] = useState(''); const [revision, setRevision] = useState(0); const location = useLocation();
  const refresh = useCallback(async () => { try { const r = await api('/calendars'); setCalendars((previous) => JSON.stringify(previous) === JSON.stringify(r.data) ? previous : r.data); setError(null); setRevision((v) => v + 1); } catch (err) { setError(err); } }, []);
  useEffect(() => { void refresh(); const timer = setInterval(refresh, 5000); return () => clearInterval(timer); }, [refresh]);
  useEffect(() => { setModal(null); }, [location.pathname]);
  const close = () => { setModal(null); void refresh(); };
  return <Workspace.Provider value={{ calendars, refresh, revision, search, setModal }}><div className="app-shell"><aside className="sidebar"><Link className="brand" to="/">◷ chronos<span>.</span></Link><p className="tagline">Простір для твого часу</p><Link className="primary create-button" to="/events/new">＋ Створити подію</Link><div className="side-heading">МІЙ ПРОСТІР</div><Link className="nav-active" to="/">▦ Календар</Link><div className="side-heading">МОЇ КАЛЕНДАРІ<button className="icon" aria-label="Створити календар" onClick={() => setModal({ kind: 'calendar' })}>＋</button></div><div className="calendar-list">{calendars.map((calendar) => <div className="calendar-row" key={calendar.id}><label><input type="checkbox" checked={!calendar.preferences.hidden} disabled={calendar.is_main} style={{ accentColor: calendar.color }} onChange={async (event) => { const hidden = !event.target.checked; setCalendars((previous) => previous.map((item) => item.id === calendar.id ? { ...item, preferences: { ...item.preferences, hidden } } : item)); try { await api(`/calendars/${calendar.id}/preferences`, { method: 'PATCH', body: { hidden } }); await refresh(); } catch (err) { setError(err); await refresh(); } }} /><span title={calendar.name}>{calendar.name}</span></label><button className="icon" aria-label={`Налаштування ${calendar.name}`} onClick={() => setModal({ kind: 'calendar', calendar })}>⋯</button></div>)}</div><div className="sidebar-bottom"><Link to="/profile">⚙ Профіль і часовий пояс</Link><div className="profile"><span className="avatar">{user.login[0].toUpperCase()}</span><div><strong>{user.login}</strong><small>{user.region} · {user.timezone}</small></div><button className="icon" title="Вийти" aria-label="Вийти" onClick={async () => { try { await logout(); } catch (err) { setError(err); } }}>↪</button></div></div></aside><main className="main"><header className="topbar"><span>Мій простір <span className="slash">/</span> Календар</span><input className="search" aria-label="Пошук подій" placeholder="Пошук у відкритому періоді…" value={search} onChange={(event) => setSearch(event.target.value)} /><span className="user-badge">{user.login}</span></header><ErrorMessage error={error} /><div className="workspace"><Routes><Route path="/" element={<CalendarPage />} /><Route path="/events/new" element={<EventPage />} /><Route path="/events/:eventId" element={<EventPage />} /><Route path="/profile" element={<ProfilePage />} /><Route path="/calendars/:calendarId/access" element={<AccessPage />} /><Route path="/calendars/:calendarId/audit" element={<AuditPage />} /><Route path="*" element={<Navigate to="/" replace />} /></Routes></div></main>{modal && <Modal onClose={close}>{modal.kind === 'calendar' ? <CalendarSettings calendar={modal.calendar} onClose={close} /> : <EventForm eventId={modal.eventId} initial={modal.initial} onClose={close} />}</Modal>}</div></Workspace.Provider>;
}

function Modal({ children, onClose }) {
  const ref = useRef();
  useEffect(() => { ref.current.showModal(); }, []);
  return <dialog ref={ref} onCancel={onClose}><button className="close-button" aria-label="Закрити" onClick={onClose}>×</button>{children}</dialog>;
}

function CalendarSettings({ calendar, onClose }) {
  const { user } = useAuth(); const [error, setError] = useState(null); const [busy, setBusy] = useState(false); const [ownColor, setOwnColor] = useState(calendar?.preferences.event_color || '');
  const owner = !calendar || calendar.owner_id === user.id;
  return <><div className="eyebrow">ТВІЙ ПРОСТІР</div><h2>{calendar ? calendar.name : 'Новий календар'}</h2><form onSubmit={async (event) => { event.preventDefault(); setBusy(true); setError(null); const values = Object.fromEntries(new FormData(event.currentTarget)); try { if (owner) await api(`/calendars${calendar ? `/${calendar.id}` : ''}`, { method: calendar ? 'PATCH' : 'POST', body: { name: values.name, description: values.description, color: values.color } }); if (calendar) await api(`/calendars/${calendar.id}/preferences`, { method: 'PATCH', body: { event_color: ownColor || null } }); onClose(); } catch (err) { setError(err); } finally { setBusy(false); } }}>
    {owner && <><label>Назва<input name="name" required defaultValue={calendar?.name || ''} /></label><label>Опис<textarea name="description" defaultValue={calendar?.description || ''} rows="3" /></label><label>Базовий колір<input name="color" type="color" defaultValue={calendar?.color || '#446b5a'} /></label></>}
    {calendar && <><label>Колір створених мною подій<div className="inline"><input type="color" value={ownColor || calendar.color} onChange={(event) => setOwnColor(event.target.value)} /><button type="button" onClick={() => setOwnColor('')}>Колір календаря</button></div></label><p className="muted">Твій вибір кольору бачать усі учасники.</p></>}
    <ErrorMessage error={error} /><button className="primary" disabled={busy}>Зберегти</button></form>{calendar && <div className="settings-links"><Link to={`/calendars/${calendar.id}/access`} onClick={onClose}>Учасники та доступ ↗</Link>{owner && <Link to={`/calendars/${calendar.id}/audit`} onClick={onClose}>Журнал змін прав ↗</Link>}{owner && !calendar.is_main && <button className="danger" onClick={async () => { if (!confirm('Видалити календар разом з усіма його подіями?')) return; try { await api(`/calendars/${calendar.id}`, { method: 'DELETE' }); onClose(); } catch (err) { setError(err); } }}>Видалити календар</button>}</div>}</>;
}

function CalendarPage() {
  const { user } = useAuth(); const { calendars, revision, search, setModal } = useWorkspace(); const ref = useRef(); const [title, setTitle] = useState(''); const [view, setView] = useState(() => innerWidth < 700 ? 'timeGridDay' : 'timeGridWeek'); const [type, setType] = useState(''); const [holidaysShown, setHolidaysShown] = useState(true); const [warning, setWarning] = useState('');
  const loadEvents = useCallback(async (info, success, failure) => {
    try {
      const results = await Promise.allSettled(calendars.filter((item) => !item.preferences.hidden).map((calendar) => api(`/calendars/${calendar.id}/events?from=${encodeURIComponent(info.startStr)}&to=${encodeURIComponent(info.endStr)}`)));
      const entries = results.filter((r) => r.status === 'fulfilled').flatMap((r) => r.value.data);
      let warningText = results.some((r) => r.status === 'rejected') ? 'Частину календарів не вдалося оновити.' : '';
      let holidayEvents = [];
      if (holidaysShown) {
        const years = [...new Set([info.start.getUTCFullYear(), new Date(info.end.getTime() - 1).getUTCFullYear()])];
        const holidays = await Promise.allSettled(years.map((year) => api(`/holidays?year=${year}`)));
        holidayEvents = holidays.filter((r) => r.status === 'fulfilled').flatMap((r) => r.value.data).map((item) => ({ id: `holiday-${item.date}-${item.name}`, title: item.name, start: item.date, allDay: true, color: '#ac8952', textColor: eventTextColor('#ac8952'), display: 'block', editable: false, extendedProps: { holiday: true } }));
        if (holidays.some((r) => r.status === 'rejected')) warningText += ' Свята тимчасово недоступні.';
      }
      setWarning(warningText);
      const filtered = entries.filter((item) => (!type || item.type === type) && `${item.name} ${item.description}`.toLowerCase().includes(search.toLowerCase()));
      success([...filtered.map((item) => ({ id: item.id, title: `${item.completed ? '✓ ' : ''}${types[item.type]} · ${item.name}`, start: item[timeField(item.type)], end: item.end_at, display: 'block', textColor: eventTextColor(item.effective_color), backgroundColor: item.effective_color, borderColor: item.effective_color, editable: item.can_edit, durationEditable: item.type === 'arrangement', classNames: item.completed ? ['completed-event'] : [], extendedProps: { record: item } })), ...holidayEvents.filter((item) => !search || item.title.toLowerCase().includes(search.toLowerCase()))]);
    } catch (err) { failure(err); setWarning(err.message); }
  }, [calendars, holidaysShown, type, search]);
  useEffect(() => { ref.current?.getApi().refetchEvents(); }, [revision]);
  const changeView = (value) => { ref.current.getApi().changeView(value); setView(value); };
  useEffect(() => {
    const media = matchMedia('(max-width: 700px)');
    const adapt = () => {
      const current = ref.current?.getApi().view.type;
      if (media.matches && current === 'timeGridWeek') changeView('timeGridDay');
      else if (!media.matches && current === 'timeGridDay') changeView('timeGridWeek');
    };
    adapt(); media.addEventListener('change', adapt);
    return () => media.removeEventListener('change', adapt);
  }, []);
  async function move(info) {
    const record = info.event.extendedProps.record;
    const body = record.type === 'arrangement' ? { start_at: info.event.start.toISOString(), end_at: info.event.end.toISOString() } : { [timeField(record.type)]: info.event.start.toISOString() };
    try { await api(`/events/${record.id}`, { method: 'PATCH', body }); } catch (err) { info.revert(); setWarning(err.message); }
  }
  return <><div className="intro"><div><div className="eyebrow">МЕНШЕ ХАОСУ, БІЛЬШЕ ПРОСТОРУ</div><h1>Твій час. Твій ритм.</h1><p>Усе важливе в одному місці.</p></div><div className="today-card"><span>{DateTime.now().setZone(user.timezone).setLocale('uk').toFormat('ccc')}</span><strong>{DateTime.now().setZone(user.timezone).day}</strong><span>{DateTime.now().setZone(user.timezone).setLocale('uk').toFormat('LLLL')}</span></div></div><div className="calendar-card"><div className="calendar-toolbar"><div className="date-navigation"><h2>{title}</h2><button aria-label="Попередній період" onClick={() => ref.current.getApi().prev()}>‹</button><button aria-label="Наступний період" onClick={() => ref.current.getApi().next()}>›</button><button onClick={() => ref.current.getApi().today()}>Сьогодні</button></div><div className="view-switch">{[['dayGridMonth', 'Місяць'], ['timeGridWeek', 'Тиждень'], ['timeGridDay', 'День'], ['multiMonthYear', 'Рік']].map(([value, label]) => <button key={value} className={view === value ? 'active' : ''} onClick={() => changeView(value)}>{label}</button>)}</div></div><div className="filter-bar"><select aria-label="Тип подій" value={type} onChange={(event) => setType(event.target.value)}><option value="">Усі типи подій</option>{Object.entries(types).map(([key, value]) => <option value={key} key={key}>{value}</option>)}</select><label className="check-label"><input type="checkbox" checked={holidaysShown} onChange={(event) => setHolidaysShown(event.target.checked)} /> Свята {user.region}</label><span>{user.timezone}</span></div>{warning && <p className="warning" role="status">{warning}</p>}<FullCalendar ref={ref} plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin, multiMonthPlugin, luxonPlugin]} initialView={view} defaultTimedEventDuration="00:15:00" timeZone={user.timezone} locale={ukLocale} firstDay={1} weekNumbers nowIndicator headerToolbar={false} height={Math.max(550, innerHeight - (innerWidth < 700 ? 430 : 300))} slotMinTime="00:00:00" slotMaxTime="24:00:00" scrollTime="08:00:00" editable eventDurationEditable slotEventOverlap={false} eventMinHeight={32} allDaySlot eventDidMount={(info) => { info.el.title = info.event.title; }} events={loadEvents} datesSet={(info) => setTitle(info.view.title)} dateClick={(info) => { const date = info.allDay ? DateTime.fromISO(info.dateStr, { zone: user.timezone }).set({ hour: 10 }).toISO() : info.date.toISOString(); setModal({ kind: 'event', initial: date }); }} eventClick={(info) => { if (info.event.extendedProps.holiday) { setWarning(`${info.event.startStr}: ${info.event.title}`); return; } setModal({ kind: 'event', eventId: info.event.id }); }} eventDrop={move} eventResize={move} eventTimeFormat={{ hour: '2-digit', minute: '2-digit', hour12: false }} /><footer className="calendar-footer">Натисни на вільний час, щоб додати подію. Зміни спільних календарів оновлюються автоматично.</footer></div></>;
}

function EventPage() {
  const { eventId } = useParams(); const navigate = useNavigate(); const { refresh } = useWorkspace();
  return <div className="panel event-page"><EventForm key={eventId || 'new'} eventId={eventId} onClose={() => { void refresh(); navigate('/'); }} /></div>;
}

function EventForm({ eventId, initial, onClose }) {
  const { user } = useAuth(); const { calendars } = useWorkspace(); const [record, setRecord] = useState(null); const [calendarId, setCalendarId] = useState(''); const [type, setType] = useState('arrangement'); const [members, setMembers] = useState([]); const [error, setError] = useState(null); const [busy, setBusy] = useState(false); const [loaded, setLoaded] = useState(!eventId); const [invite, setInvite] = useState(''); const [message, setMessage] = useState('');
  const available = calendars.filter((item) => item.can_edit);
  const calendar = calendars.find((item) => item.id === calendarId);
  const owner = calendar?.owner_id === user.id;
  const canEdit = record ? record.can_edit : Boolean(calendar?.can_edit);
  const start = DateTime.fromISO(initial || DateTime.now().plus({ minutes: 30 }).toISO()).setZone(user.timezone);
  useEffect(() => { if (!eventId && !calendarId && available.length) setCalendarId(available[0].id); }, [calendars]);
  useEffect(() => { if (!eventId) return; api(`/events/${eventId}`).then((r) => { setRecord(r.data); setCalendarId(r.data.calendar_id); setType(r.data.type); setLoaded(true); }).catch(setError); }, [eventId]);
  useEffect(() => { if (!calendarId || (record && !record.can_edit)) return; api(`/calendars/${calendarId}/members`).then((r) => setMembers(r.data.filter((item) => item.is_owner || item.permissions.includes('read') || item.permissions.includes('edit')))).catch(() => setMembers([])); }, [calendarId, record]);
  const toInput = (value) => value ? DateTime.fromISO(value).setZone(user.timezone).toFormat("yyyy-MM-dd'T'HH:mm") : '';
  if (!loaded) return <><h2>Подія</h2><ErrorMessage error={error} /><p>Завантаження…</p></>;
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError(null);
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    const body = { name: fields.name, description: fields.description, color: fields.use_color === 'on' ? fields.color : null };
    if (!record) body.type = type;
    const field = timeField(type);
    body[field] = DateTime.fromISO(fields[field], { zone: user.timezone }).toUTC().toISO();
    if (type === 'arrangement') body.end_at = DateTime.fromISO(fields.end_at, { zone: user.timezone }).toUTC().toISO();
    if (type === 'task') body.completed = fields.completed === 'on';
    if (owner) body.responsible_id = fields.responsible_id || null;
    try { await api(record ? `/events/${record.id}` : `/calendars/${calendarId}/events`, { method: record ? 'PATCH' : 'POST', body }); onClose(); } catch (err) { setError(err); } finally { setBusy(false); }
  }
  return <><div className="eyebrow">ТВІЙ ПЛАН</div><h2>{record ? record.name : 'Нова подія'}</h2><p className="muted">Час: {user.timezone}{record && !canEdit ? ' · лише перегляд' : ''}</p><form onSubmit={submit}><fieldset disabled={!canEdit || busy}><label>Календар<select aria-label="Календар" required disabled={Boolean(record)} value={calendarId} onChange={(event) => setCalendarId(event.target.value)}><option value="">Оберіть календар</option>{(record ? calendars : available).map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}{record && !calendar && <option value={calendarId}>Подія за запрошенням</option>}</select></label><div className="form-row"><label>Тип<select aria-label="Тип" disabled={Boolean(record)} value={type} onChange={(event) => setType(event.target.value)}>{Object.entries(types).map(([key, value]) => <option key={key} value={key}>{value}</option>)}</select></label><label>Назва<input name="name" required defaultValue={record?.name || ''} /></label></div><div className="form-row" key={type}><label>{type === 'arrangement' ? 'Початок' : type === 'reminder' ? 'Коли нагадати' : 'Дедлайн'}<input name={timeField(type)} type="datetime-local" required defaultValue={record ? toInput(record[timeField(type)]) : start.toFormat("yyyy-MM-dd'T'HH:mm")} /></label>{type === 'arrangement' && <label>Завершення<input name="end_at" type="datetime-local" required defaultValue={record ? toInput(record.end_at) : start.plus({ minutes: 30 }).toFormat("yyyy-MM-dd'T'HH:mm")} /></label>}</div><label>Опис<textarea name="description" rows="3" defaultValue={record?.description || ''} /></label><label>Відповідальний<select aria-label="Відповідальний" name="responsible_id" disabled={!owner} defaultValue={record ? record.responsible_id || '' : user.id}><option value="">Не призначено</option>{members.map((item) => <option key={item.id} value={item.id}>{item.login}</option>)}{!members.some((item) => item.id === (record?.responsible_id || user.id)) && <option value={record?.responsible_id || user.id}>{record?.responsible_id ? 'Учасник' : user.login}</option>}</select></label><p className="muted">Лист надійде відповідальному в зазначений час. Призначає власник календаря.</p><div className="inline"><label className="check-label"><input type="checkbox" name="use_color" defaultChecked={Boolean(record?.color)} /> Власний колір події</label><input aria-label="Колір події" name="color" type="color" defaultValue={record?.color || calendar?.color || '#446b5a'} /></div>{type === 'task' && <label className="check-label"><input name="completed" type="checkbox" defaultChecked={record?.completed || false} /> Завдання виконано</label>}</fieldset><ErrorMessage error={error} /><div className="dialog-footer">{record && canEdit && <button className="danger" type="button" disabled={busy} onClick={async () => { if (!confirm('Видалити цю подію?')) return; setBusy(true); try { await api(`/events/${record.id}`, { method: 'DELETE' }); onClose(); } catch (err) { setError(err); setBusy(false); } }}>Видалити</button>}{canEdit && <button className="primary" disabled={busy}>{busy ? 'Збереження…' : 'Зберегти подію ↗'}</button>}</div></form>{record && canEdit && <form className="subform" onSubmit={async (event) => { event.preventDefault(); setError(null); try { await api(`/events/${record.id}/invitations`, { method: 'POST', body: { email: invite } }); setMessage('Запрошення надіслано'); setInvite(''); } catch (err) { setError(err); } }}><h3>Запросити до події</h3><div className="inline"><input aria-label="Email запрошеного" type="email" required value={invite} onChange={(event) => setInvite(event.target.value)} placeholder="email@example.com" /><button>Надіслати</button></div>{message && <p className="success">{message}</p>}</form>}</>;
}

function ProfilePage() {
  const { user, reload } = useAuth(); const [region, setRegion] = useState(user.region); const [timezone, setTimezone] = useState(user.timezone); const [error, setError] = useState(null); const [message, setMessage] = useState('');
  return <div className="panel narrow"><div className="eyebrow">ОСОБИСТІ НАЛАШТУВАННЯ</div><h1>Твій профіль</h1><p>{user.login} · {user.email}</p><form onSubmit={async (event) => { event.preventDefault(); setError(null); try { await api('/users/me', { method: 'PATCH', body: { region, timezone } }); await reload(); setMessage('Зміни збережено'); } catch (err) { setError(err); } }}><RegionField value={region} onChange={setRegion} /><ZoneField value={timezone} onChange={setTimezone} /><ErrorMessage error={error} />{message && <p className="success">{message}</p>}<button className="primary">Зберегти</button></form><p className="muted">Зміна часового поясу змінює відображення, а не момент початку подій.</p><Link to="/password-reset">Змінити пароль через пошту ↗</Link></div>;
}

function AccessPage() {
  const { calendarId } = useParams(); const { user } = useAuth(); const { calendars, refresh } = useWorkspace(); const [members, setMembers] = useState([]); const [error, setError] = useState(null); const [email, setEmail] = useState(''); const [permissions, setPermissions] = useState(['read']); const [message, setMessage] = useState('');
  const calendar = calendars.find((item) => item.id === calendarId); const owner = calendar?.owner_id === user.id;
  const load = useCallback(() => api(`/calendars/${calendarId}/members`).then((r) => setMembers(r.data)).catch(setError), [calendarId]);
  useEffect(() => { void load(); }, [load]);
  function boxes(values, change) { return <div className="permission-boxes">{Object.entries(permissionNames).map(([key, label]) => <label className="check-label" key={key}><input type="checkbox" checked={values.includes(key)} onChange={(event) => change(event.target.checked ? [...values, key] : values.filter((value) => value !== key))} />{label}</label>)}</div>; }
  return <div className="panel"><div className="eyebrow">СПІЛЬНИЙ ПРОСТІР</div><h1>{calendar?.name || 'Календар'}: учасники</h1><ErrorMessage error={error} />{message && <p className="success">{message}</p>}<div className="member-list">{members.map((member) => <div className="member" key={member.id}><div><strong>{member.login}</strong><small>{member.email}</small>{member.is_owner && <span className="badge">Власник</span>}</div>{owner && !member.is_owner ? <div>{boxes(member.permissions, async (next) => { setMembers((previous) => previous.map((item) => item.id === member.id ? { ...item, permissions: next } : item)); try { await api(`/calendars/${calendarId}/members/${member.id}/permissions`, { method: 'PUT', body: { permissions: next } }); await load(); await refresh(); } catch (err) { setError(err); } })}<button className="danger" onClick={async () => { if (!confirm(`Відкликати доступ ${member.login}?`)) return; try { await api(`/calendars/${calendarId}/members/${member.id}`, { method: 'DELETE' }); await load(); await refresh(); } catch (err) { setError(err); } }}>Відкликати весь доступ</button></div> : <span className="muted">{member.permissions.map((p) => permissionNames[p]).join(', ')}</span>}</div>)}</div>{owner && <form className="subform" onSubmit={async (event) => { event.preventDefault(); setError(null); try { await api(`/calendars/${calendarId}/invitations`, { method: 'POST', body: { email, permissions } }); setMessage('Запрошення надіслано поштою'); setEmail(''); } catch (err) { setError(err); } }}><h2>Запросити учасника</h2><label>Email<input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} /></label>{boxes(permissions, setPermissions)}<button className="primary" disabled={!permissions.length}>Надіслати запрошення</button><p><Link to={`/calendars/${calendarId}/audit`}>Переглянути журнал змін прав ↗</Link></p></form>}</div>;
}

function AuditPage() {
  const { calendarId } = useParams(); const [data, setData] = useState(null); const [page, setPage] = useState(1); const [error, setError] = useState(null);
  useEffect(() => { api(`/calendars/${calendarId}/audit-log?page=${page}&limit=20`).then(setData).catch(setError); }, [calendarId, page]);
  return <div className="panel"><div className="eyebrow">ІСТОРІЯ ДОСТУПУ</div><h1>Журнал змін прав</h1><p className="muted">Хто, кому й коли надав або відкликав доступ.</p><ErrorMessage error={error} />{data && <><div className="table-wrap"><table><thead><tr><th>Коли</th><th>Хто</th><th>Кому</th><th>Було</th><th>Стало</th></tr></thead><tbody>{data.data.map((item) => <tr key={item.id}><td>{new Date(item.created_at).toLocaleString('uk-UA')}</td><td>{item.actor?.login || 'Видалений користувач'}</td><td>{item.target_user?.login || 'Видалений користувач'}</td><td>{item.old_permissions.map((p) => permissionNames[p]).join(', ') || 'Немає'}</td><td>{item.new_permissions.map((p) => permissionNames[p]).join(', ') || 'Немає'}</td></tr>)}</tbody></table>{!data.data.length && <p>Змін доступу ще немає.</p>}</div><div className="inline"><button disabled={page <= 1} onClick={() => setPage(page - 1)}>Назад</button><span>{page}</span><button disabled={page * 20 >= data.total} onClick={() => setPage(page + 1)}>Далі</button></div></>}</div>;
}
