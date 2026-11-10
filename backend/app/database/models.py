"""SQLAlchemy 2.0 ORM models for the Finance Visual Document RAG Assistant.

Implements all 9 tables defined in docs/diagrams/DATABASE.md:
- People: User
- Documents: Document, Page, Chunk
- Collections: Collection, CollectionDocument
- Chat: Conversation, Message, Citation
"""

import uuid
from datetime import datetime

from pgvector.sqlalchemy import Vector
from sqlalchemy import (
    ARRAY,
    Boolean,
    CheckConstraint,
    Computed,
    DateTime,
    Float,
    ForeignKey,
    ForeignKeyConstraint,
    Index,
    Integer,
    SmallInteger,
    String,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.dialects.postgresql import TSVECTOR
from sqlalchemy.dialects.postgresql import UUID as PG_UUID
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.database.base import Base


class User(Base):
    """Local cached copy of user identity synced from Keycloak on sign-in.

    No passwords are stored locally; Keycloak owns identity and authentication.
    """

    __tablename__ = "users"

    id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    idp_subject: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    email: Mapped[str] = mapped_column(Text, nullable=False)
    display_name: Mapped[str] = mapped_column(Text, nullable=False)
    role: Mapped[str | None] = mapped_column(
        Text,
        CheckConstraint("role IN ('employee', 'editor', 'admin')", name="valid_user_role"),
        nullable=True,
    )
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    # Relationships
    documents: Mapped[list["Document"]] = relationship(
        "Document", back_populates="owner", passive_deletes=True
    )
    collections: Mapped[list["Collection"]] = relationship(
        "Collection", back_populates="owner", passive_deletes=True
    )
    conversations: Mapped[list["Conversation"]] = relationship(
        "Conversation", back_populates="user", passive_deletes=True
    )

    __table_args__ = (
        Index("users_last_login_idx", "last_login_at"),
    )


class Document(Base):
    """Uploaded PDF metadata, status, and ownership."""

    __tablename__ = "documents"

    id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    owner_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    visibility: Mapped[str] = mapped_column(
        Text,
        CheckConstraint("visibility IN ('shared', 'private')", name="valid_document_visibility"),
        nullable=False,
    )
    filename: Mapped[str] = mapped_column(Text, nullable=False)
    storage_path: Mapped[str] = mapped_column(Text, unique=True, nullable=False)
    page_count: Mapped[int | None] = mapped_column(
        Integer,
        CheckConstraint("page_count > 0", name="positive_page_count"),
        nullable=True,
    )
    summary: Mapped[str | None] = mapped_column(Text, nullable=True)
    status: Mapped[str] = mapped_column(
        Text,
        CheckConstraint(
            "status IN ('uploaded', 'processing', 'ready', 'failed')",
            name="valid_document_status",
        ),
        default="uploaded",
        nullable=False,
    )
    stage: Mapped[str | None] = mapped_column(
        Text,
        CheckConstraint(
            "stage IN ('parsing', 'ocr', 'figures', 'embedding', 'summary')",
            name="valid_document_stage",
        ),
        nullable=True,
    )
    progress: Mapped[int | None] = mapped_column(
        SmallInteger,
        CheckConstraint("progress BETWEEN 0 AND 100", name="valid_document_progress"),
        nullable=True,
    )
    error: Mapped[str | None] = mapped_column(Text, nullable=True)
    uploaded_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    # Relationships
    owner: Mapped["User"] = relationship("User", back_populates="documents")
    pages: Mapped[list["Page"]] = relationship(
        "Page", back_populates="document", cascade="all, delete-orphan", passive_deletes=True
    )
    collections: Mapped[list["Collection"]] = relationship(
        "Collection",
        secondary="collection_documents",
        back_populates="documents",
        passive_deletes=True,
    )

    __table_args__ = (
        CheckConstraint(
            "status <> 'ready' OR (page_count IS NOT NULL AND summary IS NOT NULL)",
            name="ready_documents_are_complete",
        ),
        Index("documents_owner_idx", "owner_id"),
        Index("documents_uploaded_idx", uploaded_at.desc()),
    )


class Page(Base):
    """Page records within a PDF document, preserving page-level citation anchors."""

    __tablename__ = "pages"

    id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    document_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("documents.id", ondelete="CASCADE"),
        nullable=False,
    )
    page_number: Mapped[int] = mapped_column(
        Integer,
        CheckConstraint("page_number >= 1", name="positive_page_number"),
        nullable=False,
    )
    is_scanned: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    image_path: Mapped[str | None] = mapped_column(Text, nullable=True)
    ocr_confidence: Mapped[float | None] = mapped_column(
        Float,
        CheckConstraint("ocr_confidence BETWEEN 0 AND 1", name="valid_ocr_confidence"),
        nullable=True,
    )

    # Relationships
    document: Mapped["Document"] = relationship("Document", back_populates="pages")
    chunks: Mapped[list["Chunk"]] = relationship(
        "Chunk", back_populates="page", cascade="all, delete-orphan", passive_deletes=True
    )

    __table_args__ = (
        UniqueConstraint("document_id", "page_number", name="uq_pages_document_page"),
    )


