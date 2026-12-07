"""Analytics and AI Attendance Prediction endpoints."""
import json
from pathlib import Path
from fastapi import APIRouter, Depends, Body
from pydantic import BaseModel
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from sqlalchemy.orm import joinedload

from app.db.session import get_db
from app.core.dependencies import RoleChecker
from app.services import analytics_service
from app.models.student import Student
from app.models.faculty import FacultyProfile
from app.models.institution import Department
from app.models.attendance import AttendanceRecord, AttendanceSession
from app.models.enrollment import Enrollment
from app.models.audit import AuditLog

router = APIRouter(prefix="/analytics", tags=["Analytics"])
admin_or_faculty = RoleChecker(["admin", "super_admin", "faculty"])
super_admin_or_admin = RoleChecker(["admin", "super_admin"])

CONFIG_FILE = Path(__file__).resolve().parent.parent.parent.parent / "system_config.json"

DEFAULT_SYSTEM_CONFIG = {
    "attendance_threshold_percentage": 75,
    "qr_rotation_interval_seconds": 25,
    "qr_token_expiration_seconds": 30,
    "gps_geofence_radius_meters": 100,
    "gps_verification_enabled": True,
    "anti_proxy_detection_enabled": True,
    "duplicate_submission_guard": "Database Unique Constraint (session_id, student_id)",
    "timestamp_source": "Server-side UTC NTP Synchronization",
    "audit_logging": "Immutable Append-Only",
    "multi_campus_mode": "Enabled",
}


class SystemConfigUpdate(BaseModel):
    attendance_threshold_percentage: int = 75
    qr_rotation_interval_seconds: int = 25
    qr_token_expiration_seconds: int = 30
    gps_geofence_radius_meters: int = 100
    gps_verification_enabled: bool = True
    anti_proxy_detection_enabled: bool = True


@router.get("/dashboard", dependencies=[Depends(admin_or_faculty)])
async def get_dashboard_stats(db: AsyncSession = Depends(get_db)):
    return await analytics_service.get_admin_dashboard_stats(db)


@router.get("/ai-prediction", dependencies=[Depends(admin_or_faculty)])
async def get_ai_attendance_predictions(db: AsyncSession = Depends(get_db)):
    """Compute real attendance risk scores from database student attendance history."""
    students = (await db.execute(
        select(Student).where(Student.is_active == True).options(joinedload(Student.user))
    )).scalars().all()
    sessions = (await db.execute(select(AttendanceSession))).scalars().all()
    records = (await db.execute(select(AttendanceRecord))).scalars().all()

    predictions = []
    high_risk = 0
    mod_risk = 0
    safe_count = 0

    for st in students[:10]:
        enr_courses = (await db.execute(
            select(Enrollment.course_id).where(Enrollment.student_id == st.id, Enrollment.is_active == True)
        )).scalars().all()
        sess_ids = {s.id for s in sessions if s.course_id in set(enr_courses)}
        total = len(sess_ids)
        attended = sum(1 for r in records if r.student_id == st.id and r.attendance_session_id in sess_ids and r.is_present)

        pct = round((attended / total * 100.0), 1) if total > 0 else 100.0
        if pct < 65.0:
            risk_level = "High Risk"
            score = round(min(0.98, 1.0 - (pct / 100.0) + 0.3), 2)
            rec = "Critical shortage; mentor intervention & warning notice advised"
            high_risk += 1
        elif pct < 75.0:
            risk_level = "Moderate Risk"
            score = round(min(0.75, 1.0 - (pct / 100.0) + 0.15), 2)
            rec = "Below 75% threshold; must attend upcoming sessions"
            mod_risk += 1
        else:
            risk_level = "Safe"
            score = round(max(0.05, 1.0 - (pct / 100.0)), 2)
            rec = "Good standing; consistent attendance trajectory"
            safe_count += 1

        predictions.append({
            "student_name": st.user.full_name if st.user else "Student",
            "enrollment_number": st.enrollment_number,
            "current_percentage": pct,
            "risk_level": risk_level,
            "risk_score": score,
            "predicted_semester_end_pct": round(max(0.0, pct - (score * 4)), 1),
            "recommended_action": rec,
        })

    return {
        "model_version": "SmartAttend-Predictive-v1.4",
        "accuracy_metric": "Live DB Heuristic Model",
        "threshold": 75.0,
        "high_risk_count": high_risk,
        "moderate_risk_count": mod_risk,
        "safe_count": safe_count,
        "predictions": predictions,
    }


@router.get("/department-comparison", dependencies=[Depends(admin_or_faculty)])
async def get_department_comparison(db: AsyncSession = Depends(get_db)):
    depts = (await db.execute(select(Department).where(Department.is_active == True))).scalars().all()
    results = []
    for d in depts:
        stu_count = (await db.execute(select(func.count(Student.id)).where(Student.department_id == d.id))).scalar_one()
        fac_count = (await db.execute(select(func.count(FacultyProfile.id)).where(FacultyProfile.department_id == d.id))).scalar_one()
        dept_stu_ids = (await db.execute(select(Student.id).where(Student.department_id == d.id))).scalars().all()
        avg_att = 0.0
        if dept_stu_ids:
            tot = (await db.execute(select(func.count(AttendanceRecord.id)).where(AttendanceRecord.student_id.in_(dept_stu_ids)))).scalar_one()
            pres = (await db.execute(select(func.count(AttendanceRecord.id)).where(AttendanceRecord.student_id.in_(dept_stu_ids), AttendanceRecord.is_present == True))).scalar_one()
            avg_att = round((pres / tot * 100.0), 1) if tot > 0 else 0.0
        results.append({
            "department": f"{d.name} ({d.code})",
            "code": d.code,
            "average_attendance": avg_att,
            "total_students": stu_count,
            "faculty_count": fac_count,
        })
    return results


@router.get("/audit-logs", dependencies=[Depends(super_admin_or_admin)])
async def get_audit_logs(db: AsyncSession = Depends(get_db)):
    res = await db.execute(select(AuditLog).order_by(AuditLog.created_at.desc()).limit(50))
    logs = res.scalars().all()
    return [
        {
            "id": str(l.id),
            "action": l.action,
            "resource_type": l.resource_type,
            "resource_id": l.resource_id,
            "ip_address": l.ip_address,
            "created_at": l.created_at.isoformat() if l.created_at else None,
            "status": "BLOCKED" if "BLOCKED" in str(l.action) else "VERIFIED",
        }
        for l in logs
    ]


@router.get("/system-config", dependencies=[Depends(super_admin_or_admin)])
async def get_system_config():
    if CONFIG_FILE.exists():
        try:
            saved = json.loads(CONFIG_FILE.read_text())
            return {**DEFAULT_SYSTEM_CONFIG, **saved}
        except Exception:
            pass
    return DEFAULT_SYSTEM_CONFIG


@router.put("/system-config", dependencies=[Depends(super_admin_or_admin)])
async def update_system_config(payload: SystemConfigUpdate):
    updated = {**DEFAULT_SYSTEM_CONFIG, **payload.model_dump()}
    CONFIG_FILE.write_text(json.dumps(updated, indent=2))
    return updated
