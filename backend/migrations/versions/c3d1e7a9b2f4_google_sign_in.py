"""google sign-in

Revision ID: c3d1e7a9b2f4
Revises: 5f9aa55d4370
Create Date: 2026-12-06 18:30:00.000000

"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = 'c3d1e7a9b2f4'
down_revision: Union[str, Sequence[str], None] = '5f9aa55d4370'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    with op.batch_alter_table('users') as batch:
        batch.add_column(sa.Column('google_sub', sa.String(length=255), nullable=True))
        batch.alter_column('password_hash', existing_type=sa.String(length=255), nullable=True)
        batch.create_unique_constraint('uq_users_google_sub', ['google_sub'])


def downgrade() -> None:
    # Accounts that only use Google have no password and cannot survive a downgrade.
    op.execute("DELETE FROM users WHERE password_hash IS NULL")
    with op.batch_alter_table('users') as batch:
        batch.drop_constraint('uq_users_google_sub', type_='unique')
        batch.alter_column('password_hash', existing_type=sa.String(length=255), nullable=False)
        batch.drop_column('google_sub')
