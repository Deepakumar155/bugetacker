"""
Priority-based Bug SLA configuration, live status calculation, and escalation reporting.
"""
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from uuid import UUID

from fastapi import HTTPException, status
from sqlalchemy import or_
from sqlalchemy.orm import Session
from sqlalchemy.orm.attributes import flag_modified

from models.issue import Issue, IssueHistory
from models.master_data import MasterDataOption
from models.role import Role
from models.tenant import Tenant
from models.user import User
from models.workflow import WorkflowState
from services.email_service import send_sla_breach_email

DEFAULT_SLA_HOURS_BY_CODE: Dict[str, float] = {
    "CRITICAL": 4.0,
    "HIGH": 24.0,
    "MEDIUM": 72.0,
    "LOW": 168.0,
}
FALLBACK_SLA_HOURS = 48.0
DEFAULT_WARNING_THRESHOLD_PCT = 80


def _ensure_utc(dt: Optional[datetime]) -> Optional[datetime]:
    if dt is None:
        return None
    if dt.tzinfo is None:
        return dt.replace(tzinfo=timezone.utc)
    return dt.astimezone(timezone.utc)


def _user_display_name(user: Optional[User]) -> Optional[str]:
    if not user:
        return None
    full = f"{user.first_name or ''} {user.last_name or ''}".strip()
    return full or user.email


