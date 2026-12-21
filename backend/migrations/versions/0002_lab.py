"""Isolated lab schema. Never populated by a production startup."""
from alembic import op

revision = "0002_lab"
down_revision = "0001_worker"
branch_labels = None
depends_on = None


def upgrade():
    op.execute("CREATE SCHEMA lab")
    op.execute("""CREATE TABLE lab.actor(
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(), alias text UNIQUE NOT NULL,
        invite_hash text UNIQUE, pass_hash text, failures int NOT NULL DEFAULT 0,
        locked_until timestamptz, CHECK ((invite_hash IS NULL) <> (pass_hash IS NULL)))""")
    op.execute("""CREATE TABLE lab.session(
        digest text PRIMARY KEY, actor uuid NOT NULL REFERENCES lab.actor,
        UNIQUE(actor,context), context uuid UNIQUE DEFAULT gen_random_uuid() NOT NULL,
        expires timestamptz NOT NULL, revoked boolean DEFAULT false NOT NULL)""")
    op.execute("""CREATE TABLE lab.word(
        actor uuid NOT NULL REFERENCES lab.actor, id uuid DEFAULT gen_random_uuid(),
        pos varchar(80) NOT NULL DEFAULT '', term varchar(255) NOT NULL, normalized text NOT NULL, meaning text NOT NULL,
        created timestamptz DEFAULT now() NOT NULL, score int NOT NULL DEFAULT 0 CHECK(score BETWEEN 0 AND 100),
        stage int NOT NULL DEFAULT 0 CHECK(stage BETWEEN 0 AND 4), streak int NOT NULL DEFAULT 0,
        due timestamptz, mastered boolean NOT NULL DEFAULT false, attempts int NOT NULL DEFAULT 0,
        PRIMARY KEY(actor,id), UNIQUE(actor,normalized),
        CHECK (length(btrim(term))>0 AND length(btrim(meaning))>0))""")
    op.execute("""CREATE TABLE lab.book(
        actor uuid NOT NULL REFERENCES lab.actor, id uuid DEFAULT gen_random_uuid(),
        name varchar(80) NOT NULL, PRIMARY KEY(actor,id), UNIQUE(actor,name))""")
    op.execute("""CREATE TABLE lab.membership(
        actor uuid, book uuid, word uuid, PRIMARY KEY(actor,book,word),
        FOREIGN KEY(actor,book) REFERENCES lab.book(actor,id),
        FOREIGN KEY(actor,word) REFERENCES lab.word(actor,id))""")
    op.execute("""CREATE TABLE lab.study(
        actor uuid NOT NULL REFERENCES lab.actor, id uuid DEFAULT gen_random_uuid(),
        owner uuid NOT NULL, FOREIGN KEY(actor,owner) REFERENCES lab.session(actor,context), state jsonb NOT NULL,
        version int NOT NULL DEFAULT 1, finished boolean NOT NULL DEFAULT false,
        PRIMARY KEY(actor,id))""")
    op.execute("CREATE UNIQUE INDEX lab_one_active ON lab.study(actor) WHERE NOT finished")
    op.execute("""CREATE TABLE lab.receipt(
        actor uuid NOT NULL REFERENCES lab.actor, request uuid, digest text NOT NULL,
        result jsonb NOT NULL, PRIMARY KEY(actor,request))""")
    op.execute("""CREATE TABLE lab.event(
        actor uuid, study uuid, word uuid, request uuid, result text NOT NULL,
        before_score int NOT NULL, after_score int NOT NULL, created timestamptz DEFAULT now() NOT NULL,
        PRIMARY KEY(actor,request), UNIQUE(actor,study,word),
        FOREIGN KEY(actor,study) REFERENCES lab.study(actor,id),
        FOREIGN KEY(actor,word) REFERENCES lab.word(actor,id))""")
    for table in ("word", "book", "membership", "study", "receipt", "event"):
        op.execute(f"ALTER TABLE lab.{table} ENABLE ROW LEVEL SECURITY")
        op.execute(f"ALTER TABLE lab.{table} FORCE ROW LEVEL SECURITY")
        op.execute(f"""CREATE POLICY tenant ON lab.{table}
            USING (actor = nullif(current_setting('vm.actor',true),'')::uuid)
            WITH CHECK (actor = nullif(current_setting('vm.actor',true),'')::uuid)""")


def downgrade():
    for table in ("event","receipt","study","membership","book","word","session","actor"):
        op.execute(f"DROP TABLE lab.{table}")
    op.execute("DROP SCHEMA lab")
