"""Keep existing TXT bytes and tenant policies. Reject lossy downgrade."""
from alembic import op

revision="0005_pdf"
down_revision="0004_documents"
branch_labels=depends_on=None


def upgrade():
    op.execute("""ALTER TABLE lab.document
        DROP CONSTRAINT document_kind_check, DROP CONSTRAINT document_original_check,
        ADD COLUMN layout jsonb NOT NULL DEFAULT '[]',
        ADD COLUMN page_index integer NOT NULL DEFAULT 0""")
    op.execute("""ALTER TABLE lab.document
        ADD CONSTRAINT document_kind_check CHECK(kind IN ('txt','paste','pdf')),
        ADD CONSTRAINT document_original_check CHECK(octet_length(original) BETWEEN 1 AND
            CASE WHEN kind='pdf' THEN 52428800 ELSE 5242880 END),
        ADD CONSTRAINT document_layout CHECK(jsonb_typeof(layout)='array'
            AND (kind='pdf')=(jsonb_array_length(layout)>0)
            AND page_index BETWEEN 0 AND greatest(0,jsonb_array_length(layout)-1))""")


def downgrade():
    op.execute("""ALTER TABLE lab.document DROP CONSTRAINT document_kind_check,
        DROP CONSTRAINT document_original_check,
        ADD CONSTRAINT document_kind_check CHECK(kind IN ('txt','paste')),
        ADD CONSTRAINT document_original_check CHECK(octet_length(original) BETWEEN 1 AND 5242880)""")
    op.execute("ALTER TABLE lab.document DROP COLUMN layout, DROP COLUMN page_index")
