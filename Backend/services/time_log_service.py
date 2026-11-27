import uuid
from decimal import Decimal
from datetime import date, datetime
from typing import Optional, List, Dict, Any
from fastapi import HTTPException, status
from sqlalchemy.orm import Session
from sqlalchemy import func, text

from models.time_log import TimeLog, Timesheet
from models.issue import Issue
from models.user import User
from core.dependencies import has_permission
from repositories.workflow_repository import WorkflowStateRepository
from services.workflow_service import ensure_state_rule
from schemas.time_log import TimeLogCreate, TimeLogUpdate, TimeLogResponse, TimesheetSummaryResponse


class TimeLogService:

    @staticmethod
    def _recalculate_actual_hours(issue_id: uuid.UUID, db: Session):
        total = db.query(func.coalesce(func.sum(TimeLog.hours), 0)).filter(TimeLog.issue_id == issue_id).scalar()
        issue = db.query(Issue).filter(Issue.id == issue_id).first()
        if issue:
            issue.actual_hours = Decimal(str(round(float(total), 2)))
            db.commit()

    @staticmethod
    def _to_response_dict(log: TimeLog, db: Session) -> dict:
        issue = log.issue
        user = log.user
        project_name = None
        if log.project_id:
            # Query projects table
            res = db.execute(
                text("SELECT name FROM projects WHERE id = :pid"),
                {"pid": str(log.project_id)}
            ).fetchone()
            if res:
                project_name = res[0]

        user_name = None
        user_email = None
        if user:
            user_name = f"{user.first_name or ''} {user.last_name or ''}".strip() or user.email
            user_email = user.email

        return {
            "id": log.id,
            "tenant_id": log.tenant_id,
            "project_id": log.project_id,
            "project_name": project_name,
            "issue_id": log.issue_id,
            "issue_key": issue.issue_key if issue else None,
            "issue_title": issue.title if issue else None,
            "issue_category": issue.issue_category if issue else None,
            "user_id": log.user_id,
            "user_name": user_name,
            "user_email": user_email,
            "timesheet_id": log.timesheet_id,
            "timesheet_status": log.timesheet.status if log.timesheet else None,
            "spent_date": log.spent_date,
            "hours": log.hours,
            "activity_type": log.activity_type,
            "description": log.description,
            "created_at": log.created_at,
            "updated_at": log.updated_at,
        }

    @staticmethod
    def create_time_log(
        tenant_id: uuid.UUID,
        user_id: uuid.UUID,
        data: TimeLogCreate,
        db: Session,
        current_user: Optional[User] = None,
    ) -> dict:
        issue = db.query(Issue).filter(
            Issue.id == data.issue_id,
            Issue.tenant_id == tenant_id,
            Issue.is_deleted.is_(False)
        ).first()

        if not issue:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Issue or Bug not found"
            )
        if current_user is not None:
            from core.access_scope import ensure_issue_access

            ensure_issue_access(db, current_user, tenant_id, issue)

        state = WorkflowStateRepository.get_by_id(db, issue.current_state_id)
        if state:
            ensure_state_rule(
                state,
                "allow_time_log",
                f"Cannot log time on an item in '{state.name}' state.",
            )

        spent_date = data.spent_date or date.today()
        locked_ts = db.query(Timesheet).filter(
            Timesheet.tenant_id == tenant_id,
            Timesheet.user_id == user_id,
            Timesheet.period_start <= spent_date,
            Timesheet.period_end >= spent_date,
            Timesheet.status.in_(["APPROVED", "SUBMITTED"]),
        ).first()
        if locked_ts:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Cannot log time for {spent_date} because that period has an already {locked_ts.status.lower()} timesheet",
            )

        time_log = TimeLog(
            tenant_id=tenant_id,
            project_id=issue.project_id,
            issue_id=issue.id,
            user_id=user_id,
            spent_date=spent_date,
            hours=data.hours,
            activity_type=data.activity_type or "Bug Fixing",
            description=data.description
        )
        db.add(time_log)
        db.commit()
        db.refresh(time_log)

        # Update actual hours on issue
        TimeLogService._recalculate_actual_hours(issue.id, db)

        return TimeLogService._to_response_dict(time_log, db)

    @staticmethod
    def update_time_log(
        time_log_id: uuid.UUID,
        tenant_id: uuid.UUID,
        current_user: User,
        data: TimeLogUpdate,
        db: Session
    ) -> dict:
        time_log = db.query(TimeLog).filter(
            TimeLog.id == time_log_id,
            TimeLog.tenant_id == tenant_id
        ).first()

        if not time_log:
            raise HTTPException(status_code=404, detail="Time log entry not found")

        if time_log.timesheet and time_log.timesheet.status in ("APPROVED", "SUBMITTED"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Cannot modify a time log linked to a {time_log.timesheet.status.lower()} timesheet"
            )

        # Check permissions: only owner or timesheet manager/admin can edit
        is_owner = time_log.user_id == current_user.id
        can_manage = has_permission(current_user, "timesheet:manage")
        if not (is_owner or can_manage):
            raise HTTPException(status_code=403, detail="Not authorized to edit this time log entry")

        if data.spent_date is not None:
            time_log.spent_date = data.spent_date
        if data.hours is not None:
            time_log.hours = data.hours
        if data.activity_type is not None:
            time_log.activity_type = data.activity_type
        if data.description is not None:
            time_log.description = data.description

        db.commit()
        db.refresh(time_log)

        TimeLogService._recalculate_actual_hours(time_log.issue_id, db)

        return TimeLogService._to_response_dict(time_log, db)

    @staticmethod
    def delete_time_log(
        time_log_id: uuid.UUID,
        tenant_id: uuid.UUID,
        current_user: User,
        db: Session
    ) -> None:
        time_log = db.query(TimeLog).filter(
            TimeLog.id == time_log_id,
            TimeLog.tenant_id == tenant_id
        ).first()

        if not time_log:
            raise HTTPException(status_code=404, detail="Time log entry not found")

        if time_log.timesheet and time_log.timesheet.status in ("APPROVED", "SUBMITTED"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Cannot delete a time log linked to a {time_log.timesheet.status.lower()} timesheet"
            )

        is_owner = time_log.user_id == current_user.id
        can_manage = has_permission(current_user, "timesheet:manage")
        if not (is_owner or can_manage):
            raise HTTPException(status_code=403, detail="Not authorized to delete this time log entry")

        issue_id = time_log.issue_id
        db.delete(time_log)
        db.commit()

        TimeLogService._recalculate_actual_hours(issue_id, db)

    @staticmethod
    def _apply_visibility_scope(
        q,
        tenant_id: uuid.UUID,
        user_id: Optional[uuid.UUID],
        current_user: Optional[User],
        db: Session,
    ):
        """Restrict time-log visibility to the current user unless they can review/manage team time."""
        if current_user is not None:
            from services.timesheet_service import TimesheetService

            is_privileged = TimesheetService._is_timesheet_approver(current_user, tenant_id, db)
            if user_id and user_id != current_user.id and not is_privileged:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="Not authorized to view other team members' time logs",
                )
            if not is_privileged:
                return q.filter(TimeLog.user_id == current_user.id)
        if user_id:
            return q.filter(TimeLog.user_id == user_id)
        return q

    @staticmethod
    def list_time_logs(
        tenant_id: uuid.UUID,
        db: Session,
        issue_id: Optional[uuid.UUID] = None,
        project_id: Optional[uuid.UUID] = None,
        user_id: Optional[uuid.UUID] = None,
        start_date: Optional[date] = None,
        end_date: Optional[date] = None,
        limit: int = 200,
        offset: int = 0,
        current_user: Optional[User] = None,
    ) -> List[dict]:
        q = db.query(TimeLog).filter(TimeLog.tenant_id == tenant_id)
        q = TimeLogService._apply_visibility_scope(q, tenant_id, user_id, current_user, db)

        if issue_id:
            q = q.filter(TimeLog.issue_id == issue_id)
        if project_id:
            q = q.filter(TimeLog.project_id == project_id)
        if start_date:
            q = q.filter(TimeLog.spent_date >= start_date)
        if end_date:
            q = q.filter(TimeLog.spent_date <= end_date)

        logs = q.order_by(TimeLog.spent_date.desc(), TimeLog.created_at.desc()).offset(offset).limit(limit).all()
        return [TimeLogService._to_response_dict(l, db) for l in logs]

    @staticmethod
    def get_timesheet_summary(
        tenant_id: uuid.UUID,
        db: Session,
        start_date: Optional[date] = None,
        end_date: Optional[date] = None,
        project_id: Optional[uuid.UUID] = None,
        user_id: Optional[uuid.UUID] = None,
        current_user: Optional[User] = None,
    ) -> dict:
        q = db.query(TimeLog).filter(TimeLog.tenant_id == tenant_id)
        q = TimeLogService._apply_visibility_scope(q, tenant_id, user_id, current_user, db)

        if project_id:
            q = q.filter(TimeLog.project_id == project_id)
        if start_date:
            q = q.filter(TimeLog.spent_date >= start_date)
        if end_date:
            q = q.filter(TimeLog.spent_date <= end_date)

        logs = q.all()

        total_hours = sum(float(l.hours) for l in logs)
        total_entries = len(logs)

        # By user
        user_map: Dict[str, Dict[str, Any]] = {}
        # By project
        project_map: Dict[str, Dict[str, Any]] = {}
        # By activity
        activity_map: Dict[str, float] = {}
        # By day
        day_map: Dict[str, float] = {}

        # Preload project names
        proj_ids = list({str(l.project_id) for l in logs if l.project_id})
        proj_names: Dict[str, str] = {}
        if proj_ids:
            # query db
            p_rows = db.execute(
                text("SELECT id::text, name FROM projects WHERE id::text = ANY(:pids)"),
                {"pids": proj_ids}
            ).fetchall()
            for row in p_rows:
                proj_names[row[0]] = row[1]

        for l in logs:
            h = float(l.hours)
            # User
            u_id = str(l.user_id)
            if u_id not in user_map:
                u = l.user
                u_name = f"{u.first_name or ''} {u.last_name or ''}".strip() or u.email if u else "Unknown"
                user_map[u_id] = {"name": u_name, "id": u_id, "hours": 0.0}
            user_map[u_id]["hours"] = round(user_map[u_id]["hours"] + h, 2)

            # Project
            p_id = str(l.project_id)
            if p_id not in project_map:
                p_name = proj_names.get(p_id, "Unknown Project")
                project_map[p_id] = {"name": p_name, "id": p_id, "hours": 0.0}
            project_map[p_id]["hours"] = round(project_map[p_id]["hours"] + h, 2)

            # Activity
            act = l.activity_type or "General"
            activity_map[act] = round(activity_map.get(act, 0.0) + h, 2)

            # Day
            d_str = str(l.spent_date)
            day_map[d_str] = round(day_map.get(d_str, 0.0) + h, 2)

        by_user = sorted(user_map.values(), key=lambda x: x["hours"], reverse=True)
        by_project = sorted(project_map.values(), key=lambda x: x["hours"], reverse=True)
        by_activity = [
            {"name": k, "hours": v}
            for k, v in sorted(activity_map.items(), key=lambda x: x[1], reverse=True)
        ]
        by_day = [
            {"date": k, "hours": v}
            for k, v in sorted(day_map.items())
        ]

        return {
            "total_hours": round(total_hours, 2),
            "total_entries": total_entries,
            "by_user": by_user,
            "by_project": by_project,
            "by_activity": by_activity,
            "by_day": by_day,
        }
