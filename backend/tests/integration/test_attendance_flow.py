import uuid
from datetime import datetime, timedelta, timezone
import pytest
from httpx import AsyncClient, ASGITransport
from sqlalchemy import select, delete

from main import app
from app.db.session import AsyncSessionLocal
from app.models.attendance import AttendanceSession, AttendanceRecord, QRToken


@pytest.fixture
async def client():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as c:
        yield c


async def _login(client: AsyncClient, email: str, password: str) -> dict:
    res = await client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['access_token']}"}


async def _cleanup_sessions(session_ids: list[uuid.UUID]):
    if not session_ids:
        return
    async with AsyncSessionLocal() as db:
        await db.execute(delete(AttendanceRecord).where(AttendanceRecord.attendance_session_id.in_(session_ids)))
        await db.execute(delete(QRToken).where(QRToken.session_id.in_(session_ids)))
        await db.execute(delete(AttendanceSession).where(AttendanceSession.id.in_(session_ids)))
        await db.commit()


class TestAttendanceGuarantees:
    async def test_multi_student_qr_and_zero_initial_state(self, client: AsyncClient):
        course_id = "bc8844a8-25a0-42e8-ad27-153ed7a89676"
        created_sessions: list[uuid.UUID] = []

        try:
            fac_hdr = await _login(client, "faculty@smartattend.com", "Faculty@123")
            stu1_hdr = await _login(client, "student1@smartattend.com", "Student@123")
            stu2_hdr = await _login(client, "student2@smartattend.com", "Student@123")

            # 1. Start a fresh session -> must start with 0 recorded attendance
            r1 = await client.post(
                f"/api/v1/attendance/course/{course_id}/start",
                json={"force_new": True, "gps_required": False},
                headers=fac_hdr,
            )
            assert r1.status_code == 200, r1.text
            sess1 = uuid.UUID(r1.json()["session_id"])
            created_sessions.append(sess1)

            recs_initial = await client.get(f"/api/v1/attendance/sessions/{sess1}/records", headers=fac_hdr)
            assert recs_initial.status_code == 200
            assert recs_initial.json() == []

            # 2. Refreshing status / QR endpoint must NOT create attendance entries
            r_status = await client.get(f"/api/v1/attendance/course/{course_id}/status", headers=fac_hdr)
            assert r_status.status_code == 200
            assert r_status.json()["records"] == []

            # 3. Invalid QR token is rejected
            bad_scan = await client.post("/api/v1/attendance/mark", json={"qr_token": "invalid-fake-token"}, headers=stu1_hdr)
            assert bad_scan.status_code in (400, 404)

            # 4. Multiple students scan the SAME valid active rotating QR token
            async with AsyncSessionLocal() as db:
                tok = (
                    await db.execute(
                        select(QRToken).where(QRToken.session_id == sess1).order_by(QRToken.created_at.desc())
                    )
                ).scalars().first()
                assert tok is not None
                token_str = tok.token

            scan1 = await client.post("/api/v1/attendance/mark", json={"qr_token": token_str}, headers=stu1_hdr)
            assert scan1.status_code == 201, scan1.text

            scan2 = await client.post("/api/v1/attendance/mark", json={"qr_token": token_str}, headers=stu2_hdr)
            assert scan2.status_code == 201, scan2.text

            # 5. Same student cannot mark twice in the same session
            dup1 = await client.post("/api/v1/attendance/mark", json={"qr_token": token_str}, headers=stu1_hdr)
            assert dup1.status_code == 409

            # 6. Live roster fetches actual 2 DB records
            recs_after = await client.get(f"/api/v1/attendance/sessions/{sess1}/records", headers=fac_hdr)
            assert recs_after.status_code == 200
            assert len(recs_after.json()) == 2

            # 7. Expired QR token is rejected
            async with AsyncSessionLocal() as db:
                expired_tok = QRToken(
                    id=uuid.uuid4(),
                    session_id=sess1,
                    token="expired-" + uuid.uuid4().hex,
                    expires_at=datetime.now(tz=timezone.utc) - timedelta(seconds=10),
                    is_used=False,
                )
                db.add(expired_tok)
                await db.commit()
                exp_str = expired_tok.token

            stu3_hdr = await _login(client, "student3@smartattend.com", "Student@123")
            exp_scan = await client.post("/api/v1/attendance/mark", json={"qr_token": exp_str}, headers=stu3_hdr)
            assert exp_scan.status_code in (400, 410)

            # 8. Starting a new session must NOT leak previous session records
            r2 = await client.post(
                f"/api/v1/attendance/course/{course_id}/start",
                json={"force_new": True, "gps_required": False},
                headers=fac_hdr,
            )
            assert r2.status_code == 200
            sess2 = uuid.UUID(r2.json()["session_id"])
            created_sessions.append(sess2)
            assert sess2 != sess1

            recs_new = await client.get(f"/api/v1/attendance/sessions/{sess2}/records", headers=fac_hdr)
            assert recs_new.status_code == 200
            assert recs_new.json() == []

            await client.post(f"/api/v1/attendance/course/{course_id}/end", headers=fac_hdr)
        finally:
            await _cleanup_sessions(created_sessions)
