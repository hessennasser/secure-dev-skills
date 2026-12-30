import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { test } from 'node:test';

const root = resolve(import.meta.dirname, '..');
const docs = readdirSync(join(root, 'skills'), { recursive: true }).filter((f) => f.endsWith('.md')).map((f) => join(root, 'skills', f));
const read = (path) => readFileSync(path, 'utf8');
const rules = read(join(root, 'skills/secure-build/SECURITY-RULES.md'));
const ids = [...rules.matchAll(/^\*\*([A-Z]\d+)\. /gm)].map((m) => m[1]);

test('each skill has a name that matches its folder and a description', () => {
    for (const name of readdirSync(join(root, 'skills'))) {
        const text = read(join(root, 'skills', name, 'SKILL.md'));
        assert.equal(/^name: (.+)$/m.exec(text)[1], name);
        assert.ok(/^description: (.{40,1024})$/m.test(text), name);
    }
});

test('each rule has its own id, an attack and a check', () => {
    assert.equal(new Set(ids).size, ids.length);
    for (const block of rules.split(/^(?=\*\*[A-Z]\d+\. )/m).slice(1)) {
        assert.match(block, /Attack:/, block.slice(0, 40));
        assert.match(block, /Check:/, block.slice(0, 40));
    }
});

test('links and rule ids point to something that exists', () => {
    for (const path of docs) {
        const text = read(path);
        for (const m of text.matchAll(/\]\((?!https?:|#)([^)#]+)/g)) assert.ok(existsSync(join(dirname(path), m[1])), `${path}: ${m[1]}`);
        for (const m of text.matchAll(/\$\{CLAUDE_SKILL_DIR\}\/([\w/.-]+\.mjs)/g)) assert.ok(existsSync(join(dirname(path), m[1])), `${path}: ${m[1]}`);
        for (const m of text.matchAll(/\b([AINMRUOTSBPDLG]\d{1,2})\b/g)) assert.ok(ids.includes(m[1]), `${path}: ${m[1]}`);
    }
});

test('the limits of attack-my-app are in place', () => {
    const text = read(join(root, 'skills/attack-my-app/SKILL.md'));
    for (const line of [/\*\*Target:\*\*/, /\*\*Purpose:\*\*/, /\*\*Lab:\*\*/, /waits for the user's yes to that exact test/, /never printed/]) assert.match(text, line);
});

function project(files) {
    const dir = mkdtempSync(join(tmpdir(), 'sds-'));
    for (const [name, text] of Object.entries(files)) { mkdirSync(dirname(join(dir, name)), { recursive: true }); writeFileSync(join(dir, name), text); }
    return dir;
}
const script = (name, ...args) => execFileSync(process.execPath, [join(root, 'skills', name), ...args], { encoding: 'utf8' });

test('the stack reader reports several stacks at once, with locked versions', () => {
    const out = script('stack-profile/scripts/stack.mjs', project({
        'api/composer.json': '{"require":{"laravel/framework":"^11.0"}}',
        'api/composer.lock': '{"packages":[{"name":"laravel/framework","version":"v11.2.0","notification-url":"https://packagist.org/downloads/"}]}',
        'web/package.json': '{"dependencies":{"nuxt":"^3"}}', 'jobs/requirements.txt': 'celery==5.3.0\n', 'jobs/run.py': '',
        'svc/go.mod': 'module x\n\ngo 1.22\n\nrequire github.com/gin-gonic/gin v1.9.0\n', 'compose.yml': 'services:\n  db:\n    image: mysql:8.0\n',
        'app/pyproject.toml': '[project]\nname = "x"\ndependencies = [\n  "fastapi[standard]>=0.110",\n]\n',
        'mobile/pubspec.yaml': 'name: x\ndependencies:\n  flutter:\n    sdk: flutter\n  dio: ^5.0.0\n\ndev_dependencies:\n  lints: any\n', 'AGENTS.md': '',
    }));
    for (const fact of ['laravel/framework 11.2.0', 'nuxt (^3)', 'celery 5.3.0', 'gin-gonic/gin 1.9.0', 'fastapi (>=0.110)', 'dio (^5.0.0)', 'mysql:8.0', 'Python 1', 'AGENTS.md']) assert.ok(out.includes(fact) || (fact.startsWith('gin') && out.includes('v1.9.0')), `${fact}\n${out}`);
    assert.ok(!out.includes('lints'));
});

test('the door lister reads guards, odd return types and handlers', () => {
    const out = script('attack-my-app/scripts/list-doors.mjs', project({
        'a.controller.ts': "@Controller('orders')\n@UseGuards(AuthGuard)\nexport class A {\n  @Get(':id')\n  async one(@Param('id') id: string): Promise<{ a: string }> { return x; }\n  @Post()\n  add(): Map<string, number> { return y; }\n}\n@Controller('open')\nexport class B {\n  @Get()\n  export() { return 1; }\n}\n",
        'app/api/pay/route.ts': 'export async function POST() {}\n', 'actions.ts': "'use server'\nexport async function removeUser() {}\n",
    }));
    assert.match(out, /# Routes: 3/);
    assert.match(out, /GET\t\/open\tNONE SEEN/);
    assert.match(out, /GET\t\/orders\/:id\tclass @UseGuards/);
    assert.match(out, /POST\t\/api\/pay/);
    assert.match(out, /removeUser/);
    assert.doesNotMatch(out, /BY HAND/);
});

test('the door lister refuses to answer for a framework it does not know', () => {
    assert.throws(() => script('attack-my-app/scripts/list-doors.mjs', project({ 'app.py': '@app.get("/x")' })), (error) => error.status === 2 && /not a result/.test(error.stderr));
});
