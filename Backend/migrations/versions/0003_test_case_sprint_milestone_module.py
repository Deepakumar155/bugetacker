"""link test_cases to sprints, milestones, and project_modules

Revision ID: 0003_tc_sprint_ms_module
Revises: 0002_module_sprint_milestone
Create Date: 2026-11-24
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy.dialects import postgresql

# revision identifiers, used by Alembic.
revision: str = '0003_tc_sprint_ms_module'
down_revision: Union[str, Sequence[str], None] = '0002_module_sprint_milestone'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column(
        'test_cases',
        sa.Column(
            'sprint_id',
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey('sprints.id', name='fk_test_cases_sprint_id', ondelete='SET NULL'),
            nullable=True,
        ),
    )
    op.add_column(
        'test_cases',
        sa.Column(
            'milestone_id',
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey('milestones.id', name='fk_test_cases_milestone_id', ondelete='SET NULL'),
            nullable=True,
        ),
    )
    op.add_column(
        'test_cases',
        sa.Column(
            'project_module_id',
            postgresql.UUID(as_uuid=True),
            sa.ForeignKey('project_modules.id', name='fk_test_cases_project_module_id', ondelete='SET NULL'),
            nullable=True,
        ),
    )
    op.create_index('ix_test_cases_sprint_id', 'test_cases', ['sprint_id'])
    op.create_index('ix_test_cases_milestone_id', 'test_cases', ['milestone_id'])
    op.create_index('ix_test_cases_project_module_id', 'test_cases', ['project_module_id'])
    op.create_check_constraint(
        'ck_test_cases_not_both_sprint_and_milestone',
        'test_cases',
        'NOT (sprint_id IS NOT NULL AND milestone_id IS NOT NULL)',
    )

    # Backfill Agile projects: attach unlinked test_cases to earliest sprint, then earliest module in that sprint
    op.execute("""
        UPDATE test_cases tc
        SET sprint_id = (
            SELECT s.id
            FROM sprints s
            WHERE s.project_id = tc.project_id
            ORDER BY s.start_date ASC, s.created_at ASC
            LIMIT 1
        )
        FROM projects p
        LEFT JOIN project_methodologies m ON m.id = p.methodology_id
        WHERE p.id = tc.project_id
          AND tc.sprint_id IS NULL
          AND tc.milestone_id IS NULL
          AND LOWER(COALESCE(m.name, '')) NOT LIKE '%waterfall%'
          AND LOWER(COALESCE(m.name, '')) NOT LIKE '%milestone%'
          AND LOWER(COALESCE(m.name, '')) NOT LIKE '%phase%';
    """)

    op.execute("""
        UPDATE test_cases tc
        SET project_module_id = (
            SELECT pm.id
            FROM project_modules pm
            WHERE pm.project_id = tc.project_id
              AND pm.sprint_id = tc.sprint_id
            ORDER BY pm.created_at ASC
            LIMIT 1
        )
        WHERE tc.sprint_id IS NOT NULL
          AND tc.project_module_id IS NULL;
    """)

    # Backfill Waterfall projects: attach unlinked test_cases to earliest milestone, then earliest module in that milestone
    op.execute("""
        UPDATE test_cases tc
        SET milestone_id = (
            SELECT ms.id
            FROM milestones ms
            WHERE ms.project_id = tc.project_id
            ORDER BY ms.planned_start_date ASC, ms.created_at ASC
            LIMIT 1
        )
        FROM projects p
        JOIN project_methodologies m ON m.id = p.methodology_id
        WHERE p.id = tc.project_id
          AND tc.sprint_id IS NULL
          AND tc.milestone_id IS NULL
          AND (
            LOWER(m.name) LIKE '%waterfall%'
            OR LOWER(m.name) LIKE '%milestone%'
            OR LOWER(m.name) LIKE '%phase%'
          );
    """)

    op.execute("""
        UPDATE test_cases tc
        SET project_module_id = (
            SELECT pm.id
            FROM project_modules pm
            WHERE pm.project_id = tc.project_id
              AND pm.milestone_id = tc.milestone_id
            ORDER BY pm.created_at ASC
            LIMIT 1
        )
        WHERE tc.milestone_id IS NOT NULL
          AND tc.project_module_id IS NULL;
    """)


def downgrade() -> None:
    op.drop_constraint('ck_test_cases_not_both_sprint_and_milestone', 'test_cases', type_='check')
    op.drop_index('ix_test_cases_project_module_id', table_name='test_cases')
    op.drop_index('ix_test_cases_milestone_id', table_name='test_cases')
    op.drop_index('ix_test_cases_sprint_id', table_name='test_cases')
    op.drop_constraint('fk_test_cases_project_module_id', 'test_cases', type_='foreignkey')
    op.drop_constraint('fk_test_cases_milestone_id', 'test_cases', type_='foreignkey')
    op.drop_constraint('fk_test_cases_sprint_id', 'test_cases', type_='foreignkey')
    op.drop_column('test_cases', 'project_module_id')
    op.drop_column('test_cases', 'milestone_id')
    op.drop_column('test_cases', 'sprint_id')
