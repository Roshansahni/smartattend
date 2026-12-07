"""Attendance management endpoints."""
import uuid
from typing import Optional
from fastapi import APIRouter, Depends, Request, HTTPException, Body, status
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select

from app.db.session import get_db
from app.core.dependencies import get_current_user, RoleChecker, get_client_ip
from app.models.attendance import AttendanceSession, AttendanceRecord, VerificationMethod
from app.models.audit import AuditLog
from app.schemas.attendance import (
    AttendanceSessionCreate, AttendanceSessionResponse, QRTokenResponse,
    AttendanceMarkRequest, AttendanceRecordResponse, AttendanceEditRequest,
    LiveAttendanceRecord, CourseStartRequest, ManualAttendanceRequest
)
from app.schemas.common import MessageResponse
from app.services import attendance_service

router = APIRouter(prefix="/attendance", tags=["Attendance"])

faculty_or_admin = RoleChecker(["faculty", "admin", "super_admin"])

@router.post("/course/{course_id}/start")
async def start_course_session(
    course_id: uuid.UUID,
    request: Request,
    payload: Optional[CourseStartRequest] = Body(default=None),
    current_user=Depends(faculty_or_admin),
    db: AsyncSession = Depends(get_db),
):
    from app.models.faculty import FacultyProfile
    from app.models.course import AcademicSession, Course
    from datetime import datetime, timezone

    fac_res = await db.execute(select(FacultyProfile).where(FacultyProfile.user_id == current_user.id))
    faculty = fac_res.scalar_one_or_none()
    if not faculty:
        # Fallback: find first faculty profile if admin triggers session
        faculty = (await db.execute(select(FacultyProfile))).scalars().first()
    if not faculty:
        raise HTTPException(status_code=404, detail="Faculty profile not found")

    course = (await db.execute(select(Course).where(Course.id == course_id))).scalar_one_or_none()
    if not course:
        raise HTTPException(status_code=404, detail="Course not found")

    stmt = select(AttendanceSession).where(
        AttendanceSession.course_id == course_id,
        AttendanceSession.faculty_id == faculty.id,
        AttendanceSession.is_active == True
    ).order_by(AttendanceSession.created_at.desc())
    active_sessions = (await db.execute(stmt)).scalars().all()
    existing = active_sessions[0] if active_sessions else None

    if payload and payload.force_new and active_sessions:
        for old_sess in active_sessions:
            old_sess.is_active = False
            old_sess.ended_at = datetime.now(tz=timezone.utc)
            db.add(old_sess)
        existing = None

    if not existing:
        acad_sess = (await db.execute(select(AcademicSession).where(AcademicSession.is_current == True))).scalar_one_or_none()
        if not acad_sess:
            acad_sess = (await db.execute(select(AcademicSession))).scalar_one_or_none()
        if not acad_sess:
            from datetime import date
            acad_sess = AcademicSession(
                id=uuid.uuid4(),
                name="Current Academic Session",
                start_date=date(2026, 1, 1),
                end_date=date(2026, 12, 31),
                is_current=True
            )
            db.add(acad_sess)
            await db.flush()

        gps_req = bool(payload.gps_required and payload.location_lat is not None and payload.location_lng is not None) if payload else False
        title = f"{course.code} - {course.name}"

        existing = AttendanceSession(
            id=uuid.uuid4(),
            course_id=course_id,
            faculty_id=faculty.id,
            academic_session_id=acad_sess.id,
            title=title,
            is_active=True,
            started_at=datetime.now(tz=timezone.utc),
            gps_required=gps_req,
            location_lat=payload.location_lat if payload else None,
            location_lng=payload.location_lng if payload else None,
            location_radius_meters=payload.location_radius_meters if payload else 100
        )
        db.add(existing)
        await db.flush()

        db.add(AuditLog(
            id=uuid.uuid4(),
            user_id=current_user.id,
            action="QR_SESSION_START",
            resource_type="attendance_session",
            resource_id=str(existing.id),
            ip_address=get_client_ip(request),
            new_value={"course_code": course.code, "gps_required": gps_req},
        ))
        await db.flush()

    qr_data = await attendance_service.generate_qr_for_session(existing.id, current_user.id, db)
    return {
        "session_id": str(existing.id),
        "course_code": course.code,
        "course_name": course.name,
        "gps_required": existing.gps_required,
        "location_radius_meters": existing.location_radius_meters,
        "started_at": existing.started_at.isoformat() if existing.started_at else None,
        "qr": qr_data,
        "is_active": True
    }


