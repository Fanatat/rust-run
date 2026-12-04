import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import vm from 'node:vm';

const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const mirror = await readFile(new URL('../rust_run.html', import.meta.url), 'utf8');

// 1. Базовая целостность HTML и идентичность копии для Google Sites
assert.equal(html, mirror, 'index.html и rust_run.html должны быть идентичны');
assert.ok(html.includes('RUST RUN'), 'Заголовок игры RUST RUN присутствует');

// 2. Синтаксическая проверка встроенного JavaScript
const scripts = [...html.matchAll(/<script(?:\s[^>]*)?>([\s\S]*?)<\/script>/g)].map(m => m[1]);
assert.ok(scripts.length >= 1, 'В index.html есть встроенный скрипт игры');
const mainScript = scripts.reduce((a, b) => (a.length > b.length ? a : b), '');
new vm.Script(mainScript, { filename: 'rust_run_inline.js' });
console.log('PASS [1/4] Синтаксис встроенного JS корректен (' + mainScript.length + ' символов)');

// 3. Проверка ключевых игровых механик, баланса и управления (ПК + мобильный)
const balanceMatch = mainScript.match(/const BALANCE = (\{[\s\S]*?\n\});/);
assert.ok(balanceMatch, 'Конфиг BALANCE найден');
const balance = vm.runInNewContext('(' + balanceMatch[1] + ')');

assert.equal(balance.trackLengthMeters, 2400, 'Длина трассы — 2400 м');
assert.ok(balance.branches.engine.costs.length === 6, 'Ветка Двигатель имеет 6 уровней');
assert.ok(balance.branches.fuel.costs.length === 6, 'Ветка Топливный бак имеет 6 уровней');
assert.ok(balance.branches.turbo.costs.length === 6, 'Ветка Турбо и таран имеет 6 уровней');
assert.ok(
  balance.branches.fuel.fuelCapacity[5] > balance.branches.fuel.fuelCapacity[0],
  'Прокачка бака увеличивает запас топлива'
);
assert.ok(
  balance.branches.engine.driveForce[5] > balance.branches.engine.driveForce[0],
  'Прокачка двигателя увеличивает тягу'
);
assert.ok(
  balance.rewards.finishCompletionBonus > 0 && balance.rewards.scrapPerMeter > 0,
  'Награды за дистанцию и финиш положительные'
);
console.log('PASS [2/4] Баланс, 3 ветки улучшений и формулы наград валидны');

for (const token of ['KeyW', 'KeyA', 'KeyD', 'KeyS', 'Space', 'pointerdown', 'localStorage', 'FINISH_SLOWMO']) {
  assert.ok(mainScript.includes(token), `Отсутствует обязательный обработчик/механика: ${token}`);
}
console.log('PASS [3/4] Проверены управление ПК, мультитач-события, сохранение и финиш');

// 4. Проверка локального HTTP-сервера одной командой
const testPort = 4199;
const srv = spawn(process.execPath, ['server.mjs'], {
  cwd: new URL('..', import.meta.url),
  env: { ...process.env, PORT: String(testPort), HOST: '127.0.0.1' },
  stdio: ['ignore', 'pipe', 'pipe'],
});

await new Promise((resolveReady, rejectReady) => {
  const timer = setTimeout(() => rejectReady(new Error('Таймаут запуска server.mjs')), 5000);
  srv.stdout.on('data', chunk => {
    if (String(chunk).includes(String(testPort))) {
      clearTimeout(timer);
      resolveReady();
    }
  });
  srv.once('exit', code => {
    clearTimeout(timer);
    rejectReady(new Error(`server.mjs завершился с кодом ${code}`));
  });
});

try {
  const res = await fetch(`http://127.0.0.1:${testPort}/`);
  assert.equal(res.status, 200, 'HTTP статус главной страницы должен быть 200');
  const body = await res.text();
  assert.ok(body.includes('RUST RUN'), 'Сервер отдаёт HTML игры RUST RUN');
  console.log('PASS [4/4] Локальный сервер отвечает HTTP 200 и отдаёт игру');
} finally {
  srv.kill('SIGTERM');
}

console.log('ALL TESTS PASSED (4/4)');
