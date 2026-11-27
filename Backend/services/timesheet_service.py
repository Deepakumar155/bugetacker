import uuid
from decimal import Decimal
from datetime import date, datetime, timezone
from typing import Optional, List, Dict, Any
from fastapi import HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import func

from models.time_log import TimeLog, Timesheet
from models.user import User
from models.role import Role
from models.approval_config import ApprovalConfig
from core.dependencies import has_permission
from schemas.time_log import (
    TimesheetGenerateRequest,
    TimesheetSubmitRequest,
    TimesheetRejectRequest,
    TimesheetResponse,
    TimeLogResponse,
)


class TimesheetService:

    @staticmethod
    def _is_tenant_admin(user: User) -> bool:
        return has_permission(user, "admin")

    @staticmethod
    def _to_response_dict(ts: Timesheet, db: Session, include_logs: bool = False) -> dict:
        user = ts.user
        approved_by = ts.approved_by
        approver_role = ts.approver_role

        user_name = f"{user.first_name or ''} {user.last_name or ''}".strip() if user else None
        user_email = user.email if user else None

        approved_by_name = (
            f"{approved_by.first_name or ''} {approved_by.last_name or ''}".strip()
            if approved_by else None
        )

        approver_role_name = approver_role.role_name if approver_role else None

        # Count linked time logs
        entries_count = db.query(TimeLog).filter(TimeLog.timesheet_id == ts.id).count()

        time_logs_data = None
        if include_logs:
            from services.time_log_service import TimeLogService
            logs = db.query(TimeLog).filter(TimeLog.timesheet_id == ts.id).order_by(TimeLog.spent_date.asc()).all()
            time_logs_data = [TimeLogService._to_response_dict(l, db) for l in logs]

        return {
            "id": ts.id,
            "tenant_id": ts.tenant_id,
            "user_id": ts.user_id,
            "user_name": user_name or user_email,
            "user_email": user_email,
            "period_start": ts.period_start,
            "period_end": ts.period_end,
            "total_hours": ts.total_hours,
            "status": ts.status,
            "submitted_at": ts.submitted_at,
            "approved_at": ts.approved_at,
            "approved_by_id": ts.approved_by_id,
            "approved_by_name": approved_by_name,
            "approver_role_id": ts.approver_role_id,
            "approver_role_name": approver_role_name,
            "rejection_reason": ts.rejection_reason,
            "notes": ts.notes,
            "entries_count": entries_count,
            "time_logs": time_logs_data,
            "created_at": ts.created_at,
            "updated_at": ts.updated_at,
        }

    @staticmethod
    def generate_timesheet(
        tenant_id: uuid.UUID,
        current_user: User,
        data: TimesheetGenerateRequest,
        db: Session
    ) -> dict:
        target_user_id = data.user_id or current_user.id

        # Only admins or timesheet managers can generate timesheets on behalf of another user
        if target_user_id != current_user.id and not has_permission(current_user, "timesheet:manage"):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authorized to generate timesheets for other team members"
            )
        if target_user_id != current_user.id:
            target_user = db.query(User.id).filter(User.id == target_user_id, User.tenant_id == tenant_id).first()
            if not target_user:
                raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Target user not found in this workspace")

        if data.period_end < data.period_start:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="period_end must be greater than or equal to period_start"
            )

        # Check existing timesheet for this user and period (exact or overlapping locked period)
        existing = db.query(Timesheet).filter(
            Timesheet.tenant_id == tenant_id,
            Timesheet.user_id == target_user_id,
            Timesheet.period_start == data.period_start,
            Timesheet.period_end == data.period_end
        ).first()

        if existing and existing.status in ("APPROVED", "SUBMITTED"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"A timesheet for this user and period is already {existing.status.lower()} and locked"
            )

        overlapping_locked = db.query(Timesheet.id).filter(
            Timesheet.tenant_id == tenant_id,
            Timesheet.user_id == target_user_id,
            Timesheet.period_start <= data.period_end,
            Timesheet.period_end >= data.period_start,
            Timesheet.status.in_(["APPROVED", "SUBMITTED"]),
        )
        if existing:
            overlapping_locked = overlapping_locked.filter(Timesheet.id != existing.id)
        if overlapping_locked.first():
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="This period overlaps with an already submitted or approved timesheet",
            )

        # Query all time logs in that window for this user that aren't locked in another timesheet
        time_logs = db.query(TimeLog).filter(
            TimeLog.tenant_id == tenant_id,
            TimeLog.user_id == target_user_id,
            TimeLog.spent_date >= data.period_start,
            TimeLog.spent_date <= data.period_end
        ).all()
        if existing:
            time_logs = [tl for tl in time_logs if tl.timesheet_id is None or tl.timesheet_id == existing.id]
        else:
            time_logs = [tl for tl in time_logs if tl.timesheet_id is None]

        total_hours = sum((log.hours for log in time_logs), Decimal("0.00"))

        if existing:
            ts = existing
            ts.total_hours = total_hours
            if data.notes:
                ts.notes = data.notes
            if ts.status == "REJECTED":
                ts.status = "DRAFT"
                ts.rejection_reason = None
        else:
            ts = Timesheet(
                tenant_id=tenant_id,
                user_id=target_user_id,
                period_start=data.period_start,
                period_end=data.period_end,
                total_hours=total_hours,
                status="DRAFT",
                notes=data.notes
            )
            db.add(ts)
            db.flush()

        # Link all time logs to this timesheet
        for log in time_logs:
            log.timesheet_id = ts.id

        db.commit()
        db.refresh(ts)

        if data.auto_submit:
            return TimesheetService.submit_timesheet(ts.id, tenant_id, current_user, data.notes, db)

        return TimesheetService._to_response_dict(ts, db, include_logs=True)

    @staticmethod
    def submit_timesheet(
        timesheet_id: uuid.UUID,
        tenant_id: uuid.UUID,
        current_user: User,
        notes: Optional[str],
        db: Session
    ) -> dict:
        ts = db.query(Timesheet).filter(
            Timesheet.id == timesheet_id,
            Timesheet.tenant_id == tenant_id
        ).first()

        if not ts:
            raise HTTPException(status_code=404, detail="Timesheet not found")

        is_owner = ts.user_id == current_user.id
        can_manage = has_permission(current_user, "timesheet:manage")
        if not (is_owner or can_manage):
            raise HTTPException(status_code=403, detail="Not authorized to submit this timesheet")

        if ts.status == "APPROVED":
            raise HTTPException(status_code=400, detail="Cannot submit an already approved timesheet")

        # Check tenant approval workflow configuration
        approval_config = db.query(ApprovalConfig).filter(
            ApprovalConfig.tenant_id == tenant_id,
            ApprovalConfig.entity_type == "TIMESHEET",
            ApprovalConfig.is_active == True
        ).first()

        approver_role_id = None
        approver_user_id = ts.approver_user_id
        role_ids, user_ids = TimesheetService._extract_timesheet_approvers(approval_config)
        if role_ids:
            try:
                approver_role_id = uuid.UUID(role_ids[0])
            except (ValueError, TypeError):
                pass
        if user_ids:
            try:
                approver_user_id = uuid.UUID(user_ids[0])
            except (ValueError, TypeError):
                pass

        ts.status = "SUBMITTED"
        ts.submitted_at = datetime.now(timezone.utc)
        ts.approver_role_id = approver_role_id
        ts.approver_user_id = approver_user_id
        ts.rejection_reason = None
        if notes:
            ts.notes = notes

        db.commit()
        db.refresh(ts)
        return TimesheetService._to_response_dict(ts, db, include_logs=True)

    @staticmethod
    def _extract_timesheet_approvers(approval_config: Optional[ApprovalConfig]) -> tuple[List[str], List[str]]:
        if not approval_config:
            return [], []
        role_ids: List[str] = []
        user_ids: List[str] = []
        steps = list(approval_config.approval_steps or [])
        if steps:
            for st in steps:
                for rid in (st.get("approver_role_ids") or []):
                    rid_str = str(rid)
                    if rid_str not in role_ids:
                        role_ids.append(rid_str)
                for uid in (st.get("approver_user_ids") or []):
                    uid_str = str(uid)
                    if uid_str not in user_ids:
                        user_ids.append(uid_str)
        elif approval_config.approver_role_ids:
            role_ids = [str(rid) for rid in approval_config.approver_role_ids]
        return role_ids, user_ids

    @staticmethod
    def _can_approve_timesheet(ts: Timesheet, current_user: User, db: Session) -> bool:
        # Tenant Admin or explicit timesheet approval/management permissions can approve
        if has_permission(current_user, "timesheet:manage") or has_permission(current_user, "timesheet:approve"):
            return True

        # Check if direct designated approver
        if ts.approver_user_id and ts.approver_user_id == current_user.id:
            return True

        # Check approval config for TIMESHEET (supports role-based and person-based rules)
        approval_config = db.query(ApprovalConfig).filter(
            ApprovalConfig.tenant_id == ts.tenant_id,
            ApprovalConfig.entity_type == "TIMESHEET",
            ApprovalConfig.is_active == True
        ).first()

        role_ids, user_ids = TimesheetService._extract_timesheet_approvers(approval_config)
        if str(current_user.id) in user_ids:
            return True
        if current_user.role_id and current_user.role and current_user.role.is_active and str(current_user.role_id) in role_ids:
            return True

        return False

    @staticmethod
    def approve_timesheet(
        timesheet_id: uuid.UUID,
        tenant_id: uuid.UUID,
        current_user: User,
        db: Session
    ) -> dict:
        ts = db.query(Timesheet).filter(
            Timesheet.id == timesheet_id,
            Timesheet.tenant_id == tenant_id
        ).first()

        if not ts:
            raise HTTPException(status_code=404, detail="Timesheet not found")

        if ts.status != "SUBMITTED":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Cannot approve timesheet in '{ts.status}' status (must be SUBMITTED)"
            )

        # Self-approval check: non-admin cannot approve their own timesheet
        if ts.user_id == current_user.id and not TimesheetService._is_tenant_admin(current_user):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Self-approval is not allowed. Timesheet must be approved by the designated approver."
            )

        if not TimesheetService._can_approve_timesheet(ts, current_user, db):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You are not authorized to approve this timesheet based on the configured approval workflow"
            )

        ts.status = "APPROVED"
        ts.approved_by_id = current_user.id
        ts.approved_at = datetime.now(timezone.utc)
        ts.rejection_reason = None

        db.commit()
        db.refresh(ts)
        return TimesheetService._to_response_dict(ts, db, include_logs=True)

    @staticmethod
    def reject_timesheet(
        timesheet_id: uuid.UUID,
        tenant_id: uuid.UUID,
        current_user: User,
        reason: str,
        db: Session
    ) -> dict:
        ts = db.query(Timesheet).filter(
            Timesheet.id == timesheet_id,
            Timesheet.tenant_id == tenant_id
        ).first()

        if not ts:
            raise HTTPException(status_code=404, detail="Timesheet not found")

        if ts.status != "SUBMITTED":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Cannot reject timesheet in '{ts.status}' status (must be SUBMITTED)"
            )

        if ts.user_id == current_user.id and not TimesheetService._is_tenant_admin(current_user):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Self-rejection is not allowed. Timesheet must be reviewed by another designated approver."
            )

        if not TimesheetService._can_approve_timesheet(ts, current_user, db):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You are not authorized to reject this timesheet"
            )

        ts.status = "REJECTED"
        ts.rejection_reason = reason.strip()

        db.commit()
        db.refresh(ts)
        return TimesheetService._to_response_dict(ts, db, include_logs=True)

    @staticmethod
    def _is_timesheet_approver(current_user: User, tenant_id: uuid.UUID, db: Session) -> bool:
        if has_permission(current_user, "timesheet:manage") or has_permission(current_user, "timesheet:approve"):
            return True

        is_designated = (
            db.query(Timesheet.id)
            .filter(
                Timesheet.tenant_id == tenant_id,
                Timesheet.approver_user_id == current_user.id,
            )
            .first()
            is not None
        )
        if is_designated:
            return True

        approval_config = db.query(ApprovalConfig).filter(
            ApprovalConfig.tenant_id == tenant_id,
            ApprovalConfig.entity_type == "TIMESHEET",
            ApprovalConfig.is_active == True,
        ).first()
        role_ids, user_ids = TimesheetService._extract_timesheet_approvers(approval_config)
        if str(current_user.id) in user_ids:
            return True
        if current_user.role_id and current_user.role and current_user.role.is_active and str(current_user.role_id) in role_ids:
            return True

        return False

    @staticmethod
    def list_timesheets(
        tenant_id: uuid.UUID,
        db: Session,
        current_user: User,
        user_id: Optional[uuid.UUID] = None,
        status_filter: Optional[str] = None,
        period_start: Optional[date] = None,
        period_end: Optional[date] = None,
        limit: int = 100,
        offset: int = 0
    ) -> List[dict]:
        q = db.query(Timesheet).filter(Timesheet.tenant_id == tenant_id)

        is_privileged = TimesheetService._is_timesheet_approver(current_user, tenant_id, db)
        if user_id and user_id != current_user.id and not is_privileged:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authorized to view other team members' timesheets",
            )
        if not is_privileged:
            q = q.filter(Timesheet.user_id == current_user.id)
        elif user_id:
            q = q.filter(Timesheet.user_id == user_id)

        if status_filter and status_filter.upper() != "ALL":
            q = q.filter(Timesheet.status == status_filter.upper())

        if period_start:
            q = q.filter(Timesheet.period_start >= period_start)
        if period_end:
            q = q.filter(Timesheet.period_end <= period_end)

        timesheets = q.order_by(Timesheet.period_start.desc(), Timesheet.created_at.desc()).offset(offset).limit(limit).all()
        return [TimesheetService._to_response_dict(ts, db) for ts in timesheets]

    @staticmethod
    def get_timesheet_detail(
        timesheet_id: uuid.UUID,
        tenant_id: uuid.UUID,
        current_user: User,
        db: Session
    ) -> dict:
        ts = db.query(Timesheet).filter(
            Timesheet.id == timesheet_id,
            Timesheet.tenant_id == tenant_id
        ).first()

        if not ts:
            raise HTTPException(status_code=404, detail="Timesheet not found")

        if ts.user_id != current_user.id and not TimesheetService._can_approve_timesheet(ts, current_user, db):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Not authorized to view this timesheet",
            )

        return TimesheetService._to_response_dict(ts, db, include_logs=True)

    @staticmethod
    def list_pending_approvals(
        tenant_id: uuid.UUID,
        current_user: User,
        db: Session
    ) -> List[dict]:
        """
        Lists timesheets waiting for approval that current_user is eligible to approve.
        """
        q = db.query(Timesheet).filter(
            Timesheet.tenant_id == tenant_id,
            Timesheet.status == "SUBMITTED"
        )

        # Admins and full timesheet managers can see all submitted timesheets
        if TimesheetService._is_tenant_admin(current_user) or has_permission(current_user, "timesheet:manage"):
            timesheets = q.order_by(Timesheet.submitted_at.desc()).all()
            return [TimesheetService._to_response_dict(ts, db, include_logs=True) for ts in timesheets]

        # If designated role or user approver
        eligible = []
        all_submitted = q.order_by(Timesheet.submitted_at.desc()).all()
        for ts in all_submitted:
            if ts.user_id != current_user.id and TimesheetService._can_approve_timesheet(ts, current_user, db):
                eligible.append(ts)

        return [TimesheetService._to_response_dict(ts, db, include_logs=True) for ts in eligible]
