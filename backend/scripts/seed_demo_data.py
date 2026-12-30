"""
Development-only seed script for PeerLoop.

Populates 24 clearly fictional demo students (is_demo=True, @demo.peerloop.local),
40+ skills, availability schedules, connections, learning sessions, reviews,
XP transactions, and unlocked achievements.

Safety: refuses to execute when ENVIRONMENT=production.

Usage:
    cd backend
    python -m scripts.seed_demo_data
"""
from datetime import datetime, timedelta, timezone
from uuid import NAMESPACE_DNS, UUID, uuid5

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.db.default_skills import ensure_default_skills, slugify_skill
from app.db.session import get_engine
from app.models.collaboration import Connection, LearningSession, SessionParticipant
from app.models.enums import (
    LearningMode,
    LearningStyle,
    ProficiencyLevel,
    SessionParticipantRole,
    SessionStatus,
    SkillType,
    TimeSlot,
    XPReason,
)
from app.models.gamification import Review, XPTransaction
from app.models.user import Availability, Profile, Skill, User, UserSkill
from app.services.gamification_service import (
    ensure_default_achievements,
    evaluate_and_unlock_achievements,
)
from app.services.profile_service import calculate_completion_percentage

DEMO_STUDENTS = [
    ("Aarav Mehta", "Northfield Tech University", "B.Tech CS", "3rd Year", "Bengaluru", "English", LearningMode.ONLINE, LearningStyle.HANDS_ON, ["Python", "C++", "Data Structures"], ["UI/UX Design", "Figma"], [(1, TimeSlot.EVENING), (3, TimeSlot.EVENING)]),
    ("Sofia Alvarez", "Westbrook Design Institute", "Interaction Design", "4th Year", "Madrid", "English", LearningMode.ONLINE, LearningStyle.VISUAL, ["UI/UX Design", "Figma", "Design Systems"], ["Python", "JavaScript"], [(1, TimeSlot.EVENING), (3, TimeSlot.EVENING)]),
    ("Liam O'Connor", "Harborview University", "Software Engineering", "2nd Year", "Dublin", "English", LearningMode.ONLINE, LearningStyle.HANDS_ON, ["JavaScript", "React", "TypeScript"], ["System Design", "Docker"], [(0, TimeSlot.EVENING), (2, TimeSlot.EVENING)]),
    ("Priya Nair", "Meridian Institute of Tech", "Data Science", "3rd Year", "Kochi", "English", LearningMode.BOTH, LearningStyle.STRUCTURED, ["Machine Learning", "Pandas & NumPy", "Python"], ["React", "TypeScript"], [(2, TimeSlot.EVENING), (5, TimeSlot.MORNING)]),
    ("Ethan Brooks", "Riverdale State College", "Mathematics", "4th Year", "Austin", "English", LearningMode.ONLINE, LearningStyle.DISCUSSION, ["Linear Algebra", "Calculus", "Probability & Statistics"], ["Machine Learning", "Python"], [(1, TimeSlot.NIGHT), (4, TimeSlot.EVENING)]),
    ("Hannah Lin", "Pacific Coast University", "Computer Science", "2nd Year", "Seattle", "English", LearningMode.ONLINE, LearningStyle.HANDS_ON, ["Data Structures", "Algorithms", "Java"], ["UI/UX Design", "Public Speaking"], [(0, TimeSlot.EVENING), (4, TimeSlot.EVENING)]),
    ("Mateo Silva", "Andes Polytech", "Product Engineering", "3rd Year", "Bogota", "Spanish", LearningMode.ONLINE, LearningStyle.MIXED, ["Product Management", "Entrepreneurship"], ["SQL", "Data Analysis"], [(2, TimeSlot.AFTERNOON), (5, TimeSlot.AFTERNOON)]),
    ("Ananya Rao", "Deccan University", "Information Systems", "3rd Year", "Hyderabad", "English", LearningMode.ONLINE, LearningStyle.STRUCTURED, ["SQL", "PostgreSQL", "Database Management"], ["FastAPI", "Docker"], [(1, TimeSlot.MORNING), (3, TimeSlot.MORNING)]),
    ("Noah Tanaka", "Kansai Digital College", "Media Design", "2nd Year", "Osaka", "English", LearningMode.ONLINE, LearningStyle.VISUAL, ["Graphic Design", "Motion Design", "Figma"], ["JavaScript", "React"], [(3, TimeSlot.EVENING), (6, TimeSlot.AFTERNOON)]),
    ("Chloe Dubois", "Lumen Business School", "Management", "4th Year", "Lyon", "French", LearningMode.BOTH, LearningStyle.DISCUSSION, ["Communication", "Public Speaking", "Technical Writing"], ["Data Analysis", "SQL"], [(2, TimeSlot.EVENING), (5, TimeSlot.MORNING)]),
    ("Kabir Sharma", "Northfield Tech University", "Electrical & CS", "4th Year", "Delhi", "English", LearningMode.OFFLINE, LearningStyle.HANDS_ON, ["C++", "Operating Systems", "Algorithms"], ["System Design", "Product Management"], [(0, TimeSlot.NIGHT), (2, TimeSlot.NIGHT)]),
    ("Zara Hassan", "Crescent University", "Computer Science", "3rd Year", "Toronto", "English", LearningMode.ONLINE, LearningStyle.STRUCTURED, ["FastAPI", "Python", "PostgreSQL"], ["React", "Next.js"], [(1, TimeSlot.EVENING), (5, TimeSlot.MORNING)]),
    ("Daniel Kim", "Pacific Coast University", "AI & Robotics", "Graduate", "San Diego", "English", LearningMode.ONLINE, LearningStyle.HANDS_ON, ["Deep Learning", "Natural Language Processing", "Python"], ["Linear Algebra", "System Design"], [(4, TimeSlot.EVENING), (6, TimeSlot.EVENING)]),
    ("Maya Verma", "Meridian Institute of Tech", "Digital Arts", "2nd Year", "Pune", "English", LearningMode.BOTH, LearningStyle.VISUAL, ["UI/UX Design", "Graphic Design"], ["Python", "Data Analysis"], [(1, TimeSlot.AFTERNOON), (3, TimeSlot.EVENING)]),
    ("Lucas Weber", "Alpine Tech Academy", "Computer Engineering", "3rd Year", "Zurich", "German", LearningMode.ONLINE, LearningStyle.STRUCTURED, ["Docker", "Git & GitHub", "Node.js"], ["TypeScript", "Next.js"], [(0, TimeSlot.MORNING), (4, TimeSlot.MORNING)]),
    ("Neha Kulkarni", "Deccan University", "Economics & Finance", "3rd Year", "Mumbai", "English", LearningMode.ONLINE, LearningStyle.DISCUSSION, ["Financial Literacy", "Data Analysis"], ["Python", "Machine Learning"], [(2, TimeSlot.EVENING), (6, TimeSlot.MORNING)]),
    ("Oliver Grant", "Harborview University", "Computer Science", "1st Year", "Boston", "English", LearningMode.ONLINE, LearningStyle.MIXED, ["English Fluency", "Technical Writing"], ["Data Structures", "C++"], [(1, TimeSlot.EVENING), (4, TimeSlot.AFTERNOON)]),
    ("Isabella Rossi", "Westbrook Design Institute", "Visual Comm", "3rd Year", "Milan", "English", LearningMode.ONLINE, LearningStyle.VISUAL, ["Design Systems", "Figma", "UI/UX Design"], ["JavaScript", "Motion Design"], [(3, TimeSlot.AFTERNOON), (5, TimeSlot.EVENING)]),
    ("Rohan Deshmukh", "Northfield Tech University", "Computer Science", "4th Year", "Nagpur", "English", LearningMode.BOTH, LearningStyle.HANDS_ON, ["System Design", "Interview Preparation", "Java"], ["Deep Learning", "Public Speaking"], [(0, TimeSlot.EVENING), (5, TimeSlot.EVENING)]),
    ("Amira Okafor", "Crescent University", "Business Analytics", "2nd Year", "London", "English", LearningMode.ONLINE, LearningStyle.DISCUSSION, ["Probability & Statistics", "SQL"], ["Machine Learning", "Product Management"], [(2, TimeSlot.MORNING), (4, TimeSlot.EVENING)]),
    ("Siddharth Joshi", "Deccan University", "Computer Science", "2nd Year", "Chennai", "English", LearningMode.ONLINE, LearningStyle.HANDS_ON, ["Next.js", "TypeScript", "React"], ["FastAPI", "PostgreSQL"], [(1, TimeSlot.NIGHT), (3, TimeSlot.NIGHT)]),
    ("Emily Carter", "Riverdale State College", "Pure Mathematics", "3rd Year", "Chicago", "English", LearningMode.ONLINE, LearningStyle.STRUCTURED, ["Discrete Mathematics", "Calculus"], ["Algorithms", "Python"], [(0, TimeSlot.AFTERNOON), (4, TimeSlot.AFTERNOON)]),
    ("Jin-Woo Park", "Kansai Digital College", "Software Systems", "4th Year", "Seoul", "English", LearningMode.ONLINE, LearningStyle.HANDS_ON, ["Node.js", "Docker", "System Design"], ["UI/UX Design", "Entrepreneurship"], [(2, TimeSlot.NIGHT), (6, TimeSlot.EVENING)]),
    ("Grace Bennett", "Harborview University", "Communications", "3rd Year", "New York", "English", LearningMode.BOTH, LearningStyle.DISCUSSION, ["Public Speaking", "Communication", "Interview Preparation"], ["Product Management", "Data Analysis"], [(1, TimeSlot.EVENING), (5, TimeSlot.AFTERNOON)]),
]


