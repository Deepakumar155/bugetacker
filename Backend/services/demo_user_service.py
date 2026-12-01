import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional

from fastapi import HTTPException, status
from sqlalchemy import and_, func, or_
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, joinedload

from core.cache import revoke_user_tokens
from core.security import hash_password, is_demo_user_expired
from models.role import Role
from models.tenant import Tenant
from models.user import User
from schemas.demo_user import (
    DemoUserCreate,
    DemoUserExtend,
    DemoUserItem,
    DemoUserPasswordReset,
    DemoUserStatsResponse,
    DemoUserUpdate,
)

MAX_DEMO_DURATION = timedelta(days=365)

_DURATION_UNIT_TO_KWARG = {
    "minutes": "minutes",
    "hours": "hours",
    "days": "days",
}


def compute_demo_expiry(
    duration_value: Optional[int] = None,
    duration_unit: str = "hours",
    explicit_expires_at: Optional[datetime] = None,
    base_time: Optional[datetime] = None,
) -> datetime:
    now = datetime.now(timezone.utc)
    if explicit_expires_at is not None:
        exp = (
            explicit_expires_at
            if explicit_expires_at.tzinfo is not None
            else explicit_expires_at.replace(tzinfo=timezone.utc)
        )
        if exp <= now:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Expiry timestamp must be in the future",
            )
        if exp - now > MAX_DEMO_DURATION:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Demo expiry duration cannot exceed 365 days",
            )
        return exp

    if duration_value is None or duration_value < 1:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Expiry duration must be at least 1",
        )

    kwarg = _DURATION_UNIT_TO_KWARG.get(duration_unit)
    if not kwarg:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Duration unit must be minutes, hours, or days",
        )

    delta = timedelta(**{kwarg: duration_value})
    if delta > MAX_DEMO_DURATION:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Demo expiry duration cannot exceed 365 days",
        )

    anchor = base_time or now
    if anchor.tzinfo is None:
        anchor = anchor.replace(tzinfo=timezone.utc)
    exp = anchor + delta
    if exp - now > MAX_DEMO_DURATION:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Resulting demo expiry cannot exceed 365 days from now",
        )
    return exp


def _demo_status(user: User, now: Optional[datetime] = None) -> str:
    if not user.is_active:
        return "inactive"
    if is_demo_user_expired(user.is_demo, user.demo_expires_at, now=now):
        return "expired"
    return "active"


def to_demo_user_item(user: User, now: Optional[datetime] = None) -> DemoUserItem:
    current_time = now or datetime.now(timezone.utc)
    computed_status = _demo_status(user, current_time)
    remaining_seconds: Optional[int] = None
    if user.demo_expires_at is not None:
        exp = (
            user.demo_expires_at
            if user.demo_expires_at.tzinfo is not None
            else user.demo_expires_at.replace(tzinfo=timezone.utc)
        )
        remaining_seconds = max(0, int((exp - current_time).total_seconds()))

    full_name = f"{user.first_name or ''} {user.last_name or ''}".strip() or user.email
    return DemoUserItem(
        id=user.id,
        first_name=user.first_name,
        last_name=user.last_name,
        name=full_name,
        email=user.email,
        tenant_id=user.tenant_id,
        tenant_name=user.tenant.tenant_name if user.tenant else "-",
        tenant_slug=user.tenant.slug if user.tenant else "-",
        role_id=user.role_id,
        role_name=user.role.role_name if user.role else "-",
        is_active=user.is_active,
        is_demo=bool(user.is_demo),
        status=computed_status,
        demo_expires_at=user.demo_expires_at,
        remaining_seconds=remaining_seconds,
        must_change_password=user.must_change_password,
        notes=user.demo_notes,
        created_at=user.created_at,
        updated_at=user.updated_at,
    )