class Chunk(Base):
    """Searchable chunk with BGE-M3 embedding vector(1024) and generated full-text tsv."""

    __tablename__ = "chunks"

    id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    document_id: Mapped[uuid.UUID] = mapped_column(PG_UUID(as_uuid=True), nullable=False)
    page_number: Mapped[int] = mapped_column(Integer, nullable=False)
    kind: Mapped[str] = mapped_column(
        Text,
        CheckConstraint("kind IN ('text', 'table', 'figure')", name="valid_chunk_kind"),
        nullable=False,
    )
    content: Mapped[str] = mapped_column(Text, nullable=False)
    embedding: Mapped[list[float]] = mapped_column(Vector(1024), nullable=False)
    tsv: Mapped[str] = mapped_column(
        TSVECTOR,
        Computed("to_tsvector('english', content)", persisted=True),
        nullable=False,
    )
    image_path: Mapped[str | None] = mapped_column(Text, nullable=True)
    bbox_x0: Mapped[float | None] = mapped_column(Float, nullable=True)
    bbox_y0: Mapped[float | None] = mapped_column(Float, nullable=True)
    bbox_x1: Mapped[float | None] = mapped_column(Float, nullable=True)
    bbox_y1: Mapped[float | None] = mapped_column(Float, nullable=True)

    # Relationships
    page: Mapped["Page"] = relationship("Page", back_populates="chunks")
    citations: Mapped[list["Citation"]] = relationship(
        "Citation", back_populates="chunk", passive_deletes=True
    )

    __table_args__ = (
        ForeignKeyConstraint(
            ["document_id", "page_number"],
            ["pages.document_id", "pages.page_number"],
            ondelete="CASCADE",
            name="fk_chunks_pages_composite",
        ),
        CheckConstraint(
            """
            num_nonnulls(bbox_x0, bbox_y0, bbox_x1, bbox_y1) = 0
            OR (num_nonnulls(bbox_x0, bbox_y0, bbox_x1, bbox_y1) = 4
                AND 0 <= bbox_x0 AND bbox_x0 < bbox_x1 AND bbox_x1 <= 1
                AND 0 <= bbox_y0 AND bbox_y0 < bbox_y1 AND bbox_y1 <= 1)
            """,
            name="bbox_is_complete_and_valid",
        ),
        Index(
            "chunks_embedding_idx",
            "embedding",
            postgresql_using="hnsw",
            postgresql_ops={"embedding": "vector_cosine_ops"},
        ),
        Index("chunks_tsv_idx", "tsv", postgresql_using="gin"),
        Index("chunks_page_idx", "document_id", "page_number"),
    )


class Collection(Base):
    """Personal collection created by an employee to organize and scope search queries."""

    __tablename__ = "collections"

    id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    owner_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    name: Mapped[str] = mapped_column(String(60), nullable=False)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    # Relationships
    owner: Mapped["User"] = relationship("User", back_populates="collections")
    documents: Mapped[list["Document"]] = relationship(
        "Document",
        secondary="collection_documents",
        back_populates="collections",
        passive_deletes=True,
    )
    conversations: Mapped[list["Conversation"]] = relationship(
        "Conversation", back_populates="collection", passive_deletes=True
    )

    __table_args__ = (
        UniqueConstraint("owner_id", "name", name="uq_collections_owner_name"),
        Index("collections_owner_idx", "owner_id"),
    )


