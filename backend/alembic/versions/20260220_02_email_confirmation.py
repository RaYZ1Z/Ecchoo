"""Add email confirmation fields to users.

Revision ID: 20260220_02
Revises: 20260211_01
Create Date: 2026-02-20 00:00:00
"""
from __future__ import annotations

from alembic import op
import sqlalchemy as sa


revision = "20260220_02"
down_revision = "20260211_01"
branch_labels = None
depends_on = None


def upgrade() -> None:
    op.add_column(
        "users",
        sa.Column(
            "email_confirmed",
            sa.Boolean(),
            nullable=False,
            server_default=sa.false(),
        ),
    )
    op.add_column(
        "users",
        sa.Column("email_confirm_code", sa.String(length=16), nullable=True),
    )
    op.add_column(
        "users",
        sa.Column("email_confirm_sent_at", sa.DateTime(timezone=True), nullable=True),
    )


def downgrade() -> None:
    op.drop_column("users", "email_confirm_sent_at")
    op.drop_column("users", "email_confirm_code")
    op.drop_column("users", "email_confirmed")

