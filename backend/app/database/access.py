"""Access control and scoping filter helpers (enforces Rule §3 from AGENTS.md).

All document and chunk retrieval queries MUST apply these filters in SQL to ensure
that users can only access ready documents that are either company-shared or owned
by the requesting user, optionally scoped to a selected personal collection.
"""

import uuid
from typing import Any

from sqlalchemy import ColumnElement, and_, or_, select

from app.database.models import CollectionDocument, Document


def build_document_access_filter(
    user_id: uuid.UUID,
    collection_id: uuid.UUID | None = None,
) -> ColumnElement[bool]:
    """Constructs a strict SQLAlchemy filter expression for document access.

    Guarantees:
    1. Only 'ready' documents are searchable.
    2. Document must be 'shared' OR owned by current user (user_id).
    3. If collection_id is provided, document must belong to that collection.
    """
    conditions: list[Any] = [
        Document.status == "ready",
        or_(
            Document.visibility == "shared",
            Document.owner_id == user_id,
        ),
    ]

    if collection_id is not None:
        subquery = select(CollectionDocument.document_id).where(
            CollectionDocument.collection_id == collection_id
        )
        conditions.append(Document.id.in_(subquery))

    return and_(*conditions)


def get_raw_sql_access_filter_clause() -> str:
    """Returns the canonical parameterized SQL WHERE clause for raw SQL retrieval."""
    return (
        "d.status = 'ready' "
        "AND (d.visibility = 'shared' OR d.owner_id = :current_user_id) "
        "AND (:collection_id::uuid IS NULL OR d.id IN ("
        "    SELECT cd.document_id FROM collection_documents cd "
        "    WHERE cd.collection_id = :collection_id"
        "))"
    )

