# ARAN – Autonomous Cyber Defence Intelligence

ARAN is a working cybersecurity investigation prototype for the TECHVISION CHALLENGE 2026. It combines a React TypeScript SOC interface with a FastAPI backend, persistent SQLite demo storage, deterministic security event detection, multi-agent workflow simulation, and approval-controlled response actions.

## Features

- SOC dashboard with security events, severity filters, search, charts and live-looking synthetic telemetry
- Multi-agent investigation sequence: Orchestrator, Detection, Investigation, Risk Assessment, Response and Reporting
- Incident detail workspace with evidence, findings, timeline and related events
- CSV/JSON security log upload with validation and authentication/IP detection
- Explicit approve/reject controls for defensive recommendations
- Persistent SQLite audit trail and response history
- Demo mode that requires no API key
- Optional LLM integration variables for future provider use

## Project structure

```text
ARAN/
├── frontend/         React + TypeScript + Tailwind + Recharts
├── backend/          FastAPI + SQLite
├── backend/app/      API application
└── README.md
```

## Prerequisites

- Node.js 20 or newer
- Python 3.10 or newer

## Local installation

### 1. Install and run the backend

```powershell
cd backend
python -m venv .venv
.venv\Scripts\Activate.ps1
python -m pip install -r requirements.txt
python -m uvicorn app.main:app --reload --host 127.0.0.1 --port 8000
```

The API will be available at `http://127.0.0.1:8000`. Interactive documentation is available at `http://127.0.0.1:8000/docs`.

### 2. Install and run the frontend

Open a second terminal:

```powershell
cd frontend
npm install
npm run dev
```

Open the URL printed by Vite, normally `http://127.0.0.1:5173`.

## Demo flow

1. Open the Dashboard and filter or search the synthetic events.
2. Open **ARAN Assistant** and run `Investigate suspicious login activity`.
3. Review the agent sequence, findings and risk score.
4. Open **Response** and approve or reject a recommended simulated action.
5. Open **Incidents** to view the incident evidence and findings.
6. Use **Import logs** to upload a CSV or JSON log file.

The synthetic scenario contains multiple failed logins, a successful login from an unfamiliar IP/location, and a new device. A definitive malicious label is not assumed; findings are evidence-backed and appropriately qualified.

## CSV format

```csv
timestamp,user,source_ip,status,device,location,category,description
2026-12-30T10:41:00Z,maya.k,185.220.101.42,failed,Unknown Linux,Moscow,Authentication,Failed login
2026-12-30T10:53:00Z,maya.k,185.220.101.42,success,Unknown Linux,Moscow,Authentication,Successful login
```

Accepted JSON:

```json
{
  "events": [
    {
      "timestamp": "2026-12-30T10:41:00Z",
      "username": "maya.k",
      "source_ip": "185.220.101.42",
      "status": "failed",
      "device": "Unknown Linux",
      "location": "Moscow",
      "category": "Authentication",
      "description": "Failed login"
    }
  ]
}
```

## API documentation

| Method | Endpoint | Purpose |
|---|---|---|
| GET | `/api/health` | Service health |
| GET | `/api/dashboard` | Dashboard metrics and events |
| GET | `/api/incidents` | List incidents |
| GET | `/api/incidents/{id}` | Incident detail |
| POST | `/api/investigate` | Run the simulated multi-agent investigation |
| POST | `/api/response-actions` | Approve/reject a response action |
| POST | `/api/events/upload` | Upload and analyse a CSV or JSON file |

OpenAPI JSON and interactive Swagger UI are generated automatically by FastAPI.

## Database

SQLite is used for zero-configuration demo persistence. The database is created automatically at `backend/aran.db` on first startup. Tables include `users`, `security_events`, `incidents`, `investigations`, `threat_evidence`, `agent_activity`, `response_actions`, and `audit_logs`.

For PostgreSQL/Supabase, set `DATABASE_URL` when an SQLAlchemy/Postgres implementation is added. The current prototype intentionally uses SQLite to support immediate local operation.

## LLM configuration

The application is fully functional in safe demo mode without an API key. No key is sent to or embedded in frontend code.

Copy `backend/.env.example` to `backend/.env` and optionally set:

- `LLM_API_KEY`
- `LLM_API_BASE`
- `LLM_MODEL`

The demo investigation remains deterministic until a provider adapter is configured. This is intentional: it keeps evidence-based reporting reproducible and avoids fabricated findings.

## Security boundaries

- No account, session or system action is executed against real systems.
- Approve/reject controls change only the simulated response record.
- API keys and secrets stay on the backend.
- Uploaded files are processed in memory and security fields are written to demo SQLite storage.
- Every approved or rejected response is written to `response_actions` and `audit_logs`.
