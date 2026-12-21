"""Page bookmarks inherit document RLS."""
from alembic import op

revision="0006_bookmarks"
down_revision="0005_pdf"
branch_labels=depends_on=None


def upgrade():
    op.execute("""ALTER TABLE lab.document ADD COLUMN bookmarks jsonb NOT NULL DEFAULT '[]'
                  CHECK(jsonb_typeof(bookmarks)='array')""")


def downgrade():
    op.execute("ALTER TABLE lab.document ADD CONSTRAINT no_bookmarks CHECK(bookmarks='[]'::jsonb)")
    op.execute("ALTER TABLE lab.document DROP COLUMN bookmarks")
