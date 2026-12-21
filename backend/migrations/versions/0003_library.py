"""A5.14 manual entries and immutable learning snapshots, lab schema only."""
from alembic import op

revision = "0003_library"
down_revision = "0002_lab"
branch_labels = depends_on = None


def upgrade():
    op.execute("ALTER TABLE lab.word DROP CONSTRAINT word_check")
    op.execute("""ALTER TABLE lab.word ADD COLUMN empty_confirmed boolean NOT NULL DEFAULT false,
        ADD CONSTRAINT word_content CHECK (length(btrim(term))>0 AND
        ((length(btrim(meaning))>0 AND NOT empty_confirmed) OR (meaning='' AND empty_confirmed)))""")
    op.execute("""ALTER TABLE lab.book
        ADD COLUMN description varchar(2048) NOT NULL DEFAULT '',
        ADD COLUMN color varchar(7) NOT NULL DEFAULT '#DBEAFE',
        ADD COLUMN icon varchar(32) NOT NULL DEFAULT 'Collection',
        ADD COLUMN created timestamptz NOT NULL DEFAULT now(),
        ADD COLUMN updated timestamptz NOT NULL DEFAULT now(),
        ADD COLUMN visited timestamptz""")
    op.execute("ALTER TABLE lab.membership ADD COLUMN added timestamptz NOT NULL DEFAULT now()")
    op.execute("ALTER TABLE lab.word ADD COLUMN details jsonb NOT NULL DEFAULT '{}'::jsonb")
    op.execute("ALTER TABLE lab.event ADD COLUMN snapshot jsonb NOT NULL DEFAULT '{}'::jsonb")
    op.execute("ALTER TABLE lab.actor ADD COLUMN preferences jsonb NOT NULL DEFAULT '{}'::jsonb")


def downgrade():
    op.execute("ALTER TABLE lab.word DROP CONSTRAINT word_content, DROP COLUMN empty_confirmed")
    op.execute("ALTER TABLE lab.word ADD CONSTRAINT word_check CHECK (length(btrim(term))>0 AND length(btrim(meaning))>0)")
    op.execute("ALTER TABLE lab.actor DROP COLUMN preferences")
    op.execute("ALTER TABLE lab.event DROP COLUMN snapshot")
    op.execute("ALTER TABLE lab.word DROP COLUMN details")
    op.execute("ALTER TABLE lab.membership DROP COLUMN added")
    op.execute("""ALTER TABLE lab.book DROP COLUMN description, DROP COLUMN color, DROP COLUMN icon,
        DROP COLUMN created, DROP COLUMN updated, DROP COLUMN visited""")
