from uuid import UUID

from sqlalchemy.orm import Session

from models.tenant import Tenant


class TenantRepository:

    def __init__(self, db: Session):
        self.db = db

    # Create tenant
    def create(self, tenant: Tenant) -> Tenant:
        self.db.add(tenant)
        self.db.flush()
        self.db.refresh(tenant)
        return tenant

    # Get tenant by ID
    def get_by_id(self, tenant_id: UUID) -> Tenant | None:
        return self.db.query(Tenant).filter(Tenant.id == tenant_id).first()

    # Get tenant by slug
    def get_by_slug(self, slug: str) -> Tenant | None:
        return self.db.query(Tenant).filter(Tenant.slug == slug).first()

    # Get all tenants
    def get_all(self, skip: int = 0, limit: int = 100):
        return (
            self.db.query(Tenant)
            .order_by(Tenant.created_at.desc())
            .offset(skip)
            .limit(limit)
            .all()
        )

    # Update tenant
    def update(self, tenant: Tenant) -> Tenant:
        self.db.flush()
        self.db.refresh(tenant)
        return tenant

    # Activate / Deactivate tenant
    def update_status(self, tenant: Tenant, is_active: bool) -> Tenant:
        tenant.is_active = is_active
        self.db.flush()
        self.db.refresh(tenant)
        return tenant

    # Dashboard statistics
    def get_dashboard_stats(self):
        total = self.db.query(Tenant).count()

        active = self.db.query(Tenant).filter(Tenant.is_active == True).count()

        inactive = self.db.query(Tenant).filter(Tenant.is_active == False).count()

        return {
            "total_tenants": total,
            "active_tenants": active,
            "inactive_tenants": inactive,
        }
