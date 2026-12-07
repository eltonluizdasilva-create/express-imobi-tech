/**
 * render_time_ia.run.mjs — compila e executa o smoke render do bloco Time IA
 * (mesmo harness do render_prestacao): esbuild bundla o entry, React roda no
 * Node e o HTML é inspecionado sem navegador.
 */
import { build } from 'esbuild';
import { pathToFileURL } from 'node:url';
import path from 'node:path';

const raiz = process.cwd();
const saida = path.join(raiz, 'tests', '.render_time_ia.mjs');

await build({
  entryPoints: [path.join(raiz, 'tests', 'render_time_ia.entry.jsx')],
  outfile: saida,
  bundle: true,
  platform: 'node',
  format: 'esm',
  jsx: 'automatic',
  loader: { '.js': 'jsx' },
  external: ['react', 'react-dom', 'react-dom/server', 'react/jsx-runtime', 'lucide-react'],
  logLevel: 'error',
});

await import(pathToFileURL(saida).href);