@router.post("/course/{course_id}/end")
async def end_course_session(
    course_id: uuid.UUID,
    request: Request,
    current_user=Depends(faculty_or_admin),
    db: AsyncSession = Depends(get_db),
):
    from app.models.faculty import FacultyProfile
    from datetime import datetime, timezone

    fac_res = await db.execute(select(FacultyProfile).where(FacultyProfile.user_id == current_user.id))
    faculty = fac_res.scalar_one_or_none()
    if not faculty:
        faculty = (await db.execute(select(FacultyProfile))).scalars().first()
    if not faculty:
        raise HTTPException(status_code=404, detail="Faculty profile not found")

    stmt = select(AttendanceSession).where(
        AttendanceSession.course_id == course_id,
        AttendanceSession.faculty_id == faculty.id,
        AttendanceSession.is_active == True
    )
    active_sessions = (await db.execute(stmt)).scalars().all()
    for existing in active_sessions:
        existing.is_active = False
        existing.ended_at = datetime.now(tz=timezone.utc)
        db.add(existing)
        db.add(AuditLog(
            id=uuid.uuid4(),
            user_id=current_user.id,
            action="QR_SESSION_END",
            resource_type="attendance_session",
            resource_id=str(existing.id),
            ip_address=get_client_ip(request),
        ))
    if active_sessions:
        await db.commit()
    return {"message": "Session concluded successfully", "is_active": False}


@router.get("/course/{course_id}/status")
async def get_course_session_status(
    course_id: uuid.UUID,
    current_user=Depends(faculty_or_admin),
    db: AsyncSession = Depends(get_db),
):
    from app.models.faculty import FacultyProfile
    from app.models.course import Course

    course = (await db.execute(select(Course).where(Course.id == course_id))).scalar_one_or_none()
    fac_res = await db.execute(select(FacultyProfile).where(FacultyProfile.user_id == current_user.id))
    faculty = fac_res.scalar_one_or_none()
    if not faculty:
        faculty = (await db.execute(select(FacultyProfile))).scalars().first()
    if not faculty:
        return {
            "is_active": False,
            "course_code": course.code if course else None,
            "course_name": course.name if course else None,
        }

    stmt = select(AttendanceSession).where(
        AttendanceSession.course_id == course_id,
        AttendanceSession.faculty_id == faculty.id,
        AttendanceSession.is_active == True
    ).order_by(AttendanceSession.created_at.desc())
    existing = (await db.execute(stmt)).scalars().first()
    if not existing:
        return {
            "is_active": False,
            "course_code": course.code if course else None,
            "course_name": course.name if course else None,
        }

    qr_data = await attendance_service.generate_qr_for_session(existing.id, current_user.id, db)
    records = await attendance_service.get_session_live_attendance(existing.id, db)
    return {
        "is_active": True,
        "session_id": str(existing.id),
        "course_code": course.code if course else None,
        "course_name": course.name if course else None,
        "gps_required": existing.gps_required,
        "location_radius_meters": existing.location_radius_meters,
        "started_at": existing.started_at.isoformat() if existing.started_at else None,
        "qr": qr_data,
        "records": records
    }


@router.post("/sessions", response_model=AttendanceSessionResponse, status_code=status.HTTP_201_CREATED)
async def create_session(
    data: AttendanceSessionCreate,
    current_user=Depends(faculty_or_admin),
    db: AsyncSession = Depends(get_db),
):
    session = await attendance_service.create_attendance_session(
        course_id=data.course_id,
        faculty_user_id=current_user.id,
        academic_session_id=data.academic_session_id,
        title=data.title,
        gps_required=data.gps_required,
        location_lat=data.location_lat,
        location_lng=data.location_lng,
        location_radius_meters=data.location_radius_meters,
        db=db,
    )
    return AttendanceSessionResponse.model_validate(session)

@router.post("/sessions/{session_id}/start", response_model=AttendanceSessionResponse)
async def start_session(
    session_id: uuid.UUID,
    current_user=Depends(faculty_or_admin),
    db: AsyncSession = Depends(get_db),
):
    session = await attendance_service.start_session(session_id, current_user.id, db)
    return AttendanceSessionResponse.model_validate(session)

@router.post("/sessions/{session_id}/end", response_model=AttendanceSessionResponse)
async def end_session(
    session_id: uuid.UUID,
    current_user=Depends(faculty_or_admin),
    db: AsyncSession = Depends(get_db),
):
    session = await attendance_service.end_session(session_id, current_user.id, db)
    return AttendanceSessionResponse.model_validate(session)

@router.get("/sessions/{session_id}/qr", response_model=QRTokenResponse)
async def get_qr_code(
    session_id: uuid.UUID,
    current_user=Depends(faculty_or_admin),
    db: AsyncSession = Depends(get_db),
):
    result = await attendance_service.generate_qr_for_session(
        session_id=session_id,
        faculty_user_id=current_user.id,
        db=db,
    )
    return QRTokenResponse(**result)

