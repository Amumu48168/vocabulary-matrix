from pathlib import Path
import json, re, collections
from jsonschema import Draft202012Validator as V, FormatChecker
m=Path("docs/v1/m3")
def read(f):return f.read_text(encoding='utf-8-sig')
a=json.loads(read(m/'openapi.json')); s=a['components']['schemas']
ops=[(o['operationId'],p,t,o) for p,v in a['paths'].items() for t,o in v.items()]
assert len(ops)==len(set(i for i,*_ in ops))
pending=[x for x in ops if x[3]['x-review-status']=='pending-domain-review']
v=V(a,format_checker=FormatChecker())
for sc in s.values(): V.check_schema(sc)
for ptr in re.findall(r'"\$ref":\s*"([^"]+)"',read(m/'openapi.json')):
 assert ptr.startswith('#/')
 node=a
 for part in ptr[2:].split('/'):node=node[part.replace('~1','/').replace('~0','~')]
ids={i:o for i,p,t,o in ops}
def req(i):return next(iter(ids[i]['requestBody']['content'].values()))['schema']
def res(i,c):return ids[i]['responses'][str(c)]['content']['application/json']['schema']
u='10000000-1111-4111-8111-111111111111'
r=[]
def probe(n,sc,x,expect):
 validator=v.evolve(schema=s[sc] if isinstance(sc,str) else sc)
 accepted=validator.is_valid(x)
 r.append(dict(test=n,expect_accept=expect,schema_accept=accepted,result='passed' if accepted==expect else 'failed',example=x))
meta=dict(request_id='r3',server_time='2026-12-12T01:00:00Z')
item=dict(id=u,version=1)
anchor=dict(page_index=0,page_id=None,parse_generation=None,offset_unit='unicode_code_point',original_file_sha256='a'*64,text_sha256=None)
for i in ['deleteAccount','hardDeleteDocuments']:
 for status,code in [('committed',200),('accepted_pending_apply',202)]:
  for http in (200,202):
   probe(f'{i} HTTP {http} {status}',res(i,http),dict(success=True,data=dict(operation_id=u,status=status,receipt_expires_at='2026-12-13T01:00:00Z' if i=='deleteAccount' else None),meta=meta),code==http)
for i in ['createAuthChallenge','verifyAuthChallenge','login','register','bindIdentity','deleteAccount','resetPassword']:
 data={'createAuthChallenge':dict(kind='email',identifier='',purpose='login'),'verifyAuthChallenge':dict(challenge_id=u,code=''),'login':dict(method='proof',proof_token='',remember=False),'register':dict(ticket='',remember=False),'bindIdentity':dict(grant='',target_proof='',confirmed=True,version=1,kind='email',action='bind'),'deleteAccount':dict(grant='',confirmed=True,second_confirmed=True,version=1,operation_id=u),'resetPassword':dict(proof_token='',new_password='x'*16)}
 probe(i+' empty proof or input',req(i),data[i],False)
