
from uuid import UUID

from sqlalchemy.orm import Session

from models.tenant import Tenant
from models.user import User
from models.role import Role

from repositories.tenant_repository import TenantRepository
from schemas.tenant import TenantWithAdminCreate

from core.security import hash_password


class TenantService:

    def __init__(self, db: Session):
        self.db = db
        self.tenant_repo = TenantRepository(db)

    def create_tenant(
        self,
        request: TenantWithAdminCreate,
        created_by: UUID
    ):

        try:
            tenant_data = request.tenant
            admin_data = request.admin

            # 1. Check duplicate slug
            if self.tenant_repo.get_by_slug(tenant_data.slug):
                raise ValueError("Tenant slug already exists")

            # 2. Get global Tenant Admin role
            admin_role = (
                self.db.query(Role)
                .filter(
                    Role.role_code == "TENANT_ADMIN",
                    Role.tenant_id.is_(None),
                    Role.is_active.is_(True)
                )
                .first()
            )

            if not admin_role:
                raise ValueError("TENANT_ADMIN role not found")

            # 3. Create tenant
            tenant = Tenant(
                company_name=tenant_data.company_name,
                slug=tenant_data.slug,
                domain=tenant_data.domain,
                industry=tenant_data.industry,
                max_employees=tenant_data.max_employees,
                max_admins=tenant_data.max_admins,
                is_active=True
            )

            self.db.add(tenant)
            self.db.flush()

            # 4. Create initial Tenant Admin
            admin_user = User(
                tenant_id=tenant.id,
                first_name=admin_data.first_name,
                last_name=admin_data.last_name,
                username=admin_data.username,
                email=str(admin_data.email),
                password_hash=hash_password(admin_data.password),
                phone_number=admin_data.phone_number,
                role_id=admin_role.id,
                user_type="TENANT_USER",
                is_active=True,
                must_change_password=True,
                created_by=created_by
            )

            self.db.add(admin_user)

            # 5. Commit both records together
            self.db.commit()

            self.db.refresh(tenant)
            self.db.refresh(admin_user)

            return {
                "tenant": tenant,
                "admin": admin_user
            }

        except Exception:
            self.db.rollback()
            raise
