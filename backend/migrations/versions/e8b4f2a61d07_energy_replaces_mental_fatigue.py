"""energy replaces mental fatigue

Check-ins now record energy (5 = full) instead of mental fatigue (5 = exhausted), so that a
higher score is better for both mood and energy. Existing scores are reversed: energy = 6 - fatigue.

Revision ID: e8b4f2a61d07
Revises: c3d1e7a9b2f4
Create Date: 2026-12-07 12:00:00.000000

"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = 'e8b4f2a61d07'
down_revision: Union[str, Sequence[str], None] = 'c3d1e7a9b2f4'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('check_ins', sa.Column('energy', sa.SmallInteger(), nullable=True))
    op.execute("UPDATE check_ins SET energy = 6 - mental_fatigue")
    with op.batch_alter_table('check_ins') as batch:
        batch.alter_column('energy', existing_type=sa.SmallInteger(), nullable=False)
        batch.create_check_constraint('ck_check_ins_energy', 'energy BETWEEN 1 AND 5')
        batch.drop_constraint('ck_check_ins_fatigue', type_='check')
        batch.drop_column('mental_fatigue')


def downgrade() -> None:
    op.add_column('check_ins', sa.Column('mental_fatigue', sa.SmallInteger(), nullable=True))
    op.execute("UPDATE check_ins SET mental_fatigue = 6 - energy")
    with op.batch_alter_table('check_ins') as batch:
        batch.alter_column('mental_fatigue', existing_type=sa.SmallInteger(), nullable=False)
        batch.create_check_constraint('ck_check_ins_fatigue', 'mental_fatigue BETWEEN 1 AND 5')
        batch.drop_constraint('ck_check_ins_energy', type_='check')
        batch.drop_column('energy')
