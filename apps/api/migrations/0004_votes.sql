-- Votes on the questions of the home page. `question` is a hash of the question's text, so a
-- new question starts at zero. `voter` is a random id made by the browser: no personal data.
CREATE TABLE votes (
  question TEXT NOT NULL,
  voter TEXT NOT NULL,
  yes INTEGER NOT NULL CHECK (yes IN (0, 1)),
  created_at INTEGER NOT NULL DEFAULT (unixepoch('subsec') * 1000),
  PRIMARY KEY (question, voter)
) WITHOUT ROWID;

-- Totals, kept by the triggers: pages ask for them every few seconds and must not count all votes.
CREATE TABLE vote_totals (
  question TEXT PRIMARY KEY,
  yes INTEGER NOT NULL DEFAULT 0 CHECK (yes >= 0),
  no INTEGER NOT NULL DEFAULT 0 CHECK (no >= 0)
);

CREATE TRIGGER votes_added AFTER INSERT ON votes BEGIN
  INSERT INTO vote_totals (question, yes, no) VALUES (NEW.question, NEW.yes, 1 - NEW.yes)
  ON CONFLICT (question) DO UPDATE SET yes = yes + excluded.yes, no = no + excluded.no;
END;

CREATE TRIGGER votes_changed AFTER UPDATE OF yes ON votes WHEN OLD.yes <> NEW.yes BEGIN
  UPDATE vote_totals SET yes = yes + NEW.yes - OLD.yes, no = no + OLD.yes - NEW.yes WHERE question = NEW.question;
END;
