"""energy-only check-ins, and each activity's effect on energy

check_ins.mood becomes optional: check-ins track energy only now. Existing moods are kept, and
widgets on older builds still send one.

activity_logs.energy_effect records whether the activity lowered (-1), didn't change (0) or
raised (1) the user's energy. Null for earlier logs.

Compatible with the running API: the old code always fills mood and ignores the new column.

Revision ID: b5d2e8f4a913
Revises: a7c3e9d15b42
Create Date: 2026-12-07 18:00:00.000000

"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = 'b5d2e8f4a913'
down_revision: Union[str, Sequence[str], None] = 'a7c3e9d15b42'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table('check_ins') as batch:
        batch.alter_column('mood', existing_type=sa.SmallInteger(), nullable=True)
    with op.batch_alter_table('activity_logs') as batch:
        batch.add_column(sa.Column('energy_effect', sa.SmallInteger(), nullable=True))
        batch.create_check_constraint('ck_activity_logs_energy_effect', 'energy_effect BETWEEN -1 AND 1')


def downgrade() -> None:
    with op.batch_alter_table('activity_logs') as batch:
        batch.drop_constraint('ck_activity_logs_energy_effect', type_='check')
        batch.drop_column('energy_effect')
    # Energy-only check-ins have no mood; give them the middle value so the column can be required again.
    op.execute('UPDATE check_ins SET mood = 3 WHERE mood IS NULL')
    with op.batch_alter_table('check_ins') as batch:
        batch.alter_column('mood', existing_type=sa.SmallInteger(), nullable=False)
