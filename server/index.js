import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import { MongoClient, ObjectId } from 'mongodb';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { z } from 'zod';

const app = express();
const configuredOrigins = process.env.APP_ORIGIN?.split(',').map(value => value.trim()).filter(Boolean);
app.use(cors({ origin: configuredOrigins?.length ? configuredOrigins : true, credentials: true }));
app.use(express.json({ limit: '2mb' }));

let mongoClient = null;
let db = null;
let expenses = null;
let activityLogs = null;
let databaseMode = 'memory';
let databaseError = null;

const demoExpenses = [
  { _id: 'demo-001', expenseId: 'SP-2024-1001', employee: 'Akhil Nandan', department: 'IT', category: 'Software', description: 'Software subscription', amount: 8000, currency: 'INR', date: '2026-12-11', paymentMethod: 'Card', status: 'Pending', receiptUrl: '', createdAt: new Date(), updatedAt: new Date() },
  { _id: 'demo-002', expenseId: 'SP-2024-1002', employee: 'Priya Sharma', department: 'Marketing', category: 'Campaign', description: 'Campaign materials', amount: 12500, currency: 'INR', date: '2026-12-10', paymentMethod: 'Bank Transfer', status: 'Approved', receiptUrl: '', createdAt: new Date(), updatedAt: new Date() },
  { _id: 'demo-003', expenseId: 'SP-2024-1003', employee: 'Rahul Kumar', department: 'Sales', category: 'Travel', description: 'Client travel', amount: 4200, currency: 'INR', date: '2026-12-09', paymentMethod: 'UPI', status: 'Pending', receiptUrl: '', createdAt: new Date(), updatedAt: new Date() }
];

async function connectDatabase() {
  if (!process.env.MONGODB_URI) {
    databaseMode = 'memory';
    console.warn('MONGODB_URI not set: using local in-memory demo storage.');
    return;
  }
  try {
    mongoClient = new MongoClient(process.env.MONGODB_URI, { serverSelectionTimeoutMS: 8000 });
    await mongoClient.connect();
    await mongoClient.db('admin').command({ ping: 1 });
    db = mongoClient.db(process.env.MONGODB_DB_NAME || 'spendpilot');
    expenses = db.collection('expenses');
    activityLogs = db.collection('activityLogs');

    await Promise.all([
      expenses.createIndex({ createdAt: -1 }),
      expenses.createIndex({ status: 1 }),
      expenses.createIndex({ department: 1 }),
      expenses.createIndex({ expenseId: 1 }, { unique: true, sparse: true }),
      db.collection('users').createIndex({ email: 1 }, { unique: true, sparse: true }),
      db.collection('employees').createIndex({ employeeId: 1 }, { unique: true, sparse: true }),
      db.collection('departments').createIndex({ name: 1 }, { unique: true, sparse: true }),
      activityLogs.createIndex({ createdAt: -1 })
    ]);
    databaseMode = 'mongodb';
    console.log(`MongoDB connected successfully to ${db.databaseName}.`);
  } catch (error) {
    databaseMode = 'error';
    databaseError = error.message;
    expenses = null;
    activityLogs = null;
    db = null;
    databaseMode = 'memory';
    console.error('MongoDB connection failed; using local demo storage:', error.message);
  }
}

function serializeExpense(expense) {
  if (!expense) return null;
  const result = { ...expense, _id: expense._id?.toString() };
  result.id = result._id;
  result.purpose = result.description || result.purpose || '';
  return result;
}

async function allExpenses(filter = {}) {
  if (expenses) {
    const rows = await expenses.find(filter).sort({ createdAt: -1 }).toArray();
    return rows.map(serializeExpense);
  }
  let rows = [...demoExpenses];
  if (filter.status) rows = rows.filter(row => row.status === filter.status);
  if (filter.department) rows = rows.filter(row => row.department === filter.department);
  if (filter.employee) rows = rows.filter(row => row.employee.toLowerCase().includes(filter.employee.toLowerCase()));
  return rows;
}

async function getExpenseById(id) {
  if (expenses) {
    if (!ObjectId.isValid(id)) return null;
    return serializeExpense(await expenses.findOne({ _id: new ObjectId(id) }));
  }
  return serializeExpense(demoExpenses.find(row => row._id === id) || null);
}

