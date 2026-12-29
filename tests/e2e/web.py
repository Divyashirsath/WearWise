"""Browser tests for the web build, with Supabase mocked. No real project is contacted.

Build first:  npm run build:e2e
Run:          python3 tests/e2e/web.py [dist-dir]   (needs: pip install playwright)
"""
import base64, functools, http.server, json, os, sys, threading, time, uuid
from playwright.sync_api import sync_playwright

DIST = sys.argv[1] if len(sys.argv) > 1 else 'dist'

class Spa(http.server.SimpleHTTPRequestHandler):
    def send_head(self):
        if not os.path.exists(self.translate_path(self.path)):
            self.path = '/index.html'
        return super().send_head()
    def log_message(self, *a):
        pass

server = http.server.ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Spa, directory=DIST))
threading.Thread(target=server.serve_forever, daemon=True).start()
BASE = f'http://127.0.0.1:{server.server_port}'

USER = str(uuid.UUID(int=1))
b64 = lambda d: base64.urlsafe_b64encode(json.dumps(d).encode()).decode().rstrip('=')
EXP = int(time.time()) + 3600
TOKEN = f"{b64({'alg': 'HS256'})}.{b64({'sub': USER, 'exp': EXP})}.sig"

def garment(n, name, category, colour):
    return dict(id=str(uuid.UUID(int=n)), user_id=USER, name=name, category=category, color=colour,
                occasions=[], image_path=None, created_at=f'2026-01-0{n - 9}T00:00:00Z')

def mock():
    return dict(prefs={}, outfits=[], deleted=[], clothes=[
        garment(10, 'White tee', 'top', '#FFFFFF'), garment(11, 'Black shirt', 'top', '#111111'),
        garment(12, 'Blue jeans', 'bottom', '#3B82F6'), garment(13, 'Black boots', 'shoes', '#111111')])

def handler(db):
    def handle(route):
        req, url = route.request, route.request.url
        headers = {'access-control-allow-origin': '*', 'access-control-allow-headers': '*',
                   'access-control-allow-methods': '*'}
        def reply(body, status=200):
            route.fulfill(status=status, headers=headers, content_type='application/json', body=json.dumps(body))
        if req.method == 'OPTIONS':
            return reply({})
        if '/auth/v1/user' in url:
            if req.method == 'PUT':
                db['prefs'] = req.post_data_json['data']['preferences']
            return reply(dict(id=USER, aud='authenticated', email='a@example.com',
                              user_metadata={'preferences': db['prefs']}))
        if '/functions/v1/stylist' in url:
            return reply({'reply': 'Wear the White tee.'})
        if '/rest/v1/clothes' in url:
            if req.method == 'DELETE':
                gone = url.split('id=eq.')[1]
                db['deleted'].append(gone)
                db['clothes'] = [c for c in db['clothes'] if c['id'] != gone]
                return reply([])
            if '&id=eq.' in url:
                wanted = url.split('&id=eq.')[1]
                return reply(next(c for c in db['clothes'] if c['id'] == wanted))
            return reply(db['clothes'])
        if '/rest/v1/outfits' in url:
            if req.method == 'POST':
                db['outfits'].insert(0, req.post_data_json)
                return reply([], 201)
            return reply(db['outfits'])
        return reply({})
    return handle

def open_page(browser, db, path, signed_in=True):
    ctx = browser.new_context()
    ctx.route('https://mock.supabase.co/**', handler(db))
    if signed_in:
        session = dict(access_token=TOKEN, refresh_token='r', token_type='bearer', expires_in=3600,
                       expires_at=EXP, user=dict(id=USER, aud='authenticated', email='a@example.com'))
        ctx.add_init_script(f"localStorage.setItem('sb-mock-auth-token', {json.dumps(json.dumps(session))})")
    page = ctx.new_page()
    page.set_default_timeout(6000)
    page.goto(BASE + path)
    return page

def wait(page, cond):
    # Not time.sleep: that would stall the mocked network.
    for _ in range(60):
        if cond():
            return
        page.wait_for_timeout(100)
    raise AssertionError('condition not met')

def longpress(page, name):
    page.get_by_role('button', name=name + ',').click(delay=900, position={'x': 20, 'y': 150})

def test_validation_dialog(b):
    page = open_page(b, mock(), '/login', signed_in=False)
    page.locator('input').first.fill('not-an-email')
    page.get_by_role('button', name='Sign In').last.click()
    page.get_by_role('alertdialog').get_by_text('does not look like an email').wait_for()
    page.get_by_role('button', name='OK').click()
    page.get_by_role('alertdialog').wait_for(state='detached')

def test_delete_cancel_and_confirm(b):
    db = mock()
    page = open_page(b, db, '/wardrobe')
    longpress(page, 'White tee')
    page.get_by_role('button', name='Cancel').click()
    assert db['deleted'] == []
    longpress(page, 'White tee')
    page.get_by_role('button', name='Delete', exact=True).click()
    wait(page, lambda: db['deleted'] == [str(uuid.UUID(int=10))])
    page.get_by_text('White tee').wait_for(state='detached')

def test_dislike_persists(b):
    db = mock()
    page = open_page(b, db, '/outfit?occasion=casual')
    page.get_by_text('Not quite').click()
    wait(page, lambda: len(db['prefs'].get('dislikedOutfitKeys', [])) == 1)
    first = db['prefs']['dislikedOutfitKeys'][0]
    page.wait_for_timeout(700)
    page.get_by_text('Not quite').click()
    wait(page, lambda: len(db['prefs']['dislikedOutfitKeys']) == 2)
    assert first in db['prefs']['dislikedOutfitKeys']
    page.reload()
    page.get_by_text('No outfit found').wait_for()