probe('challenge malformed uuid',req('verifyAuthChallenge'),dict(challenge_id='xx',code='123456'),False)
probe('feedback cannot score skip',req('submitLearningFeedback'),dict(version=1,owner_generation=0,item_id=u,submission_id=u,result='skip'),False)
probe('feedback valid shape',req('submitLearningFeedback'),dict(version=1,owner_generation=0,item_id=u,submission_id=u,result='know'),True)
probe('reveal missing item',req('revealLearningCard'),dict(version=1,owner_generation=1),False)
probe('all scope cannot carry notebook','LearningConfig',dict(mode='free',scope_type='all',notebook_id=u,quantity=1,auto_play=False),False)
probe('empty word explicit','VocabularyCreate',dict(word='orbit',meanings=[],confirm_empty_meaning=True),True)
probe('empty word implicit','VocabularyCreate',dict(word='orbit',meanings=[]),False)
probe('blank Chinese','MeaningInput',dict(chinese_meaning=' ',source=dict(source_type='user_manual')),False)
probe('forged source type','SourceInput',dict(source_type='user_modified'),False)
probe('empty dictionary entry','SourceInput',dict(source_type='dictionary',lookup_result_id=u,entry_id='',lookup_proof='x'*32),False)
probe('blank language','VocabularyCreate',dict(word='orbit',meanings=[],confirm_empty_meaning=True,language_code=''),False)
probe('duplicate notebook vocabulary version differs','NotebookMembers',dict(notebook_version=1,confirmed=True,items=[dict(vocabulary_id=u,vocabulary_version=i) for i in [1,2]]),False)
probe('duplicate hard delete','HardBatchInput',dict(batch_id=u,confirmed=True,items=[item,item]),False)
probe('no second document confirmation',req('batchHardDeleteDocuments'),dict(batch_id=u,confirmed=True,items=[item]),False)
probe('selection stale missing folder','DocumentFilter',dict(folder_scope='folder'),False)
probe('manual lacks range','ManualCandidate',dict(term='orbit',document_version=1,anchor=anchor),False)
probe('manual reversed range','ManualCandidate',dict(term='orbit',document_version=1,anchor=dict(anchor,page_id=u,parse_generation=1,text_sha256='b'*64,start_offset=11,end_offset=3)),False)
probe('source must not write position','ReadingPosition',dict(anchor=anchor,version=None,entry='source'),False)
probe('multi collect no empty override','CandidateReview',dict(items=[item,item],action='collect',allow_empty_meaning=True),False)
probe('invalid pending phase','DeletionBatchItem',dict(id=u,operation_id=u,status='pending',phase=None,message='',error_code=None),False)
pendingItem=dict(id=u,operation_id=u,status='pending',phase='accepted_pending_apply',message='',error_code=None)
batch=dict(batch_id=u,success_count=0,failed_count=0,skipped_count=0,pending_count=1,results=[pendingItem],outcome='pending',error_code=None)
for h in [200,202]:
 probe('pending batch HTTP '+str(h),res('batchHardDeleteDocuments',h),dict(success=False,meta=meta,error=None,data=batch),h==202)
probe('pending marked success','DeletionBatchEnvelope',dict(success=True,meta=meta,error=None,data=batch),False)
probe('impossible batch counts','DeletionBatchResult',dict(batch,pending_count=0,success_count=100,outcome='success'),False)
probe('accepted without operation','DeletionBatchItem',dict(pendingItem,operation_id=None),False)
probe('phase on success','DeletionBatchItem',dict(pendingItem,status='success'),False)

# Schema acceptance is reported separately; the following are offline Service oracles.
def unique_ids(items, field):
    return len(items)==len({i[field] for i in items})

def valid_range(anchor, text):
    return 0 <= anchor['start_offset'] < anchor['end_offset'] <= len(text)

def balanced(batch):
    counts=collections.Counter(x['status'] for x in batch['results'])
    return unique_ids(batch['results'],'id') and all(
        batch[k+'_count']==counts[v] for k,v in
        [('success','success'),('failed','failure'),('pending','pending'),('skipped','skipped')])

assert balanced(batch) and not balanced(dict(batch,pending_count=2))
assert not unique_ids([item,dict(item,version=2)],'id')
assert unique_ids([item,dict(item,id='other')],'id')
assert valid_range(dict(start_offset=1,end_offset=2),'😀a')
assert not valid_range(dict(start_offset=1,end_offset=3),'😀a')
assert not valid_range(dict(start_offset=1,end_offset=1),'😀a')
assert len(r)==41
print('Schema only',collections.Counter(x['result'] for x in r))
for case in r:
    name,example=case['test'],case['example']
    ok=case['schema_accept']
    if name=='duplicate notebook vocabulary version differs':
        ok=ok and unique_ids(example['items'],'vocabulary_id')
    if name=='manual reversed range':
        ok=ok and valid_range(example['anchor'],'orbit orbit orbit')
    assert ok==case['expect_accept'],name
print('Schema + reference Service checks: 41/41')
for i,path,method,o in ops:
    h={p['name'] for p in o.get('parameters',[]) if p['required']}
    if method!='get':
        assert {'X-VM-Context','X-CSRF-Token'}<=h,i
        assert i=='heartbeatLearningSession' or 'Idempotency-Key' in h,i
    if '200' in o['responses'] and '202' in o['responses']:
        assert res(i,200)!=res(i,202),i