async function nextExpenseId() {
  const year = new Date().getFullYear();
  let highest = 1000;
  const rows = await allExpenses();
  rows.forEach(row => {
    const match = row.expenseId?.match(/-(\d+)$/);
    if (match) highest = Math.max(highest, Number(match[1]));
  });
  return `SP-${year}-${highest + 1}`;
}

async function createExpense(data) {
  const now = new Date();
  const record = {
    expenseId: data.expenseId || await nextExpenseId(),
    employee: data.employee.trim(),
    department: data.department.trim(),
    category: data.category?.trim() || 'General',
    description: data.description?.trim() || data.purpose?.trim() || '',
    amount: Number(data.amount),
    currency: (data.currency || 'INR').toUpperCase(),
    date: data.date || now.toISOString().slice(0, 10),
    paymentMethod: data.paymentMethod?.trim() || 'Card',
    status: 'Pending',
    receiptUrl: data.receiptUrl?.trim() || '',
    createdAt: now,
    updatedAt: now
  };
  if (expenses) {
    const result = await expenses.insertOne(record);
    return serializeExpense({ ...record, _id: result.insertedId });
  }
  const created = { ...record, _id: `demo-${String(demoExpenses.length + 1).padStart(3, '0')}` };
  demoExpenses.unshift(created);
  return serializeExpense(created);
}

async function updateExpense(id, patch) {
  const allowed = ['employee', 'department', 'category', 'description', 'purpose', 'amount', 'currency', 'date', 'paymentMethod', 'receiptUrl', 'status'];
  const cleanPatch = {};
  for (const key of allowed) {
    if (patch[key] !== undefined) cleanPatch[key] = patch[key];
  }
  if (cleanPatch.purpose && !cleanPatch.description) cleanPatch.description = cleanPatch.purpose;
  delete cleanPatch.purpose;
  if (cleanPatch.amount !== undefined) cleanPatch.amount = Number(cleanPatch.amount);
  if (cleanPatch.currency) cleanPatch.currency = cleanPatch.currency.toUpperCase();
  cleanPatch.updatedAt = new Date();

  if (expenses) {
    if (!ObjectId.isValid(id)) return null;
    await expenses.updateOne({ _id: new ObjectId(id) }, { $set: cleanPatch });
    return await getExpenseById(id);
  }
  const row = demoExpenses.find(item => item._id === id);
  if (!row) return null;
  Object.assign(row, cleanPatch);
  return serializeExpense(row);
}

async function deleteExpense(id) {
  if (expenses) {
    if (!ObjectId.isValid(id)) return false;
    const result = await expenses.deleteOne({ _id: new ObjectId(id) });
    return result.deletedCount === 1;
  }
  const index = demoExpenses.findIndex(row => row._id === id);
  if (index < 0) return false;
  demoExpenses.splice(index, 1);
  return true;
}

async function writeAudit(action, expense, user = 'system') {
  const entry = { action, expenseId: expense?.expenseId || expense?._id || null, user, details: expense || null, createdAt: new Date() };
  if (activityLogs) await activityLogs.insertOne(entry);
}

function validateExpense(body, isUpdate = false) {
  const employee = body.employee?.trim();
  const department = body.department?.trim();
  const description = body.description?.trim() || body.purpose?.trim();
  const amount = Number(body.amount);
  if (!isUpdate || body.employee !== undefined) if (!employee) throw new Error('Employee name is required.');
  if (!isUpdate || body.department !== undefined) if (!department) throw new Error('Department is required.');
  if (!isUpdate || body.description !== undefined || body.purpose !== undefined) if (!description) throw new Error('Description or purpose is required.');
  if (body.amount !== undefined && (!Number.isFinite(amount) || amount <= 0)) throw new Error('Amount must be a positive number.');
  if (!isUpdate && (!body.amount || !Number.isFinite(amount) || amount <= 0)) throw new Error('Amount must be a positive number.');
  if (body.status && !['Pending', 'In Review', 'Approved', 'Rejected'].includes(body.status)) throw new Error('Invalid approval status.');
  if (body.currency && !/^[A-Z]{3}$/i.test(body.currency)) throw new Error('Currency must be a three-letter code.');
}

function canApprove(req) {
  if (!process.env.API_AUTH_TOKEN) return true;
  return req.headers.authorization === `Bearer ${process.env.API_AUTH_TOKEN}`;
}

