"""Offline design counterexamples. No database, network or supplier."""
from itertools import permutations
def schedules():
 for p in permutations(('old_check','old_commit','fence','abort')):
  if p.index('old_check')<p.index('old_commit') and p.index('fence')<p.index('abort'):
   yield p
def model(mode,p):
 generation=1
 decision=None
 checked=False
 for event in p:
  if event=='old_check':checked=generation==1
  if event=='fence':generation=2
  if event=='old_commit' and checked and decision is None and (mode=='split' or generation==1):
   if generation!=1:return 'stale commit'
   decision='commit'
  if event=='abort' and decision is None and generation==2:decision='abort'
 return decision
for mode in ['split','atomic']:
 rows=[(p,model(mode,p)) for p in schedules()]
 bad=[p for p,r in rows if r=='stale commit']
 print(mode,len(rows),'stale',len(bad),bad)
 assert len(bad)==(1 if mode=='split' else 0)

# C07 recovery decision table. Inputs model evidence, never actual attestations.
from itertools import product

def recovery(decision, consistent, checkpoint, fenced, never_accepted):
    if not consistent:
        return 'quarantine'
    if decision == 'commit':
        return 'replay_only'
    if decision == 'abort' and checkpoint and fenced and never_accepted:
        return 'reauthenticate'
    return 'quarantine'

def replay(records, witnessed_tip):
    # Synthetic sequence and externally witnessed record identity.
    if not records or records[-1][:2] != witnessed_tip:
        return None
    active, deleted = {}, set()
    for index, (seq, tag, previous, action, owner, channel) in enumerate(records, 1):
        if seq != index or previous != (records[index-2][1] if index > 1 else 'base'):
            return None
        if action == 'claim':
            if owner in deleted or channel in active:
                return None
            active[channel] = owner
        elif action == 'close':
            deleted.add(owner)
            active = {k:v for k,v in active.items() if v != owner}
        else:
            return None
    return active, deleted

cases = [(d,*bits) for d in ('missing','commit','abort') for bits in product((False,True),repeat=4)]
assert [x for x in cases if recovery(*x)=='reauthenticate'] == [('abort',True,True,True,True)]
assert all(recovery(*x)=='replay_only' for x in cases if x[0]=='commit' and x[1])
assert all(recovery(*x)=='quarantine' for x in cases if not x[1] or x[0]=='missing')
records = [(1,'a','base','claim','old','email'), (2,'b','a','close','old','email'),
           (3,'c','b','claim','new','email')]
tip = (3,'c')
assert replay(records,tip) == ({'email':'new'},{'old'})
for bad in [records[:-1], records[1:], records[::2], records[::-1], records[:1]+records]:
    assert replay(bad,tip) is None
assert replay(records,(3,'stale')) is None
assert replay(records+[(4,'d','c','claim','old','another')],(4,'d')) is None
assert replay(records+[(4,'d','c','close','old','email')],(4,'d')) == ({'email':'new'},{'old'})
print('C07 decision cases', len(cases), 'reauthentication allowed 1; synthetic identity replay checks 9')
