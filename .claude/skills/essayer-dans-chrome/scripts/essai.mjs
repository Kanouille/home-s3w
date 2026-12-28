// Joue un scénario dans un Chrome sans affichage, au profil jetable. Voir ../SKILL.md.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const project = resolve(dirname(fileURLToPath(import.meta.url)), '../../../..');
const [scenarioPath, shotsPath] = process.argv.slice(2);
if (!scenarioPath) {
  console.error('Usage : node essai.mjs <scenario.mjs> [dossier des captures]');
  process.exit(2);
}
const chrome = [process.env.CHROME, '/usr/bin/google-chrome', '/usr/bin/chromium', '/usr/bin/microsoft-edge'].find(
  (path) => path && existsSync(path),
);
if (!chrome) throw new Error('Chrome introuvable : indiquer son chemin dans la variable CHROME.');

const scenario = await import(pathToFileURL(resolve(scenarioPath)));
const shots = resolve(shotsPath ?? mkdtempSync(join(tmpdir(), 'home-s3w-captures-')));
mkdirSync(shots, { recursive: true });
const profile = mkdtempSync(join(tmpdir(), 'home-s3w-profil-'));

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const freePort = () =>
  new Promise((done) => {
    const server = createServer().listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => done(port));
    });
  });
async function until(action, what) {
  for (let i = 0; i < 100; i++) {
    const result = await action().catch(() => null);
    if (result) return result;
    await sleep(150);
  }
  throw new Error(`Sans réponse : ${what}`);
}

// Chacun dans son groupe : on arrête aussi ses processus enfants, et rien d'autre.
const started = [];
const start = (command, args) => {
  const child = spawn(command, args, { cwd: project, stdio: 'ignore', detached: true });
  child.on('error', (error) => console.error(command, error.message));
  started.push(child);
};
async function stopAll() {
  for (const { pid } of started) {
    try {
      process.kill(-pid);
    } catch {
      // déjà arrêté
    }
  }
  await sleep(500);
  rmSync(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}

let failures = 0;
try {
  const [webPort, debugPort] = [await freePort(), await freePort()];
  const url = `http://localhost:${webPort}/newtab.html`;
  start(process.execPath, [join(project, 'node_modules/vite/bin/vite.js'), '--port', String(webPort), '--strictPort']);
  start(chrome, [
    '--headless=new',
    `--remote-debugging-port=${debugPort}`,
    `--user-data-dir=${profile}`,
    '--window-size=1280,800',
    '--no-first-run',
    '--use-angle=swiftshader',
    '--enable-unsafe-swiftshader',
    'about:blank',
  ]);
  await until(async () => (await fetch(url)).ok, 'Vite');
  const target = await until(
    async () => (await (await fetch(`http://127.0.0.1:${debugPort}/json`)).json()).find((t) => t.type === 'page'),
    'Chrome',
  );

  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((done, fail) => {
    socket.onopen = done;
    socket.onerror = fail;
  });
  let count = 0;
  const waiting = new Map();
  const errors = [];
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      waiting.get(message.id)?.(message);
      waiting.delete(message.id);
    } else if (message.method === 'Runtime.exceptionThrown') {
      const details = message.params.exceptionDetails;
      errors.push(details.exception?.description ?? details.text);
    } else if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') {
      errors.push(message.params.args.map((arg) => arg.value ?? arg.description).join(' '));
    }
  };
  const send = (method, params = {}) =>
    new Promise((done, fail) => {
      waiting.set(++count, ({ result, error }) => (error ? fail(new Error(`${method} : ${error.message}`)) : done(result)));
      socket.send(JSON.stringify({ id: count, method, params }));
    });
  const evaluate = async (expression) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(exceptionDetails.exception?.description ?? exceptionDetails.text);
    return result.value;
  };
  const mouse = (type, x, y, pressed) =>
    send('Input.dispatchMouseEvent', { type, x, y, button: pressed || type === 'mouseReleased' ? 'left' : 'none', buttons: pressed ? 1 : 0, clickCount: 1 });
  const codes = { ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Escape: 27, Enter: 13, Delete: 46 };
  const key = (type, name) =>
    send('Input.dispatchKeyEvent', { type, key: name, windowsVirtualKeyCode: codes[name] ?? name.toUpperCase().charCodeAt(0) });
  const ready = async () => {
    await until(() => evaluate(`!!document.querySelector('canvas') && !!document.querySelector('.fab')`), 'la page');
    await sleep(2000); // décor et premières textures
  };

  const page = {
    send,
    evaluate,
    sleep,
    errors,
    async click(x, y) {
      await mouse('mouseMoved', x, y, false);
      await sleep(150);
      await mouse('mousePressed', x, y, true);
      await sleep(60);
      await mouse('mouseReleased', x, y, false);
    },
    async drag(x, y, x2, y2) {
      await mouse('mouseMoved', x, y, false);
      await mouse('mousePressed', x, y, true);
      for (let i = 1; i <= 10; i++) {
        await mouse('mouseMoved', x + ((x2 - x) * i) / 10, y + ((y2 - y) * i) / 10, true);
        await sleep(30);
      }
      await mouse('mouseReleased', x2, y2, false);
    },
    async hold(name, ms) {
      await key('keyDown', name);
      await sleep(ms);
      await key('keyUp', name);
    },
    tap: (name) => page.hold(name, 30),
    async menu() {
      await evaluate(`document.querySelector('.fab').click()`);
      await sleep(300);
    },
    async button(label) {
      const found = await evaluate(
        `(() => { const b = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === ${JSON.stringify(label)}); b?.click(); return !!b; })()`,
      );
      if (!found) throw new Error(`Bouton absent : ${label}`);
    },
    async shot(name) {
      const { data } = await send('Page.captureScreenshot', { format: 'png' });
      const file = join(shots, `${name}.png`);
      writeFileSync(file, Buffer.from(data, 'base64'));
      console.log('capture', file);
    },
    doc: async () => JSON.parse((await evaluate(`localStorage.getItem('seuil-document')`)) ?? 'null'),
    async pose(placeId) {
      await sleep(900); // enregistrement différé
      return JSON.parse((await evaluate(`localStorage.getItem('seuil-positions')`)) ?? '{}')[placeId];
    },
    async reload() {
      await send('Page.reload');
      await sleep(500);
      await ready();
    },
    check(what, ok) {
      console.log(ok ? 'ok   ' : 'ÉCHEC', what);
      if (!ok) failures++;
    },
  };

  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.navigate', { url });
  await ready();
  await evaluate(`localStorage.clear(); localStorage.setItem('seuil-guide', '1')`);
  if (scenario.document)
    await evaluate(`localStorage.setItem('seuil-document', ${JSON.stringify(JSON.stringify(scenario.document))})`);
  await page.reload();
  await scenario.default(page);
  console.log(errors.length ? `Erreurs de console :\n${errors.join('\n')}` : 'Aucune erreur de console.');
  if (errors.length) failures++;
  socket.close();
} catch (error) {
  console.error(error);
  failures++;
} finally {
  await stopAll();
}
process.exit(failures ? 1 : 0);
