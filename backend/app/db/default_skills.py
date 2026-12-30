import re

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models.user import Skill

DEFAULT_SKILLS: list[tuple[str, str]] = [
    # Programming & Engineering
    ("Python", "Programming"),
    ("JavaScript", "Programming"),
    ("TypeScript", "Programming"),
    ("React", "Programming"),
    ("Next.js", "Programming"),
    ("Node.js", "Programming"),
    ("FastAPI", "Programming"),
    ("C++", "Programming"),
    ("Java", "Programming"),
    ("SQL", "Programming"),
    ("PostgreSQL", "Programming"),
    ("Git & GitHub", "Programming"),
    ("Docker", "Programming"),
    # Computer Science & Math
    ("Data Structures", "Computer Science"),
    ("Algorithms", "Computer Science"),
    ("System Design", "Computer Science"),
    ("Operating Systems", "Computer Science"),
    ("Database Management", "Computer Science"),
    ("Linear Algebra", "Mathematics"),
    ("Calculus", "Mathematics"),
    ("Probability & Statistics", "Mathematics"),
    ("Discrete Mathematics", "Mathematics"),
    # Data & AI
    ("Machine Learning", "Data & AI"),
    ("Deep Learning", "Data & AI"),
    ("Data Analysis", "Data & AI"),
    ("Pandas & NumPy", "Data & AI"),
    ("Natural Language Processing", "Data & AI"),
    # Design
    ("UI/UX Design", "Design"),
    ("Figma", "Design"),
    ("Graphic Design", "Design"),
    ("Design Systems", "Design"),
    ("Motion Design", "Design"),
    # Business & Career
    ("Product Management", "Business"),
    ("Entrepreneurship", "Business"),
    ("Financial Literacy", "Business"),
    ("Technical Writing", "Communication"),
    # Communication & Languages
    ("Communication", "Communication"),
    ("Public Speaking", "Communication"),
    ("Interview Preparation", "Career"),
    ("English Fluency", "Languages"),
]


def slugify_skill(name: str) -> str:
    cleaned = name.strip().lower()
    cleaned = cleaned.replace("c++", "cpp").replace("c#", "csharp")
    cleaned = re.sub(r"[^a-z0-9]+", "-", cleaned)
    return cleaned.strip("-")


def ensure_default_skills(db: Session) -> int:
    """Idempotently insert the starter PeerLoop skills catalog if missing."""
    existing_slugs = set(db.scalars(select(Skill.slug)).all())
    added = 0
    for name, category in DEFAULT_SKILLS:
        slug = slugify_skill(name)
        if slug not in existing_slugs:
            db.add(Skill(name=name, slug=slug, category=category, is_approved=True))
            existing_slugs.add(slug)
            added += 1
    if added:
        db.commit()
    return added
