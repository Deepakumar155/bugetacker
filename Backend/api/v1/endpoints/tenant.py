
from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from core.database import get_db
from core.dependencies import get_platform_admin

from models.user import User
from schemas.tenant import TenantWithAdminCreate, TenantResponse
from services.tenant_service import TenantService


router = APIRouter()


@router.post("/", status_code=status.HTTP_201_CREATED)
def create_tenant(
    request: TenantWithAdminCreate,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_platform_admin)
):

    try:
        result = TenantService(db).create_tenant(
            request=request,
            created_by=current_user.id
        )

        return {
            "message": "Tenant created successfully",
            "tenant": TenantResponse.model_validate(
                result["tenant"]
            ),
            "admin": {
                "id": result["admin"].id,
                "first_name": result["admin"].first_name,
                "last_name": result["admin"].last_name,
                "username": result["admin"].username,
                "email": result["admin"].email,
                "tenant_id": result["admin"].tenant_id
            }
        }

    except ValueError as e:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=str(e)
        )

    except Exception:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Failed to create tenant"
        )
