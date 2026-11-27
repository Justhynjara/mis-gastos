// Servidor estático mínimo para probar la app en el computador: node servidor.js
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize } from 'node:path';

const RAIZ = new URL('.', import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1');
const TIPOS = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png',
  '.json': 'application/json', '.webmanifest': 'application/manifest+json' };
const PUERTO = Number(process.env.PORT) || 5173;

// Para probar con señal débil: si existe el archivo .lento, cada respuesta se demora 5 segundos.
const lento = async () => { try { await readFile(join(RAIZ, '.lento')); await new Promise((r) => setTimeout(r, 5000)); } catch {} };

createServer(async (req, res) => {
  await lento();
  const ruta = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  const archivo = normalize(join(RAIZ, ruta.endsWith('/') ? ruta + 'index.html' : ruta));
  if (!archivo.startsWith(normalize(RAIZ))) { res.writeHead(403).end(); return; }
  try {
    const cuerpo = await readFile(archivo);
    res.writeHead(200, { 'Content-Type': TIPOS[extname(archivo)] ?? 'application/octet-stream',
      'Cache-Control': 'no-cache' });
    res.end(cuerpo);
  } catch {
    res.writeHead(404).end('No encontrado');
  }
}).listen(PUERTO, () => console.log(`Mis Gastos en http://localhost:${PUERTO}`));
