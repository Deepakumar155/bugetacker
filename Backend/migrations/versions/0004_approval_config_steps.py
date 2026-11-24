"""add ordered approval_steps column to approval_configs

Revision ID: 0004_approval_config_steps
Revises: 0003_tc_sprint_ms_module
Create Date: 2026-11-24
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = '0004_approval_config_steps'
down_revision: Union[str, Sequence[str], None] = '0003_tc_sprint_ms_module'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        'approval_configs',
        sa.Column(
            'approval_steps',
            postgresql.JSONB(astext_type=sa.Text()),
            nullable=False,
            server_default=sa.text("'[]'::jsonb"),
        ),
    )


def downgrade() -> None:
    op.drop_column('approval_configs', 'approval_steps')
