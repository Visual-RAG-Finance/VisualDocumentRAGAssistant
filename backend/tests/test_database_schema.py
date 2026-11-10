"""Unit tests for database schema definitions, constraints, access filtering, and cascade rules.

Validates SCRUM-69, SCRUM-70, SCRUM-71, and SCRUM-72 deliverables without
requiring a live PostgreSQL database connection.
"""

import uuid

from sqlalchemy import ForeignKeyConstraint
from sqlalchemy.dialects import postgresql

from app.database import Base
from app.database.access import build_document_access_filter, get_raw_sql_access_filter_clause
from app.database.models import (
    Citation,
    Chunk,
    Collection,
    CollectionDocument,
    Conversation,
    Document,
    Message,
    Page,
    User,
)


def test_all_nine_tables_registered():
    """Verify that all 9 required tables are registered in SQLAlchemy metadata."""
    expected_tables = {
        "users",
        "documents",
        "pages",
        "chunks",
        "collections",
        "collection_documents",
        "conversations",
        "messages",
        "citations",
    }
    actual_tables = set(Base.metadata.tables.keys())
    missing = expected_tables - actual_tables
    assert expected_tables.issubset(actual_tables), f"Missing tables: {missing}"


def test_scrum_70_primary_keys_and_columns():
    """SCRUM-70: Verify primary keys, types, and required fields across all tables."""
    # Users
    users_tbl = Base.metadata.tables["users"]
    assert "id" in users_tbl.primary_key.columns
    assert users_tbl.c.idp_subject.unique is True
    assert users_tbl.c.email.nullable is False

    # Documents
    docs_tbl = Base.metadata.tables["documents"]
    assert "id" in docs_tbl.primary_key.columns
    assert docs_tbl.c.visibility.nullable is False
    assert docs_tbl.c.storage_path.unique is True

    # Pages
    pages_tbl = Base.metadata.tables["pages"]
    assert "id" in pages_tbl.primary_key.columns
    assert pages_tbl.c.page_number.nullable is False

    # Chunks
    chunks_tbl = Base.metadata.tables["chunks"]
    assert "id" in chunks_tbl.primary_key.columns
    assert chunks_tbl.c.content.nullable is False
    # Verify 1024-dimension embedding
    assert chunks_tbl.c.embedding.type.dim == 1024

    # Collections
    cols_tbl = Base.metadata.tables["collections"]
    assert "id" in cols_tbl.primary_key.columns
    assert cols_tbl.c.name.nullable is False

    # Collection Documents (composite PK)
    col_docs_tbl = Base.metadata.tables["collection_documents"]
    assert "collection_id" in col_docs_tbl.primary_key.columns
    assert "document_id" in col_docs_tbl.primary_key.columns

    # Citations
    citations_tbl = Base.metadata.tables["citations"]
    assert "id" in citations_tbl.primary_key.columns
    assert citations_tbl.c.chunk_id.nullable is True  # Nullable for deleted chunk
    assert citations_tbl.c.document_name.nullable is False  # Copied metadata preserved
    assert citations_tbl.c.page_number.nullable is False  # Copied metadata preserved


def test_scrum_70_composite_foreign_key_chunks_to_pages():
    """SCRUM-70: Ensure chunks reference pages via composite (document_id, page_number)."""
    chunks_tbl = Base.metadata.tables["chunks"]
    composite_fks = [
        fk for fk in chunks_tbl.foreign_key_constraints
        if isinstance(fk, ForeignKeyConstraint)
        and [col.name for col in fk.columns] == ["document_id", "page_number"]
    ]
    assert len(composite_fks) == 1, (
        "Chunks must have a composite FK on (document_id, page_number)"
    )
    fk = composite_fks[0]
    assert fk.referred_table.name == "pages"
    assert fk.ondelete.upper() == "CASCADE"