function tokenRequired(req, res, next) {
  if (!process.env.API_AUTH_TOKEN) return next();
  if (req.headers.authorization === `Bearer ${process.env.API_AUTH_TOKEN}`) return next();
  return res.status(401).json({ error: 'Unauthorized', message: 'Provide Bearer authentication.' });
}

app.get('/api/health', async (_req, res) => {
  let mongodb = { mode: databaseMode, status: databaseMode === 'mongodb' ? 'connected' : databaseMode === 'memory' ? 'not_configured' : 'connection_error' };
  if (mongoClient && databaseMode === 'mongodb') {
    try { await mongoClient.db('admin').command({ ping: 1 }); } catch (error) { mongodb = { mode: 'mongodb', status: 'connection_error', error: error.message }; }
  } else if (databaseError) mongodb.error = databaseError;
  res.json({ ok: true, service: 'SpendPilot API', mongodb });
});

app.get('/api/expenses', async (req, res) => {
  try {
    const filter = {};
    if (req.query.status) filter.status = req.query.status;
    if (req.query.department) filter.department = req.query.department;
    if (req.query.employee) filter.employee = req.query.employee;
    let rows = await allExpenses(filter);
    const search = req.query.search?.trim().toLowerCase();
    if (search) rows = rows.filter(row => [row.expenseId, row.employee, row.department, row.category, row.description, row.status].join(' ').toLowerCase().includes(search));
    if (req.query.from) rows = rows.filter(row => (row.date || '').slice(0, 10) >= req.query.from);
    if (req.query.to) rows = rows.filter(row => (row.date || '').slice(0, 10) <= req.query.to);
    const page = Math.max(1, Number(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 100));
    res.json({ items: rows.slice((page - 1) * limit, page * limit), total: rows.length, page, limit });
  } catch (error) { res.status(500).json({ error: error.message }); }
});

app.get('/api/expenses/:id', async (req, res) => {
  try {
    const row = await getExpenseById(req.params.id);
    row ? res.json(row) : res.status(404).json({ error: 'Expense not found' });
  } catch (error) { res.status(500).json({ error: error.message }); }
});

app.post('/api/expenses', tokenRequired, async (req, res) => {
  try { validateExpense(req.body); const row = await createExpense(req.body); await writeAudit('expense.created', row, req.headers['x-user-name'] || 'API user'); res.status(201).json(row); }
  catch (error) { res.status(400).json({ error: error.message }); }
});

app.patch('/api/expenses/:id', tokenRequired, async (req, res) => {
  try {
    validateExpense(req.body, true);
    const existing = await getExpenseById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Expense not found' });
    const row = await updateExpense(req.params.id, req.body);
    await writeAudit('expense.updated', row, req.headers['x-user-name'] || 'API user');
    res.json(row);
  } catch (error) { res.status(400).json({ error: error.message }); }
});

app.delete('/api/expenses/:id', tokenRequired, async (req, res) => {
  try {
    if (req.headers['x-user-role'] === 'employee') return res.status(403).json({ error: 'Employees cannot delete expenses.' });
    const existing = await getExpenseById(req.params.id);
    if (!existing) return res.status(404).json({ error: 'Expense not found' });
    await deleteExpense(req.params.id);
    await writeAudit('expense.deleted', existing, req.headers['x-user-name'] || 'API user');
    res.status(204).send();
  } catch (error) { res.status(500).json({ error: error.message }); }
});