assert 'invite_code' in s['Register']['required']
print('Operations checked',len(ops),'pending',len(pending))

# Additional cross-product tests. Account receipts retain the original absolute expiry.
single=[i for i in ids if i=='deleteAccount' or i.startswith('hardDelete')]
multi=[i for i in ids if i=='clearDocumentTrash' or i.startswith('batchHardDelete')]
assert len(single)==len(multi)==9
expiry='2026-12-13T01:00:00Z'
for i in single:
    for http in (200,202):
        validator=v.evolve(schema=res(i,http))
        for status,code in [('committed',200),('accepted_pending_apply',202)]:
            for end in [None,expiry]:
                payload=dict(operation_id=u,status=status,receipt_expires_at=end)
                ok=validator.is_valid(dict(success=True,meta=meta,data=payload))
                assert ok==(code==http and (end is not None)==(i=='deleteAccount')), (i,http,status,end)
for i in multi:
    for http in (200,202):
        validator=v.evolve(schema=res(i,http))
        for phase in ('processing','accepted_pending_apply'):
            data=dict(batch,results=[dict(pendingItem,phase=phase)])
            assert validator.is_valid(dict(success=False,meta=meta,error=None,data=data))==(http==202),i
        data=dict(batch,results=[dict(pendingItem,status='success',phase=None)],pending_count=0,success_count=1,outcome='success')
        assert validator.is_valid(dict(success=True,meta=meta,error=None,data=data))==(http==200),i
print('9 single commands x 8 and 9 batch commands x 6: 126/126')

# Verify the published index without converting structural checks into AC approval.
trace = read(m / 'M3-10-TRACEABILITY.md')
rows = re.findall(r'^\| ([A-Z]+-\d+) \| AC-[^|]+\|[^|]+\|[^|]+\| (.+?) \|', trace, re.M)
assert len(rows) == len(dict(rows)) == 96
links = collections.defaultdict(set)
for name, op in ids.items():
    assert op['x-requirements'] and set(op['x-requirements']) <= dict(rows).keys(), name
    for requirement in op['x-requirements']:
        links[requirement].add(name)
for key, entry in rows:
    if entry == 'FE设备/共享交互':
        assert not links[key], key
    else:
        count, first = entry.split(' · ')
        assert int(count) == len(links[key]) and first in links[key], key
print('Traceability: 96 rows, 218 operations including', len(pending), 'pending')
checked = 0
for name, op in ids.items():
    for param in op.get('parameters', []):
        if param['name']=='Idempotency-Key' or (name=='wechatCallback' and param['in']=='query') or (name=='searchDocument' and param['name']=='query'):
            validator = V(param['schema'])
            assert not validator.is_valid(' '*16) and validator.is_valid('x'*16), name
    if (set(op['tags']) & {'认证','账户'} or name in single + multi or
            name in {'getFeedbackReceipt','getDeletionReceipt','getOwnedDeletionStatus','getOwnedDeletionBatch'}):
        for code, response in op['responses'].items():
            if '$ref' in response:
                response = a['components']['responses'][response['$ref'].split('/')[-1]]
            header = response['headers']['Cache-Control']
            assert header['required'] and header['schema']['const']=='no-store', (name,code)
            checked += 1
assert res('getFeedbackReceipt',503)['$ref'].endswith('/ErrorEnvelope')
print('no-store response checks:', checked)

