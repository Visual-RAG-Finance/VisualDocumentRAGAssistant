"""SQLAlchemy declarative base and common model conventions."""

from sqlalchemy.orm import DeclarativeBase


class Base(DeclarativeBase):
    """Base class for all SQLAlchemy ORM models in the application."""

    pass

