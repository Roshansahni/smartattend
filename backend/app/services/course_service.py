"""Course and enrollment service."""
import uuid
from typing import List
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, func
from sqlalchemy.orm import joinedload
from app.models.course import Course, AcademicSession
from app.models.enrollment import Enrollment, CourseFacultyAssignment
from app.models.student import Student
from app.core.exceptions import ConflictException
from app.schemas.course import CourseCreate

async def create_course(data: CourseCreate, db: AsyncSession) -> Course:
    exists = (await db.execute(select(Course).where(Course.code == data.code.upper()))).scalar_one_or_none()
    if exists:
        raise ConflictException("Course code already exists")

    course = Course(
        id=uuid.uuid4(),
        code=data.code.upper(),
        name=data.name,
        description=data.description,
        department_id=data.department_id,
        credit_hours=data.credit_hours,
        semester=data.semester,
        is_active=True
    )
    db.add(course)
    await db.flush()

    acad_sess = (await db.execute(select(AcademicSession).where(AcademicSession.is_current == True))).scalar_one_or_none()
    if not acad_sess:
        acad_sess = (await db.execute(select(AcademicSession))).scalars().first()
    if acad_sess:
        stu_ids = (await db.execute(
            select(Student.id).where(Student.is_active == True, Student.semester == data.semester)
        )).scalars().all()
        for sid in stu_ids:
            db.add(Enrollment(
                id=uuid.uuid4(),
                student_id=sid,
                course_id=course.id,
                academic_session_id=acad_sess.id,
                is_active=True,
            ))
        await db.flush()

    # Load relationship cleanly
    res = await db.execute(select(Course).where(Course.id == course.id).options(joinedload(Course.department)))
    c_obj = res.scalar_one()
    setattr(c_obj, "enrolled_count", 0)
    return c_obj

async def list_courses(db: AsyncSession):
    stmt = select(Course).options(joinedload(Course.department)).order_by(Course.code.asc())
    res = await db.execute(stmt)
    courses = res.scalars().all()
    counts_res = await db.execute(
        select(Enrollment.course_id, func.count(Enrollment.id))
        .where(Enrollment.is_active == True)
        .group_by(Enrollment.course_id)
    )
    count_map = {row[0]: row[1] for row in counts_res.all()}
    for c in courses:
        setattr(c, "enrolled_count", count_map.get(c.id, 0))
    return courses

async def enroll_students(course_id: uuid.UUID, session_id: uuid.UUID, student_ids: List[uuid.UUID], db: AsyncSession):
    for sid in student_ids:
        exists = await db.execute(
            select(Enrollment).where(
                Enrollment.student_id == sid,
                Enrollment.course_id == course_id,
                Enrollment.academic_session_id == session_id
            )
        )
        if not exists.scalar_one_or_none():
            db.add(Enrollment(
                id=uuid.uuid4(),
                student_id=sid,
                course_id=course_id,
                academic_session_id=session_id,
                is_active=True
            ))
    await db.flush()
