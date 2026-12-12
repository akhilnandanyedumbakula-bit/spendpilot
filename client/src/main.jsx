import React, { useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  LayoutDashboard, FileText, WalletCards, ChartNoAxesCombined, ReceiptText,
  CalendarDays, ShieldCheck, Settings, Search, Bell, ChevronDown, Menu,
  Car, Coffee, Ellipsis, Eye, SlidersHorizontal, Check, X, Plus, HelpCircle, Users
} from 'lucide-react';
import './style.css';

const API = (import.meta.env.VITE_API_URL || 'http://localhost:3001').replace(/\/$/, '');

const navItems = [
  ['Dashboard', LayoutDashboard], ['My Requests', FileText], ['All Requests', ReceiptText],
  ['Mileage', Car], ['Expenses', WalletCards], ['Approvals', ShieldCheck],
  ['Reports', ChartNoAxesCombined], ['Policy & Rules', ShieldCheck], ['Settings', Settings]
];

function initials(name) {
  return name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase();
}

function App() {
  const [rows, setRows] = useState(fallbackRows);
  const [query, setQuery] = useState('');
  const [mobileNav, setMobileNav] = useState(false);
  const [activeNav, setActiveNav] = useState('Dashboard');
  const [showForm, setShowForm] = useState(false);
  const [selectedRequest, setSelectedRequest] = useState(null);
  const [form, setForm] = useState({ employee: 'Akhil Nandan', department: 'IT', category: 'General', description: '', amount: '', currency: 'INR', date: new Date().toISOString().slice(0, 10), paymentMethod: 'Card', receiptUrl: '' });
  const [editing, setEditing] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [statusFilter, setStatusFilter] = useState('All');
  const [departmentFilter, setDepartmentFilter] = useState('All');
  const [dateFilter, setDateFilter] = useState('All');
  const [theme, setTheme] = useState(() => localStorage.getItem('spendpilot-theme') || 'light');
  const [loading, setLoading] = useState(true);
  const [toast, setToast] = useState(null);
  const [profileMenu, setProfileMenu] = useState(false);

  const fallbackRows = [
    { _id: 'demo-001', displayId: 'SP-2024-1001', employee: 'Akhil Nandan', department: 'IT', category: 'Software', type: 'Expense', date: 'Dec 11, 2026', rawDate: '2026-12-11', amount: 8000, currency: 'INR', status: 'Pending', description: 'Software subscription', paymentMethod: 'Card', receiptUrl: '' },
    { _id: 'demo-002', displayId: 'SP-2024-1002', employee: 'Priya Sharma', department: 'Marketing', category: 'Campaign', type: 'Expense', date: 'Dec 10, 2026', rawDate: '2026-12-10', amount: 12500, currency: 'INR', status: 'Approved', description: 'Campaign materials', paymentMethod: 'Bank Transfer', receiptUrl: '' },
    { _id: 'demo-003', displayId: 'SP-2024-1003', employee: 'Rahul Kumar', department: 'Sales', category: 'Travel', type: 'Mileage', date: 'Dec 09, 2026', rawDate: '2026-12-09', amount: 4200, currency: 'INR', status: 'Pending', description: 'Client travel', paymentMethod: 'UPI', receiptUrl: '' }
  ];

  async function load() {
    setLoading(true);
    try {
      const response = await fetch(`${API}/api/expenses`);
      if (!response.ok) throw new Error('Unable to load expenses');
      const payload = await response.json();
      const data = Array.isArray(payload) ? payload : payload.items || [];
      const mapped = data.map((x, i) => ({
        _id: x._id || x.id || `SP-${i + 1}`, displayId: x.expenseId || x.requestId || x._id || `SP-${i + 1}`,
        employee: x.employee || 'Unknown employee', department: x.department || 'General', category: x.category || 'General',
        type: x.category === 'Travel' || x.department === 'Sales' ? 'Mileage' : 'Expense',
        date: x.date ? new Date(`${x.date}T00:00:00`).toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }) : 'N/A',
        rawDate: x.date || '', amount: Number(x.amount || 0), currency: x.currency || 'INR',
        status: x.status || 'Pending', description: x.description || x.purpose || '', paymentMethod: x.paymentMethod || 'Card', receiptUrl: x.receiptUrl || ''
      }));
      setRows(mapped.length ? mapped : fallbackRows);
      setSelectedRequest(current => {
        const choices = mapped.length ? mapped : fallbackRows;
        return choices.find(row => row._id === current?._id) || choices.find(row => row.status === 'Pending') || choices[0] || null;
      });
    } catch (error) {
      setRows(fallbackRows);
      setSelectedRequest(current => fallbackRows.find(row => row._id === current?._id) || fallbackRows.find(row => row.status === 'Pending') || fallbackRows[0]);
      setToast({ type: 'error', message: error.message });
    } finally { setLoading(false); }
  }

  useEffect(() => {
    load();
    const refresh = () => load();
    window.addEventListener('focus', refresh);
    return () => window.removeEventListener('focus', refresh);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    localStorage.setItem('spendpilot-theme', theme);
  }, [theme]);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!selectedRequest) {
      const firstPending = rows.find(row => row.status === 'Pending') || rows[0];
      if (firstPending) setSelectedRequest(firstPending);
    }
  }, [rows, selectedRequest]);

  async function updateStatus(id, status) {
    if (!id) return;
    try {
      const endpoint = status === 'Approved' ? 'approve' : 'reject';
      const response = await fetch(`${API}/api/expenses/${id}/${endpoint}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'x-user-role': 'finance', 'x-user-name': 'Akhil Nandan' }
      });
      if (!response.ok) { const error = await response.json(); throw new Error(error.error || 'Approval update failed'); }
      const updated = await response.json();
      setRows(current => current.map(row => row._id === id ? { ...row, status: updated.status } : row));
      setSelectedRequest(current => current?._id === id ? { ...current, status: updated.status } : current);
      setToast({ type: 'success', message: `Expense ${status.toLowerCase()} successfully.` });
      await load();
    } catch (error) { setToast({ type: 'error', message: error.message }); }
  }

  const filtered = useMemo(() => rows.filter(row => {
      const matchesSearch = [row.displayId, row.employee, row.department, row.category, row.description, row.status].join(' ').toLowerCase().includes(query.toLowerCase());
      const matchesStatus = statusFilter === 'All' || row.status === statusFilter;
      const matchesDepartment = departmentFilter === 'All' || row.department === departmentFilter;
      const matchesDate = dateFilter === 'All' || (row.rawDate && row.rawDate.slice(0, 7) === dateFilter);
      return matchesSearch && matchesStatus && matchesDepartment && matchesDate;
    }), [rows, query, statusFilter, departmentFilter, dateFilter]);

  const pending = rows.filter(row => row.status === 'Pending').length;
  const approved = rows.filter(row => row.status === 'Approved').length;
  const rejected = rows.filter(row => row.status === 'Rejected').length;
  const total = rows.reduce((sum, row) => sum + Number(row.amount || 0), 0);
  const pageRows = activeNav === 'My Requests'
    ? rows.filter(row => row.employee === 'Akhil Nandan')
    : activeNav === 'Mileage'
      ? rows.filter(row => row.type === 'Mileage')
      : activeNav === 'Expenses'
        ? rows.filter(row => row.type === 'Expense')
        : activeNav === 'Approvals'
          ? rows.filter(row => row.status === 'Pending' || row.status === 'In Review')
          : rows;

  async function handleSubmit(e) {
    e.preventDefault();
    const newRow = { ...form, amount: Number(form.amount), date: 'May 15, 2024', status: 'Pending', _id: `REQ-2024-${1056 - rows.length}` };
    setRows(current => [newRow, ...current]);
    setForm({ employee: 'Akhil Nandan', department: 'IT', amount: '', purpose: '' });
    setShowForm(false);
    try {
      await fetch(`${API}/api/expenses`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(newRow) });
    } catch (_) {}
  }

  async function createRequest(event) {
    event.preventDefault();
    try {
      const payload = { ...form, amount: Number(form.amount) };
      const response = await fetch(`${API}/api/expenses${editing ? `/${editing._id}` : ''}`, {
        method: editing ? 'PATCH' : 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload)
      });
      if (!response.ok) { const error = await response.json(); throw new Error(error.error || 'Unable to save expense'); }
      setShowForm(false); setEditing(null);
      setForm({ employee: 'Akhil Nandan', department: 'IT', category: 'General', description: '', amount: '', currency: 'INR', date: new Date().toISOString().slice(0, 10), paymentMethod: 'Card', receiptUrl: '' });
      setToast({ type: 'success', message: editing ? 'Expense updated successfully.' : 'Expense request created.' });
      await load();
    } catch (error) { setToast({ type: 'error', message: error.message }); }
  }

  function openEdit(row) {
    setEditing(row);
    setForm({ employee: row.employee, department: row.department, category: row.category || 'General', description: row.description || '', amount: String(row.amount), currency: row.currency || 'INR', date: row.rawDate || new Date().toISOString().slice(0,10), paymentMethod: row.paymentMethod || 'Card', receiptUrl: row.receiptUrl || '' });
    setShowForm(true);
  }

  async function deleteExpense(row) {
    if (!window.confirm(`Delete ${row.displayId || row._id}?`)) return;
    try {
      const response = await fetch(`${API}/api/expenses/${row._id}`, { method: 'DELETE', headers: { 'x-user-role': 'admin' } });
      if (!response.ok) throw new Error('Unable to delete expense');
      setToast({ type: 'success', message: 'Expense deleted successfully.' });
      await load();
    } catch (error) { setToast({ type: 'error', message: error.message }); }
  }

  return (
    <div className="expensely-app">
      <aside className={`expensely-sidebar ${mobileNav ? 'is-open' : ''}`}>
        <div className="expensely-brand">
          <div className="expensely-logo"><span></span></div>
          <strong>SpendPilot</strong>
        </div>

        <nav className="expensely-nav">
          {navItems.map(([label, Icon]) => (
            <button key={label} className={activeNav === label ? 'active' : ''} onClick={() => { setActiveNav(label); setMobileNav(false); }}>
              <Icon size={16} strokeWidth={1.8} />
              <span>{label}</span>
            </button>
          ))}
        </nav>

        <div className="expensely-help">
          <div className="help-illustration">
            <div className="help-phone"></div>
            <div className="help-person"></div>
          </div>
          <b>Need Help?</b>
          <p>Check our help docs or<br/>contact support.</p>
          <button>Visit Help Center</button>
        </div>
      </aside>

      <main className="expensely-main">
        <header className="expensely-header">
          <button className="expensely-menu" onClick={() => setMobileNav(!mobileNav)}><Menu size={20}/></button>
          <div>
            <h1>{activeNav === 'Dashboard' ? 'Expense Approval Dashboard' : activeNav}</h1>
            <p>{activeNav === 'Dashboard' ? 'Welcome back, Akhil Nandan 👋' : `${activeNav} workspace`}</p>
          </div>
          <div className="header-tools">
            <button className="new-request-button" onClick={() => setShowForm(true)}><Plus size={15}/> New Request</button>
            <div className="expensely-search">
              <Search size={16}/>
              <input placeholder="Search for requests, employees, or departments..." value={query} onChange={e => setQuery(e.target.value)} />
            </div>
            <button className="theme-toggle" onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')} title="Toggle theme">{theme === 'light' ? '☾' : '☀'}</button>
            <button className="notification" onClick={() => setToast({ type: 'success', message: `${pending} expense requests await review.` })}><Bell size={18}/><span>{pending}</span></button>
            <button className={`profile-block ${profileMenu ? 'profile-open' : ''}`} type="button" aria-expanded={profileMenu} onClick={() => setProfileMenu(!profileMenu)}>
              <div className="avatar-photo">AN</div>
              <div><b>Akhil Nandan</b><small>Finance Manager</small></div>
              <ChevronDown size={14}/>
            </button>
            {profileMenu && (
              <div className="profile-dropdown">
                <button onClick={() => {setActiveNav('Settings');setProfileMenu(false);}}><Settings size={14}/><span>Account settings</span></button>
                <button onClick={() => {setTheme(theme === 'light' ? 'dark' : 'light');setProfileMenu(false);}}>{theme === 'light' ? '☾' : '☀'}<span>{theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}</span></button>
                <button onClick={() => {setToast({type:'success',message:'You are signed in as Akhil Nandan.'});setProfileMenu(false);}}><ShieldCheck size={14}/><span>View permissions</span></button>
              </div>
            )}
          </div>
        </header>

        <div className="expensely-content">
          {activeNav !== 'Dashboard' ? (
            <section className="section-page">
              <div className="section-page-head"><div><h2>{activeNav}</h2><p>Manage and review {activeNav.toLowerCase()} information.</p></div><button onClick={() => setShowForm(true)}><Plus size={14}/> New Request</button></div>
              {(activeNav === 'Policy & Rules' || activeNav === 'Settings') ? (
                <div className="section-cards">
                  <article><ShieldCheck size={20}/><div><h3>{activeNav === 'Settings' ? 'Workspace Settings' : 'Expense Policy'}</h3><p>{activeNav === 'Settings' ? 'Configure notifications, users, departments and approval preferences.' : 'Review spending limits, required receipts and approval rules.'}</p></div></article>
                  <article><Bell size={20}/><div><h3>Notifications</h3><p>Approval and submission alerts are currently enabled.</p></div></article>
                  <article><Users size={20}/><div><h3>Team Access</h3><p>Employees and managers have workspace access.</p></div></article>
                </div>
              ) : (
                <div className="approval-table-card section-table"><div className="table-heading"><h2>{activeNav} ({pageRows.length})</h2><div className="table-filters"><select value={statusFilter} onChange={event => setStatusFilter(event.target.value)}><option>All</option><option>Pending</option><option>In Review</option><option>Approved</option><option>Rejected</option></select><select value={departmentFilter} onChange={event => setDepartmentFilter(event.target.value)}><option>All</option>{[...new Set(rows.map(row => row.department))].map(department => <option key={department}>{department}</option>)}</select><input type="month" value={dateFilter === 'All' ? '' : dateFilter} onChange={event => setDateFilter(event.target.value || 'All')} aria-label="Filter month"/><button className="filter-icon" onClick={() => {setStatusFilter('All');setDepartmentFilter('All');setDateFilter('All');setQuery('');}}><SlidersHorizontal size={14}/></button></div></div><div className="table-scroll"><table><thead><tr><th>Request ID</th><th>Employee</th><th>Type</th><th>Date</th><th>Amount</th><th>Status</th></tr></thead>
                  <tbody>{pageRows.filter(row => [row._id,row.employee,row.department,row.type,row.status].join(' ').toLowerCase().includes(query.toLowerCase())).map((row,i)=><tr key={row._id||i}><td className="request-id">{row.displayId||row._id}</td><td><div className="employee-cell"><div className={`employee-avatar avatar-${i%5}`}>{initials(row.employee)}</div><b>{row.employee}</b></div></td><td>{row.type}</td><td>{row.date}</td><td>{row.currency || 'INR'} {Number(row.amount).toLocaleString()}</td><td><span className="badge-status">{row.status}</span></td></tr>)}</tbody></table>{pageRows.length===0&&<div className="empty-page">No requests found in this section.</div>}</div></div>
              )}
            </section>
          ) : (
            <>
          <section className="metrics-grid">
            <article className="metric-card"><div className="metric-icon teal"><ReceiptText size={18}/></div><div><span>Pending Approvals</span><strong>{pending}</strong><small><b>Live</b> awaiting approval</small></div></article>
            <article className="metric-card"><div className="metric-icon blue"><WalletCards size={18}/></div><div><span>Total Requests</span><strong>{rows.length}</strong><small><b>Live</b> in this workspace</small></div></article>
            <article className="metric-card"><div className="metric-icon green"><Check size={18}/></div><div><span>Total Amount</span><strong>${total.toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</strong><small><b>Live</b> request total</small></div></article>
            <article className="metric-card"><div className="metric-icon lime"><WalletCards size={18}/></div><div><span>Approved Amount</span><strong>${rows.filter(row => row.status === 'Approved').reduce((sum,row) => sum + row.amount, 0).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</strong><small><b>Live</b> approved total</small></div></article>
            <article className="metric-card"><div className="metric-icon red"><X size={18}/></div><div><span>Rejected Amount</span><strong>${rows.filter(row => row.status === 'Rejected').reduce((sum,row) => sum + row.amount, 0).toLocaleString('en-US', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</strong><small className="negative"><b>Live</b> rejected total</small></div></article>
          </section>

          <section className="analytics-grid">
            <article className="chart-card">
              <div className="card-heading"><h2>Expense Overview</h2><button>This Month <ChevronDown size={13}/></button></div>
              <div className="line-chart">
                <div className="y-labels"><span>$40K</span><span>$30K</span><span>$20K</span><span>$10K</span><span>$0</span></div>
                <div className="plot">
                  <div className="grid-lines"><i/><i/><i/><i/><i/></div>
                  <svg viewBox="0 0 600 178" preserveAspectRatio="none" aria-label="Expense trend">
                    <defs><linearGradient id="area" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3abf91" stopOpacity=".18"/><stop offset="1" stopColor="#3abf91" stopOpacity="0"/></linearGradient></defs>
                    <path d="M0,145 C45,125 65,125 95,137 C125,149 145,95 175,101 C205,107 220,78 250,97 C280,116 300,120 330,110 C360,100 380,111 410,98 C440,85 470,78 500,82 C530,86 545,57 600,70 L600,178 L0,178 Z" fill="url(#area)"/>
                    <path d="M0,145 C45,125 65,125 95,137 C125,149 145,95 175,101 C205,107 220,78 250,97 C280,116 300,120 330,110 C360,100 380,111 410,98 C440,85 470,78 500,82 C530,86 545,57 600,70" fill="none" stroke="#31b989" strokeWidth="3"/>
                    {[ [95,137],[175,101],[250,97],[330,110],[410,98],[500,82],[600,70] ].map(([cx,cy]) => <circle key={cx} cx={cx} cy={cy} r="4" fill="#fff" stroke="#31b989" strokeWidth="2"/>)}
                  </svg>
                  <div className="chart-tooltip"><span>May 15, 2024</span><b>$18,750.00</b></div>
                  <div className="x-labels"><span>May 01</span><span>May 08</span><span>May 15</span><span>May 22</span><span>May 29</span></div>
                </div>
              </div>
            </article>

            <article className="status-card">
              <h2>Requests by Status</h2>
              <div className="status-content">
                <div className="donut"><div><strong>{rows.length}</strong><span>Total</span></div></div>
                <div className="legend">
                  <div><i className="pending"></i><span>Pending</span><b>{pending} ({rows.length ? Math.round(pending / rows.length * 100) : 0}%)</b></div>
                  <div><i className="review"></i><span>In Review</span><b>{rows.filter(row => row.status === 'In Review').length} ({rows.length ? Math.round(rows.filter(row => row.status === 'In Review').length / rows.length * 100) : 0}%)</b></div>
                  <div><i className="approved"></i><span>Approved</span><b>{approved} ({rows.length ? Math.round(approved / rows.length * 100) : 0}%)</b></div>
                  <div><i className="rejected"></i><span>Rejected</span><b>{rejected} ({rows.length ? Math.round(rejected / rows.length * 100) : 0}%)</b></div>
                </div>
              </div>
            </article>

            <article className="recent-card">
              <div className="card-heading"><h2>Recent Requests</h2><button className="view-all" onClick={() => setActiveNav('All Requests')}>View All</button></div>
              {rows.length === 0 ? <div className="recent-empty">No recent requests yet</div> : rows.slice(0,4).map((row, i) => (
                <div className="recent-row" key={row._id || i}>
                  <div className={`recent-avatar avatar-${i}`}>{initials(row.employee)}</div>
                  <div className="recent-main"><b>{row.displayId}</b><span><i></i>{row.status}</span></div>
                  <div className="recent-side"><b>{row.employee}</b><span>{row.department}</span></div>
                </div>
              ))}
            </article>
          </section>

          <section className="approval-table-card">
            <div className="table-heading">
              <h2>Pending Approvals</h2>
              <div className="table-filters"><button>All Types <ChevronDown size={12}/></button><button>All Departments <ChevronDown size={12}/></button><button className="filter-icon"><SlidersHorizontal size={14}/></button></div>
            </div>
            <div className="table-scroll">
              <table>
                <thead><tr><th>Request ID</th><th>Employee</th><th>Type</th><th>Date</th><th>Amount</th><th>Department</th><th>Submitted On</th><th></th></tr></thead>
                <tbody>{filtered.map((row, i) => (
                  <tr key={row._id}>
                    <td className="request-id">{row.displayId}</td>
                    <td><div className="employee-cell"><div className={`employee-avatar avatar-${i % 5}`}>{initials(row.employee)}</div><b>{row.employee}</b></div></td>
                    <td><span className="type"><Car size={12}/>{row.type}</span></td>
                    <td>{row.date}</td><td>${Number(row.amount).toFixed(2)}</td><td>{row.department}</td><td>{row.date}, 09:45 AM</td>
                    <td><div className="row-actions"><button title="Review in workflow" onClick={() => setSelectedRequest(row)}><Eye size={14}/></button><button title="Edit expense" onClick={() => openEdit(row)}><SlidersHorizontal size={14}/></button>{(row.status === 'Pending' || row.status === 'In Review') && <><button title="Reject expense" className="reject-row-action" onClick={() => updateStatus(row._id, 'Rejected')}>Reject</button><button title="Approve expense" className="approve-row-action" onClick={() => updateStatus(row._id, 'Approved')}>Accept</button></>}<button title="Delete expense" onClick={() => deleteExpense(row)}><X size={14}/></button></div></td>
                  </tr>
                ))}</tbody>
              </table>
              {filtered.length === 0 && <div className="table-empty-state">No expense requests found</div>}
            </div>
            <div className="table-footer"><span>Showing {filtered.length ? 1 : 0} to {filtered.length} of {rows.length} requests</span><div className="pagination"><button>‹</button><button className="active">1</button><button>2</button><button>3</button><span>···</span><button>7</button><button>›</button></div></div>
          </section>
          </>
          )}

          {showForm && (
            <div className="request-modal-backdrop" onClick={() => {setShowForm(false);setEditing(null);}}>
              <form className="request-modal request-modal-wide" onSubmit={createRequest} onClick={event => event.stopPropagation()}>
                <div className="request-modal-head"><div><h2>{editing ? 'Edit expense request' : 'New expense request'}</h2><p>{editing ? 'Update expense information.' : 'Add a request to the SpendPilot dashboard.'}</p></div><button type="button" onClick={() => {setShowForm(false);setEditing(null);}}>×</button></div>
                <div className="form-grid">
                  <label>Employee name<input required value={form.employee} onChange={event => setForm({...form, employee: event.target.value})} /></label>
                  <label>Department<select value={form.department} onChange={event => setForm({...form, department: event.target.value})}><option>IT</option><option>Marketing</option><option>Sales</option><option>Operations</option><option>Finance</option><option>Human Resources</option></select></label>
                  <label>Category<select value={form.category} onChange={event => setForm({...form, category: event.target.value})}><option>General</option><option>Software</option><option>Travel</option><option>Marketing</option><option>Equipment</option><option>Meals</option><option>Training</option></select></label>
                  <label>Amount<input required type="number" min="0.01" step="0.01" value={form.amount} onChange={event => setForm({...form, amount: event.target.value})} /></label>
                  <label>Currency<select value={form.currency} onChange={event => setForm({...form, currency: event.target.value})}><option>INR</option><option>USD</option><option>EUR</option></select></label>
                  <label>Expense date<input required type="date" value={form.date} onChange={event => setForm({...form, date: event.target.value})} /></label>
                  <label>Payment method<select value={form.paymentMethod} onChange={event => setForm({...form, paymentMethod: event.target.value})}><option>Card</option><option>UPI</option><option>Bank Transfer</option><option>Cash</option></select></label>
                  <label>Receipt URL<input value={form.receiptUrl} onChange={event => setForm({...form, receiptUrl: event.target.value})} placeholder="https://..." /></label>
                  <label className="full-field">Description<textarea required value={form.description} onChange={event => setForm({...form, description: event.target.value})} placeholder="Explain this expense" /></label>
                </div>
                <div className="request-modal-actions"><button type="button" onClick={() => {setShowForm(false);setEditing(null);}}>Cancel</button><button type="submit">{editing ? 'Save Changes' : 'Submit Request'}</button></div>
              </form>
            </div>
          )}

          {viewing && (
            <div className="request-modal-backdrop" onClick={() => setViewing(null)}>
              <div className="request-modal details-modal" onClick={event => event.stopPropagation()}>
                <div className="request-modal-head"><div><h2>{viewing.displayId}</h2><p>Expense details</p></div><button onClick={() => setViewing(null)}>×</button></div>
                <div className="details-grid"><div><span>Employee</span><b>{viewing.employee}</b></div><div><span>Department</span><b>{viewing.department}</b></div><div><span>Category</span><b>{viewing.category}</b></div><div><span>Amount</span><b>{viewing.currency} {Number(viewing.amount).toLocaleString()}</b></div><div><span>Date</span><b>{viewing.date}</b></div><div><span>Status</span><b>{viewing.status}</b></div><div className="full-field"><span>Description</span><b>{viewing.description}</b></div><div className="full-field"><span>Payment</span><b>{viewing.paymentMethod}</b></div></div>
                <div className="request-modal-actions"><button onClick={() => {openEdit(viewing);setViewing(null);}}>Edit</button><button onClick={() => setViewing(null)}>Close</button></div>
              </div>
            </div>
          )}

          {loading && <div className="dashboard-loading"><span></span><b>Loading SpendPilot data...</b></div>}
          {toast && <div className={`spendpilot-toast ${toast.type}`}>{toast.type === 'success' ? '✓' : '!'}<span>{toast.message}</span></div>}
        </div>

        {activeNav === 'Dashboard' && <aside className="workflow-card">
          <h2>Approval Workflow</h2>
          {selectedRequest ? (
            <><div className="workflow-request-name"><b>{selectedRequest.displayId || selectedRequest._id}</b><span>{selectedRequest.employee}</span></div>
            <div className="workflow-list">
              <div className="workflow-step done"><i><Check size={11}/></i><div><b>Submitted</b><span>{selectedRequest.date}</span></div><small>{selectedRequest.employee}</small></div>
              <div className="workflow-step done"><i><Check size={11}/></i><div><b>Manager Approval</b><span>Completed</span></div><small>Jacob Jones</small></div>
              <div className={selectedRequest.status === 'Pending' ? 'workflow-step current' : 'workflow-step done'}><i>{selectedRequest.status !== 'Pending' && <Check size={11}/>}</i><div><b>Finance Approval</b><span>{selectedRequest.status === 'Pending' ? 'Pending' : selectedRequest.status}</span></div><small>Sarah Wilson</small></div>
              <div className={selectedRequest.status === 'Approved' ? 'workflow-step current' : 'workflow-step waiting'}><i></i><div><b>Accounting Approval</b><span>{selectedRequest.status === 'Approved' ? 'Pending' : 'Not started'}</span></div></div>
            </div>
            <div className="workflow-actions"><button disabled={selectedRequest.status === 'Rejected'} onClick={() => updateStatus(selectedRequest._id, 'Rejected')}>Reject</button><button disabled={selectedRequest.status === 'Approved'} onClick={() => updateStatus(selectedRequest._id, 'Approved')}>Accept</button></div></>
          ) : <div className="empty-page">Select a request to review.</div>}
        </aside>}
      </main>
    </div>
  );
}

createRoot(document.getElementById('root')).render(<App />);
