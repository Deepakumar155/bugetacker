from sqlalchemy.orm import Session
from sqlalchemy import func

from models.tenant import Tenant
from models.role import Role
from models.user import User


class TenantRepository:

    @staticmethod
    def get_by_slug(db: Session, slug: str):

        return (
            db.query(Tenant)
            .filter(
                func.lower(Tenant.slug) == slug.lower()
            )
            .first()
        )

    @staticmethod
    def create(db: Session, tenant: Tenant):

        db.add(tenant)
        db.flush()

        return tenant


class RoleRepository:

    @staticmethod
    def get_by_tenant_and_name(
        db: Session,
        tenant_id,
        role_name: str
    ):

        return (
            db.query(Role)
            .filter(
                Role.tenant_id == tenant_id,
                func.lower(Role.Role_name) == role_name.lower()
            )
            .first()
        )

    @staticmethod
    def create(db: Session, role: Role):

        db.add(role)
        db.flush()

        return role


class UserRepository:

    @staticmethod
    def get_by_tenant_username(
        db: Session,
        tenant_id,
        first_name: str,
        last_name: str
    ):

        return (
            db.query(User)
            .filter(
                User.tenant_id == tenant_id,
                func.lower(User.first_name) == first_name.lower(),
                func.lower(User.last_name) == last_name.lower()
            )
            .first()
        )

    @staticmethod
    def get_by_tenant_email(
        db: Session,
        tenant_id,
        email: str
    ):

        return (
            db.query(User)
            .filter(
                User.tenant_id == tenant_id,
                func.lower(User.email) == email.lower()
            )
            .first()
        )

    @staticmethod
    def create(db: Session, user: User):

        db.add(user)
        db.flush()

        return user