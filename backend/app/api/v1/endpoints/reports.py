"""Reports and export endpoints."""
import uuid
import io
import csv
from typing import Optional
from fastapi import APIRouter, Depends, Query, Response
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from sqlalchemy.orm import joinedload

from app.db.session import get_db
from app.core.dependencies import RoleChecker
from app.models.attendance import AttendanceRecord, AttendanceSession
from app.models.course import Course
from app.models.enrollment import Enrollment
from app.models.student import Student
from app.utils.pdf_generator import generate_attendance_pdf

router = APIRouter(prefix="/reports", tags=["Reports"])
staff_only = RoleChecker(["admin", "super_admin", "faculty"])


async def _fetch_report_records(
    db: AsyncSession,
    session_id: Optional[uuid.UUID] = None,
    course_id: Optional[uuid.UUID] = None,
):
    stmt = (
        select(AttendanceRecord)
        .options(
            joinedload(AttendanceRecord.student).joinedload(Student.user),
            joinedload(AttendanceRecord.session),
        )
        .order_by(AttendanceRecord.marked_at.desc())
    )
    title = "Institutional Attendance Report"

    if session_id:
        sess = (await db.execute(select(AttendanceSession).where(AttendanceSession.id == session_id))).scalar_one_or_none()
        if sess:
            title = sess.title
        stmt = stmt.where(AttendanceRecord.attendance_session_id == session_id)
    elif course_id:
        course = (await db.execute(select(Course).where(Course.id == course_id))).scalar_one_or_none()
        if course:
            title = f"{course.code} - {course.name}"
        sess_ids = (await db.execute(
            select(AttendanceSession.id).where(AttendanceSession.course_id == course_id)
        )).scalars().all()
        if sess_ids:
            stmt = stmt.where(AttendanceRecord.attendance_session_id.in_(sess_ids))
        else:
            return title, []

    records = (await db.execute(stmt)).scalars().all()
    return title, records


@router.get("/summary", dependencies=[Depends(staff_only)])
async def get_reports_summary(db: AsyncSession = Depends(get_db)):
    courses = (await db.execute(select(Course).where(Course.is_active == True))).scalars().all()
    all_sessions = (await db.execute(select(AttendanceSession))).scalars().all()
    all_records = (await db.execute(
        select(AttendanceRecord).options(joinedload(AttendanceRecord.student).joinedload(Student.user))
    )).scalars().all()

    course_stats = []
    for c in courses:
        c_sess_ids = {s.id for s in all_sessions if s.course_id == c.id}
        c_recs = [r for r in all_records if r.attendance_session_id in c_sess_ids]
        present = sum(1 for r in c_recs if r.is_present)
        enrolled_count = len((await db.execute(
            select(Enrollment.id).where(Enrollment.course_id == c.id, Enrollment.is_active == True)
        )).scalars().all())
        denom = len(c_sess_ids) * enrolled_count if (c_sess_ids and enrolled_count) else len(c_recs)
        pct = round((present / denom * 100.0), 1) if denom > 0 else 0.0
        course_stats.append({
            "course_id": str(c.id),
            "code": c.code,
            "name": c.name,
            "sessions_count": len(c_sess_ids),
            "records_count": len(c_recs),
            "attendance_percentage": min(pct, 100.0),
        })

    # Compute per-student attendance vs total sessions held across enrolled courses
    students = (await db.execute(
        select(Student).where(Student.is_active == True).options(joinedload(Student.user))
    )).scalars().all()

    low_attendance = []
    total_sessions_held = len(all_sessions)
    for st in students:
        if total_sessions_held == 0:
            break
        st_enr_courses = (await db.execute(
            select(Enrollment.course_id).where(Enrollment.student_id == st.id, Enrollment.is_active == True)
        )).scalars().all()
        st_sess_ids = {s.id for s in all_sessions if s.course_id in set(st_enr_courses)}
        if not st_sess_ids:
            continue
        attended = sum(1 for r in all_records if r.student_id == st.id and r.attendance_session_id in st_sess_ids and r.is_present)
        pct = round((attended / len(st_sess_ids)) * 100.0, 1)
        if pct < 75.0:
            low_attendance.append({
                "name": st.user.full_name if st.user else "Student",
                "roll": st.enrollment_number,
                "pct": pct,
                "missed": len(st_sess_ids) - attended,
                "total": len(st_sess_ids),
            })

    return {
        "total_sessions": total_sessions_held,
        "total_records": len(all_records),
        "courses": course_stats,
        "low_attendance_students": low_attendance,
    }


@router.get("/attendance/csv", dependencies=[Depends(staff_only)])
async def export_attendance_csv(
    session_id: Optional[uuid.UUID] = Query(None),
    course_id: Optional[uuid.UUID] = Query(None),
    db: AsyncSession = Depends(get_db),
):
    _, records = await _fetch_report_records(db, session_id=session_id, course_id=course_id)

    output = io.StringIO()
    writer = csv.writer(output)
    writer.writerow(["Enrollment Number", "Student Name", "Session", "Status", "Marked At", "Method", "Distance (m)"])
    for r in records:
        writer.writerow([
            r.student.enrollment_number if r.student else "",
            r.student.user.full_name if r.student and r.student.user else "",
            r.session.title if r.session else "",
            "Present" if r.is_present else "Absent",
            r.marked_at.isoformat() if r.marked_at else "",
            str(r.verification_method),
            round(r.distance_meters, 1) if r.distance_meters is not None else "N/A",
        ])
    filename = f"attendance_{session_id or course_id or 'all'}.csv"
    return Response(
        content=output.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )


@router.get("/attendance/pdf", dependencies=[Depends(staff_only)])
async def export_attendance_pdf(
    session_id: Optional[uuid.UUID] = Query(None),
    course_id: Optional[uuid.UUID] = Query(None),
    db: AsyncSession = Depends(get_db),
):
    title, records = await _fetch_report_records(db, session_id=session_id, course_id=course_id)
    data = {
        "title": title,
        "records": [
            {
                "enrollment_number": r.student.enrollment_number if r.student else "",
                "student_name": r.student.user.full_name if r.student and r.student.user else "",
                "is_present": r.is_present,
                "marked_at": r.marked_at,
                "verification_method": str(r.verification_method),
            }
            for r in records
        ],
    }
    pdf_bytes = generate_attendance_pdf(data)
    filename = f"attendance_{session_id or course_id or 'all'}.pdf"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f"attachment; filename={filename}"},
    )