app.post('/api/expenses/:id/approve', tokenRequired, async (req, res) => {
  if (req.headers['x-user-role'] === 'employee') return res.status(403).json({ error: 'Only managers or admins can approve expenses.' });
  if (!canApprove(req)) return res.status(401).json({ error: 'Unauthorized approval.' });
  const existing = await getExpenseById(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Expense not found' });
  if (existing.status === 'Approved') return res.status(409).json({ error: 'Expense is already approved.' });
  const row = await updateExpense(req.params.id, { status: 'Approved' });
  await writeAudit('expense.approved', row, req.headers['x-user-name'] || 'Manager');
  res.json(row);
});

app.post('/api/expenses/:id/reject', tokenRequired, async (req, res) => {
  if (req.headers['x-user-role'] === 'employee') return res.status(403).json({ error: 'Only managers or admins can reject expenses.' });
  if (!canApprove(req)) return res.status(401).json({ error: 'Unauthorized rejection.' });
  const existing = await getExpenseById(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Expense not found' });
  if (existing.status === 'Rejected') return res.status(409).json({ error: 'Expense is already rejected.' });
  const row = await updateExpense(req.params.id, { status: 'Rejected' });
  await writeAudit('expense.rejected', row, req.headers['x-user-name'] || 'Manager');
  res.json(row);
});

app.get('/api/dashboard', async (_req, res) => {
  const rows = await allExpenses();
  const pending = rows.filter(row => row.status === 'Pending' || row.status === 'In Review');
  const approved = rows.filter(row => row.status === 'Approved');
  const rejected = rows.filter(row => row.status === 'Rejected');
  const total = rows.reduce((sum, row) => sum + Number(row.amount || 0), 0);
  const departmentMap = {};
  rows.forEach(row => { departmentMap[row.department] = (departmentMap[row.department] || 0) + Number(row.amount || 0); });
  res.json({ total, pending: pending.length, approved: approved.length, rejected: rejected.length, monthly: total, departments: Object.entries(departmentMap).map(([department, amount]) => ({ department, amount })) });
});

app.get('/api/department-spending', async (_req, res) => {
  const rows = await allExpenses();
  const map = {};
  rows.forEach(row => { map[row.department] = (map[row.department] || 0) + Number(row.amount || 0); });
  res.json(Object.entries(map).map(([department, amount]) => ({ department, amount })));
});

app.get('/api/activity', async (_req, res) => {
  if (activityLogs) return res.json((await activityLogs.find({}).sort({ createdAt: -1 }).limit(100).toArray()).map(row => ({ ...row, _id: row._id.toString() })));
  res.json([]);
});

function buildMcpServer() {
  const server = new McpServer({ name: 'spendpilot', version: '2.0.0' });
  const expenseUpdateShape = { id: z.string().describe('Exact SpendPilot expense ID'), employee: z.string().optional(), department: z.string().optional(), category: z.string().optional(), description: z.string().optional(), amount: z.number().positive().optional(), currency: z.string().length(3).optional(), date: z.string().optional(), paymentMethod: z.string().optional(), receiptUrl: z.string().optional() };

  server.tool('create_expense', 'Create a SpendPilot expense request and persist it in MongoDB or local demo storage. Status starts as Pending.', {
    employee: z.string().min(1), department: z.string().min(1), amount: z.number().positive(), currency: z.string().length(3).default('INR'), category: z.string().optional(), purpose: z.string().min(1), description: z.string().optional(), date: z.string().optional(), paymentMethod: z.string().optional(), receiptUrl: z.string().optional()
  }, async input => { try { validateExpense(input); const row = await createExpense(input); await writeAudit('mcp.expense.created', row, 'Claude MCP'); return { content: [{ type: 'text', text: JSON.stringify({ ok: true, expense: row }) }] }; } catch (error) { return { content: [{ type: 'text', text: JSON.stringify({ ok: false, error: error.message }) }] }; } });

  server.tool('get_expenses', 'Retrieve SpendPilot expense records with optional status, department, employee and search filters.', { status: z.enum(['Pending', 'In Review', 'Approved', 'Rejected']).optional(), department: z.string().optional(), employee: z.string().optional(), search: z.string().optional(), limit: z.number().int().positive().max(100).default(100) }, async input => { const filter = {}; if (input.status) filter.status = input.status; if (input.department) filter.department = input.department; if (input.employee) filter.employee = input.employee; let rows = await allExpenses(filter); if (input.search) rows = rows.filter(row => [row.expenseId,row.employee,row.department,row.category,row.description,row.status].join(' ').toLowerCase().includes(input.search.toLowerCase())); return { content: [{ type: 'text', text: JSON.stringify({ ok: true, count: rows.length, expenses: rows.slice(0, input.limit) }) }] }; });
  server.tool('get_expense_by_id', 'Retrieve one exact SpendPilot expense record by its expense ID.', { id: z.string().min(1) }, async ({ id }) => { const row = await getExpenseById(id); return { content: [{ type: 'text', text: JSON.stringify(row ? { ok: true, expense: row } : { ok: false, error: 'Expense not found' }) }] }; });
  server.tool('update_expense', 'Update editable information for a SpendPilot expense by exact ID. Preserve the approval status unless explicitly provided.', expenseUpdateShape, async ({ id, ...patch }) => { try { validateExpense(patch, true); const existing = await getExpenseById(id); if (!existing) return { content: [{ type: 'text', text: JSON.stringify({ ok: false, error: 'Expense not found' }) }] }; const row = await updateExpense(id, patch); await writeAudit('mcp.expense.updated', row, 'Claude MCP'); return { content: [{ type: 'text', text: JSON.stringify({ ok: true, expense: row }) }] }; } catch (error) { return { content: [{ type: 'text', text: JSON.stringify({ ok: false, error: error.message }) }] }; } });
  server.tool('approve_expense', 'Approve a pending SpendPilot expense by exact ID.', { id: z.string().min(1) }, async ({ id }) => { const existing = await getExpenseById(id); if (!existing) return { content: [{ type: 'text', text: JSON.stringify({ ok: false, error: 'Expense not found' }) }] }; if (existing.status === 'Approved') return { content: [{ type: 'text', text: JSON.stringify({ ok: false, error: 'Expense is already approved' }) }] }; const row = await updateExpense(id, { status: 'Approved' }); await writeAudit('mcp.expense.approved', row, 'Claude MCP'); return { content: [{ type: 'text', text: JSON.stringify({ ok: true, expense: row }) }] }; });
  server.tool('reject_expense', 'Reject a SpendPilot expense request by exact ID.', { id: z.string().min(1) }, async ({ id }) => { const existing = await getExpenseById(id); if (!existing) return { content: [{ type: 'text', text: JSON.stringify({ ok: false, error: 'Expense not found' }) }] }; if (existing.status === 'Rejected') return { content: [{ type: 'text', text: JSON.stringify({ ok: false, error: 'Expense is already rejected' }) }] }; const row = await updateExpense(id, { status: 'Rejected' }); await writeAudit('mcp.expense.rejected', row, 'Claude MCP'); return { content: [{ type: 'text', text: JSON.stringify({ ok: true, expense: row }) }] }; });
  server.tool('get_pending_approvals', 'Retrieve all SpendPilot expenses currently awaiting approval.', { limit: z.number().int().positive().max(100).default(100) }, async ({ limit }) => { const rows = (await allExpenses()).filter(row => row.status === 'Pending' || row.status === 'In Review').slice(0, limit); return { content: [{ type: 'text', text: JSON.stringify({ ok: true, count: rows.length, expenses: rows }) }] }; });
  server.tool('get_expense_summary', 'Retrieve SpendPilot expense totals and counts by approval status.', {}, async () => { const rows = await allExpenses(); const summary = { totalExpenses: rows.length, pending: rows.filter(row => row.status === 'Pending' || row.status === 'In Review').length, approved: rows.filter(row => row.status === 'Approved').length, rejected: rows.filter(row => row.status === 'Rejected').length, totalAmount: rows.reduce((sum,row) => sum + Number(row.amount || 0), 0), approvedAmount: rows.filter(row => row.status === 'Approved').reduce((sum,row) => sum + Number(row.amount || 0), 0), rejectedAmount: rows.filter(row => row.status === 'Rejected').reduce((sum,row) => sum + Number(row.amount || 0), 0) }; return { content: [{ type: 'text', text: JSON.stringify({ ok: true, summary }) }] }; });
  server.tool('get_department_spending', 'Retrieve SpendPilot spending totals grouped by department.', {}, async () => { const rows = await allExpenses(); const map = {}; rows.forEach(row => { map[row.department] = (map[row.department] || 0) + Number(row.amount || 0); }); const departments = Object.entries(map).map(([department, amount]) => ({ department, amount })).sort((a,b) => b.amount-a.amount); return { content: [{ type: 'text', text: JSON.stringify({ ok: true, departments }) }] }; });
  return server;
}

app.all('/mcp', async (req, res) => {
  if (process.env.MCP_AUTH_TOKEN && req.headers.authorization !== `Bearer ${process.env.MCP_AUTH_TOKEN}`) return res.status(401).json({ error: 'Unauthorized MCP connection' });
  try {
    const mcp = buildMcpServer();
    const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
    res.on('close', () => { transport.close(); mcp.close(); });
    await mcp.connect(transport);
    await transport.handleRequest(req, res, req.body);
  } catch (error) {
    console.error('MCP error:', error);
    if (!res.headersSent) res.status(500).json({ error: 'MCP request failed', message: error.message });
  }
});

const port = Number(process.env.PORT) || 3001;
connectDatabase().finally(() => app.listen(port, () => console.log(`SpendPilot API listening on port ${port}; database mode: ${databaseMode}`)));