def _demo_uuid(key: str) -> UUID:
    return uuid5(NAMESPACE_DNS, f"demo.peerloop.local/{key}")


def seed_database(db: Session) -> dict[str, int]:
    ensure_default_skills(db)
    ensure_default_achievements(db)

    skills_by_slug = {s.slug: s for s in db.scalars(select(Skill)).all()}
    now = datetime.now(timezone.utc)
    demo_users: list[User] = []

    created_users = 0
    for idx, (name, college, branch, year, loc, lang, mode, style, teach, learn, slots) in enumerate(DEMO_STUDENTS):
        uid = _demo_uuid(f"student-{idx}")
        email = f"demo{idx+1}@demo.peerloop.local"
        user = db.get(User, uid)
        if user is None:
            user = User(id=uid, email=email, is_active=True, is_demo=True, last_active_at=now - timedelta(hours=idx * 3))
            db.add(user)
            db.flush()
            created_users += 1

        profile = db.scalar(select(Profile).where(Profile.user_id == uid))
        if profile is None:
            profile = Profile(
                user_id=uid,
                full_name=name,
                college=college,
                course_branch=branch,
                academic_year=year,
                location=loc,
                bio=f"[Demo Profile] {branch} student at {college}. Excited to exchange {', '.join(teach[:2])} for {', '.join(learn[:2])}.",
                preferred_language=lang,
                learning_mode=mode,
                learning_style=style,
                weekly_goal_hours=4 + (idx % 5),
                timezone="UTC",
                onboarding_completed=True,
            )
            db.add(profile)
            db.flush()

            for sname in teach:
                sk = skills_by_slug.get(slugify_skill(sname))
                if sk:
                    db.add(UserSkill(user_id=uid, skill_id=sk.id, skill_type=SkillType.TEACH, proficiency_level=ProficiencyLevel.ADVANCED))
            for sname in learn:
                sk = skills_by_slug.get(slugify_skill(sname))
                if sk:
                    db.add(UserSkill(user_id=uid, skill_id=sk.id, skill_type=SkillType.LEARN, proficiency_level=ProficiencyLevel.BEGINNER))
            for day, tslot in slots:
                db.add(Availability(user_id=uid, day_of_week=day, time_slot=tslot))

            profile.completion_percentage = calculate_completion_percentage(profile, len(teach), len(learn), len(slots))

        demo_users.append(user)

    db.flush()

    # Sample canonical connections between demo pairs
    conn_pairs = [(0, 1), (0, 2), (2, 3), (3, 4), (5, 13), (7, 11), (11, 20), (18, 19)]
    for i, j in conn_pairs:
        a, b = demo_users[i].id, demo_users[j].id
        ua, ub = (a, b) if str(a) < str(b) else (b, a)
        exists = db.scalar(select(Connection).where(Connection.user_a_id == ua, Connection.user_b_id == ub))
        if exists is None:
            db.add(Connection(user_a_id=ua, user_b_id=ub))

    # Sample completed & upcoming sessions
    sample_sessions = [
        ("Python ↔ UI/UX Portfolio Exchange", "Python & Figma", 0, 1, SessionStatus.COMPLETED, -7, 60),
        ("React Hooks & TypeScript Pair Coding", "React", 2, 3, SessionStatus.COMPLETED, -5, 90),
        ("SQL Indexing Deep Dive", "PostgreSQL", 7, 11, SessionStatus.COMPLETED, -2, 60),
        ("System Design Mock Interview", "System Design", 18, 19, SessionStatus.SCHEDULED, 3, 60),
        ("Data Structures Practice Session", "Data Structures", 5, 13, SessionStatus.SCHEDULED, 5, 60),
    ]
    created_sessions = 0
    for idx, (title, topic, hi, pi, st, day_offset, dur) in enumerate(sample_sessions):
        sid = _demo_uuid(f"session-{idx}")
        if db.get(LearningSession, sid) is not None:
            continue
        host_id = demo_users[hi].id
        peer_id = demo_users[pi].id
        sess = LearningSession(
            id=sid,
            host_id=host_id,
            title=title,
            description=f"[Demo Session] Collaborative {topic} exchange between fictional PeerLoop demo accounts.",
            topic=topic,
            scheduled_at=now + timedelta(days=day_offset),
            duration_minutes=dur,
            learning_mode=LearningMode.ONLINE,
            max_participants=2,
            status=st,
        )
        db.add(sess)
        db.flush()
        db.add(SessionParticipant(session_id=sid, user_id=host_id, role=SessionParticipantRole.HOST))
        db.add(SessionParticipant(session_id=sid, user_id=peer_id, role=SessionParticipantRole.PARTICIPANT))
        created_sessions += 1

        if st == SessionStatus.COMPLETED:
            for uid in (host_id, peer_id):
                prof = db.scalar(select(Profile).where(Profile.user_id == uid))
                if prof:
                    prof.sessions_completed += 1
                    prof.total_learning_minutes += dur
                    prof.total_xp += 50
                db.add(XPTransaction(user_id=uid, amount=50, reason=XPReason.SESSION_COMPLETED, source_type="session", source_id=sid, description=f"Completed: {title}"))
            host_prof = db.scalar(select(Profile).where(Profile.user_id == host_id))
            if host_prof:
                host_prof.total_xp += 30
            db.add(XPTransaction(user_id=host_id, amount=30, reason=XPReason.SESSION_HOSTED, source_type="session", source_id=sid, description=f"Hosted: {title}"))

            # Add sample mutual positive review
            rev_id = _demo_uuid(f"review-{idx}")
            if db.get(Review, rev_id) is None:
                db.add(Review(id=rev_id, session_id=sid, reviewer_id=peer_id, reviewee_id=host_id, rating=5, comment="[Demo Review] Very clear walkthrough and helpful practice exercises!"))
                if host_prof:
                    host_prof.avg_rating = 5.0
                    host_prof.review_count = max(host_prof.review_count, 1)
                    host_prof.total_xp += 20
                db.add(XPTransaction(user_id=host_id, amount=20, reason=XPReason.POSITIVE_REVIEW, source_type="review", source_id=rev_id, description="Positive demo review"))

    for user in demo_users:
        evaluate_and_unlock_achievements(db, user.id)

    db.commit()
    return {
        "created_demo_users": created_users,
        "total_demo_users": len(demo_users),
        "total_skills": len(skills_by_slug),
        "created_sessions": created_sessions,
    }


def main() -> None:
    settings = get_settings()
    if settings.is_production:
        raise SystemExit("REFUSED: seed_demo_data.py must NEVER run when ENVIRONMENT=production.")

    engine = get_engine()
    if engine is None:
        raise SystemExit("DATABASE_URL is not configured. Set it in backend/.env before seeding.")

    with Session(engine) as db:
        summary = seed_database(db)
        print("PeerLoop demo seed complete:", summary)


if __name__ == "__main__":
    main()
