"""Independent worker readiness in the local environment."""
import sqlalchemy as sa
from alembic import op

revision = "0001_worker"
down_revision = None
branch_labels = None
depends_on = None


def upgrade():
    op.create_table("worker_heartbeat",
                    sa.Column("name", sa.String(64), primary_key=True),
                    sa.Column("seen_at", sa.DateTime(timezone=True), nullable=False))


def downgrade():
    op.drop_table("worker_heartbeat")