@router.post("/sessions/{session_id}/qr/rotate", response_model=QRTokenResponse)
async def rotate_qr(
    session_id: uuid.UUID,
    current_user=Depends(faculty_or_admin),
    db: AsyncSession = Depends(get_db),
):
    result = await attendance_service.generate_qr_for_session(
        session_id=session_id,
        faculty_user_id=current_user.id,
        db=db,
    )
    return QRTokenResponse(**result)

@router.post("/mark", response_model=MessageResponse, status_code=status.HTTP_201_CREATED)
async def mark_attendance(
    request_data: AttendanceMarkRequest,
    request: Request,
    current_user=Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if current_user.primary_role != "student":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only students can mark attendance via QR scan"
        )

    ip = get_client_ip(request)
    await attendance_service.mark_attendance(
        student_user_id=current_user.id,
        request=request_data,
        ip_address=ip,
        db=db,
    )
    return MessageResponse(message="Attendance marked successfully! ✓")

@router.get("/sessions/{session_id}/records", response_model=list[LiveAttendanceRecord])
async def get_session_records(
    session_id: uuid.UUID,
    current_user=Depends(faculty_or_admin),
    db: AsyncSession = Depends(get_db),
):
    records = await attendance_service.get_session_live_attendance(session_id, db)
    return records

@router.put("/records/{record_id}", response_model=MessageResponse)
async def edit_record(
    record_id: uuid.UUID,
    edit_data: AttendanceEditRequest,
    current_user=Depends(faculty_or_admin),
    db: AsyncSession = Depends(get_db),
):
    await attendance_service.edit_attendance_record(
        record_id=record_id,
        is_present=edit_data.is_present,
        edit_reason=edit_data.edit_reason,
        editor_user_id=current_user.id,
        db=db,
    )
    return MessageResponse(message="Attendance record updated with audit log")

