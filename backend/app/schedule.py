from datetime import timedelta

STAGES = (1, 3, 7, 14, 30)


def effective(word, now):
    late = (now - word["due"]).days if word["due"] else 0
    return max(0, word["score"] - max(0, (late - 7) // 7))


def grade(word, now, known):
    before = effective(word, now)
    score = min(100, before + 10) if known else max(0, before - 15)
    streak = word["streak"] + 1 if known else 0
    due, stage, mastered = word["due"], word["stage"], word["mastered"]
    if not known or not word["attempts"]:
        stage, mastered, due = 0, False, now + timedelta(days=1)
    elif due and now >= due and not mastered:
        mastered = stage == 4 and score >= 80 and streak >= 5
        stage = min(4, stage + 1)
        due = None if mastered else now + timedelta(days=STAGES[stage])
    return dict(before=before, score=score, streak=streak, stage=stage, due=due, mastered=mastered)