def test_scrum_70_check_constraints():
    """SCRUM-70: Verify essential business integrity constraints."""
    docs_tbl = Base.metadata.tables["documents"]
    doc_constraints = {c.name for c in docs_tbl.constraints if c.name}
    assert "ready_documents_are_complete" in doc_constraints
    assert "valid_document_visibility" in doc_constraints
    assert "valid_document_status" in doc_constraints

    chunks_tbl = Base.metadata.tables["chunks"]
    chunk_constraints = {c.name for c in chunks_tbl.constraints if c.name}
    assert "bbox_is_complete_and_valid" in chunk_constraints
    assert "valid_chunk_kind" in chunk_constraints

    messages_tbl = Base.metadata.tables["messages"]
    msg_constraints = {c.name for c in messages_tbl.constraints if c.name}
    assert "evidence_status_matches_role" in msg_constraints
    assert "valid_message_role" in msg_constraints


def test_scrum_71_sql_access_filter():
    """SCRUM-71: Test SQL access filter logic and parameters."""
    test_user_id = uuid.uuid4()
    test_collection_id = uuid.uuid4()

    # 1. Global filter (without collection)
    filter_expr = build_document_access_filter(test_user_id)
    compiled_sql = str(filter_expr.compile(dialect=postgresql.dialect()))
    assert "documents.status = " in compiled_sql
    assert "documents.visibility = " in compiled_sql
    assert "documents.owner_id = " in compiled_sql
    assert "collection_documents" not in compiled_sql

    # 2. Scoped filter (with collection)
    scoped_filter_expr = build_document_access_filter(test_user_id, test_collection_id)
    scoped_compiled_sql = str(scoped_filter_expr.compile(dialect=postgresql.dialect()))
    assert "collection_documents.collection_id = " in scoped_compiled_sql
    assert "documents.id IN (SELECT collection_documents.document_id" in scoped_compiled_sql

    # 3. Raw SQL clause
    raw_clause = get_raw_sql_access_filter_clause()
    assert "d.status = 'ready'" in raw_clause
    assert "d.visibility = 'shared' OR d.owner_id = :current_user_id" in raw_clause
    assert ":collection_id::uuid IS NULL" in raw_clause


def test_scrum_72_deletion_cascade_rules():
    """SCRUM-72: Verify foreign key ondelete rules match the cascade matrix."""
    # 1. Users deletion is restricted
    docs_tbl = Base.metadata.tables["documents"]
    assert docs_tbl.c.owner_id.foreign_keys.pop().ondelete.upper() == "RESTRICT"

    cols_tbl = Base.metadata.tables["collections"]
    assert cols_tbl.c.owner_id.foreign_keys.pop().ondelete.upper() == "RESTRICT"

    convs_tbl = Base.metadata.tables["conversations"]
    assert convs_tbl.c.user_id.foreign_keys.pop().ondelete.upper() == "RESTRICT"

    # 2. Document deletion cascades to pages and collection_documents
    pages_tbl = Base.metadata.tables["pages"]
    assert pages_tbl.c.document_id.foreign_keys.pop().ondelete.upper() == "CASCADE"

    col_docs_tbl = Base.metadata.tables["collection_documents"]
    doc_fk = [fk for fk in col_docs_tbl.foreign_keys if fk.column.table.name == "documents"][0]
    assert doc_fk.ondelete.upper() == "CASCADE"

    # 3. Collection deletion sets conversations.collection_id to NULL
    assert convs_tbl.c.collection_id.foreign_keys.pop().ondelete.upper() == "SET NULL"

    # 4. Message deletion cascades to citations
    citations_tbl = Base.metadata.tables["citations"]
    msg_fk = [fk for fk in citations_tbl.foreign_keys if fk.column.table.name == "messages"][0]
    assert msg_fk.ondelete.upper() == "CASCADE"

    # 5. Document deletion sets citations.chunk_id to NULL (preserving chat history!)
    chunk_fk = [fk for fk in citations_tbl.foreign_keys if fk.column.table.name == "chunks"][0]
    assert chunk_fk.ondelete.upper() == "SET NULL"

