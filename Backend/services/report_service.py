"""
Configurable Scheduled Report Builder Service + ReportLab PDF Exporter.
"""
from datetime import datetime, timedelta, timezone
from io import BytesIO
import re
from typing import Any, Dict, List, Optional, Tuple
from uuid import UUID

from fastapi import HTTPException, status
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import getSampleStyleSheet, ParagraphStyle
from reportlab.lib.units import mm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from sqlalchemy import func
from sqlalchemy.orm import Session

from core.access_scope import get_accessible_project_ids
from models.issue import Issue
from models.project import Project
from models.report import GeneratedReport, ReportConfig
from models.role import Role
from models.tenant import Tenant
from models.test_execution import TestExecutionResult, TestRun
from models.test_management import TestCase
from models.time_log import TimeLog
from models.user import User
from services.email_service import send_report_email
from services.sla_service import SlaService


def _parse_hhmm(schedule_time: str) -> Tuple[int, int]:
    try:
        parts = (schedule_time or "09:00").split(":")
        return int(parts[0]), int(parts[1])
    except Exception:
        return 9, 0


def compute_next_run_at(
    frequency: str,
    schedule_day: Optional[int],
    schedule_time: str,
    now: Optional[datetime] = None,
) -> Optional[datetime]:
    freq = (frequency or "MANUAL").upper()
    if freq == "MANUAL":
        return None
    now_utc = now or datetime.now(timezone.utc)
    if now_utc.tzinfo is None:
        now_utc = now_utc.replace(tzinfo=timezone.utc)
    hh, mm_val = _parse_hhmm(schedule_time)
    candidate = now_utc.replace(hour=hh, minute=mm_val, second=0, microsecond=0)

    if freq == "DAILY":
        if candidate <= now_utc:
            candidate += timedelta(days=1)
        return candidate

    if freq == "WEEKLY":
        target_wd = int(schedule_day if schedule_day is not None and 0 <= schedule_day <= 6 else 0)
        days_ahead = (target_wd - candidate.weekday()) % 7
        candidate = candidate + timedelta(days=days_ahead)
        if candidate <= now_utc:
            candidate += timedelta(days=7)
        return candidate

    if freq == "MONTHLY":
        target_dom = int(schedule_day if schedule_day is not None and 1 <= schedule_day <= 28 else 1)
        candidate = candidate.replace(day=target_dom)
        if candidate <= now_utc:
            year = candidate.year + (1 if candidate.month == 12 else 0)
            month = 1 if candidate.month == 12 else candidate.month + 1
            candidate = candidate.replace(year=year, month=month, day=target_dom)
        return candidate

    return None


def _user_name(u: Optional[User]) -> str:
    if not u:
        return ""
    return f"{u.first_name or ''} {u.last_name or ''}".strip() or u.email


