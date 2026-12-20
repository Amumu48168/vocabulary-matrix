"""Allow same-name notebooks. Scope documents, candidates and sources by actor."""
from alembic import op

revision = "0004_documents"
down_revision = "0003_library"
branch_labels = depends_on = None


def upgrade():
    op.drop_constraint("book_actor_name_key", "book", schema="lab", type_="unique")
    op.execute("""CREATE TABLE lab.document (
        actor uuid NOT NULL REFERENCES lab.actor, id uuid DEFAULT gen_random_uuid(),
        original_name varchar(255) NOT NULL, name varchar(255) NOT NULL CHECK(length(btrim(name))>0),
        kind text NOT NULL CHECK(kind IN ('txt','paste')),
        original bytea NOT NULL CHECK(octet_length(original) BETWEEN 1 AND 5242880),
        identity text NOT NULL, body text NOT NULL, encoding text NOT NULL,
        created timestamptz NOT NULL DEFAULT now(), last_read timestamptz,
        scroll_top int NOT NULL DEFAULT 0 CHECK(scroll_top>=0),
        favorite boolean NOT NULL DEFAULT false, note text NOT NULL DEFAULT '', noted timestamptz,
        PRIMARY KEY(actor,id))""")
    op.execute("CREATE INDEX document_identity ON lab.document(actor,identity)")
    op.execute("""CREATE TABLE lab.candidate (
        actor uuid NOT NULL, document uuid NOT NULL, id uuid DEFAULT gen_random_uuid(),
        original text NOT NULL, term text NOT NULL, lemma text NOT NULL, pos text NOT NULL DEFAULT '',
        meaning text NOT NULL DEFAULT '', manual boolean NOT NULL DEFAULT false,
        positions jsonb NOT NULL CHECK(jsonb_array_length(positions)>0),
        status text NOT NULL DEFAULT 'pending' CHECK(status IN ('pending','ignored','included','linked')),
        created timestamptz NOT NULL DEFAULT now(), updated timestamptz NOT NULL DEFAULT now(),
        version int NOT NULL DEFAULT 1, PRIMARY KEY(actor,id),
        FOREIGN KEY(actor,document) REFERENCES lab.document(actor,id))""")
    op.execute("CREATE INDEX candidate_document ON lab.candidate(actor,document)")
    op.execute("""CREATE TABLE lab.source (
        actor uuid NOT NULL, candidate uuid NOT NULL, word uuid NOT NULL,
        title text NOT NULL, positions jsonb NOT NULL, created timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY(actor,candidate),
        FOREIGN KEY(actor,candidate) REFERENCES lab.candidate(actor,id),
        FOREIGN KEY(actor,word) REFERENCES lab.word(actor,id))""")
    for table in ("document","candidate","source"):
        op.execute(f"ALTER TABLE lab.{table} ENABLE ROW LEVEL SECURITY")
        op.execute(f"ALTER TABLE lab.{table} FORCE ROW LEVEL SECURITY")
        op.execute(f"""CREATE POLICY tenant ON lab.{table}
            USING (actor = nullif(current_setting('vm.actor',true),'')::uuid)
            WITH CHECK (actor = nullif(current_setting('vm.actor',true),'')::uuid)""")


def downgrade():
    # PostgreSQL rejects this before any drop if same-name notebooks exist.
    op.create_unique_constraint("book_actor_name_key","book",["actor","name"],schema="lab")
    for table in ("source","candidate","document"):
        op.drop_table(table,schema="lab")
