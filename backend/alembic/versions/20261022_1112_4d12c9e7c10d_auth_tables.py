"""auth_tables

Revision ID: 4d12c9e7c10d
Revises: 784ba24f69df
Create Date: 2026-10-22 11:12:24.448259
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = '4d12c9e7c10d'
down_revision: Union[str, None] = '784ba24f69df'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    op.create_table(
        'auth_sessions',
        sa.Column('id', sa.Uuid(), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('token_hash', sa.String(length=64), nullable=False),
        sa.Column('csrf_token', sa.String(length=64), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('last_seen_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('idle_expires_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('absolute_expires_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('revoked_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('revoked_reason', sa.String(length=50), nullable=True),
        sa.Column('auth_method', sa.String(length=20), server_default='password', nullable=False),
        sa.Column('user_agent', sa.String(length=200), nullable=True),
        sa.Column('ip_address', sa.String(length=45), nullable=True),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], name=op.f('fk_auth_sessions_user_id_users'), ondelete='RESTRICT'),
        sa.PrimaryKeyConstraint('id', name=op.f('pk_auth_sessions')),
        sa.UniqueConstraint('token_hash', name=op.f('uq_auth_sessions_token_hash')),
    )
    op.create_index('ix_auth_sessions_user_id_revoked_at', 'auth_sessions', ['user_id', 'revoked_at'], unique=False)

    op.create_table(
        'user_credentials',
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('password_hash', sa.String(length=255), nullable=False),
        sa.Column('password_changed_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.Column('updated_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], name=op.f('fk_user_credentials_user_id_users'), ondelete='RESTRICT'),
        sa.PrimaryKeyConstraint('user_id', name=op.f('pk_user_credentials')),
    )

    op.create_table(
        'user_action_tokens',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('user_id', sa.Integer(), nullable=False),
        sa.Column('purpose', sa.String(length=20), nullable=False),
        sa.Column('token_hash', sa.String(length=64), nullable=False),
        sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
        sa.Column('used_at', sa.DateTime(timezone=True), nullable=True),
        sa.Column('created_by_user_id', sa.Integer(), nullable=True),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.CheckConstraint("purpose IN ('activation', 'password_reset')", name=op.f('ck_user_action_tokens_purpose_valid')),
        sa.ForeignKeyConstraint(['created_by_user_id'], ['users.id'], name=op.f('fk_user_action_tokens_created_by_user_id_users'), ondelete='RESTRICT'),
        sa.ForeignKeyConstraint(['user_id'], ['users.id'], name=op.f('fk_user_action_tokens_user_id_users'), ondelete='RESTRICT'),
        sa.PrimaryKeyConstraint('id', name=op.f('pk_user_action_tokens')),
        sa.UniqueConstraint('token_hash', name=op.f('uq_user_action_tokens_token_hash')),
    )
    op.create_index(op.f('ix_user_action_tokens_user_id'), 'user_action_tokens', ['user_id'], unique=False)

    op.create_table(
        'login_failures',
        sa.Column('id', sa.Integer(), nullable=False),
        sa.Column('scope', sa.String(length=10), nullable=False),
        sa.Column('key_hash', sa.String(length=64), nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.text('now()'), nullable=False),
        sa.PrimaryKeyConstraint('id', name=op.f('pk_login_failures')),
    )
    op.create_index('ix_login_failures_scope_key_hash_created_at', 'login_failures', ['scope', 'key_hash', 'created_at'], unique=False)


def downgrade() -> None:
    op.drop_index('ix_login_failures_scope_key_hash_created_at', table_name='login_failures')
    op.drop_table('login_failures')
    op.drop_index(op.f('ix_user_action_tokens_user_id'), table_name='user_action_tokens')
    op.drop_table('user_action_tokens')
    op.drop_table('user_credentials')
    op.drop_index('ix_auth_sessions_user_id_revoked_at', table_name='auth_sessions')
    op.drop_table('auth_sessions')