# Cross-operation fixtures. Validate the envelope as well as the payload.
def flow_cases():
    outcomes = []
    def check(label, schema, payload, expected):
        if isinstance(schema, str):
            schema = s[schema]
        if v.evolve(schema=schema).is_valid(payload) != expected:
            outcomes.append(label)
        checks.append(label)

    def response(operation, data, expected):
        check(operation, res(operation, 200), dict(success=True, data=data, meta=meta), expected)

    checks = []
    token = 't' * 32
    for value in ['', ' '*32, 'x', token]:
        check('link proof', 'LinkExisting', dict(ticket=token, existing_account_proof=value, remember=False), value==token)
    proof = dict(proof_token=token, expires_at='2026-12-12T01:01:00Z')
    for op, purpose in [('reauthenticate','sensitive_action'), ('proveExistingAccount','existing_account'), ('verifyAuthChallenge','login')]:
        response(op, dict(proof, purpose=purpose), True)
        response(op, dict(proof, purpose='login' if purpose!='login' else 'sensitive_action'), False)
        response(op, dict(proof, purpose=purpose, proof_token='x'), False)
    for value in ['x', token]:
        response('wechatResult', dict(proof, proof_token=value, status='verified'), value==token)
    mastery = dict(score=0,level=0,mastered=False,streak=0,feedback_count=0,stage_index=None,due_at=None,last_feedback_at=None)
    card = dict(item_id=u,vocabulary_id=u,word='orbit',revealed=False,meanings=[],phrases=[],examples=[],pronunciations=[],mastery=mastery,read_only=False,session_version=2,owner_generation=1)
    for flag in [True,False]:
        response('reviewPreviousCard',dict(card,read_only=flag),flag)
        response('revealLearningCard',dict(card,revealed=flag),flag)
    page = dict(page_id=u,page_index=0,parse_generation=1,label='1',parse_status='success',text=None,text_sha256=None,failure_code=None,original_file_sha256='a'*64)
    import hashlib
    digest = hashlib.sha256(b'orbit').hexdigest()
    for op in ['getDocumentPage','getTrashPage']:
        response(op,page,True)
        response(op,dict(page,text='orbit',text_sha256=digest),True)
        response(op,dict(page,text='orbit'),False)
        response(op,dict(page,text_sha256=digest),False)
        response(op,dict(page,parse_status='pending',text='orbit',text_sha256=digest),False)
        response(op,dict(page,parse_status='failed',failure_code='parse'),True)
        response(op,dict(page,parse_status='failed'),False)
        response(op,dict(page,failure_code='parse'),False)
    source = dict(source_type='dictionary',lookup_result_id=u,entry_id='orbit',lookup_proof=token)
    check('blank lookup proof','SourceInput',dict(source,lookup_proof=' '*32),False)
    entry = dict(entry_id='orbit',part_of_speech='n.',chinese_meaning='轨道',english_meaning=None,ipa=None,audio_url=None,provider='fixture')
    result = dict(lookup_result_id=u,status='success',expires_at=proof['expires_at'],entries=[entry],lookup_proof=token,provider_version='1')
    for op in ['lookupDictionary','lookupImportRow']:
        response(op,result,True)
        response(op,dict(result,entries=[dict(entry,chinese_meaning=' ')]),False)
        response(op,dict(result,lookup_proof=' '*32),False)
        response(op,dict(result,provider_version=' '),False)
    edit = dict(version=1,preview_version=1)
    meanings = [dict(part_of_speech='n.',chinese_meaning='轨道',english_meaning=None),dict(part_of_speech='v.',chinese_meaning='绕行',english_meaning='circle')]
    check('legacy','ImportRowPatch',dict(edit,definition='轨道'),True)
    check('multiple','ImportRowPatch',dict(edit,meanings=meanings),True)
    check('dual write','ImportRowPatch',dict(edit,meanings=meanings,definition='轨道'),False)
    check('forged','ImportRowPatch',dict(edit,meanings=[dict(meanings[0],source='dictionary')]),False)
    print('Flow checks',len(checks),'mismatches',len(outcomes),collections.Counter(outcomes))
    assert not outcomes, outcomes

flow_cases()


