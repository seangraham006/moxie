"""activities a user has hidden from their pickers

Additive only (a new table), so it is compatible with the running API. Row level security is
switched on, as for every table (see a7c3e9d15b42).

Revision ID: c8e1f3a7d2b6
Revises: b5d2e8f4a913
Create Date: 2026-12-08 10:00:00.000000

"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = 'c8e1f3a7d2b6'
down_revision: Union[str, Sequence[str], None] = 'b5d2e8f4a913'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'user_hidden_activity_type',
        sa.Column('user_id', sa.Uuid(), sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False),
        sa.Column('activity_type_id', sa.Uuid(), sa.ForeignKey('activity_types.id', ondelete='CASCADE'), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), nullable=False),
        sa.PrimaryKeyConstraint('user_id', 'activity_type_id'),
    )
    if op.get_bind().dialect.name == 'postgresql':
        op.execute('ALTER TABLE user_hidden_activity_type ENABLE ROW LEVEL SECURITY')


def downgrade() -> None:
    op.drop_table('user_hidden_activity_type')