def test_like_then_dislike_keeps_both(b):
    db = mock()
    db['prefs'] = {'dislikedOutfitKeys': ['older']}
    page = open_page(b, db, '/outfit?occasion=casual')
    page.get_by_text('Wear This').click()
    wait(page, lambda: len(db['prefs'].get('likedOutfitKeys', [])) == 1)
    page.wait_for_timeout(700)
    page.get_by_text('Not quite').click()
    wait(page, lambda: len(db['prefs']['dislikedOutfitKeys']) == 2)
    assert 'older' in db['prefs']['dislikedOutfitKeys']
    liked = db['prefs']['likedOutfitKeys']
    assert not set(liked) & set(db['prefs']['dislikedOutfitKeys'])

def test_stylist_chip_gets_reply(b):
    page = open_page(b, mock(), '/chat')
    page.get_by_text('Outfit for college').click()
    page.get_by_text('Wear the White tee.').wait_for()

def test_stylist_answers_without_ai(b):
    page = open_page(b, mock(), '/chat')
    page.route('**/functions/v1/stylist', lambda r: r.fulfill(status=503, headers={'access-control-allow-origin': '*', 'access-control-allow-headers': '*'}, body='{}'))
    page.wait_for_timeout(1500)
    page.get_by_text('Outfit for college').click()
    page.get_by_text('For college, try:').wait_for()

def test_forgot_password_and_tryon(b):
    page = open_page(b, mock(), '/login', signed_in=False)
    page.locator('input').first.fill('a@example.com')
    page.get_by_text('Forgot password?').click()
    page.get_by_text('a reset link is on its way').wait_for()
    open_page(b, mock(), '/try-on').get_by_text('Coming soon').wait_for()

def test_reset_link_stays_open(b):
    page = open_page(b, mock(), '/reset-password', signed_in=False)
    page.get_by_text('Save password').wait_for()
    page.wait_for_timeout(1000)
    assert page.url.endswith('/reset-password')

def test_insights_and_edit_open(b):
    open_page(b, mock(), '/insights').get_by_text('Items saved').wait_for()
    page = open_page(b, mock(), '/edit-clothes?id=' + str(uuid.UUID(int=10)))
    wait(page, lambda: page.locator('input').count() > 0)

def test_recovery_link_changes_password(b):
    db = mock()
    page = open_page(b, db, f'/reset-password#access_token={TOKEN}&refresh_token=r&type=recovery', signed_in=False)
    sent = []
    page.on('request', lambda r: r.method == 'PUT' and '/auth/v1/user' in r.url and sent.append(r.post_data_json))
    db['prefs'] = {}
    page.route('**/auth/v1/user', lambda r: r.fulfill(headers={'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*'},
               content_type='application/json', body=json.dumps({'id': USER, 'aud': 'authenticated', 'user_metadata': {}})))
    page.locator('input').fill('newpassword1')
    page.get_by_text('Save password').click()
    page.get_by_text('Password changed').wait_for()
    assert any(s.get('password') == 'newpassword1' for s in sent)

def test_stays_logged_in_until_logout(b):
    db = mock()
    page = open_page(b, db, '/settings')
    for _ in range(3):
        page.reload()
        page.get_by_text('Log out of all devices').wait_for()
    urls = []
    page.on('request', lambda r: '/auth/v1/logout' in r.url and r.method == 'POST' and urls.append(r.url))
    page.get_by_role('button', name='Log out', exact=True).click()
    page.get_by_role('alertdialog').get_by_role('button', name='Cancel').click()
    assert urls == [] and '/settings' in page.url
    page.get_by_role('button', name='Log out', exact=True).click()
    page.get_by_role('alertdialog').get_by_role('button', name='Log out').click()
    wait(page, lambda: '/login' in page.url)
    assert 'scope=local' in urls[0]

def test_expired_token_is_renewed_not_logged_out(b):
    page = open_page(b, mock(), '/login', signed_in=False)
    used = []
    def refresh(route):
        used.append(1)
        route.fulfill(headers={'access-control-allow-origin': '*', 'access-control-allow-headers': '*'}, content_type='application/json',
                      body=json.dumps(dict(access_token=TOKEN, refresh_token='r2', token_type='bearer', expires_in=3600, expires_at=EXP,
                                           user=dict(id=USER, aud='authenticated', email='a@example.com'))))
    page.route('**/auth/v1/token**', refresh)
    old = dict(access_token=TOKEN, refresh_token='r', token_type='bearer', expires_in=3600, expires_at=1000, user=dict(id=USER, aud='authenticated'))
    page.evaluate('s => localStorage.setItem("sb-mock-auth-token", s)', json.dumps(old))
    page.goto(BASE + '/settings')
    page.get_by_text('Log out of all devices').wait_for()
    assert used and '/settings' in page.url

failed = 0
with sync_playwright() as p:
    browser = p.chromium.launch()
    for name, fn in list(globals().items()):
        if name.startswith('test_'):
            try:
                fn(browser)
                print('  PASS ', name)
            except Exception as e:
                failed += 1
                print('  FAIL ', name, '-', str(e).split('\n')[0][:110])
    browser.close()
sys.exit(1 if failed else 0)