def job_cases():
    from uuid import UUID
    failures = []
    total = 0

    def check(label, schema, payload, expected):
        nonlocal total
        total += 1
        schema = s[schema] if isinstance(schema, str) else schema
        if v.evolve(schema=schema).is_valid(payload) != expected:
            failures.append(label)

    def reply(op, code, data, expected):
        check(op, res(op, code), dict(success=True, data=data, meta=meta), expected)

    now = meta['server_time']
    task = dict(id=u, kind='parse', title='fixture', status='waiting', stage='queue',
                progress=None, unread=False, document_id=u, relation_deleted=False,
                can_cancel=True, can_retry=False, retry_of_snapshot=None, created_at=now,
                started_at=None, ended_at=None, error_code=None, version=1,
                unread_event_version=0, last_read_event_version=0, cancel_requested_at=None,
                action_entered_at=None, root_operation_id=u)
    for op, kind in [('parseDocument','parse'), ('extractDocument','extract'),
                     ('createImport','import'), ('confirmImport','import'), ('createExport','export')]:
        for actual in ['parse','extract','import','export']:
            reply(op, 202, dict(task, kind=actual, document_id=u if actual in ['parse','extract'] else None), actual==kind)
    reply('retryTask', 202, task, False)
    reply('retryTask', 202, dict(task, retry_of_snapshot=str(UUID(int=2))), True)
    reply('cancelTask', 202, dict(task, cancel_requested_at=now, can_cancel=False), True)
    reply('cancelTask', 202, task, False)
    for status in ('completed','failed','cancelled'):
        done = dict(task,status=status,can_cancel=False,ended_at=now)
        reply('cancelTask',200,done,True)
        reply('cancelTask',200,dict(done,ended_at=None),False)
        reply('cancelTask',200,dict(done,can_cancel=True),False)
    check('live ended','Task',dict(task,ended_at=now),False)
    check('deleted retry','Task',dict(done,relation_deleted=True,can_retry=True),False)

    for op, domain in [('freezeDocumentSelection','documents'),('selectDocumentTrash','document_trash')]:
        for actual in ['documents','document_trash']:
            reply(op,200,dict(selection_id=u,count=1,expires_at=now,domain=actual),actual==domain)
    file = dict(kind='pdf', original_name='sample.pdf', byte_size=1, client_item_id=u, folder_id=None)
    check('single upload','UploadStart',dict(files=[file]),True)
    check('duplicate upload','UploadStart',dict(files=[file,file]),False)
    check('empty upload','UploadBatch',dict(upload_id=u,items=[]),False)
    for status in ['created','restored','opened','skipped']:
        for task_id in (None,u):
            reply('commitDocumentUpload',200,dict(status=status,document=None,task_id=task_id),
                  status=='skipped' and task_id is None)
    upload = dict(upload_item_id=u,client_item_id=u,state='committed',existing_document_id=None,
                  error_code=None,expires_at=now,version=1,actual_bytes=1,upload_generation=1,
                  duplicate_check_only=False,matching_documents=[],result_document_id=u)
    check('committed','UploadItem',upload,True)
    check('missing result','UploadItem',dict(upload,result_document_id=None),False)
    check('cancelled result','UploadItem',dict(upload,state='cancelled'),False)

    for deletion in [False, True]:
        prefix = 'Deletion' if deletion else ''
        for statuses in [('success',),('skipped',),('failure',),('success','failure'),('success','skipped')]:
            counts = collections.Counter(statuses)
            outcome = ('partial_failure' if counts['success'] else 'all_failed') if counts['failure'] else ('success' if counts['success'] else 'skipped')
            err = 'BATCH_'+outcome.upper() if counts['failure'] else None
            rows = []
            for idx, status in enumerate(statuses):
                row = dict(id=str(UUID(int=idx+1)),status=status,message='',
                           error_code='VERSION_CONFLICT' if status=='failure' else None)
                row.update(dict(operation_id=u,phase=None) if deletion else dict(success=status=='success'))
                rows.append(row)
            data = dict(results=rows,success_count=counts['success'],failed_count=counts['failure'],
                        skipped_count=counts['skipped'],outcome=outcome,error_code=err)
            if deletion:
                data.update(batch_id=u,pending_count=0)
            envelope = dict(success=not err,data=data,meta=meta,
                            error=dict(code=err,message='conflict',retryable=False) if err else None)
            check('batch valid',prefix+'BatchEnvelope',envelope,True)
            check('batch inverted',prefix+'BatchEnvelope',dict(envelope,success=bool(err)),False)
            check('batch code',prefix+'BatchResult',dict(data,error_code=None if err else 'BATCH_ALL_FAILED'),False)
            check('missing rows',prefix+'BatchResult',dict(data,results=[]),False)
            if not deletion:
                check('item inverted','BatchItem',dict(rows[0],success=not rows[0]['success']),False)

    # Cross-item identity, counts and retry lineage belong to Service.
    def same_batch(before, after, key):
        return unique_ids(before,key) and [x[key] for x in before]==[x[key] for x in after]
    assert same_batch([file],[upload],'client_item_id')
    assert not same_batch([file,dict(file,original_name='b.pdf')],[upload,upload],'client_item_id')
    assert not same_batch([file],[],'client_item_id')
    def retry_of(old,new):
        return (old['can_retry'] and new['id']!=old['id'] and new['retry_of_snapshot']==old['id']
                and new['root_operation_id']==old['root_operation_id'] and new['kind']==old['kind'])
    parent = dict(done,can_retry=True)
    child = dict(task,id=str(UUID(int=7)),retry_of_snapshot=u)
    assert retry_of(parent,child)
    assert not retry_of(parent,dict(child,id=u))
    assert not retry_of(parent,dict(child,root_operation_id=child['id']))
    print('Task/upload/batch:', total,'schema checks, mismatches',len(failures),collections.Counter(failures))
    assert not failures, failures

