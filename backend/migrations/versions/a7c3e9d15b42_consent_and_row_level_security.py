"""health-data consent, and row level security

users.health_consent_at records when the user gave explicit consent (GDPR article 9) to
Moxie storing their mood, energy and activity data; null means not (yet) given.

Row level security is switched on for every table, with no policies. Moxie connects as the
tables' owner, which RLS doesn't restrict, so the app is unaffected. It stops anything else
that reaches the database with another role (such as Supabase's auto-generated Data API, which
exposes the public schema to the anon and authenticated roles) from reading or changing rows.

Revision ID: a7c3e9d15b42
Revises: e8b4f2a61d07
Create Date: 2026-12-07 15:00:00.000000

"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = 'a7c3e9d15b42'
down_revision: Union[str, Sequence[str], None] = 'e8b4f2a61d07'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

TABLES = (
    'users', 'refresh_tokens', 'check_ins', 'activity_types', 'activity_logs',
    'widget_tokens', 'alembic_version',
)


def upgrade() -> None:
    op.add_column('users', sa.Column('health_consent_at', sa.DateTime(timezone=True), nullable=True))
    if op.get_bind().dialect.name == 'postgresql':
        for table in TABLES:
            op.execute(f'ALTER TABLE {table} ENABLE ROW LEVEL SECURITY')


def downgrade() -> None:
    if op.get_bind().dialect.name == 'postgresql':
        for table in TABLES:
            op.execute(f'ALTER TABLE {table} DISABLE ROW LEVEL SECURITY')
    with op.batch_alter_table('users') as batch:
        batch.drop_column('health_consent_at')
