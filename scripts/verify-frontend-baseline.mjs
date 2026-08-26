import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const rootDir = resolve(dirname(fileURLToPath(import.meta.url)), '..');

// The original main-branch interface is the product's visual compatibility contract.
// Intentional UI work must preserve its design language and explicitly refresh this map.
const baseline = {
  'app.html': 'cde8523bfb97b8697ab903231d74122321c63f75c24b66695e35029fde6fcf5b',
  'frontend/api.js': '6daf89fc74cf0a8f4c5711791a1ae3e09c808790e659e177576069e5cf0e09b5',
  'frontend/index.html': 'cde8523bfb97b8697ab903231d74122321c63f75c24b66695e35029fde6fcf5b',
  'frontend/src/legacy/app.css': 'be35973d5188fce53b7ac8c446f3ce29b8da3188e49e3df6eea1bee1a3567f64',
  'frontend/src/legacy/app.ts': '151e31b35fb20f843f65592e644942f7d4be1e2a7de77c4f27102346434a51f8',
  'frontend/src/legacy/conversation-flow.ts': '1d6591bef79cc7392035da5045717288168c1f1b71cc3d0f403c978f6150ac45',
  'frontend/src/legacy/dsh-setup.ts': '2531751429db0d035ff8d1b177584d63b06776b7aba80840686152c712f66f93',
  'frontend/src/legacy/conversation-panels.ts': '18c6c5f6a8874aa3c0332abce7f8cf83d731ec448b71c4893528b575bda508da',
  'frontend/src/legacy/conversation-ui.ts': 'd25ed572812e182513bfc7b1981a00292211a65b3cdffd5171beadb9a980fd0f',
  'frontend/src/legacy/operations-panels.ts': 'e5ac1a8b3b0fc400b837da626e5f05c6143275710cb91c9a5fe23086dfc4c902',
  'frontend/src/legacy/project-dashboard.ts': 'cc07797916efab7c6533535f1da03efecd2ce3895db1f2d7df085d32fe101fdf',
  'frontend/src/legacy/project-management.ts': 'be6295b0463b85fe327f2c6081260efe088fc6dc91e4a42bbbcb1876e6705585',
  'frontend/src/legacy/run-status.ts': 'e5af34c48981943df0d52fbaacde75829542bc0c2038e3c23887617f38ee69f0',
  'frontend/src/legacy/runtime-config.ts': 'fb16821fd8f412ddac2a830760e92680b12b9c29d99f1e192d2058ca4422ed28',
  'frontend/src/legacy/ui-helpers.ts': '99cba6e62b2cc42b045cf6544b88578b71efe8e57c05ad0d92b8f8d6de51e16d',
  'frontend/src/lib/api-client.ts': '9aaa5944ac7e374b7da60b4a6b1b31587d04fb6f36afa307734cb2e8496894c9',
  'frontend/src/main.ts': '70fa7a692e6597708efde6c84825fe7eed6f8b42b34b21677253e4c791f1fe80'
};

for (const [relativePath, expected] of Object.entries(baseline)) {
  const content = await readFile(resolve(rootDir, relativePath));
  const actual = createHash('sha256').update(content).digest('hex');
  assert.equal(
    actual,
    expected,
    `${relativePath} changed from the approved original frontend baseline`
  );
}

console.log(`Original frontend baseline verified (${Object.keys(baseline).length} files).`);