job_cases()


def history_cases():
    """Historical contract projections, with synthetic data only."""
    errors = []
    checks = []
    def check(label, schema, data, expected):
        checks.append(label)
        if v.evolve(schema=schema).is_valid(data) != expected:
            errors.append(label)

    source = dict(id=u, source_type='user_manual', source_title=None, provider_name=None,
                  created_at=meta['server_time'], parent_source_id=None, snapshot={},
                  live_document_id=None, navigation_available=False)
    chain = dict(current_source=source, parent_sources=[], original_content=None,
                 chain_depth=1, has_more=False)
    def reply(data, expected):
        check('chain', res('getSourceChain',200), dict(success=True,data=data,meta=meta), expected)

    reply(chain,True)
    reply([source],False)
    for field in chain:
        reply({k:v for k,v in chain.items() if k!=field},False)
    reply(dict(chain, chain_depth=0),False)
    reply(dict(chain, original_content={'secret':'reject'}),False)
    for kind, content in [
        ('meaning', dict(chinese_meaning='轨道',english_meaning=None,part_of_speech='n.',note=None)),
        ('phrase', dict(phrase='in orbit',chinese_translation=None,meaning_id=None,note=None)),
        ('example', dict(sentence='In orbit.',chinese_translation=None,meaning_id=None,note=None)),
        ('pronunciation',dict(accent='us',ipa='test',audio_url=None,audio_format=None))]:
        snapshot = dict(content_type=kind, content=content)
        reply(dict(chain, original_content=snapshot),True)
        reply(dict(chain, original_content=dict(snapshot,content=dict(content,grant='reject'))),False)
        patch = s[kind.capitalize()+'Patch']
        check(kind,patch,dict(version=1,original_content=snapshot),False)

    for name in ['MeaningInput','PhraseInput','ExampleInput','InitialPhrase','InitialExample']:
        assert 'source' in s[name]['required']
    for name in ['Meaning','Phrase','Example']:
        assert 'source_id' in s[name]['required']
        check(name,s[name]['properties']['source_id'],None,False)
    audio = dict(accent='us',ipa='test',source={'source_type':'user_manual'})
    for url, valid in [('http://example.org/a',False),('https://example.org/a',True),('file:///a',False),(None,True)]:
        check('new URL',s['PronunciationInput'],dict(audio,audio_url=url),valid)
        check('patch URL',s['PronunciationPatch'],dict(version=1,audio_url=url),valid)
    check('audio metadata',s['PronunciationInput'],dict(audio,audio_url='https://example.org/a',audio_format='mp3'),True)
    check('both empty',s['PronunciationPatch'],dict(version=1,ipa=None,audio_url=None),False)
    check('US only',s['PronunciationInput'],dict(audio,accent='uk'),False)
    print('Historical fixtures',len(checks),'mismatches',len(errors),collections.Counter(errors))
    assert not errors, errors

history_cases()
