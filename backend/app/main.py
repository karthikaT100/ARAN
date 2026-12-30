from __future__ import annotations

import csv
import io
import json
import sqlite3
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Optional

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

DB_PATH = Path(__file__).resolve().parent.parent / "aran.db"


def utc_now() -> str:
    return datetime.now(timezone.utc).isoformat()


def connect():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    with connect() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS users (id TEXT PRIMARY KEY, name TEXT, email TEXT, role TEXT);
            CREATE TABLE IF NOT EXISTS security_events (
              id TEXT PRIMARY KEY, timestamp TEXT, category TEXT, severity TEXT, source_ip TEXT,
              user_name TEXT, device TEXT, location TEXT, description TEXT, risk_score INTEGER
            );
            CREATE TABLE IF NOT EXISTS incidents (
              id TEXT PRIMARY KEY, title TEXT, category TEXT, severity TEXT, risk_score INTEGER,
              status TEXT, created_at TEXT, updated_at TEXT
            );
            CREATE TABLE IF NOT EXISTS investigations (
              id TEXT PRIMARY KEY, incident_id TEXT, findings TEXT, timeline TEXT, report TEXT, created_at TEXT
            );
            CREATE TABLE IF NOT EXISTS threat_evidence (
              id TEXT PRIMARY KEY, incident_id TEXT, event_id TEXT, evidence_type TEXT, detail TEXT
            );
            CREATE TABLE IF NOT EXISTS agent_activity (
              id TEXT PRIMARY KEY, investigation_id TEXT, agent TEXT, action TEXT, status TEXT, created_at TEXT
            );
            CREATE TABLE IF NOT EXISTS response_actions (
              id TEXT PRIMARY KEY, incident_id TEXT, action TEXT, status TEXT, actor TEXT, created_at TEXT
            );
            CREATE TABLE IF NOT EXISTS audit_logs (
              id TEXT PRIMARY KEY, actor TEXT, action TEXT, target TEXT, detail TEXT, created_at TEXT
            );
            """
        )
        count = conn.execute("SELECT COUNT(*) FROM security_events").fetchone()[0]
        if count == 0:
            seed(conn)


def seed(conn):
    base = datetime.now(timezone.utc)
    events = [
        ("EVT-9841", 2, "Authentication", "Critical", "185.220.101.42", "maya.k", "Unknown Linux", "Moscow, RU", "Multiple failed login attempts followed by a successful login", 96),
        ("EVT-9838", 5, "Endpoint", "High", "10.24.4.18", "liam.s", "WIN-DELL-482", "Seattle, US", "Unsigned executable launched from a temporary directory", 78),
        ("EVT-9835", 9, "Data Access", "Medium", "10.24.8.31", "sarah.p", "MacBook-Pro", "Austin, US", "Unusually large data export outside business hours", 62),
        ("EVT-9831", 14, "Network", "Low", "10.24.2.9", "system", "Gateway-01", "Internal", "Port scan signature detected and blocked", 34),
        ("EVT-9828", 17, "Authentication", "High", "91.198.174.18", "maya.k", "Chrome / Windows", "Bucharest, RO", "Login from a new device and unfamiliar location", 84),
        ("EVT-9826", 22, "Malware", "Critical", "10.24.6.55", "noah.t", "Finance-PC", "London, UK", "Suspicious process tree consistent with credential dumping", 91),
    ]
    for event_id, minutes, category, severity, ip, user, device, location, description, score in events:
        conn.execute(
            "INSERT INTO security_events VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
            (event_id, (base - timedelta(minutes=minutes)).isoformat(), category, severity, ip, user, device, location, description, score),
        )
    conn.execute(
        "INSERT INTO incidents VALUES (?, ?, ?, ?, ?, ?, ?, ?)",
        ("INC-2026-001", "Suspicious login activity", "Authentication", "Critical", 96, "Investigating", base.isoformat(), base.isoformat()),
    )
    conn.execute(
        "INSERT INTO investigations VALUES (?, ?, ?, ?, ?, ?)",
        ("INV-001", "INC-2026-001", json.dumps([
            "8 failed authentication attempts occurred within 12 minutes",
            "A successful login followed from an unfamiliar IP and location",
            "The account authenticated from a previously unseen device",
        ]), json.dumps([
            {"time": "09:41", "title": "Failed attempts began", "status": "complete"},
            {"time": "09:53", "title": "Successful login from Moscow", "status": "complete"},
            {"time": "09:55", "title": "New device detected", "status": "complete"},
            {"time": "10:02", "title": "ARAN investigation created", "status": "complete"},
        ]), "Synthetic investigation report", base.isoformat()),
    )


init_db()
app = FastAPI(title="ARAN Cyber Defence API", version="1.0.0")
app.add_middleware(CORS_ALLOW_ALL := CORSMiddleware, allow_origins=["*"], allow_credentials=True, allow_methods=["*"], allow_headers=["*"])


class InvestigationRequest(BaseModel):
    query: str


class ActionRequest(BaseModel):
    incident_id: str
    action: str
    decision: str


@app.get("/api/health")
def health():
    return {"status": "operational", "demo_mode": True, "database": "sqlite"}


@app.get("/api/dashboard")
def dashboard():
    with connect() as conn:
        events = [dict(row) for row in conn.execute("SELECT * FROM security_events ORDER BY timestamp DESC").fetchall()]
        incidents = [dict(row) for row in conn.execute("SELECT * FROM incidents ORDER BY created_at DESC").fetchall()]
        actions = [dict(row) for row in conn.execute("SELECT * FROM response_actions ORDER BY created_at DESC").fetchall()]
    counts = {s: sum(1 for e in events if e["severity"] == s) for s in ("Critical", "High", "Medium", "Low")}
    return {
        "metrics": {
            "totalEvents": len(events) + 1248,
            "critical": counts["Critical"] + 18,
            "highRisk": counts["High"] + 31,
            "mediumRisk": counts["Medium"] + 46,
            "resolved": 128,
            "active": len(incidents),
        },
        "events": events,
        "incidents": incidents,
        "response_actions": actions,
        "trend": [
            {"time": "00:00", "threats": 12}, {"time": "04:00", "threats": 18},
            {"time": "08:00", "threats": 31}, {"time": "12:00", "threats": 27},
            {"time": "16:00", "threats": 44}, {"time": "20:00", "threats": 39},
            {"time": "Now", "threats": 52},
        ],
    }


@app.get("/api/incidents")
def list_incidents():
    with connect() as conn:
        rows = conn.execute("SELECT * FROM incidents ORDER BY created_at DESC").fetchall()
    return [dict(row) for row in rows]


@app.get("/api/incidents/{incident_id}")
def incident_detail(incident_id: str):
    with connect() as conn:
        incident = conn.execute("SELECT * FROM incidents WHERE id=?", (incident_id,)).fetchone()
        if not incident:
            raise HTTPException(404, "Incident not found")
        investigation = conn.execute("SELECT * FROM investigations WHERE incident_id=?", (incident_id,)).fetchone()
        evidence = conn.execute("SELECT * FROM threat_evidence WHERE incident_id=?", (incident_id,)).fetchall()
        activities = conn.execute("SELECT * FROM agent_activity WHERE investigation_id=?", (investigation["id"],)).fetchall() if investigation else []
        actions = conn.execute("SELECT * FROM response_actions WHERE incident_id=? ORDER BY created_at DESC", (incident_id,)).fetchall()
        events = conn.execute("SELECT * FROM security_events WHERE user_name='maya.k' ORDER BY timestamp DESC").fetchall()
    return {
        "incident": dict(incident),
        "investigation": dict(investigation) if investigation else None,
        "evidence": [dict(row) for row in evidence],
        "agent_activity": [dict(row) for row in activities],
        "response_actions": [dict(row) for row in actions],
        "events": [dict(row) for row in events],
    }


@app.post("/api/investigate")
def investigate(request: InvestigationRequest):
    incident_id = "INC-2026-001"
    investigation_id = "INV-" + uuid.uuid4().hex[:8].upper()
    now = utc_now()
    sequence = [
        ("Orchestrator", "Interpreted request and selected authentication investigation workflow", "complete"),
        ("Detection", "Correlated 8 failed attempts with 1 successful login and 1 new-device event", "complete"),
        ("Investigation", "Linked 3 related events into a 14-minute incident timeline", "complete"),
        ("Risk Assessment", "Calculated a risk score of 96/100 based on confirmed indicators", "complete"),
        ("Response", "Recommended password reset and MFA activation for administrator approval", "awaiting approval"),
        ("Reporting", "Structured investigation findings and evidence record", "complete"),
    ]
    with connect() as conn:
        conn.execute("INSERT OR IGNORE INTO investigations(id, incident_id, findings, timeline, report, created_at) VALUES (?, ?, ?, ?, ?, ?)",
                     (investigation_id, incident_id, json.dumps([
                         "Repeated authentication failures preceded the successful login",
                         "IP 185.220.101.42 and location Moscow are inconsistent with the user's baseline",
                         "A previously unseen Linux device was associated with the login",
                     ]), json.dumps([
                         {"time": "09:41", "title": "Failed attempts began", "status": "complete"},
                         {"time": "09:53", "title": "Successful login", "status": "complete"},
                         {"time": "09:55", "title": "New device detected", "status": "complete"},
                     ]), "Investigation report: 3 supported indicators correlate around account maya.k.", now))
        for agent, action, status in sequence:
            conn.execute("INSERT INTO agent_activity VALUES (?, ?, ?, ?, ?, ?)",
                         (uuid.uuid4().hex, investigation_id, agent, action, status, now))
        conn.execute("INSERT OR IGNORE INTO threat_evidence VALUES (?, ?, ?, ?, ?)",
                     (uuid.uuid4().hex, incident_id, "EVT-9841", "Authentication pattern", "8 failures then one success within 12 minutes"))
        conn.execute("INSERT OR IGNORE INTO audit_logs VALUES (?, ?, ?, ?, ?, ?)",
                     (uuid.uuid4().hex, "ARAN AI", "INVESTIGATION_CREATED", incident_id, "Predefined or natural-language investigation requested", now))
    return {
        "investigation_id": investigation_id,
        "incident_id": incident_id,
        "mode": "demo",
        "summary": "ARAN found a correlated authentication sequence with three evidence-backed indicators. The result is suspicious but not conclusive.",
        "risk_score": 96,
        "severity": "Critical",
        "findings": [
            "8 failed authentication attempts occurred within 12 minutes",
            "A successful login followed from IP 185.220.101.42",
            "The login originated from Moscow and a new Linux device",
        ],
        "recommended_actions": ["Request password reset", "Recommend MFA activation", "Escalate to administrator"],
        "activities": [{"agent": a, "action": b, "status": c} for a, b, c in sequence],
    }


@app.post("/api/response-actions")
def response_action(request: ActionRequest):
    if request.decision not in {"approved", "rejected"}:
        raise HTTPException(400, "Decision must be approved or rejected")
    action_id = "ACT-" + uuid.uuid4().hex[:8].upper()
    status = "approved - completed in simulation" if request.decision == "approved" else "rejected"
    now = utc_now()
    with connect() as conn:
        conn.execute("INSERT INTO response_actions VALUES (?, ?, ?, ?, ?, ?)",
                     (action_id, request.incident_id, request.action, status, "Administrator", now))
        conn.execute("INSERT INTO audit_logs VALUES (?, ?, ?, ?, ?, ?)",
                     (uuid.uuid4().hex, "Administrator", "RESPONSE_" + request.decision.upper(), request.incident_id, request.action, now))
    return {"id": action_id, "status": status}


@app.post("/api/events/upload")
async def upload_events(file: UploadFile = File(...)):
    content = (await file.read()).decode("utf-8-sig")
    records = []
    if file.filename.lower().endswith(".json"):
        parsed = json.loads(content)
        records = parsed if isinstance(parsed, list) else parsed.get("events", [])
    else:
        records = list(csv.DictReader(io.StringIO(content)))

    accepted = 0
    failed_logins = 0
    unusual_ips = set()
    for row in records:
        event_id = str(row.get("id") or row.get("event_id") or "EVT-" + uuid.uuid4().hex[:6].upper())
        status = str(row.get("status") or row.get("outcome") or "").lower()
        category = str(row.get("category") or "Authentication")
        user_name = str(row.get("user") or row.get("username") or "unknown")
        source_ip = str(row.get("ip") or row.get("source_ip") or "0.0.0.0")
        description = str(row.get("description") or "Imported security log")
        failed = "fail" in status or "fail" in description.lower()
        if failed:
            failed_logins += 1
        unusual_ips.add(source_ip) if source_ip != "10.0.0.0" else None
        severity = "High" if failed else "Medium" if len(unusual_ips) > 2 else "Low"
        with connect() as conn:
            conn.execute("INSERT OR REPLACE INTO security_events VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                         (event_id, str(row.get("timestamp") or utc_now()), category, severity, source_ip,
                          user_name, str(row.get("device") or "Unknown"), str(row.get("location") or "Unknown"),
                          description, 75 if failed else 35))
        accepted += 1
    return {
        "accepted": accepted,
        "failed_login_attempts": failed_logins,
        "suspicious_ip_count": len(unusual_ips),
        "result": "Validation complete" if accepted else "No valid records found",
    }
