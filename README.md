# SpendPilot

SpendPilot is an enterprise-style business expense management SaaS for companies that need controlled expense creation, approval, reporting, audit trails, and Claude-based operations through the Model Context Protocol (MCP).

## Business problem
Teams lose control of spend across spreadsheets, chat threads, email, and disconnected tools. Managers need clear approval states and finance teams need department spending and audit evidence.

## Solution
SpendPilot provides a responsive React dashboard and a real Express/MongoDB backend. Claude operates actual application data by calling official MCP tools. No AI API key or AI model SDK is used inside SpendPilot.

## Technology
- React/Vite frontend
- Node.js/Express REST API
- MongoDB Atlas
- Official `@modelcontextprotocol/sdk` with Streamable HTTP transport
- Zod input validation
- Vercel frontend deployment
- Render backend deployment

## Architecture
Claude → HTTPS MCP connector → SpendPilot `/mcp` → Express MCP tools → MongoDB collections

React dashboard → REST API `/api/*` → Express business logic → MongoDB

## Local setup

### Backend
```bash
cd server
npm install
cp .env.example .env
npm start
```

### Frontend
```bash
cd client
npm install
cp .env.example .env
npm run dev
```

The frontend uses `VITE_API_URL` and defaults to `http://localhost:3001`.

## Environment variables

### Backend
- `PORT`: API port.
- `MONGODB_URI`: MongoDB Atlas connection string. Leave unset only for local memory storage.
- `MONGODB_DB_NAME`: Database name, default `spendpilot`.
- `APP_ORIGIN`: Comma-separated allowed frontend origins.
- `API_AUTH_TOKEN`: Optional bearer token for REST mutations.
- `MCP_AUTH_TOKEN`: Optional bearer token for MCP requests.

Never commit real credentials. `server/.env.example` and `client/.env.example` contain placeholders only.

## MongoDB Atlas
1. Create an Atlas cluster.
2. Create a database user with read/write access.
3. Add the Render or local network source IP to Atlas Network Access. For local development, allow your current IP. For Render, use the appropriate atlas connection/network configuration for the service.
4. Set `MONGODB_URI` in `server/.env`.
5. Start the server and verify `/api/health`. MongoDB is only claimed as connected when the server performs a successful `mongoClient.db('admin').command({ ping: 1 })` call.

The application creates indexes for expense status, department, date, expense ID, users, employees, departments, and activity logs. Actual collections are created as they are used.

## REST API
- `GET /api/health`
- `GET /api/expenses`
- `GET /api/expenses/:id`
- `POST /api/expenses`
- `PATCH /api/expenses/:id`
- `DELETE /api/expenses/:id`
- `POST /api/expenses/:id/approve`
- `POST /api/expenses/:id/reject`
- `GET /api/dashboard`
- `GET /api/department-spending`
- `GET /api/activity`

Expense list supports `search`, `status`, `department`, `employee`, `from`, `to`, `page`, and `limit` query parameters.

## MCP endpoint
`POST /mcp` using Streamable HTTP.

Claude settings vary by account and connector UI. Configure a custom remote connector in Claude with the public HTTPS URL, for example:

```text
https://spendpilot-api.onrender.com/mcp
```

Send both `application/json` and `text/event-stream` in the `Accept` header. If `MCP_AUTH_TOKEN` is configured, use `Authorization: Bearer YOUR_MCP_TOKEN`.

### Available MCP tools
- `create_expense`
- `get_expenses`
- `get_expense_by_id`
- `update_expense`
- `approve_expense`
- `reject_expense`
- `get_pending_approvals`
- `get_expense_summary`
- `get_department_spending`

## Claude demo workflow
1. Create an expense: “Create an expense for Akhil Nandan, IT department, INR 15000, category Equipment, for Laptop Purchase.”
2. List pending: “Show all pending SpendPilot expenses.”
3. Update: “Update expense ID SP-2026-1004 to INR 16000.”
4. Approve: “Approve expense ID SP-2026-1004.”
5. Report: “Show department-wise spending.”

## Deployment

### Render backend
Use `render.yaml` or create a Render Web Service:
- Root directory: `server`
- Build command: `npm install`
- Start command: `npm start`
- Health check: `/api/health`
- Set all environment variables, especially `MONGODB_URI` and `APP_ORIGIN`.

### Vercel frontend
Use `vercel.json` or configure:
- Root directory: repository root
- Build command: `npm run build`
- Output: `client/dist`
- Set `VITE_API_URL` to the deployed Render backend HTTPS URL.

For a frontend-only Vercel project rooted at `client`, set build command `npm run build` and output directory `dist`.

## Testing
```bash
cd server
npm run check
npm start

cd ../client
npm run build
npm run dev
```

Test `/api/health`, create, view, edit, approve, reject, delete, MCP initialize, and MCP tool discovery.

## Troubleshooting
- `EADDRINUSE`: stop the process currently listening on port 3001 or change `PORT`.
- CORS errors: set `APP_ORIGIN` to the exact frontend URL.
- Database memory mode: set and verify `MONGODB_URI`; memory mode resets on restart.
- MCP 406: include `Accept: application/json, text/event-stream`.
- MCP not found: verify the public endpoint is `/mcp` and HTTPS is enabled.

## Security note
Optional bearer tokens are local demo controls. A production deployment should add real identity-provider authentication, company isolation, signed receipts, granular role policies, rate limiting, and secret management before handling real financial data.
