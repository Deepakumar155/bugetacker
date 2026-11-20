from sqlalchemy.orm import Session
from sqlalchemy.exc import IntegrityError

from services.email_service import send_tenant_credentials
from models.tenant import Tenant
from models.role import Role
from models.user import User

from schemas.tenant import TenantCreate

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
            first_name = data.admin.first_name.strip()
            last_name = data.admin.last_name.strip()
            admin_email = data.admin.email.strip().lower()

            # 2. Check duplicate tenant slug
            existing_tenant = TenantRepository.get_by_slug(
                db,
                tenant_slug
            )

            if existing_tenant:
                raise ValueError(
                    "Tenant slug already exists"
                )

            # 3. Create tenant
            tenant = Tenant(
                tenant_name=data.tenant_name.strip(),
                slug=tenant_slug,
                domain=data.domain,
                industry=data.industry,
                email=data.email,
                max_employees=data.max_employees,
                max_admins=data.max_admins,
                is_active=True
            )

            TenantRepository.create(db, tenant)

            # Tenant UUID is now available
            # because repository used db.flush()

            # 4. Check whether tenant_admin role exists
            tenant_admin_role = (
                RoleRepository.get_by_tenant_and_name(
                    db,
                    tenant.id,
                    "tenant_admin"
                )
            )

            # 5. Create role if it does not exist
            if not tenant_admin_role:

                tenant_admin_role = Role(
                    Role_name="tenant_admin",
                    description="Administrator of this tenant",
                    permissions={},
                    tenant_id=tenant.id,
                    is_active=True
                )

                RoleRepository.create(
                    db,
                    tenant_admin_role
                )

            # 6. Check duplicate email
            existing_email = (
                UserRepository.get_by_tenant_email(
                    db,
                    tenant.id,
                    admin_email
                )
            )

            if existing_email:
                raise ValueError(
                    "Email already exists in this tenant"
                )

            # 7. Create tenant admin user
            tenant_admin = User(
                first_name=first_name,
                last_name=last_name,
                email=admin_email,
                password_hash=hash_password(
                    data.admin.password
                ),
                tenant_id=tenant.id,
                role_id=tenant_admin_role.id,
                is_active=True,
                is_platform_admin=False,
                is_email_verified=False
            )

            UserRepository.create(
                db,
                tenant_admin
            )

            # 8. Commit everything together
            db.commit()

            # 9. Refresh objects
            db.refresh(tenant)
            db.refresh(tenant_admin)

            recipient_name = f"{tenant_admin.first_name} {tenant_admin.last_name}".strip()
            email_sent = send_tenant_credentials(
                recipient_email=tenant_admin.email,
                recipient_name=recipient_name,
                temporary_password=data.admin.password
            )

            if email_sent:
                print("Tenant admin email sent successfully!")
            else:
                print("Tenant created, but email sending failed!")

            return tenant, tenant_admin

        except ValueError:
            db.rollback()
            raise

        except IntegrityError:
            db.rollback()

            raise ValueError(
                "Tenant creation failed because of a "
                "duplicate or database constraint violation."
            )

        except Exception:
            db.rollback()
            raise
