"""Faculty management endpoints."""
import uuid
from fastapi import APIRouter, Depends, Query, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from app.db.session import get_db
from app.core.dependencies import RoleChecker
from app.schemas.faculty import FacultyCreate, FacultyResponse
from app.schemas.common import MessageResponse
from app.services import faculty_service

router = APIRouter(prefix="/faculty", tags=["Faculty"])
admin_only = RoleChecker(["admin", "super_admin"])

@router.post("", response_model=FacultyResponse, status_code=status.HTTP_201_CREATED, dependencies=[Depends(admin_only)])
@router.post("/", response_model=FacultyResponse, status_code=status.HTTP_201_CREATED, dependencies=[Depends(admin_only)], include_in_schema=False)
async def create_faculty(data: FacultyCreate, db: AsyncSession = Depends(get_db)):
    return await faculty_service.create_faculty(data, db)

@router.get("", dependencies=[Depends(admin_only)])
@router.get("/", dependencies=[Depends(admin_only)], include_in_schema=False)
async def list_faculty(
    page: int = Query(1, ge=1),
    page_size: int = Query(20, ge=1, le=100),
    db: AsyncSession = Depends(get_db)
):
    return await faculty_service.list_faculty(db, page, page_size)


@router.patch("/{faculty_id}/status", response_model=MessageResponse, dependencies=[Depends(admin_only)])
async def toggle_faculty_status(faculty_id: uuid.UUID, db: AsyncSession = Depends(get_db)):
    from sqlalchemy import select
    from app.models.faculty import FacultyProfile
    from app.models.user import User

    fac = (await db.execute(select(FacultyProfile).where(FacultyProfile.id == faculty_id))).scalar_one_or_none()
    if not fac:
        raise HTTPException(status_code=404, detail="Faculty profile not found")
    fac.is_active = not fac.is_active
    db.add(fac)
    user = (await db.execute(select(User).where(User.id == fac.user_id))).scalar_one_or_none()
    if user:
        user.is_active = fac.is_active
        db.add(user)
    await db.flush()
    return MessageResponse(message=f"Faculty {'activated' if fac.is_active else 'deactivated'} cleanly")