@router.get("/my-attendance")
async def get_my_attendance(
    current_user=Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if current_user.primary_role != "student":
        raise HTTPException(status_code=403, detail="Students only")

    from app.models.student import Student
    student_result = await db.execute(
        select(Student).where(Student.user_id == current_user.id)
    )
    student = student_result.scalar_one_or_none()
    if not student:
        return []

    result = await db.execute(
        select(AttendanceRecord)
        .where(AttendanceRecord.student_id == student.id)
        .order_by(AttendanceRecord.marked_at.desc())
    )
    records = result.scalars().all()
    return [AttendanceRecordResponse.model_validate(r) for r in records]


@router.get("/my-summary")
async def get_my_attendance_summary(
    current_user=Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    if current_user.primary_role != "student":
        raise HTTPException(status_code=403, detail="Students only")

    from app.models.student import Student
    from app.models.course import Course
    from app.models.enrollment import Enrollment

    student = (await db.execute(select(Student).where(Student.user_id == current_user.id))).scalar_one_or_none()
    if not student:
        return {"total_sessions": 0, "attended_sessions": 0, "percentage": 0.0, "subjects": []}

    enrollments = (await db.execute(
        select(Enrollment).where(Enrollment.student_id == student.id, Enrollment.is_active == True)
    )).scalars().all()

    subjects = []
    total_all = 0
    attended_all = 0

    for enr in enrollments:
        course = (await db.execute(select(Course).where(Course.id == enr.course_id))).scalar_one_or_none()
        if not course:
            continue
        sess_ids = (await db.execute(
            select(AttendanceSession.id).where(AttendanceSession.course_id == course.id)
        )).scalars().all()
        total_sess = len(sess_ids)
        attended = 0
        if sess_ids:
            recs = (await db.execute(
                select(AttendanceRecord).where(
                    AttendanceRecord.student_id == student.id,
                    AttendanceRecord.attendance_session_id.in_(sess_ids),
                    AttendanceRecord.is_present == True,
                )
            )).scalars().all()
            attended = len(recs)
        pct = round((attended / total_sess * 100.0), 1) if total_sess > 0 else 100.0
        total_all += total_sess
        attended_all += attended
        subjects.append({
            "course_id": str(course.id),
            "course_code": course.code,
            "course_name": course.name,
            "attended": attended,
            "total": total_sess,
            "percentage": pct,
        })

    overall_pct = round((attended_all / total_all * 100.0), 1) if total_all > 0 else 100.0
    return {
        "total_sessions": total_all,
        "attended_sessions": attended_all,
        "percentage": overall_pct,
        "subjects": subjects,
    }


@router.get("/course/{course_id}/manual-roster", dependencies=[Depends(faculty_or_admin)])
async def get_manual_roster(
    course_id: uuid.UUID,
    db: AsyncSession = Depends(get_db),
):
    from app.models.student import Student
    from app.models.enrollment import Enrollment
    from sqlalchemy.orm import joinedload

    latest_session = (await db.execute(
        select(AttendanceSession)
        .where(AttendanceSession.course_id == course_id)
        .order_by(AttendanceSession.created_at.desc())
    )).scalars().first()

    enrollments = (await db.execute(
        select(Enrollment)
        .where(Enrollment.course_id == course_id, Enrollment.is_active == True)
        .options(joinedload(Enrollment.student).joinedload(Student.user))
    )).scalars().all()

    record_map = {}
    if latest_session:
        recs = (await db.execute(
            select(AttendanceRecord).where(AttendanceRecord.attendance_session_id == latest_session.id)
        )).scalars().all()
        for r in recs:
            record_map[str(r.student_id)] = r

    roster = []
    for e in enrollments:
        stu = e.student
        if not stu:
            continue
        rec = record_map.get(str(stu.id))
        roster.append({
            "student_id": str(stu.id),
            "full_name": stu.user.full_name if stu.user else "Unknown",
            "enrollment_number": stu.enrollment_number,
            "record_id": str(rec.id) if rec else None,
            "is_present": rec.is_present if rec else False,
            "verification_method": rec.verification_method if rec else None,
            "edit_reason": rec.edit_reason if rec else None,
        })

    return {
        "session_id": str(latest_session.id) if latest_session else None,
        "session_title": latest_session.title if latest_session else None,
        "roster": roster,
    }


@router.post("/manual", response_model=MessageResponse)
async def mark_manual_attendance(
    data: ManualAttendanceRequest,
    request: Request,
    current_user=Depends(faculty_or_admin),
    db: AsyncSession = Depends(get_db),
):
    from app.models.faculty import FacultyProfile
    from app.models.course import AcademicSession, Course
    from datetime import datetime, timezone, date

    if not data.edit_reason.strip():
        raise HTTPException(status_code=400, detail="Audit reason is required for manual attendance")

    session = None
    if data.session_id:
        session = (await db.execute(select(AttendanceSession).where(AttendanceSession.id == data.session_id))).scalar_one_or_none()
    if not session:
        session = (await db.execute(
            select(AttendanceSession)
            .where(AttendanceSession.course_id == data.course_id)
            .order_by(AttendanceSession.created_at.desc())
        )).scalars().first()

    if not session:
        faculty = (await db.execute(select(FacultyProfile).where(FacultyProfile.user_id == current_user.id))).scalar_one_or_none()
        if not faculty:
            faculty = (await db.execute(select(FacultyProfile))).scalars().first()
        acad_sess = (await db.execute(select(AcademicSession))).scalars().first()
        if not acad_sess:
            acad_sess = AcademicSession(
                id=uuid.uuid4(),
                name="Current Academic Session",
                start_date=date(2026, 1, 1),
                end_date=date(2026, 12, 31),
                is_current=True
            )
            db.add(acad_sess)
            await db.flush()
        course = (await db.execute(select(Course).where(Course.id == data.course_id))).scalar_one_or_none()
        session = AttendanceSession(
            id=uuid.uuid4(),
            course_id=data.course_id,
            faculty_id=faculty.id,
            academic_session_id=acad_sess.id,
            title=f"{course.code if course else 'Course'} - Manual Register",
            is_active=False,
            started_at=datetime.now(tz=timezone.utc),
            ended_at=datetime.now(tz=timezone.utc),
            gps_required=False,
        )
        db.add(session)
        await db.flush()

    existing_rec = (await db.execute(
        select(AttendanceRecord).where(
            AttendanceRecord.attendance_session_id == session.id,
            AttendanceRecord.student_id == data.student_id,
        )
    )).scalar_one_or_none()

    if existing_rec:
        old_val = {"is_present": existing_rec.is_present}
        existing_rec.is_present = data.is_present
        existing_rec.is_edited = True
        existing_rec.edit_reason = data.edit_reason.strip()
        existing_rec.edited_by = current_user.id
        existing_rec.verification_method = VerificationMethod.MANUAL
        db.add(existing_rec)
        rec_id = str(existing_rec.id)
    else:
        old_val = None
        new_rec = AttendanceRecord(
            id=uuid.uuid4(),
            attendance_session_id=session.id,
            student_id=data.student_id,
            marked_at=datetime.now(tz=timezone.utc),
            is_present=data.is_present,
            verification_method=VerificationMethod.MANUAL,
            ip_address=get_client_ip(request),
            is_edited=True,
            edit_reason=data.edit_reason.strip(),
            edited_by=current_user.id,
        )
        db.add(new_rec)
        await db.flush()
        rec_id = str(new_rec.id)

    db.add(AuditLog(
        id=uuid.uuid4(),
        user_id=current_user.id,
        action="MANUAL_ATTENDANCE_OVERRIDE",
        resource_type="attendance_record",
        resource_id=rec_id,
        ip_address=get_client_ip(request),
        old_value=old_val,
        new_value={"is_present": data.is_present, "reason": data.edit_reason.strip()},
    ))
    await db.flush()
    return MessageResponse(message="Manual attendance updated and logged to audit trail")
