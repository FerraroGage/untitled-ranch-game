// Leaves out the WebGPU shader compiler. The game draws with WebGL, which does not use it.
const fs = require('node:fs'), path = require('node:path');
exports.default = async ({ appOutDir }) => { for (const f of ['dxcompiler.dll', 'dxil.dll']) fs.rmSync(path.join(appOutDir, f), { force: true }); };