class ReportService:

    @staticmethod
    def _resolve_recipient_label(db: Session, tenant_id: UUID, cfg: ReportConfig) -> Optional[str]:
        if cfg.recipient_type == "USER" and cfg.recipient_user_id:
            u = db.query(User).filter(User.tenant_id == tenant_id, User.id == cfg.recipient_user_id).first()
            return _user_name(u) if u else None
        if cfg.recipient_type == "ROLE" and cfg.recipient_role_id:
            r = db.query(Role).filter(Role.tenant_id == tenant_id, Role.id == cfg.recipient_role_id).first()
            return f"Role: {r.role_name}" if r else None
        return None

    @staticmethod
    def _to_config_dict(db: Session, tenant_id: UUID, cfg: ReportConfig) -> Dict[str, Any]:
        return {
            "id": cfg.id,
            "tenant_id": cfg.tenant_id,
            "created_by_user_id": cfg.created_by_user_id,
            "name": cfg.name,
            "description": cfg.description,
            "project_ids": list(cfg.project_ids or []),
            "included_sections": list(cfg.included_sections or []),
            "comparisons": list(cfg.comparisons or []),
            "date_range_days": cfg.date_range_days,
            "frequency": cfg.frequency,
            "schedule_day": cfg.schedule_day,
            "schedule_time": cfg.schedule_time,
            "recipient_type": cfg.recipient_type,
            "recipient_user_id": cfg.recipient_user_id,
            "recipient_role_id": cfg.recipient_role_id,
            "recipient_label": ReportService._resolve_recipient_label(db, tenant_id, cfg),
            "is_active": cfg.is_active,
            "last_generated_at": cfg.last_generated_at,
            "next_run_at": cfg.next_run_at,
            "created_at": cfg.created_at,
            "updated_at": cfg.updated_at,
        }

    @staticmethod
    def _validate_recipient(
        db: Session,
        tenant_id: UUID,
        recipient_type: str,
        recipient_user_id: Optional[UUID],
        recipient_role_id: Optional[UUID],
    ) -> Tuple[Optional[UUID], Optional[UUID]]:
        if recipient_type == "NONE":
            return None, None
        if recipient_type == "USER":
            if not recipient_user_id:
                raise HTTPException(status_code=400, detail="recipient_user_id is required")
            u = db.query(User).filter(User.id == recipient_user_id, User.tenant_id == tenant_id, User.is_active.is_(True)).first()
            if not u:
                raise HTTPException(status_code=404, detail="Recipient user not found in tenant")
            return u.id, None
        if recipient_type == "ROLE":
            if not recipient_role_id:
                raise HTTPException(status_code=400, detail="recipient_role_id is required")
            r = db.query(Role).filter(Role.id == recipient_role_id, Role.tenant_id == tenant_id, Role.is_active.is_(True)).first()
            if not r:
                raise HTTPException(status_code=404, detail="Recipient role not found in tenant")
            return None, r.id
        raise HTTPException(status_code=400, detail="Invalid recipient_type")

    @staticmethod
    def list_configs(db: Session, tenant_id: UUID) -> List[Dict[str, Any]]:
        rows = (
            db.query(ReportConfig)
            .filter(ReportConfig.tenant_id == tenant_id)
            .order_by(ReportConfig.created_at.desc())
            .all()
        )
        return [ReportService._to_config_dict(db, tenant_id, c) for c in rows]

    @staticmethod
    def create_config(db: Session, tenant_id: UUID, current_user: User, data: Dict[str, Any]) -> Dict[str, Any]:
        uid, rid = ReportService._validate_recipient(
            db, tenant_id, data.get("recipient_type", "NONE"), data.get("recipient_user_id"), data.get("recipient_role_id")
        )
        freq = data.get("frequency", "MANUAL")
        is_active = bool(data.get("is_active", True))
        sched_day = data.get("schedule_day")
        sched_time = data.get("schedule_time", "09:00")
        next_run = compute_next_run_at(freq, sched_day, sched_time) if is_active and freq != "MANUAL" else None

        cfg = ReportConfig(
            tenant_id=tenant_id,
            created_by_user_id=current_user.id,
            name=data["name"].strip(),
            description=data.get("description"),
            project_ids=[str(pid) for pid in (data.get("project_ids") or [])],
            included_sections=list(data.get("included_sections") or []),
            comparisons=list(data.get("comparisons") or []),
            date_range_days=data.get("date_range_days"),
            frequency=freq,
            schedule_day=sched_day,
            schedule_time=sched_time,
            recipient_type=data.get("recipient_type", "NONE"),
            recipient_user_id=uid,
            recipient_role_id=rid,
            is_active=is_active,
            next_run_at=next_run,
        )
        db.add(cfg)
        db.commit()
        db.refresh(cfg)
        return ReportService._to_config_dict(db, tenant_id, cfg)

    @staticmethod
    def update_config(db: Session, tenant_id: UUID, config_id: UUID, data: Dict[str, Any]) -> Dict[str, Any]:
        cfg = db.query(ReportConfig).filter(ReportConfig.id == config_id, ReportConfig.tenant_id == tenant_id).first()
        if not cfg:
            raise HTTPException(status_code=404, detail="Report configuration not found")

        if "name" in data and data["name"] is not None:
            cfg.name = data["name"].strip()
        if "description" in data:
            cfg.description = data["description"]
        if "project_ids" in data and data["project_ids"] is not None:
            cfg.project_ids = [str(pid) for pid in data["project_ids"]]
        if "included_sections" in data and data["included_sections"] is not None:
            cfg.included_sections = list(data["included_sections"])
        if "comparisons" in data and data["comparisons"] is not None:
            cfg.comparisons = list(data["comparisons"])
        if "date_range_days" in data:
            cfg.date_range_days = data["date_range_days"]
        if "frequency" in data and data["frequency"] is not None:
            cfg.frequency = data["frequency"]
        if "schedule_day" in data:
            cfg.schedule_day = data["schedule_day"]
        if "schedule_time" in data and data["schedule_time"] is not None:
            cfg.schedule_time = data["schedule_time"]
        if "is_active" in data and data["is_active"] is not None:
            cfg.is_active = bool(data["is_active"])

        if not cfg.included_sections and not cfg.comparisons:
            raise HTTPException(status_code=400, detail="Select at least one report section or comparison block")

        if any(k in data for k in ("recipient_type", "recipient_user_id", "recipient_role_id")):
            rec_type = data.get("recipient_type", cfg.recipient_type)
            raw_uid = data.get("recipient_user_id", cfg.recipient_user_id)
            raw_rid = data.get("recipient_role_id", cfg.recipient_role_id)
            uid, rid = ReportService._validate_recipient(db, tenant_id, rec_type, raw_uid, raw_rid)
            cfg.recipient_type = rec_type
            cfg.recipient_user_id = uid
            cfg.recipient_role_id = rid

        cfg.next_run_at = (
            compute_next_run_at(cfg.frequency, cfg.schedule_day, cfg.schedule_time)
            if cfg.is_active and cfg.frequency != "MANUAL"
            else None
        )
        db.commit()
        db.refresh(cfg)
        return ReportService._to_config_dict(db, tenant_id, cfg)

    @staticmethod
    def delete_config(db: Session, tenant_id: UUID, config_id: UUID) -> None:
        cfg = db.query(ReportConfig).filter(ReportConfig.id == config_id, ReportConfig.tenant_id == tenant_id).first()
        if not cfg:
            raise HTTPException(status_code=404, detail="Report configuration not found")
        db.delete(cfg)
        db.commit()

    @staticmethod
    def _compute_period_metrics(
        db: Session,
        tenant_id: UUID,
        project_uuids: Optional[List[UUID]],
        start_dt: Optional[datetime],
        end_dt: Optional[datetime],
    ) -> Dict[str, Any]:
        issue_q = db.query(Issue).filter(Issue.tenant_id == tenant_id, Issue.is_deleted.is_(False))
        tc_q = db.query(TestCase).filter(TestCase.tenant_id == tenant_id, TestCase.is_deleted.is_(False))
        run_q = db.query(TestRun).filter(TestRun.tenant_id == tenant_id)
        res_q = db.query(TestExecutionResult).filter(TestExecutionResult.tenant_id == tenant_id)
        tl_q = db.query(TimeLog).filter(TimeLog.tenant_id == tenant_id)
        proj_q = db.query(Project).filter(Project.tenant_id == tenant_id)

        if project_uuids is not None:
            if len(project_uuids) == 0:
                issue_q = issue_q.filter(False)
                tc_q = tc_q.filter(False)
                run_q = run_q.filter(False)
                res_q = res_q.filter(False)
                tl_q = tl_q.filter(False)
                proj_q = proj_q.filter(False)
            else:
                issue_q = issue_q.filter(Issue.project_id.in_(project_uuids))
                tc_q = tc_q.filter(TestCase.project_id.in_(project_uuids))
                run_q = run_q.filter(TestRun.project_id.in_(project_uuids))
                res_q = res_q.filter(TestExecutionResult.project_id.in_(project_uuids))
                tl_q = tl_q.filter(TimeLog.project_id.in_(project_uuids))
                proj_q = proj_q.filter(Project.id.in_(project_uuids))

        if start_dt is not None:
            issue_q = issue_q.filter(Issue.created_at >= start_dt)
            tc_q = tc_q.filter(TestCase.created_at >= start_dt)
            run_q = run_q.filter(TestRun.created_at >= start_dt)
            res_q = res_q.filter(TestExecutionResult.created_at >= start_dt)
            tl_q = tl_q.filter(TimeLog.created_at >= start_dt)
        if end_dt is not None:
            issue_q = issue_q.filter(Issue.created_at < end_dt)
            tc_q = tc_q.filter(TestCase.created_at < end_dt)
            run_q = run_q.filter(TestRun.created_at < end_dt)
            res_q = res_q.filter(TestExecutionResult.created_at < end_dt)
            tl_q = tl_q.filter(TimeLog.created_at < end_dt)

        issues = issue_q.all()
        bugs = [i for i in issues if (i.issue_category or "").upper() == "BUG"]
        non_bug_issues = [i for i in issues if (i.issue_category or "").upper() != "BUG"]
        SlaService.attach_sla_metadata(db, tenant_id, bugs)

        bugs_closed = sum(1 for b in bugs if b.closed_at is not None or (b.sla_status == "MET"))
        bugs_open = len(bugs) - bugs_closed

        by_priority: Dict[str, int] = {}
        for b in bugs:
            pname = b.priority.display_name if getattr(b, "priority", None) else "Unspecified"
            by_priority[pname] = by_priority.get(pname, 0) + 1

        sla_on_track = sum(1 for b in bugs if b.sla_status == "ON_TRACK")
        sla_at_risk = sum(1 for b in bugs if b.sla_status == "AT_RISK")
        sla_breached = sum(1 for b in bugs if b.sla_status == "BREACHED")
        sla_met = sum(1 for b in bugs if b.sla_status == "MET")
        sla_escalated = sum(1 for b in bugs if b.sla_escalated_at is not None)
        sla_total_eval = sla_met + sla_breached
        sla_compliance_pct = round((sla_met / sla_total_eval) * 100, 1) if sla_total_eval > 0 else 100.0

        test_cases = tc_q.all()
        test_runs = run_q.all()
        exec_results = res_q.all()
        passed = sum(1 for r in exec_results if (r.status or "").upper() == "PASSED")
        failed = sum(1 for r in exec_results if (r.status or "").upper() == "FAILED")
        blocked = sum(1 for r in exec_results if (r.status or "").upper() == "BLOCKED")
        total_exec = len(exec_results)
        pass_rate = round((passed / total_exec) * 100, 1) if total_exec > 0 else 0.0

        time_logs = tl_q.all()
        total_logged_hours = round(sum(float(tl.hours or 0) for tl in time_logs), 2)
        total_estimated_hours = round(sum(float(i.estimated_hours or 0) for i in issues), 2)
        total_actual_hours = round(sum(float(i.actual_hours or 0) for i in issues), 2) or total_logged_hours

        projects = proj_q.all()
        active_projects = sum(1 for p in projects if p.is_active)

        return {
            "issues": issues,
            "bugs": bugs,
            "bugs_total": len(bugs),
            "bugs_open": bugs_open,
            "bugs_closed": bugs_closed,
            "bugs_by_priority": by_priority,
            "issues_total": len(non_bug_issues),
            "test_cases_total": len(test_cases),
            "test_runs_total": len(test_runs),
            "exec_total": total_exec,
            "exec_passed": passed,
            "exec_failed": failed,
            "exec_blocked": blocked,
            "pass_rate_pct": pass_rate,
            "sla_on_track": sla_on_track,
            "sla_at_risk": sla_at_risk,
            "sla_breached": sla_breached,
            "sla_met": sla_met,
            "sla_escalated": sla_escalated,
            "sla_compliance_pct": sla_compliance_pct,
            "logged_hours": total_logged_hours,
            "estimated_hours": total_estimated_hours,
            "actual_hours": total_actual_hours,
            "projects_total": len(projects),
            "projects_active": active_projects,
            "projects_list": projects,
        }

    @staticmethod
    def generate_report(
        db: Session,
        tenant_id: UUID,
        config_id: UUID,
        current_user: Optional[User] = None,
        trigger_type: str = "MANUAL",
    ) -> Dict[str, Any]:
        cfg = db.query(ReportConfig).filter(ReportConfig.id == config_id, ReportConfig.tenant_id == tenant_id).first()
        if not cfg:
            raise HTTPException(status_code=404, detail="Report configuration not found")

        tenant = db.query(Tenant).filter(Tenant.id == tenant_id).first()
        tenant_name = tenant.tenant_name if tenant else "Workspace"

        # Scope projects (config filter intersected with user accessible projects if present)
        scoped_projects: Optional[List[UUID]] = None
        if cfg.project_ids:
            scoped_projects = []
            for pid in cfg.project_ids:
                try:
                    scoped_projects.append(UUID(str(pid)))
                except ValueError:
                    pass
        if current_user is not None:
            allowed = get_accessible_project_ids(db, current_user, tenant_id)
            if allowed is not None:
                if scoped_projects is None:
                    scoped_projects = list(allowed)
                else:
                    scoped_projects = [p for p in scoped_projects if p in allowed]

        now_utc = datetime.now(timezone.utc)
        start_dt = (now_utc - timedelta(days=cfg.date_range_days)) if cfg.date_range_days else None
        curr = ReportService._compute_period_metrics(db, tenant_id, scoped_projects, start_dt, None)

        sections_data: Dict[str, Any] = {}
        inc = set(cfg.included_sections or [])

        if "bugs_summary" in inc:
            sections_data["bugs_summary"] = {
                "title": "Bugs Summary",
                "total_bugs": curr["bugs_total"],
                "open_bugs": curr["bugs_open"],
                "closed_bugs": curr["bugs_closed"],
                "by_priority": curr["bugs_by_priority"],
            }
        if "test_cases_summary" in inc:
            sections_data["test_cases_summary"] = {
                "title": "Test Cases Summary",
                "total_test_cases": curr["test_cases_total"],
            }
        if "test_execution" in inc:
            sections_data["test_execution"] = {
                "title": "Test Execution & Runs",
                "total_runs": curr["test_runs_total"],
                "total_results": curr["exec_total"],
                "passed": curr["exec_passed"],
                "failed": curr["exec_failed"],
                "blocked": curr["exec_blocked"],
                "pass_rate_pct": curr["pass_rate_pct"],
            }
        if "sla_compliance" in inc:
            sections_data["sla_compliance"] = {
                "title": "Bug SLA & Escalations",
                "on_track": curr["sla_on_track"],
                "at_risk": curr["sla_at_risk"],
                "breached": curr["sla_breached"],
                "met": curr["sla_met"],
                "escalated": curr["sla_escalated"],
                "compliance_pct": curr["sla_compliance_pct"],
            }
        if "timesheets" in inc:
            sections_data["timesheets"] = {
                "title": "Timesheets & Effort",
                "logged_hours": curr["logged_hours"],
                "estimated_hours": curr["estimated_hours"],
                "actual_hours": curr["actual_hours"],
            }
        if "projects_overview" in inc:
            sections_data["projects_overview"] = {
                "title": "Projects Overview",
                "total_projects": curr["projects_total"],
                "active_projects": curr["projects_active"],
            }

        comparisons_data: List[Dict[str, Any]] = []
        cmp_set = set(cfg.comparisons or [])

        def _add_vs(key: str, title: str, left_label: str, left_val: float, right_label: str, right_val: float, unit: str = ""):
            comparisons_data.append(
                {
                    "key": key,
                    "title": title,
                    "left_label": left_label,
                    "left_value": left_val,
                    "right_label": right_label,
                    "right_value": right_val,
                    "unit": unit,
                }
            )

        if "bugs_created_vs_resolved" in cmp_set:
            _add_vs("bugs_created_vs_resolved", "Bugs Created vs Resolved", "Created", curr["bugs_total"], "Resolved", curr["bugs_closed"])
        if "test_pass_vs_fail" in cmp_set:
            _add_vs("test_pass_vs_fail", "Test Cases Passed vs Failed", "Passed", curr["exec_passed"], "Failed", curr["exec_failed"])
        if "sla_met_vs_breached" in cmp_set:
            _add_vs("sla_met_vs_breached", "SLA Met vs Breached", "SLA Met", curr["sla_met"], "Breached", curr["sla_breached"])
        if "estimated_vs_actual_hours" in cmp_set:
            _add_vs("estimated_vs_actual_hours", "Estimated vs Actual Hours", "Estimated", curr["estimated_hours"], "Actual", curr["actual_hours"], unit="h")
        if "bugs_vs_issues" in cmp_set:
            _add_vs("bugs_vs_issues", "Bugs vs Issues / Tasks", "Bugs", curr["bugs_total"], "Issues / Tasks", curr["issues_total"])

        previous_period_data: Optional[List[Dict[str, Any]]] = None
        if "previous_period" in cmp_set and cfg.date_range_days:
            prev_start = start_dt - timedelta(days=cfg.date_range_days)  # type: ignore[operator]
            prev = ReportService._compute_period_metrics(db, tenant_id, scoped_projects, prev_start, start_dt)
            previous_period_data = [
                {"metric": "Bugs Created", "current": curr["bugs_total"], "previous": prev["bugs_total"]},
                {"metric": "Bugs Resolved", "current": curr["bugs_closed"], "previous": prev["bugs_closed"]},
                {"metric": "Test Cases", "current": curr["test_cases_total"], "previous": prev["test_cases_total"]},
                {"metric": "Test Pass Rate (%)", "current": curr["pass_rate_pct"], "previous": prev["pass_rate_pct"]},
                {"metric": "Logged Hours", "current": curr["logged_hours"], "previous": prev["logged_hours"]},
            ]

        project_vs_project_data: Optional[List[Dict[str, Any]]] = None
        if "project_vs_project" in cmp_set:
            proj_rows: List[Dict[str, Any]] = []
            for p in curr["projects_list"][:12]:
                pm = ReportService._compute_period_metrics(db, tenant_id, [p.id], start_dt, None)
                proj_rows.append(
                    {
                        "project_id": str(p.id),
                        "project_name": p.name,
                        "bugs_total": pm["bugs_total"],
                        "bugs_closed": pm["bugs_closed"],
                        "test_cases": pm["test_cases_total"],
                        "pass_rate_pct": pm["pass_rate_pct"],
                        "sla_breached": pm["sla_breached"],
                        "logged_hours": pm["logged_hours"],
                    }
                )
            project_vs_project_data = proj_rows

        snapshot = {
            "tenant_name": tenant_name,
            "report_name": cfg.name,
            "description": cfg.description,
            "date_range_label": f"Last {cfg.date_range_days} days" if cfg.date_range_days else "All Time",
            "generated_at": now_utc.isoformat(),
            "sections": sections_data,
            "comparisons": comparisons_data,
            "previous_period": previous_period_data,
            "project_vs_project": project_vs_project_data,
        }

        gen = GeneratedReport(
            tenant_id=tenant_id,
            report_config_id=cfg.id,
            report_name=cfg.name,
            trigger_type=trigger_type,
            generated_by_user_id=current_user.id if current_user else None,
            snapshot_data=snapshot,
            emailed_to=[],
            generated_at=now_utc,
        )
        db.add(gen)
        db.flush()

        # Email delivery if configured
        emailed_to: List[str] = []
        if cfg.recipient_type in ("USER", "ROLE"):
            recipients: List[User] = []
            if cfg.recipient_type == "USER" and cfg.recipient_user_id:
                u = db.query(User).filter(User.id == cfg.recipient_user_id, User.tenant_id == tenant_id, User.is_active.is_(True)).first()
                if u:
                    recipients.append(u)
            elif cfg.recipient_type == "ROLE" and cfg.recipient_role_id:
                recipients = db.query(User).filter(User.role_id == cfg.recipient_role_id, User.tenant_id == tenant_id, User.is_active.is_(True)).all()

            if recipients:
                pdf_bytes = ReportService.render_report_pdf(gen)
                safe_fname = re.sub(r"[^a-zA-Z0-9_-]", "_", cfg.name)[:60] or "report"
                summary_lines = []
                for sec in sections_data.values():
                    summary_lines.append(sec.get("title", "Section"))
                for cmp_item in comparisons_data:
                    summary_lines.append(
                        f"{cmp_item['title']}: {cmp_item['left_label']}={cmp_item['left_value']}{cmp_item['unit']} vs {cmp_item['right_label']}={cmp_item['right_value']}{cmp_item['unit']}"
                    )
                for r_user in recipients:
                    send_report_email(
                        recipient_email=r_user.email,
                        recipient_name=_user_name(r_user),
                        report_name=cfg.name,
                        generated_at_str=now_utc.strftime("%Y-%m-%d %H:%M UTC"),
                        summary_lines=summary_lines,
                        pdf_bytes=pdf_bytes,
                        pdf_filename=f"{safe_fname}.pdf",
                    )
                    emailed_to.append(r_user.email)

        gen.emailed_to = emailed_to
        cfg.last_generated_at = now_utc
        cfg.next_run_at = (
            compute_next_run_at(cfg.frequency, cfg.schedule_day, cfg.schedule_time, now=now_utc)
            if cfg.is_active and cfg.frequency != "MANUAL"
            else None
        )
        db.commit()
        db.refresh(gen)
        return ReportService._to_generated_detail_dict(gen)

    @staticmethod
    def _to_generated_summary_dict(gen: GeneratedReport) -> Dict[str, Any]:
        snap = gen.snapshot_data or {}
        sections = snap.get("sections") or {}
        cmps = snap.get("comparisons") or []
        cmp_keys = [c.get("key") for c in cmps if c.get("key")]
        if snap.get("previous_period") is not None:
            cmp_keys.append("previous_period")
        if snap.get("project_vs_project") is not None:
            cmp_keys.append("project_vs_project")
        return {
            "id": gen.id,
            "tenant_id": gen.tenant_id,
            "report_config_id": gen.report_config_id,
            "report_name": gen.report_name,
            "trigger_type": gen.trigger_type,
            "generated_by_user_id": gen.generated_by_user_id,
            "emailed_to": list(gen.emailed_to or []),
            "generated_at": gen.generated_at,
            "included_sections": list(sections.keys()),
            "comparisons": cmp_keys,
        }

    @staticmethod
    def _to_generated_detail_dict(gen: GeneratedReport) -> Dict[str, Any]:
        d = ReportService._to_generated_summary_dict(gen)
        d["snapshot_data"] = dict(gen.snapshot_data or {})
        return d

    @staticmethod
    def list_generated_reports(db: Session, tenant_id: UUID, limit: int = 50) -> List[Dict[str, Any]]:
        rows = (
            db.query(GeneratedReport)
            .filter(GeneratedReport.tenant_id == tenant_id)
            .order_by(GeneratedReport.generated_at.desc())
            .limit(limit)
            .all()
        )
        return [ReportService._to_generated_summary_dict(g) for g in rows]

    @staticmethod
    def get_generated_report(db: Session, tenant_id: UUID, generated_id: UUID) -> Dict[str, Any]:
        gen = db.query(GeneratedReport).filter(GeneratedReport.id == generated_id, GeneratedReport.tenant_id == tenant_id).first()
        if not gen:
            raise HTTPException(status_code=404, detail="Generated report not found")
        return ReportService._to_generated_detail_dict(gen)

    @staticmethod
    def delete_generated_report(db: Session, tenant_id: UUID, generated_id: UUID) -> None:
        gen = db.query(GeneratedReport).filter(GeneratedReport.id == generated_id, GeneratedReport.tenant_id == tenant_id).first()
        if not gen:
            raise HTTPException(status_code=404, detail="Generated report not found")
        db.delete(gen)
        db.commit()

    @staticmethod
    def export_generated_pdf(db: Session, tenant_id: UUID, generated_id: UUID) -> Tuple[bytes, str]:
        gen = db.query(GeneratedReport).filter(GeneratedReport.id == generated_id, GeneratedReport.tenant_id == tenant_id).first()
        if not gen:
            raise HTTPException(status_code=404, detail="Generated report not found")
        pdf_bytes = ReportService.render_report_pdf(gen)
        safe_name = re.sub(r"[^a-zA-Z0-9_-]", "_", gen.report_name)[:60] or "report"
        return pdf_bytes, f"{safe_name}.pdf"

    @staticmethod
    def render_report_pdf(gen: GeneratedReport) -> bytes:
        snap = gen.snapshot_data or {}
        buf = BytesIO()
        doc = SimpleDocTemplate(buf, pagesize=A4, leftMargin=16 * mm, rightMargin=16 * mm, topMargin=16 * mm, bottomMargin=16 * mm)
        styles = getSampleStyleSheet()
        title_style = ParagraphStyle("RptTitle", parent=styles["Heading1"], fontSize=18, textColor=colors.HexColor("#1e293b"), spaceAfter=4)
        sub_style = ParagraphStyle("RptSub", parent=styles["Normal"], fontSize=9.5, textColor=colors.HexColor("#475569"), spaceAfter=10)
        h2_style = ParagraphStyle("RptH2", parent=styles["Heading2"], fontSize=12.5, textColor=colors.HexColor("#0f172a"), spaceBefore=10, spaceAfter=6)

        elements: List[Any] = [
            Paragraph(f"{snap.get('report_name', gen.report_name)}", title_style),
            Paragraph(
                f"Workspace: {snap.get('tenant_name', 'Workspace')}  |  Range: {snap.get('date_range_label', 'All Time')}  |  Generated: {str(gen.generated_at)[:19]} UTC",
                sub_style,
            ),
        ]
        if snap.get("description"):
            elements.append(Paragraph(str(snap["description"]), styles["Normal"]))
            elements.append(Spacer(1, 6))

        def _styled_table(rows_data: List[List[str]], col_widths=None) -> Table:
            t = Table(rows_data, colWidths=col_widths)
            t.setStyle(
                TableStyle(
                    [
                        ("BACKGROUND", (0, 0), (-1, 0), colors.HexColor("#f1f5f9")),
                        ("TEXTCOLOR", (0, 0), (-1, 0), colors.HexColor("#0f172a")),
                        ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
                        ("FONTSIZE", (0, 0), (-1, -1), 9),
                        ("GRID", (0, 0), (-1, -1), 0.5, colors.HexColor("#cbd5e1")),
                        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                        ("LEFTPADDING", (0, 0), (-1, -1), 6),
                        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
                        ("TOPPADDING", (0, 0), (-1, -1), 5),
                        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
                    ]
                )
            )
            return t

        sections = snap.get("sections") or {}
        for sec_key, sec in sections.items():
            elements.append(Paragraph(sec.get("title", sec_key), h2_style))
            rows = [["Metric", "Value"]]
            for k, v in sec.items():
                if k == "title":
                    continue
                if isinstance(v, dict):
                    summary = ", ".join(f"{pk}: {pv}" for pk, pv in v.items()) or "None"
                    rows.append([k.replace("_", " ").title(), summary])
                else:
                    rows.append([k.replace("_", " ").title(), str(v)])
            elements.append(_styled_table(rows, col_widths=[70 * mm, 105 * mm]))
            elements.append(Spacer(1, 6))

        cmps = snap.get("comparisons") or []
        if cmps:
            elements.append(Paragraph("Metric vs Metric Comparisons", h2_style))
            cmp_rows = [["Comparison", "Left", "Right"]]
            for c in cmps:
                u = c.get("unit", "")
                cmp_rows.append([
                    c.get("title", ""),
                    f"{c.get('left_label', '')}: {c.get('left_value', 0)}{u}",
                    f"{c.get('right_label', '')}: {c.get('right_value', 0)}{u}",
                ])
            elements.append(_styled_table(cmp_rows, col_widths=[75 * mm, 50 * mm, 50 * mm]))
            elements.append(Spacer(1, 6))

        prev_period = snap.get("previous_period")
        if prev_period:
            elements.append(Paragraph("Current Period vs Previous Period", h2_style))
            p_rows = [["Metric", "Current", "Previous"]]
            for item in prev_period:
                p_rows.append([str(item["metric"]), str(item["current"]), str(item["previous"])])
            elements.append(_styled_table(p_rows, col_widths=[75 * mm, 50 * mm, 50 * mm]))
            elements.append(Spacer(1, 6))

        proj_vs = snap.get("project_vs_project")
        if proj_vs:
            elements.append(Paragraph("Project vs Project Comparison", h2_style))
            pv_rows = [["Project", "Bugs", "Closed", "Test Cases", "Pass %", "SLA Breached", "Hours"]]
            for pr in proj_vs:
                pv_rows.append([
                    str(pr["project_name"])[:24],
                    str(pr["bugs_total"]),
                    str(pr["bugs_closed"]),
                    str(pr["test_cases"]),
                    f"{pr['pass_rate_pct']}%",
                    str(pr["sla_breached"]),
                    str(pr["logged_hours"]),
                ])
            elements.append(_styled_table(pv_rows))

        doc.build(elements)
        return buf.getvalue()

    @staticmethod
    def run_due_scheduled_reports(db: Session, tenant_id: UUID) -> int:
        now_utc = datetime.now(timezone.utc)
        due_configs = (
            db.query(ReportConfig)
            .filter(
                ReportConfig.tenant_id == tenant_id,
                ReportConfig.is_active.is_(True),
                ReportConfig.frequency != "MANUAL",
                ReportConfig.next_run_at.isnot(None),
                ReportConfig.next_run_at <= now_utc,
            )
            .all()
        )
        count = 0
        for cfg in due_configs:
            ReportService.generate_report(db, tenant_id, cfg.id, current_user=None, trigger_type="SCHEDULED")
            count += 1
        return count
