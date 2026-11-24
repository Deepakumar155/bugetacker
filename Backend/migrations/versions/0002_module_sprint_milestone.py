"""link project_modules to sprints and milestones

Revision ID: 0002_module_sprint_milestone
Revises: 0001_initial
Create Date: 2026-11-23
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = '0002_module_sprint_milestone'
down_revision: Union[str, Sequence[str], None] = '0001_initial'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        'project_modules',
        sa.Column(
            'sprint_id',
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey('sprints.id', name='fk_project_modules_sprint_id', ondelete='CASCADE'),
            nullable=True,
        ),
    )
    op.add_column(
        'project_modules',
        sa.Column(
            'milestone_id',
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey('milestones.id', name='fk_project_modules_milestone_id', ondelete='CASCADE'),
            nullable=True,
        ),
    )
    op.create_index('ix_project_modules_sprint_id', 'project_modules', ['sprint_id'])
    op.create_index('ix_project_modules_milestone_id', 'project_modules', ['milestone_id'])
    op.create_check_constraint(
        'ck_project_modules_not_both_sprint_and_milestone',
        'project_modules',
        'NOT (sprint_id IS NOT NULL AND milestone_id IS NOT NULL)',
    )

    # Preserve and attach existing unattached project modules to their earliest sprint or milestone
    op.execute("""
        UPDATE project_modules pm
        SET sprint_id = (
            SELECT s.id
            FROM sprints s
            WHERE s.project_id = pm.project_id
            ORDER BY s.start_date ASC, s.created_at ASC
            LIMIT 1
        )
        FROM projects p
        LEFT JOIN project_methodologies m ON m.id = p.methodology_id
        WHERE p.id = pm.project_id
          AND pm.sprint_id IS NULL
          AND pm.milestone_id IS NULL
          AND LOWER(COALESCE(m.name, '')) NOT LIKE '%waterfall%'
          AND LOWER(COALESCE(m.name, '')) NOT LIKE '%milestone%'
          AND LOWER(COALESCE(m.name, '')) NOT LIKE '%phase%';
    """)

    op.execute("""
        UPDATE project_modules pm
        SET milestone_id = (
            SELECT ms.id
            FROM milestones ms
            WHERE ms.project_id = pm.project_id
            ORDER BY ms.planned_start_date ASC, ms.created_at ASC
            LIMIT 1
        )
        FROM projects p
        JOIN project_methodologies m ON m.id = p.methodology_id
        WHERE p.id = pm.project_id
          AND pm.sprint_id IS NULL
          AND pm.milestone_id IS NULL
          AND (
            LOWER(m.name) LIKE '%waterfall%'
            OR LOWER(m.name) LIKE '%milestone%'
            OR LOWER(m.name) LIKE '%phase%'
          );
    """)


def downgrade() -> None:
    op.drop_constraint('ck_project_modules_not_both_sprint_and_milestone', 'project_modules', type_='check')
    op.drop_index('ix_project_modules_milestone_id', table_name='project_modules')
    op.drop_index('ix_project_modules_sprint_id', table_name='project_modules')
    op.drop_constraint('fk_project_modules_milestone_id', 'project_modules', type_='foreignkey')
    op.drop_constraint('fk_project_modules_sprint_id', 'project_modules', type_='foreignkey')
    op.drop_column('project_modules', 'milestone_id')
    op.drop_column('project_modules', 'sprint_id')