class SlaService:

    @staticmethod
    def _load_priority_options(db: Session, tenant_id: UUID) -> List[MasterDataOption]:
        return (
            db.query(MasterDataOption)
            .filter(
                MasterDataOption.category == "PRIORITY",
                MasterDataOption.is_active.is_(True),
                or_(
                    MasterDataOption.tenant_id == tenant_id,
                    MasterDataOption.tenant_id.is_(None),
                ),
            )
            .order_by(MasterDataOption.sort_order.asc(), MasterDataOption.display_name.asc())
            .all()
        )

    @staticmethod
    def _build_normalized_rules(
        db: Session,
        tenant: Tenant,
    ) -> List[Dict[str, Any]]:
        settings_dict = tenant.settings or {}
        saved_map = settings_dict.get("bug_priority_slas") or {}
        if not isinstance(saved_map, dict):
            saved_map = {}

        priorities = SlaService._load_priority_options(db, tenant.id)

        user_ids: List[UUID] = []
        role_ids: List[UUID] = []
        for raw in saved_map.values():
            if isinstance(raw, dict):
                uid = raw.get("escalate_to_user_id")
                rid = raw.get("escalate_to_role_id")
                if uid:
                    try:
                        user_ids.append(UUID(str(uid)))
                    except ValueError:
                        pass
                if rid:
                    try:
                        role_ids.append(UUID(str(rid)))
                    except ValueError:
                        pass

        users_by_id: Dict[str, User] = {}
        if user_ids:
            for u in db.query(User).filter(User.tenant_id == tenant.id, User.id.in_(user_ids)).all():
                users_by_id[str(u.id)] = u

        roles_by_id: Dict[str, Role] = {}
        if role_ids:
            for r in db.query(Role).filter(Role.tenant_id == tenant.id, Role.id.in_(role_ids)).all():
                roles_by_id[str(r.id)] = r

        rules: List[Dict[str, Any]] = []
        for p in priorities:
            pid = str(p.id)
            code = (p.code or "").upper()
            raw = saved_map.get(pid) or saved_map.get(code) or {}
            if not isinstance(raw, dict):
                raw = {}

            default_hours = DEFAULT_SLA_HOURS_BY_CODE.get(code, FALLBACK_SLA_HOURS)
            resolution_hours = float(raw.get("resolution_hours") or default_hours)
            warning_pct = int(raw.get("warning_threshold_pct") or DEFAULT_WARNING_THRESHOLD_PCT)
            esc_type = str(raw.get("escalate_to_type") or "NONE").upper()
            if esc_type not in ("NONE", "USER", "ROLE"):
                esc_type = "NONE"

            esc_user_id = str(raw["escalate_to_user_id"]) if raw.get("escalate_to_user_id") else None
            esc_role_id = str(raw["escalate_to_role_id"]) if raw.get("escalate_to_role_id") else None
            esc_enabled = bool(raw.get("escalation_enabled", esc_type != "NONE"))

            if esc_type == "NONE":
                esc_user_id = None
                esc_role_id = None
            elif esc_type == "USER":
                esc_role_id = None
            elif esc_type == "ROLE":
                esc_user_id = None

            user_obj = users_by_id.get(esc_user_id) if esc_user_id else None
            role_obj = roles_by_id.get(esc_role_id) if esc_role_id else None

            rules.append(
                {
                    "priority_id": pid,
                    "priority_code": p.code,
                    "priority_name": p.display_name,
                    "priority_color": p.color_hex,
                    "resolution_hours": resolution_hours,
                    "warning_threshold_pct": warning_pct,
                    "escalation_enabled": esc_enabled,
                    "escalate_to_type": esc_type,
                    "escalate_to_user_id": esc_user_id,
                    "escalate_to_user_name": _user_display_name(user_obj),
                    "escalate_to_role_id": esc_role_id,
                    "escalate_to_role_name": role_obj.role_name if role_obj else None,
                }
            )
        return rules

    @staticmethod
    def get_sla_settings(db: Session, tenant_id: UUID) -> Dict[str, Any]:
        tenant = db.query(Tenant).filter(Tenant.id == tenant_id).first()
        if not tenant:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tenant not found")
        settings_dict = tenant.settings or {}
        return {
            "reopen_grace_period_days": int(settings_dict.get("reopen_grace_period_days", 7)),
            "bug_priority_slas": SlaService._build_normalized_rules(db, tenant),
        }

    @staticmethod
    def update_sla_settings(
        db: Session,
        tenant_id: UUID,
        reopen_grace_period_days: int,
        bug_priority_slas: Optional[List[Dict[str, Any]]] = None,
    ) -> Dict[str, Any]:
        tenant = db.query(Tenant).filter(Tenant.id == tenant_id).first()
        if not tenant:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tenant not found")

        updated_settings = dict(tenant.settings or {})
        updated_settings["reopen_grace_period_days"] = reopen_grace_period_days

        if bug_priority_slas is not None:
            priorities_by_id = {
                str(p.id): p for p in SlaService._load_priority_options(db, tenant_id)
            }
            new_rules_map: Dict[str, Dict[str, Any]] = {}
            for item in bug_priority_slas:
                pid = str(item.get("priority_id") or "").strip()
                if pid not in priorities_by_id:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail=f"Invalid priority_id '{pid}' for this tenant",
                    )

                res_hours = float(item.get("resolution_hours") or 0)
                if res_hours <= 0 or res_hours > 720:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="resolution_hours must be > 0 and <= 720",
                    )

                warn_pct = int(item.get("warning_threshold_pct") or DEFAULT_WARNING_THRESHOLD_PCT)
                if warn_pct < 50 or warn_pct > 99:
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="warning_threshold_pct must be between 50 and 99",
                    )

                esc_type = str(item.get("escalate_to_type") or "NONE").upper()
                if esc_type not in ("NONE", "USER", "ROLE"):
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail="escalate_to_type must be NONE, USER, or ROLE",
                    )

                esc_enabled = bool(item.get("escalation_enabled", esc_type != "NONE"))
                esc_user_id: Optional[str] = None
                esc_role_id: Optional[str] = None

                if esc_type == "USER":
                    raw_uid = item.get("escalate_to_user_id")
                    if not raw_uid:
                        raise HTTPException(
                            status_code=status.HTTP_400_BAD_REQUEST,
                            detail="escalate_to_user_id is required when escalate_to_type is USER",
                        )
                    user = (
                        db.query(User)
                        .filter(
                            User.id == UUID(str(raw_uid)),
                            User.tenant_id == tenant_id,
                            User.is_active.is_(True),
                        )
                        .first()
                    )
                    if not user:
                        raise HTTPException(
                            status_code=status.HTTP_404_NOT_FOUND,
                            detail=f"Escalation user {raw_uid} not found or inactive in this tenant",
                        )
                    esc_user_id = str(user.id)

                elif esc_type == "ROLE":
                    raw_rid = item.get("escalate_to_role_id")
                    if not raw_rid:
                        raise HTTPException(
                            status_code=status.HTTP_400_BAD_REQUEST,
                            detail="escalate_to_role_id is required when escalate_to_type is ROLE",
                        )
                    role = (
                        db.query(Role)
                        .filter(
                            Role.id == UUID(str(raw_rid)),
                            Role.tenant_id == tenant_id,
                            Role.is_active.is_(True),
                        )
                        .first()
                    )
                    if not role:
                        raise HTTPException(
                            status_code=status.HTTP_404_NOT_FOUND,
                            detail=f"Escalation role {raw_rid} not found or inactive in this tenant",
                        )
                    esc_role_id = str(role.id)

                new_rules_map[pid] = {
                    "priority_id": pid,
                    "priority_code": priorities_by_id[pid].code,
                    "resolution_hours": res_hours,
                    "warning_threshold_pct": warn_pct,
                    "escalation_enabled": esc_enabled,
                    "escalate_to_type": esc_type,
                    "escalate_to_user_id": esc_user_id,
                    "escalate_to_role_id": esc_role_id,
                }
            updated_settings["bug_priority_slas"] = new_rules_map

        tenant.settings = updated_settings
        flag_modified(tenant, "settings")
        db.commit()
        db.refresh(tenant)
        return SlaService.get_sla_settings(db, tenant_id)

    @staticmethod
    def compute_bug_sla(
        issue: Issue,
        rules_by_priority_id: Dict[str, Dict[str, Any]],
        rules_by_code: Dict[str, Dict[str, Any]],
        now: Optional[datetime] = None,
    ) -> Optional[Dict[str, Any]]:
        if (issue.issue_category or "").upper() != "BUG":
            return None

        now_utc = _ensure_utc(now) or datetime.now(timezone.utc)
        created_at = _ensure_utc(issue.created_at) or now_utc

        pid = str(issue.priority_id) if issue.priority_id else ""
        pcode = (issue.priority.code.upper() if getattr(issue, "priority", None) and issue.priority.code else "")
        rule = rules_by_priority_id.get(pid) or rules_by_code.get(pcode)

        target_hours = float(rule["resolution_hours"]) if rule else DEFAULT_SLA_HOURS_BY_CODE.get(pcode, FALLBACK_SLA_HOURS)
        warn_pct = int(rule["warning_threshold_pct"]) if rule else DEFAULT_WARNING_THRESHOLD_PCT
        sla_due_at = created_at + timedelta(hours=target_hours)

        status_cat = (
            (getattr(issue, "status_category", None) or (issue.current_state.state_category if getattr(issue, "current_state", None) else "") or "")
            .upper()
        )
        is_resolved = issue.closed_at is not None or status_cat in ("RESOLVED", "CLOSED")

        if is_resolved:
            end_time = _ensure_utc(issue.closed_at) or _ensure_utc(issue.updated_at) or now_utc
            remaining_hours = round((sla_due_at - end_time).total_seconds() / 3600.0, 2)
            sla_status = "MET" if end_time <= sla_due_at else "BREACHED"
        else:
            remaining_hours = round((sla_due_at - now_utc).total_seconds() / 3600.0, 2)
            total_sec = max(target_hours * 3600.0, 1.0)
            elapsed_pct = ((now_utc - created_at).total_seconds() / total_sec) * 100.0
            if remaining_hours < 0:
                sla_status = "BREACHED"
            elif elapsed_pct >= warn_pct:
                sla_status = "AT_RISK"
            else:
                sla_status = "ON_TRACK"

        cf = issue.custom_field_values if isinstance(issue.custom_field_values, dict) else {}
        return {
            "sla_status": sla_status,
            "sla_target_hours": target_hours,
            "sla_due_at": sla_due_at,
            "sla_remaining_hours": remaining_hours,
            "sla_escalated_at": cf.get("_sla_escalated_at"),
            "sla_escalated_to": cf.get("_sla_escalated_to"),
            "rule": rule,
        }

    @staticmethod
    def attach_sla_metadata(db: Session, tenant_id: UUID, issues: List[Issue]) -> None:
        if not issues:
            return
        tenant = db.query(Tenant).filter(Tenant.id == tenant_id).first()
        if not tenant:
            return

        rules = SlaService._build_normalized_rules(db, tenant)
        rules_by_pid = {r["priority_id"]: r for r in rules}
        rules_by_code = {(r["priority_code"] or "").upper(): r for r in rules if r.get("priority_code")}
        now_utc = datetime.now(timezone.utc)

        for issue in issues:
            info = SlaService.compute_bug_sla(issue, rules_by_pid, rules_by_code, now=now_utc)
            if info is None:
                issue.sla_status = None
                issue.sla_target_hours = None
                issue.sla_due_at = None
                issue.sla_remaining_hours = None
                issue.sla_escalated_at = None
                issue.sla_escalated_to = None
            else:
                issue.sla_status = info["sla_status"]
                issue.sla_target_hours = info["sla_target_hours"]
                issue.sla_due_at = info["sla_due_at"]
                issue.sla_remaining_hours = info["sla_remaining_hours"]
                issue.sla_escalated_at = info["sla_escalated_at"]
                issue.sla_escalated_to = info["sla_escalated_to"]

    @staticmethod
    def check_and_escalate_breached_bugs(db: Session, tenant_id: UUID) -> Dict[str, Any]:
        tenant = db.query(Tenant).filter(Tenant.id == tenant_id).first()
        if not tenant:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Tenant not found")

        rules = SlaService._build_normalized_rules(db, tenant)
        rules_by_pid = {r["priority_id"]: r for r in rules}
        rules_by_code = {(r["priority_code"] or "").upper(): r for r in rules if r.get("priority_code")}

        open_bugs = (
            db.query(Issue)
            .filter(
                Issue.tenant_id == tenant_id,
                Issue.issue_category == "BUG",
                Issue.is_deleted.is_(False),
                Issue.closed_at.is_(None),
            )
            .all()
        )

        # Exclude bugs currently in a RESOLVED / CLOSED workflow state
        state_ids = list({b.current_state_id for b in open_bugs if b.current_state_id})
        state_cat_map: Dict[UUID, str] = {}
        if state_ids:
            for st in db.query(WorkflowState).filter(WorkflowState.id.in_(state_ids)).all():
                state_cat_map[st.id] = (st.state_category or "").upper()

        now_utc = datetime.now(timezone.utc)
        checked_count = 0
        breached_count = 0
        escalated_count = 0
        escalations: List[Dict[str, Any]] = []

        for bug in open_bugs:
            if state_cat_map.get(bug.current_state_id, "") in ("RESOLVED", "CLOSED"):
                continue

            checked_count += 1
            info = SlaService.compute_bug_sla(bug, rules_by_pid, rules_by_code, now=now_utc)
            if not info or info["sla_status"] != "BREACHED":
                continue

            breached_count += 1
            rule = info.get("rule")
            if not rule or not rule.get("escalation_enabled"):
                continue

            esc_type = rule.get("escalate_to_type", "NONE")
            if esc_type not in ("USER", "ROLE"):
                continue

            cf = dict(bug.custom_field_values or {}) if isinstance(bug.custom_field_values, dict) else {}
            if cf.get("_sla_escalated_priority_id") == str(bug.priority_id) and cf.get("_sla_escalated_at"):
                continue

            recipients: List[User] = []
            escalated_to_label = ""
            if esc_type == "USER" and rule.get("escalate_to_user_id"):
                u = (
                    db.query(User)
                    .filter(
                        User.id == UUID(rule["escalate_to_user_id"]),
                        User.tenant_id == tenant_id,
                        User.is_active.is_(True),
                    )
                    .first()
                )
                if u:
                    recipients.append(u)
                    escalated_to_label = _user_display_name(u) or u.email
            elif esc_type == "ROLE" and rule.get("escalate_to_role_id"):
                recipients = (
                    db.query(User)
                    .filter(
                        User.tenant_id == tenant_id,
                        User.role_id == UUID(rule["escalate_to_role_id"]),
                        User.is_active.is_(True),
                    )
                    .all()
                )
                role_name = rule.get("escalate_to_role_name") or "Configured Role"
                escalated_to_label = f"Role: {role_name}"

            if not recipients:
                continue

            overdue_hours = abs(float(info["sla_remaining_hours"]))
            priority_name = rule.get("priority_name") or "Priority"
            target_hours = float(info["sla_target_hours"])

            sent_emails: List[str] = []
            for r_user in recipients:
                send_sla_breach_email(
                    recipient_email=r_user.email,
                    recipient_name=_user_display_name(r_user) or r_user.email,
                    issue_key=bug.issue_key,
                    issue_title=bug.title,
                    priority_name=priority_name,
                    target_hours=target_hours,
                    overdue_hours=overdue_hours,
                    escalated_to_label=escalated_to_label,
                )
                sent_emails.append(r_user.email)

            escalated_at_iso = now_utc.isoformat()
            cf["_sla_escalated_at"] = escalated_at_iso
            cf["_sla_escalated_to"] = escalated_to_label
            cf["_sla_escalated_priority_id"] = str(bug.priority_id)
            cf["_sla_escalated_emails"] = sent_emails
            bug.custom_field_values = cf
            flag_modified(bug, "custom_field_values")

            db.add(
                IssueHistory(
                    tenant_id=tenant_id,
                    issue_id=bug.id,
                    changed_by_user_id=bug.reporter_id,
                    field_name="sla_escalation",
                    old_value=None,
                    new_value=f"SLA Breached ({target_hours:g}h) — Reported to {escalated_to_label}",
                )
            )
            escalated_count += 1
            escalations.append(
                {
                    "issue_id": str(bug.id),
                    "issue_key": bug.issue_key,
                    "priority_name": priority_name,
                    "escalated_to": escalated_to_label,
                    "recipients": sent_emails,
                }
            )

        if escalated_count > 0:
            db.commit()

        return {
            "checked_count": checked_count,
            "breached_count": breached_count,
            "escalated_count": escalated_count,
            "escalations": escalations,
        }