class CollectionDocument(Base):
    """Many-to-many join table connecting documents to personal collections."""

    __tablename__ = "collection_documents"

    collection_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("collections.id", ondelete="CASCADE"),
        primary_key=True,
    )
    document_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("documents.id", ondelete="CASCADE"),
        primary_key=True,
    )

    __table_args__ = (
        Index("collection_documents_doc_idx", "document_id"),
    )


class Conversation(Base):
    """Private conversation history, optionally scoped to a personal collection."""

    __tablename__ = "conversations"

    id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    user_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("users.id", ondelete="RESTRICT"),
        nullable=False,
    )
    collection_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("collections.id", ondelete="SET NULL"),
        nullable=True,
    )
    title: Mapped[str | None] = mapped_column(String(60), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    # Relationships
    user: Mapped["User"] = relationship("User", back_populates="conversations")
    collection: Mapped["Collection | None"] = relationship(
        "Collection", back_populates="conversations"
    )
    messages: Mapped[list["Message"]] = relationship(
        "Message",
        back_populates="conversation",
        cascade="all, delete-orphan",
        passive_deletes=True,
    )

    __table_args__ = (
        Index("conversations_user_idx", "user_id", updated_at.desc()),
        Index("conversations_collection_idx", "collection_id"),
    )


class Message(Base):
    """User question or assistant answer within a conversation."""

    __tablename__ = "messages"

    id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    conversation_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("conversations.id", ondelete="CASCADE"),
        nullable=False,
    )
    role: Mapped[str] = mapped_column(
        Text,
        CheckConstraint("role IN ('user', 'assistant')", name="valid_message_role"),
        nullable=False,
    )
    content: Mapped[str] = mapped_column(Text, nullable=False)
    evidence_status: Mapped[str | None] = mapped_column(
        Text,
        CheckConstraint(
            "evidence_status IN ('grounded', 'not_covered')",
            name="valid_evidence_status",
        ),
        nullable=True,
    )
    closest_document_ids: Mapped[list[uuid.UUID]] = mapped_column(
        ARRAY(PG_UUID(as_uuid=True)),
        server_default="{}",
        nullable=False,
    )
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now(), nullable=False
    )

    # Relationships
    conversation: Mapped["Conversation"] = relationship("Conversation", back_populates="messages")
    citations: Mapped[list["Citation"]] = relationship(
        "Citation", back_populates="message", cascade="all, delete-orphan", passive_deletes=True
    )

    __table_args__ = (
        CheckConstraint(
            """
            (role = 'user' AND evidence_status IS NULL)
            OR (role = 'assistant' AND evidence_status IS NOT NULL)
            """,
            name="evidence_status_matches_role",
        ),
        Index("messages_conversation_idx", "conversation_id", "created_at"),
    )


class Citation(Base):
    """Grounding source citation linking a message to a chunk.

    Copies document_name and page_number so past answers remain cited even
    if the underlying document is deleted (chunk_id becomes NULL).
    """

    __tablename__ = "citations"

    id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True), primary_key=True, default=uuid.uuid4
    )
    message_id: Mapped[uuid.UUID] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("messages.id", ondelete="CASCADE"),
        nullable=False,
    )
    chunk_id: Mapped[uuid.UUID | None] = mapped_column(
        PG_UUID(as_uuid=True),
        ForeignKey("chunks.id", ondelete="SET NULL"),
        nullable=True,
    )
    position: Mapped[int] = mapped_column(
        SmallInteger,
        CheckConstraint("position >= 1", name="positive_citation_position"),
        nullable=False,
    )
    document_name: Mapped[str] = mapped_column(Text, nullable=False)
    page_number: Mapped[int] = mapped_column(
        Integer,
        CheckConstraint("page_number >= 1", name="positive_citation_page_number"),
        nullable=False,
    )

    # Relationships
    message: Mapped["Message"] = relationship("Message", back_populates="citations")
    chunk: Mapped["Chunk | None"] = relationship("Chunk", back_populates="citations")

    __table_args__ = (
        UniqueConstraint("message_id", "position", name="uq_citations_message_position"),
        Index("citations_chunk_idx", "chunk_id"),
    )