class DemoUserService:

    @staticmethod
    def _get_demo_user_or_404(db: Session, user_id: uuid.UUID) -> User:
        user = (
            db.query(User)
            .options(joinedload(User.tenant), joinedload(User.role))
            .filter(User.id == user_id, User.is_demo.is_(True))
            .first()
        )
        if not user:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Demo user not found",
            )
        return user

    @staticmethod
    def list_tenant_roles(db: Session, tenant_id: uuid.UUID) -> List[Role]:
        tenant = db.query(Tenant).filter(Tenant.id == tenant_id).first()
        if not tenant:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Tenant not found",
            )
        return (
            db.query(Role)
            .filter(Role.tenant_id == tenant_id, Role.is_active.is_(True))
            .order_by(Role.role_name.asc())
            .all()
        )

    @staticmethod
    def get_stats(db: Session) -> DemoUserStatsResponse:
        now = datetime.now(timezone.utc)
        base = db.query(User).filter(User.is_demo.is_(True))
        total = base.count()
        inactive = base.filter(User.is_active.is_(False)).count()
        expired = base.filter(
            User.is_active.is_(True),
            User.demo_expires_at.isnot(None),
            User.demo_expires_at <= now,
        ).count()
        active = base.filter(
            User.is_active.is_(True),
            or_(User.demo_expires_at.is_(None), User.demo_expires_at > now),
        ).count()
        return DemoUserStatsResponse(
            total_demo_users=total,
            active_demo_users=active,
            expired_demo_users=expired,
            inactive_demo_users=inactive,
        )

    @staticmethod
    def list_demo_users(
        db: Session,
        page: int = 1,
        limit: int = 10,
        search: Optional[str] = None,
        tenant_id: Optional[uuid.UUID] = None,
        status_filter: Optional[str] = None,
    ) -> Dict[str, Any]:
        now = datetime.now(timezone.utc)
        query = (
            db.query(User)
            .options(joinedload(User.tenant), joinedload(User.role))
            .filter(User.is_demo.is_(True))
        )

        if tenant_id is not None:
            query = query.filter(User.tenant_id == tenant_id)

        if status_filter and status_filter.lower() != "all":
            st = status_filter.lower()
            if st == "inactive":
                query = query.filter(User.is_active.is_(False))
            elif st == "expired":
                query = query.filter(
                    and_(
                        User.is_active.is_(True),
                        User.demo_expires_at.isnot(None),
                        User.demo_expires_at <= now,
                    )
                )
            elif st == "active":
                query = query.filter(
                    and_(
                        User.is_active.is_(True),
                        or_(User.demo_expires_at.is_(None), User.demo_expires_at > now),
                    )
                )

        if search and search.strip():
            s = f"%{search.strip().lower()}%"
            query = query.outerjoin(User.tenant).filter(
                or_(
                    func.lower(User.first_name).like(s),
                    func.lower(User.last_name).like(s),
                    func.lower(User.email).like(s),
                    func.lower(User.demo_notes).like(s),
                    func.lower(Tenant.tenant_name).like(s),
                    func.lower(Tenant.slug).like(s),
                )
            )

        total = query.count()
        offset = max(0, (page - 1) * limit)
        users = query.order_by(User.created_at.desc()).offset(offset).limit(limit).all()

        return {
            "items": [to_demo_user_item(u, now=now) for u in users],
            "total": total,
        }

    @staticmethod
    def create_demo_user(db: Session, data: DemoUserCreate) -> DemoUserItem:
        tenant = db.query(Tenant).filter(Tenant.id == data.tenant_id).first()
        if not tenant:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Selected tenant not found",
            )
        if not tenant.is_active:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot create a demo user in an inactive tenant",
            )

        role = (
            db.query(Role)
            .filter(
                Role.id == data.role_id,
                Role.tenant_id == data.tenant_id,
                Role.is_active.is_(True),
            )
            .first()
        )
        if not role:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Selected active role was not found in this tenant",
            )

        clean_email = data.email.strip().lower()
        existing = (
            db.query(User)
            .filter(
                User.tenant_id == data.tenant_id,
                func.lower(User.email) == clean_email,
            )
            .first()
        )
        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail=f"A user with email '{clean_email}' already exists in tenant '{tenant.tenant_name}'",
            )

        expires_at = compute_demo_expiry(
            duration_value=data.duration_value,
            duration_unit=data.duration_unit,
            explicit_expires_at=data.expires_at,
        )

        demo_user = User(
            first_name=data.first_name.strip(),
            last_name=data.last_name.strip(),
            email=clean_email,
            password_hash=hash_password(data.password),
            tenant_id=tenant.id,
            role_id=role.id,
            is_active=True,
            is_platform_admin=False,
            is_email_verified=True,
            must_change_password=data.must_change_password,
            is_demo=True,
            demo_expires_at=expires_at,
            demo_notes=data.notes.strip() if data.notes else None,
        )
        db.add(demo_user)
        db.commit()
        db.refresh(demo_user)
        loaded = DemoUserService._get_demo_user_or_404(db, demo_user.id)
        return to_demo_user_item(loaded)

    @staticmethod
    def update_demo_user(
        db: Session,
        user_id: uuid.UUID,
        data: DemoUserUpdate,
    ) -> DemoUserItem:
        user = DemoUserService._get_demo_user_or_404(db, user_id)

        if data.first_name is not None:
            user.first_name = data.first_name.strip()
        if data.last_name is not None:
            user.last_name = data.last_name.strip()
        if data.notes is not None:
            user.demo_notes = data.notes.strip() or None
        if data.must_change_password is not None:
            user.must_change_password = data.must_change_password

        if data.role_id is not None:
            role = (
                db.query(Role)
                .filter(
                    Role.id == data.role_id,
                    Role.tenant_id == user.tenant_id,
                    Role.is_active.is_(True),
                )
                .first()
            )
            if not role:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Selected active role was not found in this tenant",
                )
            user.role_id = role.id

        if data.expires_at is not None or data.duration_value is not None:
            user.demo_expires_at = compute_demo_expiry(
                duration_value=data.duration_value,
                duration_unit=data.duration_unit,
                explicit_expires_at=data.expires_at,
            )

        deactivated = False
        if data.is_active is not None:
            deactivated = user.is_active and not data.is_active
            user.is_active = data.is_active

        db.commit()
        if deactivated:
            revoke_user_tokens(user.id)

        loaded = DemoUserService._get_demo_user_or_404(db, user.id)
        return to_demo_user_item(loaded)

    @staticmethod
    def extend_demo_user(
        db: Session,
        user_id: uuid.UUID,
        data: DemoUserExtend,
    ) -> DemoUserItem:
        user = DemoUserService._get_demo_user_or_404(db, user_id)
        now = datetime.now(timezone.utc)

        base_time = now
        if (
            not data.from_now
            and user.demo_expires_at is not None
            and not is_demo_user_expired(True, user.demo_expires_at, now=now)
        ):
            base_time = user.demo_expires_at

        user.demo_expires_at = compute_demo_expiry(
            duration_value=data.duration_value,
            duration_unit=data.duration_unit,
            base_time=base_time,
        )
        if data.reactivate:
            user.is_active = True

        db.commit()
        loaded = DemoUserService._get_demo_user_or_404(db, user.id)
        return to_demo_user_item(loaded)

    @staticmethod
    def expire_now(db: Session, user_id: uuid.UUID) -> DemoUserItem:
        user = DemoUserService._get_demo_user_or_404(db, user_id)
        user.demo_expires_at = datetime.now(timezone.utc)
        db.commit()
        revoke_user_tokens(user.id)
        loaded = DemoUserService._get_demo_user_or_404(db, user.id)
        return to_demo_user_item(loaded)

    @staticmethod
    def update_status(db: Session, user_id: uuid.UUID, is_active: bool) -> DemoUserItem:
        user = DemoUserService._get_demo_user_or_404(db, user_id)
        user.is_active = is_active
        db.commit()
        if not is_active:
            revoke_user_tokens(user.id)
        loaded = DemoUserService._get_demo_user_or_404(db, user.id)
        return to_demo_user_item(loaded)

    @staticmethod
    def reset_password(
        db: Session,
        user_id: uuid.UUID,
        data: DemoUserPasswordReset,
    ) -> Dict[str, str]:
        user = DemoUserService._get_demo_user_or_404(db, user_id)
        user.password_hash = hash_password(data.password)
        user.must_change_password = data.require_password_reset
        db.commit()
        revoke_user_tokens(user.id)
        return {"message": f"Password updated for demo user {user.email}"}

    @staticmethod
    def delete_demo_user(db: Session, user_id: uuid.UUID) -> Dict[str, str]:
        user = DemoUserService._get_demo_user_or_404(db, user_id)
        email = user.email
        try:
            db.delete(user)
            db.commit()
        except IntegrityError:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This demo user has workspace activity records and cannot be deleted. Expire or deactivate it instead.",
            )
        revoke_user_tokens(user_id)
        return {"message": f"Demo user '{email}' deleted"}
