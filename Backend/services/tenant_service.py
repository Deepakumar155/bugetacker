import uuid
from typing import Optional, List, Dict, Any
from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError
from sqlalchemy import func, or_
from fastapi import HTTPException, status

from models.tenant import Tenant
from models.role import Role
from models.user import User
from models.plan import Plan

from schemas.tenant import TenantCreate, TenantUpdate

from repositories.tenant_repository import (
    TenantRepository,
    RoleRepository,
    UserRepository
)

from core.security import hash_password


class TenantService:

    @staticmethod
    def create_tenant(db: Session, data: TenantCreate):
        try:
            # 1. Normalize input
            tenant_slug = data.slug.strip().lower()
            first_name = (data.admin.first_name if data.admin else (data.admin_first_name or "Admin")).strip()
            last_name = (data.admin.last_name if data.admin else (data.admin_last_name or "User")).strip()
            admin_email = (data.admin.email if data.admin else (data.admin_email or "")).strip().lower()
            admin_pwd = data.admin.password if data.admin else (data.temporary_password or "Admin@123")
            tenant_name = (data.tenant_name or data.name or "").strip()

            # 2. Check duplicate tenant slug
            existing_tenant = TenantRepository.get_by_slug(db, tenant_slug)
            if existing_tenant:
                raise ValueError("Tenant slug already exists")

            # Resolve plan_id if provided
            resolved_plan_id = None
            if data.plan_id:
                try:
                    resolved_plan_id = uuid.UUID(str(data.plan_id))
                except (ValueError, TypeError):
                    plan_obj = db.query(Plan).filter(func.lower(Plan.code) == str(data.plan_id).lower()).first()
                    if plan_obj:
                        resolved_plan_id = plan_obj.id

            if not resolved_plan_id:
                # Default to enterprise or starter plan if exists
                default_plan = db.query(Plan).filter(Plan.code == "starter").first() or db.query(Plan).first()
                if default_plan:
                    resolved_plan_id = default_plan.id

            # 3. Create tenant
            tenant = Tenant(
                tenant_name=tenant_name,
                slug=tenant_slug,
                domain=data.domain,
                industry=data.industry,
                email=data.email or admin_email,
                plan_id=resolved_plan_id,
                max_employees=data.max_employees,
                max_admins=data.max_admins,
                is_active=True
            )

            TenantRepository.create(db, tenant)

            # 4. Check whether tenant_admin role exists
            tenant_admin_role = RoleRepository.get_by_tenant_and_name(
                db,
                tenant.id,
                "tenant_admin"
            )

            # 5. Create role if it does not exist
            if not tenant_admin_role:
                tenant_admin_role = Role(
                    role_name="tenant_admin",
                    description="Administrator of this tenant",
                    permissions={"admin": True, "*": True},
                    tenant_id=tenant.id,
                    is_active=True
                )
                RoleRepository.create(db, tenant_admin_role)

            # 6. Check duplicate email in this tenant
            existing_email = UserRepository.get_by_tenant_email(
                db,
                tenant.id,
                admin_email
            )
            if existing_email:
                raise ValueError("Email already exists in this tenant")

            # 7. Create tenant admin user
            tenant_admin = User(
                first_name=first_name,
                last_name=last_name,
                email=admin_email,
                password_hash=hash_password(admin_pwd),
                tenant_id=tenant.id,
                role_id=tenant_admin_role.id,
                is_active=True,
                is_platform_admin=False,
                is_email_verified=False,
                must_change_password=data.require_password_reset
            )

            UserRepository.create(db, tenant_admin)

            db.commit()
            db.refresh(tenant)
            db.refresh(tenant_admin)

            return tenant, tenant_admin

        except ValueError:
            db.rollback()
            raise

        except IntegrityError:
            db.rollback()
            raise ValueError(
                "Tenant creation failed because of a duplicate or database constraint violation."
            )

        except Exception:
            db.rollback()
            raise

    @staticmethod
    def list_tenants(
        db: Session,
        page: int = 1,
        limit: int = 10,
        search: Optional[str] = None,
        plan_id: Optional[str] = None,
        status_filter: Optional[str] = None,
    ) -> Dict[str, Any]:
        query = db.query(Tenant)

        if status_filter and status_filter.lower() != "all":
            if status_filter.lower() == "active":
                query = query.filter(Tenant.is_active == True)
            elif status_filter.lower() == "inactive":
                query = query.filter(Tenant.is_active == False)

        if plan_id and plan_id.lower() != "all":
            try:
                pid = uuid.UUID(plan_id)
                query = query.filter(Tenant.plan_id == pid)
            except ValueError:
                query = query.join(Tenant.plan).filter(func.lower(Plan.code) == plan_id.lower())

        if search and search.strip():
            s = f"%{search.strip().lower()}%"
            query = query.outerjoin(Tenant.users).filter(
                or_(
                    func.lower(Tenant.tenant_name).like(s),
                    func.lower(Tenant.slug).like(s),
                    func.lower(Tenant.domain).like(s),
                    func.lower(Tenant.email).like(s),
                    func.lower(User.email).like(s)
                )
            ).distinct()

        total = query.count()
        offset = max(0, (page - 1) * limit)
        tenants = query.order_by(Tenant.created_at.desc()).offset(offset).limit(limit).all()

        # User counts per tenant
        user_counts = (
            db.query(User.tenant_id, func.count(User.id).label("count"))
            .filter(User.tenant_id.isnot(None))
            .group_by(User.tenant_id)
            .all()
        )
        user_count_map = {row.tenant_id: row.count for row in user_counts}

        items = []
        for t in tenants:
            # Get admin email
            admin_user = (
                db.query(User)
                .join(Role, User.role_id == Role.id, isouter=True)
                .filter(
                    User.tenant_id == t.id,
                    or_(
                        func.lower(Role.role_name) == "tenant_admin",
                        User.role_id.is_(None)
                    )
                )
                .order_by(User.created_at.asc())
                .first()
            )
            admin_email = admin_user.email if admin_user else (t.email or "-")
            admin_phone = admin_user.phone_number if admin_user else None

            plan_name = t.plan.name if t.plan else "-"
            u_count = user_count_map.get(t.id, 0)
            max_u = t.max_employees or (t.plan.max_employees if t.plan else 0)

            items.append({
                "id": t.id,
                "name": t.tenant_name,
                "slug": t.slug,
                "domain": t.domain,
                "industry": t.industry,
                "email": t.email,
                "plan_id": str(t.plan_id) if t.plan_id else None,
                "plan_name": plan_name,
                "plan": {"id": str(t.plan.id), "name": t.plan.name} if t.plan else None,
                "users_count": u_count,
                "current_users": u_count,
                "max_users": max_u,
                "max_employees": max_u,
                "admin_email": admin_email,
                "admin_phone": admin_phone,
                "max_admins": t.max_admins,
                "is_active": t.is_active,
                "status": "active" if t.is_active else "inactive",
                "created_at": t.created_at,
            })

        return {"items": items, "total": total}

    @staticmethod
    def get_tenant_stats(db: Session) -> Dict[str, Any]:
        total_tenants = db.query(Tenant).count()
        active_tenants = db.query(Tenant).filter(Tenant.is_active == True).count()
        inactive_tenants = db.query(Tenant).filter(Tenant.is_active == False).count()
        total_users = db.query(User).filter(User.tenant_id.isnot(None)).count()

        # Group by plan
        plan_counts = (
            db.query(Plan.name, func.count(Tenant.id).label("count"))
            .outerjoin(Tenant, Tenant.plan_id == Plan.id)
            .group_by(Plan.name)
            .all()
        )
        tenants_by_plan = [
            {"name": row.name, "plan_name": row.name, "count": row.count}
            for row in plan_counts
        ]

        return {
            "total_tenants": total_tenants,
            "active_tenants": active_tenants,
            "inactive_tenants": inactive_tenants,
            "total_users": total_users,
            "tenants_by_plan": tenants_by_plan,
        }

    @staticmethod
    def get_tenant_by_id(db: Session, tenant_id: uuid.UUID) -> Dict[str, Any]:
        tenant = db.query(Tenant).filter(Tenant.id == tenant_id).first()
        if not tenant:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Tenant not found"
            )

        admin_user = (
            db.query(User)
            .filter(User.tenant_id == tenant.id)
            .order_by(User.created_at.asc())
            .first()
        )

        user_count = db.query(User).filter(User.tenant_id == tenant.id).count()

        return {
            "id": tenant.id,
            "name": tenant.tenant_name,
            "tenant_name": tenant.tenant_name,
            "slug": tenant.slug,
            "domain": tenant.domain,
            "industry": tenant.industry,
            "email": tenant.email,
            "plan_id": str(tenant.plan_id) if tenant.plan_id else None,
            "plan_name": tenant.plan.name if tenant.plan else "-",
            "plan": {"id": str(tenant.plan.id), "name": tenant.plan.name} if tenant.plan else None,
            "users_count": user_count,
            "current_users": user_count,
            "max_users": tenant.max_employees or 0,
            "max_employees": tenant.max_employees or 0,
            "admin_email": admin_user.email if admin_user else (tenant.email or "-"),
            "admin_first_name": admin_user.first_name if admin_user else "",
            "admin_last_name": admin_user.last_name if admin_user else "",
            "admin_phone": admin_user.phone_number if admin_user else None,
            "max_admins": tenant.max_admins,
            "is_active": tenant.is_active,
            "status": "active" if tenant.is_active else "inactive",
            "created_at": tenant.created_at,
        }

    @staticmethod
    def update_tenant_status(db: Session, tenant_id: uuid.UUID, is_active: bool) -> Tenant:
        tenant = db.query(Tenant).filter(Tenant.id == tenant_id).first()
        if not tenant:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Tenant not found"
            )
        tenant.is_active = is_active
        db.commit()
        db.refresh(tenant)
        return tenant

    @staticmethod
    def update_tenant(db: Session, tenant_id: uuid.UUID, data: TenantUpdate) -> Dict[str, Any]:
        tenant = db.query(Tenant).filter(Tenant.id == tenant_id).first()
        if not tenant:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Tenant not found"
            )

        if data.name:
            tenant.tenant_name = data.name.strip()
        if data.domain is not None:
            tenant.domain = data.domain.strip() if data.domain else None
        if data.industry is not None:
            tenant.industry = data.industry.strip() if data.industry else None
        if data.max_employees is not None:
            tenant.max_employees = data.max_employees
        if data.max_admins is not None:
            tenant.max_admins = data.max_admins
        if data.is_active is not None:
            tenant.is_active = data.is_active

        if data.plan_id:
            try:
                tenant.plan_id = uuid.UUID(str(data.plan_id))
            except ValueError:
                plan_obj = db.query(Plan).filter(func.lower(Plan.code) == str(data.plan_id).lower()).first()
                if plan_obj:
                    tenant.plan_id = plan_obj.id

        # Update admin user if email / phone specified
        admin_user = (
            db.query(User)
            .filter(User.tenant_id == tenant.id)
            .order_by(User.created_at.asc())
            .first()
        )
        if admin_user:
            if data.admin_email:
                admin_user.email = data.admin_email.strip().lower()
            if data.admin_phone is not None:
                admin_user.phone_number = data.admin_phone.strip() if data.admin_phone else None

        db.commit()
        db.refresh(tenant)
        return TenantService.get_tenant_by_id(db, tenant.id)

    @staticmethod
    def reset_tenant_admin_password(
        db: Session,
        tenant_id: uuid.UUID,
        temporary_password: str,
        require_password_reset: bool = True
    ) -> Dict[str, str]:
        tenant = db.query(Tenant).filter(Tenant.id == tenant_id).first()
        if not tenant:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Tenant not found"
            )

        admin_user = (
            db.query(User)
            .filter(User.tenant_id == tenant.id)
            .order_by(User.created_at.asc())
            .first()
        )
        if not admin_user:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="No administrator user found for this tenant"
            )

        admin_user.password_hash = hash_password(temporary_password)
        admin_user.must_change_password = require_password_reset
        db.commit()

        return {"message": "Tenant administrator password reset successfully"}
