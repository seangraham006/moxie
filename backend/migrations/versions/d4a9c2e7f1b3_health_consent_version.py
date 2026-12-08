"""which wording of the consent screen each user agreed to

Adds a nullable column, so it is compatible with the running API (which ignores it). Everyone
who has already agreed saw the first wording, so they are recorded as version 1; the app asks
them again for version 2 (analysing and predicting their patterns).

Revision ID: d4a9c2e7f1b3
Revises: c8e1f3a7d2b6
Create Date: 2026-12-08 12:00:00.000000

"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = 'd4a9c2e7f1b3'
down_revision: Union[str, Sequence[str], None] = 'c8e1f3a7d2b6'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.add_column('users', sa.Column('health_consent_version', sa.Integer(), nullable=True))
    op.execute('UPDATE users SET health_consent_version = 1 WHERE health_consent_at IS NOT NULL')


def downgrade() -> None:
    op.drop_column('users', 'health_consent_version')
